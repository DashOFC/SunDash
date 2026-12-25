package com.dash.sundash

import android.content.Context
import android.net.Uri
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipFile

/** Onde cada arquivo precisa estar para o carregador usar. */
enum class Onde { MANAGED, DOTNET, LIB, RUNTIME }

data class Item(val onde: Onde, val nome: String)
data class Componente(val id: String, val nome: String, val itens: List<Item>)

/**
 * Peças do carregador de mods:
 *  MANAGED = DLLs em assets/runtime/managed · DOTNET = DLLs base do .NET em assets/runtime/dotnet
 *  LIB = bibliotecas nativas arm64-v8a do APK (nativeLibraryDir) · RUNTIME = filesDir/runtime/arm64-v8a
 */
object Componentes {
    const val UNITY_VERSAO = "2022.3.62f3"

    private fun m(vararg n: String) = n.map { Item(Onde.MANAGED, it) }

    val LISTA = listOf(
        Componente("bepinex", "BepInEx Fusion", m("BepInEx.Core.dll", "BepInEx.Unity.IL2CPP.dll")),
        Componente("interop", "Il2CppInterop", m("Il2CppInterop.Common.dll", "Il2CppInterop.Runtime.dll", "Il2CppInterop.Generator.dll", "Il2CppInterop.HarmonySupport.dll")),
        Componente("harmony", "HarmonyX", m("0Harmony.dll")),
        Componente("monomod", "MonoMod", m("MonoMod.Backports.dll", "MonoMod.ILHelpers.dll", "MonoMod.Core.dll", "MonoMod.RuntimeDetour.dll", "MonoMod.Utils.dll")),
        Componente("cecil", "Mono.Cecil", m("Mono.Cecil.dll")),
        Componente("cpp2il", "Cpp2IL / LibCpp2IL", m("Cpp2IL.Core.dll", "LibCpp2IL.dll")),
        Componente("asmresolver", "AsmResolver", m("AsmResolver.dll", "AsmResolver.DotNet.dll", "AsmResolver.PE.dll", "AsmResolver.PE.File.dll")),
        Componente("iced", "Iced / Disarm / Capstone", m("Iced.dll", "Disarm.dll", "Gee.External.Capstone.dll")),
        Componente("dotnet", ".NET para Android (arm64)", listOf(
            Item(Onde.LIB, "libcoreclr.so"), Item(Onde.LIB, "libclrjit.so"), Item(Onde.DOTNET, "System.Private.CoreLib.dll")
        )),
        Componente("libfusion", "libfusion.so (arm64-v8a)", listOf(Item(Onde.LIB, "libfusion.so"))),
        Componente("libunity", "libunity.so (Unity $UNITY_VERSAO)", listOf(Item(Onde.RUNTIME, "libunity.so")))
    )

    fun arquivoLibunity(ctx: Context) = File(ctx.filesDir, "runtime/arm64-v8a/libunity.so")

    private fun assetsEm(ctx: Context, pasta: String): Set<String> =
        try { ctx.assets.list(pasta)?.toSet() ?: emptySet() } catch (e: Exception) { emptySet() }

    private fun indice(dados: ByteArray, padrao: ByteArray): Int {
        if (padrao.isEmpty() || dados.size < padrao.size) return -1
        val primeiro = padrao[0]
        var i = 0
        val fim = dados.size - padrao.size
        while (i <= fim) {
            if (dados[i] == primeiro) {
                var k = 1
                while (k < padrao.size && dados[i + k] == padrao[k]) k++
                if (k == padrao.size) return i
            }
            i++
        }
        return -1
    }

    private fun arquivoContem(f: File, texto: String): Boolean {
        if (!f.exists()) return false
        val pad = texto.toByteArray()
        f.inputStream().buffered().use { i ->
            val buf = ByteArray(1 shl 20)
            var sobra = ByteArray(0)
            while (true) {
                val n = i.read(buf)
                if (n <= 0) break
                val bloco = sobra + buf.copyOf(n)
                if (indice(bloco, pad) >= 0) return true
                sobra = bloco.copyOfRange(maxOf(0, bloco.size - pad.size + 1), bloco.size)
            }
        }
        return false
    }

    private fun assetContem(ctx: Context, caminho: String, texto: String): Boolean = try {
        ctx.assets.open(caminho).use { indice(it.readBytes(), texto.toByteArray()) >= 0 }
    } catch (e: Exception) { false }

