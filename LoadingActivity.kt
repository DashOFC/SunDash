package com.dash.sundash

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.io.File

// Tela de carregamento (paisagem). Ao terminar, abre o Among Us dentro do Sundash.
class LoadingActivity : ComponentActivity() {
    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        val st = Storage(this)
        val perfil = st.profiles().find { it.id == intent.getStringExtra("perfil") }
        val pid = perfil?.id ?: ""
        // DLLs do perfil + mods da loja ativos (cada perfil só carrega as suas).
        val dlls = ((perfil?.mods ?: emptySet()).map { st.dllPara(pid, it) } +
            st.ativos().filter { st.installed(it) }.map { st.dll(it) }).filter { it.exists() }.distinct()
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Orange, background = Navy, surface = Card)) {
                Carregando(perfil?.name ?: "", dlls)
            }
        }
    }
}

@Composable
fun Carregando(nome: String, dlls: List<File>) {
    val ctx = LocalContext.current
    var etapa by remember { mutableStateOf(0) }
    var resultado by remember { mutableStateOf("") }
    var detalhe by remember { mutableStateOf("") }
    var log by remember { mutableStateOf("") }

    var aberto by remember { mutableStateOf(false) }
    val dono = LocalLifecycleOwner.current
    DisposableEffect(dono) {
        val obs = LifecycleEventObserver { _, ev ->
            // Voltou para esta tela depois de abrir o jogo: mostra o diagnóstico automaticamente.
            if (ev == Lifecycle.Event.ON_RESUME && aberto) {
                Thread { val d = DashKore.diagnostico(ctx); (ctx as Activity).runOnUiThread { log = d } }.start()
            }
        }
        dono.lifecycle.addObserver(obs)
        onDispose { dono.lifecycle.removeObserver(obs) }
    }

    LaunchedEffect(Unit) {
        delay(1200); etapa = 1
        val r = withContext(Dispatchers.IO) { DashKore.launch(ctx, dlls) { detalhe = it } }
        resultado = r.second
        etapa = 2
        if (r.first) { aberto = true; ctx.startActivity(Intent(ctx, GameActivity::class.java)) }
    }

    Box(Modifier.fillMaxSize().background(Navy), contentAlignment = Alignment.Center) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.verticalScroll(rememberScrollState()).padding(24.dp)
        ) {
            Image(painterResource(R.drawable.logo), null, Modifier.size(80.dp))
            Spacer(Modifier.height(6.dp))
            Text("SUNDASH", color = Orange, fontWeight = FontWeight.Black, style = MaterialTheme.typography.headlineMedium)
            if (nome.isNotBlank()) Text(nome, color = Soft)
            Spacer(Modifier.height(14.dp))
            when (etapa) {
                0 -> {
                    CircularProgressIndicator(color = Orange)
                    Spacer(Modifier.height(10.dp))
                    Text("Carregando mods… (${dlls.size})")
                }
                1 -> {
                    CircularProgressIndicator(color = Orange)
                    Spacer(Modifier.height(10.dp))
                    Text("Iniciando Among Us…")
                    if (detalhe.isNotBlank()) Text(detalhe, color = Soft)
                }
                else -> {
                    Text(resultado, color = Soft)
                    if (log.isNotBlank()) {
                        Spacer(Modifier.height(6.dp))
                        Text(log, color = Soft, style = MaterialTheme.typography.bodySmall)
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Button(onClick = { aberto = true; ctx.startActivity(Intent(ctx, GameActivity::class.java)) }) { Text("Abrir o jogo") }
                        TextButton(onClick = { log = DashKore.diagnostico(ctx) }) { Text("Ver log do jogo") }
                        if (log.isNotBlank()) TextButton(onClick = {
                            (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager)
                                .setPrimaryClip(ClipData.newPlainText("log", log))
                        }) { Text("Copiar log") }
                        TextButton(onClick = { (ctx as Activity).finish() }) { Text("Voltar") }
                    }
                }
            }
        }
    }
}
