package com.dash.sundash

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.res.AssetManager
import android.content.res.Configuration
import android.content.res.Resources
import android.util.DisplayMetrics
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import dalvik.system.BaseDexClassLoader
import org.lsposed.hiddenapibypass.HiddenApiBypass
import java.io.File
import java.lang.reflect.Proxy

/**
 * Roda o Unity do Among Us (instalado no celular) dentro do processo ":game" do Sundash.
 * EXPERIMENTAL: se algo falhar, mostra o erro na tela com botão "Copiar erro".
 */
class GameActivity : Activity() {
    private var jogo: DashKore.Jogo? = null
    private var gameAssets: AssetManager? = null
    private var player: Any? = null
    private val falhas = StringBuilder()

    // Configurações do manifesto do Among Us original (o Unity lê isso de getApplicationInfo().metaData).
    private val metaJogo: Bundle? by lazy {
        try { packageManager.getApplicationInfo(DashKore.AMONG_US, PackageManager.GET_META_DATA).metaData } catch (e: Exception) { null }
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
        metaJogo?.let { ai.metaData = it }
        return ai
    }

    override fun getAssets(): AssetManager = gameAssets ?: super.getAssets()

    // O Unity procura textos (ex.: game_view_content_description) nos recursos do próprio Among Us.
    private var recursos: Resources? = null
    override fun getResources(): Resources {
        val base = super.getResources()
        val a = gameAssets ?: return base
        return recursos ?: JogoResources(a, base.displayMetrics, base.configuration, DashKore.AMONG_US).also { recursos = it }
    }

