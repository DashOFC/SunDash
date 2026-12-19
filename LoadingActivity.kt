package com.dash.sundash

import android.app.Activity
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

// Tela de carregamento (paisagem) mostrada ao clicar em Iniciar.
class LoadingActivity : ComponentActivity() {
    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        val st = Storage(this)
        val perfil = st.profiles().find { it.id == intent.getStringExtra("perfil") }
        val dlls = perfil?.mods?.map { st.dll(it) }?.filter { it.exists() } ?: emptyList()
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
    val escopo = rememberCoroutineScope()
    var etapa by remember { mutableStateOf(0) }
    var resultado by remember { mutableStateOf("") }
    var detalhe by remember { mutableStateOf("") }
    var status by remember { mutableStateOf("") }
    var ocupado by remember { mutableStateOf(false) }
    var log by remember { mutableStateOf("") }
    var copia by remember { mutableStateOf(DashKore.copiaInstalada(ctx)) }

    LaunchedEffect(Unit) {
        delay(1200); etapa = 1
        resultado = withContext(Dispatchers.IO) { DashKore.launch(ctx, dlls) { detalhe = it } }.second
        etapa = 2
    }
    LaunchedEffect(Unit) { while (true) { copia = DashKore.copiaInstalada(ctx); delay(2000) } }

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
                    Spacer(Modifier.height(10.dp))
                    if (status.isNotBlank()) {
                        Text(status, color = Orange)
                        Spacer(Modifier.height(6.dp))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Button(onClick = {
                            ctx.startActivity(android.content.Intent(ctx, GameActivity::class.java))
                        }) { Text("Abrir Among Us no Sundash") }
                        TextButton(onClick = { log = DashKore.ultimoLog(ctx) }) { Text("Ver log do jogo") }
                    }
                    if (log.isNotBlank()) {
                        Spacer(Modifier.height(6.dp))
                        Text(log, color = Soft, style = MaterialTheme.typography.bodySmall)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        if (copia) Button(onClick = { DashKore.abrirCopia(ctx) }) { Text("Abrir Among Us do Sundash") }
                        Button(enabled = !ocupado, onClick = {
                            ocupado = true
                            status = "Preparando a cópia…"
                            escopo.launch {
                                val erro = withContext(Dispatchers.IO) { DashKore.criarCopia(ctx) { status = it } }
                                status = erro ?: "Confirme a instalação na tela do Android."
                                ocupado = false
                            }
                        }) { Text(if (copia) "Atualizar cópia" else "Instalar cópia modificada") }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        TextButton(onClick = {
                            val i = ctx.packageManager.getLaunchIntentForPackage(DashKore.AMONG_US)
                            if (i != null) ctx.startActivity(i)
                        }) { Text("Abrir original (sem mods)") }
                        TextButton(onClick = { (ctx as Activity).finish() }) { Text("Voltar") }
                    }
                }
            }
        }
    }
}
