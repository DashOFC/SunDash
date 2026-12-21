package com.dash.sundash

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.RandomAccessFile

data class Profile(val id: String, val name: String, val mods: Set<String>)
data class StoreMod(
    val id: String,
    val name: String,
    val versao: String,
    val autor: String,            // vazio = não mostrar
    val credito: String,          // ex.: "Ideia: Nix" (vazio = não mostrar)
    val resumo: String,           // linha curta da lista da loja
    val explicacao: List<String>, // texto da página do mod (parágrafos)
    val arquivo: String,          // nome da DLL dentro do app (assets/mods)
    val obrigatorio: Boolean = false,
    val imagem: String = ""       // nome do drawable mostrado na página do mod (vazio = sem imagem)
)

// Todos os mods que vêm dentro do app. Os obrigatórios (créditos) sempre entram no jogo e NÃO aparecem na loja.
val CATALOGO_COMPLETO = listOf(
    StoreMod("creditos-dash", "Créditos do Dash", "1.0.0", "Dash", "", "", emptyList(), "CreditosDash.dll", obrigatorio = true),
    StoreMod(
        "darkmode", "Dark Mode", "1.1.5", "Techiee", "", "Deixa o chat com o tema escuro.",
        listOf(
            "Esse mod deixa o chat com o tema escuro, melhor que o branco do Among Us.",
            "O mod só deixa uma marca na parte de baixo da tela, mas não incomoda."
        ),
        "DarkMode-v1_1_5.dll", imagem = "mod_darkmode"
    ),
    StoreMod(
        "dashhosttools", "DashHostTools", "1.1.0", "Dash", "", "Ferramentas para o host da sala.",
        listOf(
            "Como usar?",
            "Para banir: digite /ban no chat e coloque o nick do jogador. Se digitar só /ban, aparece como usar.",
            "Para pular a votação: no PC, clique F6 ou digite /f6. No mobile, digite /f6 no chat.",
            "Obs.: o mod só funciona quando você é o host da sala. Se entrar numa sala pública, o mod cancela.",
            "Se digitar /ban sem ser host, aparece a mensagem dizendo que é só para o host."
        ),
        "DashHostTools.dll"
    ),
    StoreMod(
        "dashghostmod", "DashGhostMod", "1.0.0", "Dash", "Ideia: Nix", "Zoom e /role para quem está morto.",
        listOf(
            "Esse mod só funciona quando você está morto.",
            "Ao morrer, você tem acesso ao zoom: é só usar o formato de pinça na tela.",
            "Ao usar o comando /role, você vê as funções.",
            "Obs.: esse mod só funciona na sala do Dash, justamente para não ser identificado como hack caso você esteja numa sala pública.",
            "Quer que funcione na sua sala? Mande no canal #among-us para o Dash adicionar."
        ),
        "DashGhostMod.dll"
    ),
    StoreMod("bielmenu", "BielMenu", "1.0.11", "", "", "Menu de mods para celular.", listOf("Descrição em breve."), "BielMenu_Mobile.dll"),
    StoreMod("emojimod", "Emoji Mod", "1.0.0", "Dash", "", "Roda de emojis para celular.", listOf("Descrição em breve."), "EmojiModMobile.dll", imagem = "mod_emojimod")
)

// A loja só mostra os que não são obrigatórios.
val CATALOG = CATALOGO_COMPLETO.filter { !it.obrigatorio }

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

    // ---- Loja (os mods vêm dentro do app, em assets/mods) ----
    fun installed(id: String) = dll(id).exists()
    fun assetExiste(ctx: Context, arquivo: String): Boolean =
        try { ctx.assets.open("mods/$arquivo").close(); true } catch (e: Exception) { false }

    /** Copia a DLL embutida no app para a pasta de mods, validando antes. */
    fun instalarDoAsset(ctx: Context, m: StoreMod): Boolean {
        val tmp = File(modsDir, m.id + ".tmp")
        try {
            ctx.assets.open("mods/" + m.arquivo).use { i -> tmp.outputStream().use { i.copyTo(it) } }
            if (!validarDll(tmp)) { tmp.delete(); return false }
            val alvo = dll(m.id)
            if (alvo.exists()) alvo.delete()
            return tmp.renameTo(alvo)
        } catch (e: Exception) { tmp.delete(); return false }
    }

    /** DLLs que entram no jogo além das do perfil: os obrigatórios (créditos) e os mods da loja ativos. */
    fun prepararMods(ctx: Context): List<File> {
        val ids = CATALOGO_COMPLETO.filter { it.obrigatorio || it.id in ativos() }
        return ids.filter { assetExiste(ctx, it.arquivo) && instalarDoAsset(ctx, it) }.map { dll(it.id) }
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
