package com.dash.sundash

import android.app.Application
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.res.AssetManager
import android.content.res.Configuration
import android.content.res.Resources
import android.os.Build
import android.os.Bundle
import android.util.DisplayMetrics
import dalvik.system.BaseDexClassLoader
import org.lsposed.hiddenapibypass.HiddenApiBypass
import java.io.File

/**
 * Prepara o processo ":game" ANTES de qualquer Activity: coloca as classes do Among Us no carregador de classes
 * do app e carrega as bibliotecas nativas. Assim a Activity do próprio jogo roda normalmente (como no EriMods).
 */
object PreparoJogo {
    fun passo(ctx: Context, m: String) {
        try { File(ctx.filesDir, "dashkore.log").appendText(m + "\n") } catch (e: Exception) { }
    }

    fun nomeProcesso(): String {
        if (Build.VERSION.SDK_INT >= 28) return Application.getProcessName() ?: ""
        return try { File("/proc/self/cmdline").readText().trim { it == '\u0000' } } catch (e: Exception) { "" }
    }

    fun preparar(ctx: Context) {
        File(ctx.filesDir, "dashkore.log").delete()
        val antigo = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            passo(ctx, "CRASH na thread " + t.name + ": " + e.stackTraceToString().take(1800))
            antigo?.uncaughtException(t, e)
        }
        try {
            passo(ctx, "1 liberando acesso às APIs internas")
            HiddenApiBypass.addHiddenApiExemptions("L")
            passo(ctx, "2 procurando o Among Us")
            val j = DashKore.detectar(ctx) ?: run { passo(ctx, "ERRO: Among Us não instalado"); return }
            val dirLib = File(DashKore.pastaDoJogo(ctx), "lib")
            val libs = dirLib.listFiles { f -> f.name.endsWith(".so") }?.toList() ?: emptyList()
            if (libs.isEmpty()) { passo(ctx, "ERRO: sem bibliotecas extraídas (toque em Jogar antes)"); return }
            libs.forEach { it.setReadOnly() }
            val loader = PreparoJogo::class.java.classLoader as BaseDexClassLoader
            passo(ctx, "3 carregando as classes Java do jogo")
            adicionarDex(loader, j.apk)
            passo(ctx, "4 registrando as bibliotecas nativas")
            adicionarCaminhoNativo(loader, dirLib.absolutePath)
            passo(ctx, "5 carregando " + libs.size + " bibliotecas")
            carregarLibs(ctx, libs)
        } catch (e: Throwable) {
            passo(ctx, "ERRO ao preparar: " + e.stackTraceToString().take(1500))
        }
    }

    fun criarAssets(j: DashKore.Jogo): AssetManager {
        val am = AssetManager::class.java.getDeclaredConstructor().newInstance()
        val add = AssetManager::class.java.getDeclaredMethod("addAssetPath", String::class.java)
        add.isAccessible = true
        for (p in listOf(j.apk) + j.splits) add.invoke(am, p)
        return am
    }

    private fun adicionarDex(loader: BaseDexClassLoader, apk: String) {
        try {
            val m = BaseDexClassLoader::class.java.getDeclaredMethod("addDexPath", String::class.java, java.lang.Boolean.TYPE)
            m.isAccessible = true
            m.invoke(loader, apk, false)
        } catch (e: NoSuchMethodException) {
            val m = BaseDexClassLoader::class.java.getDeclaredMethod("addDexPath", String::class.java)
            m.isAccessible = true
            m.invoke(loader, apk)
        }
    }

    private fun adicionarCaminhoNativo(loader: BaseDexClassLoader, dir: String) {
        val f = BaseDexClassLoader::class.java.getDeclaredField("pathList")
        f.isAccessible = true
        val pathList = f.get(loader)!!
        val m = pathList.javaClass.getDeclaredMethod("addNativePath", java.util.Collection::class.java)
        m.isAccessible = true
        m.invoke(pathList, listOf(dir))
    }

    // Carrega em ordem de dependência: repete até não haver mais progresso. libmain por último.
    private fun carregarLibs(ctx: Context, libs: List<File>) {
        val pend = libs.sortedBy { if (it.name == "libmain.so") 1 else 0 }.toMutableList()
        var progresso = true
        while (pend.isNotEmpty() && progresso) {
            progresso = false
            val it = pend.iterator()
            while (it.hasNext()) {
                val f = it.next()
                try {
                    System.load(f.absolutePath)
                    passo(ctx, "   ok " + f.name)
                    it.remove(); progresso = true
                } catch (e: UnsatisfiedLinkError) { }
            }
        }
        for (f in pend) passo(ctx, "   FALHOU " + f.name)
    }
}

/** Application do app: só no processo ":game" prepara o jogo; nos outros não faz nada. */
class AppJogo : Application() {
    override fun attachBaseContext(base: Context) {
        super.attachBaseContext(base)
        if (PreparoJogo.nomeProcesso().endsWith(":game")) PreparoJogo.preparar(base)
    }
}

/** Contexto "misto": recursos, assets e informações do app vêm do Among Us; arquivos e serviços ficam com o SunDash. */
class ContextoMisto(base: Context) : ContextWrapper(base) {
    private val jogo = DashKore.detectar(base)
    private val assets: AssetManager? = try { jogo?.let { PreparoJogo.criarAssets(it) } } catch (e: Throwable) { null }
    private var recursos: Resources? = null
    private val meta: Bundle? =
        try { base.packageManager.getApplicationInfo(DashKore.AMONG_US, PackageManager.GET_META_DATA).metaData } catch (e: Exception) { null }

    override fun getAssets(): AssetManager = assets ?: super.getAssets()

    override fun getResources(): Resources {
        val a = assets ?: return super.getResources()
        val b = super.getResources()
        return recursos ?: JogoResources(a, b.displayMetrics, b.configuration, DashKore.AMONG_US).also { recursos = it }
    }

    override fun getPackageCodePath(): String = jogo?.apk ?: super.getPackageCodePath()

    override fun getApplicationInfo(): ApplicationInfo {
        val base = super.getApplicationInfo()
        val j = jogo ?: return base
        val ai = ApplicationInfo(base)
        ai.sourceDir = j.apk
        ai.publicSourceDir = j.apk
        ai.splitSourceDirs = j.splits.toTypedArray()
        ai.splitPublicSourceDirs = j.splits.toTypedArray()
        ai.nativeLibraryDir = File(DashKore.pastaDoJogo(this), "lib").absolutePath
        meta?.let { ai.metaData = it }
        return ai
    }
}

/** Recursos do jogo: procura também no pacote do Among Us quando o Unity pede pelo nome do SunDash. */
@Suppress("DEPRECATION")
class JogoResources(a: AssetManager, m: DisplayMetrics, c: Configuration, private val pacote: String) : Resources(a, m, c) {
    override fun getIdentifier(name: String?, defType: String?, defPackage: String?): Int {
        val r = super.getIdentifier(name, defType, defPackage)
        return if (r != 0) r else super.getIdentifier(name, defType, pacote)
    }
}