    private fun passo(m: String) {
        try { File(filesDir, "dashkore.log").appendText(m + "\n") } catch (e: Exception) { }
    }

    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        File(filesDir, "dashkore.log").delete()
        val antigo = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            passo("CRASH na thread " + t.name + ": " + e.stackTraceToString().take(1800))
            antigo?.uncaughtException(t, e)
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        try { iniciar() } catch (e: Throwable) { passo("ERRO: $e"); erro(e) }
    }

    private fun iniciar() {
        passo("1 liberando acesso às APIs internas")
        HiddenApiBypass.addHiddenApiExemptions("L")
        passo("2 procurando o Among Us")
        val j = DashKore.detectar(this) ?: throw IllegalStateException("Among Us não instalado")
        jogo = j
        try { passo("   Application do jogo: " + packageManager.getApplicationInfo(DashKore.AMONG_US, 0).className) } catch (e: Exception) { }
        passo("   metadados do jogo: " + (metaJogo?.keySet()?.joinToString().orEmpty()))
        passo("3 montando os assets do jogo")
        gameAssets = criarAssets(j)
        val pasta = DashKore.pastaDoJogo(this)
        val dirLib = File(pasta, "lib")
        val libs = dirLib.listFiles { f -> f.name.endsWith(".so") }?.toList() ?: emptyList()
        if (libs.isEmpty()) throw IllegalStateException("Sem bibliotecas extraídas. Toque em Iniciar no perfil antes.")
        libs.forEach { it.setReadOnly() }
        passo("4 carregando as classes Java do jogo")
        adicionarDex(j.apk)
        passo("5 registrando as bibliotecas nativas")
        adicionarCaminhoNativo(dirLib.absolutePath)
        passo("6 carregando " + libs.size + " bibliotecas")
        carregarLibs(libs)
        passo("7 criando o UnityPlayer")
        val cls = Class.forName("com.unity3d.player.UnityPlayer", true, classLoader)
        val c1 = cls.constructors.firstOrNull { it.parameterTypes.size == 1 && Context::class.java.isAssignableFrom(it.parameterTypes[0]) }
        val p: Any = if (c1 != null) {
            c1.newInstance(this)
        } else {
            val c2 = cls.constructors.first { it.parameterTypes.size == 2 }
            val iface = c2.parameterTypes[1]
            val ev = Proxy.newProxyInstance(iface.classLoader, arrayOf(iface)) { _, m, _ ->
                if (m.name == "onUnityPlayerQuitted") runOnUiThread { finish() }
                null
            }
            c2.newInstance(this, ev)
        }
        player = p
        corrigirAtividadeAtual(cls)
        passo("8 mostrando o jogo")
        setContentView(p as View)
        p.requestFocus()
        passo("9 jogo iniciado")
    }

    // O C# do jogo lê UnityPlayer.currentActivity pelo JNI; se estiver null, o Unity aborta com "java_object == null".
    private fun corrigirAtividadeAtual(cls: Class<*>) {
        try {
            for (f in cls.declaredFields) {
                if (!java.lang.reflect.Modifier.isStatic(f.modifiers) || f.type.isPrimitive) continue
                if (!Context::class.java.isAssignableFrom(f.type)) continue
                f.isAccessible = true
                val v = f.get(null)
                passo("   estático " + f.name + ": " + f.type.simpleName + " = " + (if (v == null) "null" else "ok"))
                if (v == null && f.type == Activity::class.java) { f.set(null, this); passo("   -> " + f.name + " preenchido") }
            }
        } catch (e: Throwable) { passo("   corrigirAtividadeAtual: $e") }
    }

    private fun criarAssets(j: DashKore.Jogo): AssetManager {
        val am = AssetManager::class.java.getDeclaredConstructor().newInstance()
        val add = AssetManager::class.java.getDeclaredMethod("addAssetPath", String::class.java)
        add.isAccessible = true
        for (p in listOf(j.apk) + j.splits) add.invoke(am, p)
        return am
    }

    private fun adicionarDex(apk: String) {
        val loader = classLoader as BaseDexClassLoader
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

    private fun adicionarCaminhoNativo(dir: String) {
        val loader = classLoader as BaseDexClassLoader
        val f = BaseDexClassLoader::class.java.getDeclaredField("pathList")
        f.isAccessible = true
        val pathList = f.get(loader)!!
        val m = pathList.javaClass.getDeclaredMethod("addNativePath", java.util.Collection::class.java)
        m.isAccessible = true
        m.invoke(pathList, listOf(dir))
    }

    // Carrega em ordem de dependência: repete até não haver mais progresso. libmain por último.
    private fun carregarLibs(libs: List<File>) {
        val pend = libs.sortedBy { if (it.name == "libmain.so") 1 else 0 }.toMutableList()
        var progresso = true
        while (pend.isNotEmpty() && progresso) {
            progresso = false
            val it = pend.iterator()
            while (it.hasNext()) {
                val f = it.next()
                try {
                    System.load(f.absolutePath)
                    passo("   ok " + f.name)
                    it.remove(); progresso = true
                } catch (e: UnsatisfiedLinkError) {
                    falhas.append(f.name).append(": ").append(e.message).append("\n")
                }
            }
        }
        for (f in pend) passo("   FALHOU " + f.name)
    }

    private fun chamar(nome: String, vararg args: Any?) {
        val p = player ?: return
        try {
            val m = p.javaClass.methods.firstOrNull { it.name == nome && it.parameterTypes.size == args.size } ?: return
            m.invoke(p, *args)
        } catch (e: Throwable) { passo("$nome: $e") }
    }

    override fun onStart() { super.onStart(); passo("onStart"); chamar("start"); chamar("onStart") }
    override fun onStop() { passo("onStop"); chamar("stop"); chamar("onStop"); super.onStop() }
    override fun onResume() { super.onResume(); passo("onResume"); chamar("resume") }
    override fun onPause() { passo("onPause"); chamar("pause"); super.onPause() }
    override fun onWindowFocusChanged(hasFocus: Boolean) { super.onWindowFocusChanged(hasFocus); chamar("windowFocusChanged", hasFocus) }
    override fun onConfigurationChanged(newConfig: Configuration) { super.onConfigurationChanged(newConfig); chamar("configurationChanged", newConfig) }
    override fun onDestroy() {
        passo("onDestroy")
        chamar("destroy")
        super.onDestroy()
        android.os.Process.killProcess(android.os.Process.myPid())
    }

    private fun erro(e: Throwable) {
        val txt = "Falha ao abrir o jogo no Sundash:\n" + e.stackTraceToString().take(2500) +
            "\nBibliotecas que falharam:\n" + falhas.toString().take(1500)
        val tv = TextView(this).apply { text = txt; setTextColor(Color.WHITE); textSize = 12f; setPadding(24, 24, 24, 24) }
        val bt = Button(this).apply {
            text = "Copiar erro"
            setOnClickListener {
                (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager)
                    .setPrimaryClip(ClipData.newPlainText("erro", txt))
            }
        }
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; addView(bt); addView(tv) }
        setContentView(ScrollView(this).apply { setBackgroundColor(Color.parseColor("#12122A")); addView(col) })
    }
}

/** Recursos do jogo: procura também no pacote do Among Us quando o Unity pede pelo nome do Sundash. */
@Suppress("DEPRECATION")
class JogoResources(a: AssetManager, m: DisplayMetrics, c: Configuration, private val pacote: String) : Resources(a, m, c) {
    override fun getIdentifier(name: String?, defType: String?, defPackage: String?): Int {
        val r = super.getIdentifier(name, defType, defPackage)
        return if (r != 0) r else super.getIdentifier(name, defType, pacote)
    }
}
