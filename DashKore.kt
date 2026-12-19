package com.dash.sundash

import android.content.Context
import java.io.File

/**
 * Ponte com o DashKore (motor que carrega os mods).
 * Procura a classe com.dash.dashkore.DashKore dentro de app/libs e chama:
 *   static boolean start(Context ctx, String[] dllPaths, String loginUrl)
 * Se o seu DashKore usa outro nome/assinatura, ajuste só as 3 constantes abaixo.
 */
object DashKore {
    private const val CLASSE = "com.dash.dashkore.DashKore"
    private const val METODO = "start"

    fun launch(ctx: Context, profile: Profile, dlls: List<File>, loginUrl: String): Boolean = try {
        val c = Class.forName(CLASSE)
        val m = c.getMethod(METODO, Context::class.java, Array<String>::class.java, String::class.java)
        val alvo = if (java.lang.reflect.Modifier.isStatic(m.modifiers)) null else c.getDeclaredConstructor().newInstance()
        (m.invoke(alvo, ctx, dlls.map { it.absolutePath }.toTypedArray(), loginUrl) as? Boolean) ?: true
    } catch (e: Throwable) { false }
}
