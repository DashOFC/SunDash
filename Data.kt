package com.dash.sundash

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.URL

data class Profile(val id: String, val name: String, val mods: Set<String>)
data class StoreMod(val id: String, val name: String, val desc: String, val url: String)

// Catálogo da loja. Troque as URLs pelas DLLs publicadas nos seus releases do GitHub.
val CATALOG = listOf(
    StoreMod("creditos-dash", "Créditos do Dash", "Logo ao lado do botão Usar e mensagem final de 5s.",
        "https://github.com/SEU_USUARIO/SEU_REPO/releases/latest/download/CreditosDash.dll")
)

class Storage(ctx: Context) {
    private val sp = ctx.getSharedPreferences("sundash", Context.MODE_PRIVATE)
    private val modsDir = File(ctx.filesDir, "mods").apply { mkdirs() }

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

    fun dll(id: String) = File(modsDir, "$id.dll")
    fun installed(id: String) = dll(id).exists()
    fun remove(id: String) { dll(id).delete() }
    // Só aceita DLL.
    fun install(m: StoreMod): Boolean = try {
        if (!m.url.substringBefore("?").endsWith(".dll", true)) false
        else { URL(m.url).openStream().use { i -> dll(m.id).outputStream().use { i.copyTo(it) } }; true }
    } catch (e: Exception) { dll(m.id).delete(); false }

    // Sessão da conta Innersloth: vale 1 hora.
    fun saveSession(url: String) = sp.edit().putString("login_url", url).putLong("login_time", System.currentTimeMillis()).apply()
    fun loginUrl(): String? = sp.getString("login_url", null)
    fun minutesLeft(): Long {
        val left = sp.getLong("login_time", 0) + 3_600_000 - System.currentTimeMillis()
        return if (loginUrl() == null || left <= 0) 0 else left / 60_000 + 1
    }
    fun loggedIn() = minutesLeft() > 0
}
