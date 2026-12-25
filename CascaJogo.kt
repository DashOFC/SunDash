package com.dash.sundash

import android.content.Context
import android.os.Bundle
import com.innersloth.spacemafia.EosUnityPlayerActivity

/**
 * A Activity do próprio Among Us (EosUnityPlayerActivity) rodando dentro do SunDash, no processo ":game".
 * A classe do jogo é compilada só como "stub"; em execução vale a classe real, carregada pelo AppJogo.
 */
class CascaJogo : EosUnityPlayerActivity() {
    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(ContextoMisto(newBase))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        PreparoJogo.passo(this, "6 abrindo a Activity do jogo")
        try {
            super.onCreate(savedInstanceState)
            PreparoJogo.passo(this, "7 Activity do jogo criada")
        } catch (e: Throwable) {
            PreparoJogo.passo(this, "ERRO na Activity do jogo: " + e.stackTraceToString().take(1800))
            throw e
        }
    }

    override fun onStart() { super.onStart(); PreparoJogo.passo(this, "onStart") }
    override fun onResume() { super.onResume(); PreparoJogo.passo(this, "onResume") }
    override fun onPause() { PreparoJogo.passo(this, "onPause"); super.onPause() }

    override fun onDestroy() {
        PreparoJogo.passo(this, "onDestroy")
        super.onDestroy()
        android.os.Process.killProcess(android.os.Process.myPid())   // o próximo Jogar começa limpo
    }
}
