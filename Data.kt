package com.dash.sundash

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.RandomAccessFile
import java.net.URL

data class Profile(val id: String, val name: String, val mods: Set<String>)
data class StoreMod(val id: String, val name: String, val versao: String, val desc: String, val url: String) {
    // Sem fonte válida configurada, a loja diz que o mod não está disponível (nada é inventado).
    val disponivel: Boolean get() = url.startsWith("https://") && !url.contains("SEU_USUARIO")
}

// Catálogo da loja. Troque a URL pela DLL publicada nos seus releases do GitHub.
val CATALOG = listOf(
    StoreMod("creditos-dash", "Créditos do Dash", "1.0.0", "Logo ao lado do botão Usar e mensagem final de 5s.",
        "https://github.com/SEU_USUARIO/SEU_REPO/releases/latest/download/CreditosDash.dll")
)

/** Confere se o arquivo parece uma DLL do Windows/.NET (cabeçalho MZ + PE). */
fun validarDll(f: File): Boolean {
    try {
        if (f.length() < 1024) return false
        RandomAccessFile(f, "r").use { r ->
            val h = ByteArray(2); r.readFully(h)
            if (h[0] != 'M'.code.toByte() || h[1] != 'Z'.code.toByte()) return false
            r.seek(0x3C)
            val b = ByteArray(4); r.readFully(b)
            val pe = (b[0].toInt() and 0xFF) or ((b[1].toInt() and 0xFF) shl 8) or
                ((b[2].toInt() and 0xFF) shl 16) or ((b[3].toInt() and 0xFF) shl 24)
            if (pe <= 0 || pe > f.length() - 4) return false
            r.seek(pe.toLong())
            val s = ByteArray(4); r.readFully(s)
            return s[0] == 'P'.code.toByte() && s[1] == 'E'.code.toByte() && s[2] == 0.toByte() && s[3] == 0.toByte()
        }
    } catch (e: Exception) { return false }
    @Suppress("UNREACHABLE_CODE")
    return false
}

class Storage(ctx: Context) {
    private val sp = ctx.getSharedPreferences("sundash", Context.MODE_PRIVATE)
    private val raiz = ctx.filesDir
    private val modsDir = File(raiz, "mods").apply { mkdirs() }

    fun profiles(): List<Profile> {
        val a = JSONArray(sp.getString("profiles", "[]"))
        return (0 until a.length()).map {
            val o = a.getJSONObject(it); val m = o.getJSONArray("mods")
            Profile(o.getString("id"), o.getString("name"), (0 until m.length()).map { i -> m.getString(i) }.toSet())
        }
    }
    fun saveProfiles(l: List<Profile>) {
        val arr = JSONArray(l.map { JSONObject().put("id", it.id).put("name", it.name).put("mods", JSONArray(it.mods.toList())) })
        sp.edit().putString("profiles", arr.toString()).apply()
    }

    // ---- DLLs próprias de cada perfil (uma pasta por perfil) ----
    fun perfilDir(id: String) = File(raiz, "perfis/$id")
    fun apagarPerfil(id: String) { perfilDir(id).deleteRecursively() }

    /** Importa uma DLL escolhida pelo usuário para a pasta do perfil. Devolve o id do mod ou null se inválida. */
    fun importDll(ctx: Context, uri: Uri, perfilId: String): String? {
        var destino: File? = null
        try {
            val nome = ctx.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                ?.use { if (it.moveToFirst()) it.getString(0) else null } ?: return null
            if (!nome.endsWith(".dll", true)) return null
            val seguro = nome.dropLast(4).replace(Regex("[^A-Za-z0-9._-]"), "_")
            if (seguro.isBlank()) return null
            val pasta = perfilDir(perfilId); pasta.mkdirs()
            val arq = File(pasta, "$seguro.dll")
            destino = arq
            ctx.contentResolver.openInputStream(uri)?.use { i -> arq.outputStream().use { i.copyTo(it) } } ?: return null
            if (!validarDll(arq)) { arq.delete(); return null }
            return "custom-$seguro"
        } catch (e: Exception) { destino?.delete(); return null }
    }

    fun dll(id: String) = File(modsDir, "$id.dll")
    /** Arquivo da DLL de um mod de um perfil: própria do perfil ou da loja. */
    fun dllPara(perfilId: String, id: String): File {
        if (!id.startsWith("custom-")) return dll(id)
        val propria = File(perfilDir(perfilId), id.removePrefix("custom-") + ".dll")
        return if (propria.exists()) propria else dll(id)   // perfis antigos
    }

    // ---- Loja ----
    fun installed(id: String) = dll(id).exists()
    fun remove(id: String) { dll(id).delete(); setAtivo(id, false) }
    fun install(m: StoreMod): Boolean {
        if (!m.disponivel || !m.url.substringBefore("?").endsWith(".dll", true)) return false
        return try {
            URL(m.url).openStream().use { i -> dll(m.id).outputStream().use { i.copyTo(it) } }
            if (!validarDll(dll(m.id))) { dll(m.id).delete(); false } else true
        } catch (e: Exception) { dll(m.id).delete(); false }
    }
    fun ativos(): Set<String> {
        val a = JSONArray(sp.getString("ativos", "[]"))
        return (0 until a.length()).map { a.getString(it) }.toSet()
    }
    fun setAtivo(id: String, on: Boolean) {
        val novo = if (on) ativos() + id else ativos() - id
        sp.edit().putString("ativos", JSONArray(novo.toList()).toString()).apply()
    }

    // ---- Sessão local da conta: vale 1 hora, não dá para estender ----
    fun saveSession(url: String) = sp.edit().putString("login_url", url).putLong("login_time", System.currentTimeMillis()).apply()
    fun encerrarSessao() { sp.edit().remove("login_url").remove("login_time").apply() }
    fun loginUrl(): String? = sp.getString("login_url", null)
    fun secondsLeft(): Long {
        val left = sp.getLong("login_time", 0) + 3_600_000 - System.currentTimeMillis()
        if (loginUrl() == null || left <= 0 || left > 3_600_000) return 0
        return (left + 999) / 1000
    }
    fun loggedIn() = secondsLeft() > 0

    // ---- Arquivos temporários ----
    private fun tamanho(f: File): Long = if (f.isFile) f.length() else (f.listFiles()?.sumOf { tamanho(it) } ?: 0L)
    /** Apaga cópias/extrações temporárias do jogo e o cache. Não mexe em perfis nem em mods. Devolve os bytes liberados. */
    fun limparTemporarios(ctx: Context): Long {
        val alvos = listOf(File(raiz, "copia"), File(raiz, "jogo"), ctx.cacheDir)
        val total = alvos.sumOf { if (it.exists()) tamanho(it) else 0L }
        File(raiz, "copia").deleteRecursively()
        File(raiz, "jogo").deleteRecursively()
        ctx.cacheDir.listFiles()?.forEach { it.deleteRecursively() }
        return total
    }
}