    /** Problemas do componente (vazio = completo). Para arquivos nativos confere existência e tamanho não-nulo. */
    fun problemas(ctx: Context, c: Componente): List<String> {
        val r = ArrayList<String>()
        val libDir = ctx.applicationInfo.nativeLibraryDir
        for (i in c.itens) {
            when (i.onde) {
                Onde.MANAGED -> if (i.nome !in assetsEm(ctx, "runtime/managed")) r += i.nome
                Onde.DOTNET -> if (i.nome !in assetsEm(ctx, "runtime/dotnet")) r += i.nome
                Onde.LIB -> { val f = File(libDir, i.nome); if (!f.exists() || f.length() == 0L) r += i.nome }
                Onde.RUNTIME -> { val f = File(ctx.filesDir, "runtime/arm64-v8a/" + i.nome); if (!f.exists() || f.length() == 0L) r += i.nome }
            }
        }
        if (r.isEmpty() && c.id == "bepinex" && !assetContem(ctx, "runtime/managed/BepInEx.Unity.IL2CPP.dll", "FusionCoreEntrypoint"))
            r += "versão Fusion (esta é a do BepInEx original)"
        if (r.isEmpty() && c.id == "libunity" && !arquivoContem(arquivoLibunity(ctx), UNITY_VERSAO))
            r += "Unity $UNITY_VERSAO"
        return r
    }

    fun tamanhoMb(f: File) = f.length() / 1_048_576

    // ---- libunity.so: extrair do Among Us instalado ou de um APK/XAPK escolhido ----

    private fun procurarLibunity(zip: File, saida: File, nivel: Int): Boolean {
        try {
            ZipFile(zip).use { z ->
                val aninhados = ArrayList<ZipEntry>()
                val en = z.entries()
                while (en.hasMoreElements()) {
                    val e = en.nextElement()
                    if (e.name.endsWith("arm64-v8a/libunity.so")) {
                        saida.parentFile?.mkdirs()
                        z.getInputStream(e).use { i -> saida.outputStream().use { i.copyTo(it) } }
                        return saida.length() > 0
                    }
                    if (nivel < 1 && e.name.endsWith(".apk", true)) aninhados += e
                }
                for (e in aninhados) {
                    val tmp = File.createTempFile("aninhado", ".apk")
                    try {
                        z.getInputStream(e).use { i -> tmp.outputStream().use { i.copyTo(it) } }
                        if (procurarLibunity(tmp, saida, nivel + 1)) return true
                    } finally { tmp.delete() }
                }
            }
        } catch (e: Exception) { }
        return false
    }

    private fun validar(ctx: Context): String {
        val f = arquivoLibunity(ctx)
        val mb = tamanhoMb(f)
        if (arquivoContem(f, UNITY_VERSAO)) return "libunity.so extraída ($mb MB, Unity $UNITY_VERSAO)."
        f.delete()
        return "Encontrei uma libunity.so, mas ela não é da Unity $UNITY_VERSAO. Descartada."
    }

    fun extrairDoJogoInstalado(ctx: Context): String {
        val jogo = DashKore.detectar(ctx) ?: return "Among Us não encontrado. Instale o jogo e tente de novo."
        for (apk in listOf(jogo.apk) + jogo.splits) {
            if (procurarLibunity(File(apk), arquivoLibunity(ctx), 0)) return validar(ctx)
        }
        return "Não achei libunity.so (arm64-v8a) nos arquivos do Among Us instalado."
    }

    /** Extrai a libunity.so do Among Us instalado se ainda não estiver pronta. Devolve "" se já estava ok. */
    fun garantirLibunity(ctx: Context): String {
        val f = arquivoLibunity(ctx)
        if (f.exists() && f.length() > 0 && arquivoContem(f, UNITY_VERSAO)) return ""
        return extrairDoJogoInstalado(ctx)
    }

    fun extrairDeArquivo(ctx: Context, uri: Uri): String {
        val tmp = File(ctx.cacheDir, "escolhido.apk")
        try {
            val aberto = ctx.contentResolver.openInputStream(uri) ?: return "Não consegui abrir o arquivo."
            aberto.use { i -> tmp.outputStream().use { i.copyTo(it) } }
            if (procurarLibunity(tmp, arquivoLibunity(ctx), 0)) return validar(ctx)
            return "Não achei libunity.so (arm64-v8a) nesse arquivo."
        } catch (e: Exception) {
            return "Erro ao ler o arquivo: " + e.message
        } finally { tmp.delete() }
    }
}
