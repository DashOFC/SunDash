package com.dash.sundash

import android.content.Context
import android.content.pm.PackageManager
import java.io.File

/** DashKore: motor do Sundash (etapa 1: detectar o Among Us instalado). */
object DashKore {
    const val AMONG_US = "com.innersloth.spacemafia"

    data class Jogo(val versao: String, val apk: String, val splits: List<String>)

    fun detectar(ctx: Context): Jogo? {
        try {
            val info = ctx.packageManager.getPackageInfo(AMONG_US, 0)
            val app = info.applicationInfo ?: return null
            return Jogo(info.versionName ?: "?", app.sourceDir, app.splitSourceDirs?.toList() ?: emptyList())
        } catch (e: PackageManager.NameNotFoundException) {
            return null
        }
    }

    /** Devolve (sucesso, mensagem). Etapa 1: só detecta o jogo; a injeção do BepInEx vem na próxima. */
    fun launch(ctx: Context, dlls: List<File>): Pair<Boolean, String> {
        val jogo = detectar(ctx)
            ?: return false to "Among Us não encontrado. Instale o jogo e tente de novo."
        return false to "Among Us ${jogo.versao} detectado (${jogo.splits.size + 1} arquivo(s) APK) e ${dlls.size} DLL(s) no perfil. " +
            "O carregamento dos mods ainda está em desenvolvimento."
    }
}
