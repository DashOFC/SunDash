package com.dash.sundash

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.io.File

// Tela de carregamento (paisagem). Ao terminar, abre o Among Us dentro do SunDash.
class LoadingActivity : ComponentActivity() {
    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        val st = Storage(this)
        val perfil = st.profiles().find { it.id == intent.getStringExtra("perfil") }
        val pid = perfil?.id ?: ""
        // DLLs do perfil + créditos (sempre) + mods da loja ativos.
        val dlls = ((perfil?.mods ?: emptySet()).map { st.dllPara(pid, it) } + st.prepararMods(this))
            .filter { it.exists() }.distinct()
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Orange, background = Navy, surface = Card)) {
                Carregando(perfil?.name ?: "", dlls)
            }
        }
    }
}

/** Abre a Activity do jogo pelo nome (sem carregar a classe no processo principal). */
fun abrirJogo(ctx: Context) {
    ctx.startActivity(Intent().setClassName(ctx, "com.dash.sundash.CascaJogo"))
}

/** Copia o log para a área de transferência (para colar no chat). */
fun copiarLog(ctx: Context, texto: String) {
    (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("log", texto))
    Toast.makeText(ctx, "Log copiado: é só colar no chat", Toast.LENGTH_SHORT).show()
}

private val AzulBarra = Color(0xFF2EC4FF)
private val PainelFundo = Color(0xFF0F1830)

@Composable
fun BarraVaivem(ativa: Boolean) {
    val t = rememberInfiniteTransition(label = "barra")
    val pos by t.animateFloat(
        initialValue = 0f, targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1300, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "pos"
    )
    Box(Modifier.fillMaxWidth().height(16.dp).clip(RoundedCornerShape(8.dp)).background(Color(0xFF1A2742))) {
        if (ativa) {
            Box(
                Modifier.fillMaxWidth(0.28f).fillMaxHeight().align(BiasAlignment(2f * pos - 1f, 0f))
                    .clip(RoundedCornerShape(8.dp)).background(AzulBarra)
            )
        } else {
            Box(Modifier.fillMaxSize().background(AzulBarra))
        }
    }
}

/** estado: 0 = pendente, 1 = em andamento, 2 = feito, 3 = aviso */
@Composable
fun Passo(texto: String, estado: Int, nota: String = "") {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 5.dp)) {
        Box(Modifier.size(24.dp), contentAlignment = Alignment.Center) {
            when (estado) {
                1 -> Text("▶", color = AzulBarra, fontSize = 17.sp)
                2 -> Text("✓", color = AzulBarra, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                3 -> Text("!", color = Orange, fontSize = 18.sp, fontWeight = FontWeight.Bold)
                else -> Box(Modifier.size(16.dp).border(2.dp, Soft, CircleShape))
            }
        }
        Spacer(Modifier.width(14.dp))
        Column {
            Text(
                texto,
                color = when (estado) { 1 -> Color.White; 0 -> Soft; else -> Color(0xFFD5D9F5) },
                fontWeight = if (estado == 1) FontWeight.Bold else FontWeight.Normal,
                fontSize = 20.sp
            )
            if (nota.isNotBlank()) Text(nota, color = Orange, fontSize = 12.sp)
        }
    }
}

@Composable
fun Carregando(nome: String, dlls: List<File>) {
    val ctx = LocalContext.current
    var etapa by remember { mutableStateOf(0) }          // 0..3 em andamento, 4 = concluído
    var resultado by remember { mutableStateOf("") }
    var detalhe by remember { mutableStateOf("") }
    var atividade by remember { mutableStateOf("") }
    var avisoMods by remember { mutableStateOf("") }
    var log by remember { mutableStateOf("") }
    var segundos by remember { mutableStateOf(0L) }
    var aberto by remember { mutableStateOf(false) }
    val terminou = etapa >= 4

    // Quando você volta para esta tela depois de abrir o jogo, mostra o diagnóstico.
    val dono = LocalLifecycleOwner.current
    DisposableEffect(dono) {
        val obs = LifecycleEventObserver { _, ev ->
            if (ev == Lifecycle.Event.ON_RESUME && aberto) {
                Thread { val d = DashKore.diagnostico(ctx); (ctx as Activity).runOnUiThread { log = d; copiarLog(ctx, d) } }.start()
            }
        }
        dono.lifecycle.addObserver(obs)
        onDispose { dono.lifecycle.removeObserver(obs) }
    }

    // Cronômetro normal (tempo decorrido), para quando termina.
    LaunchedEffect(terminou) {
        if (!terminou) {
            val t0 = System.currentTimeMillis()
            while (true) { segundos = (System.currentTimeMillis() - t0) / 1000; delay(250) }
        }
    }
    // "Última atividade": última linha do log do BepInEx ou do jogo.
    LaunchedEffect(Unit) {
        while (true) { atividade = withContext(Dispatchers.IO) { DashKore.ultimaAtividade(ctx) }; delay(700) }
    }
    // Sequência real: motor -> mods -> carregador -> abrir o jogo.
    LaunchedEffect(Unit) {
        etapa = 0
        delay(700)
        val r = withContext(Dispatchers.IO) {
            Componentes.garantirLibunity(ctx)
            DashKore.launch(ctx, dlls) { detalhe = it }
        }
        resultado = r.second
        etapa = 1
        delay(900)
        etapa = 2
        val completo = withContext(Dispatchers.IO) { Componentes.LISTA.all { Componentes.problemas(ctx, it).isEmpty() } }
        // O launcher só diz que carregou os mods se o carregador estiver completo.
        if (!completo) avisoMods = "carregador incompleto: abrindo sem mods"
        delay(1100)
        etapa = 3
        delay(800)
        if (r.first) { aberto = true; abrirJogo(ctx) }
        etapa = 4
    }

    val nomes = listOf("Iniciando o motor", "Preparando os mods", "Carregando os mods", "Abrindo o Among Us")
    val idLogo = remember { ctx.resources.getIdentifier("tela_logo", "drawable", ctx.packageName).let { if (it != 0) it else R.drawable.logo } }
    val ultima = if (atividade.isNotBlank()) atividade else detalhe

    Row(
        Modifier.fillMaxSize()
            .background(Brush.verticalGradient(listOf(Color(0xFF070E18), Color(0xFF0D1730))))
            .padding(horizontal = 28.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(0.42f), horizontalAlignment = Alignment.CenterHorizontally) {
            Image(painterResource(idLogo), null, Modifier.size(150.dp))
            Text("SunDash", color = Color.White, fontSize = 42.sp, fontWeight = FontWeight.Black)
            Text("Feito por Dash", color = Color(0xFFE6E9FA), fontSize = 18.sp, fontWeight = FontWeight.SemiBold)
        }
        Spacer(Modifier.width(24.dp))
        Column(
            Modifier.weight(0.58f).clip(RoundedCornerShape(26.dp)).background(PainelFundo)
                .border(1.dp, Color(0xFF22305A), RoundedCornerShape(26.dp))
                .padding(18.dp).verticalScroll(rememberScrollState())
        ) {
            BarraVaivem(ativa = !terminou)
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Tempo: ${segundos / 60}:${"%02d".format(segundos % 60)}", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 20.sp, modifier = Modifier.weight(1f))
                if (nome.isNotBlank()) Text("Perfil: $nome", color = Soft, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Spacer(Modifier.height(10.dp))
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Color(0xFF0B1328))
                    .padding(horizontal = 14.dp, vertical = 8.dp)
            ) {
                nomes.forEachIndexed { i, t ->
                    val est = when {
                        terminou || i < etapa -> if (i == 2 && avisoMods.isNotBlank()) 3 else 2
                        i == etapa -> 1
                        else -> 0
                    }
                    Passo(t, est, if (i == 2 && est == 3) avisoMods else "")
                }
            }
            if (terminou) {
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Button(onClick = { aberto = true; abrirJogo(ctx) }) { Text("Abrir o jogo") }
                    TextButton(onClick = { log = DashKore.diagnostico(ctx) }) { Text("Ver log") }
                    if (log.isNotBlank()) TextButton(onClick = { copiarLog(ctx, log) }) { Text("Copiar") }
                    TextButton(onClick = { (ctx as Activity).finish() }) { Text("Voltar") }
                }
                if (log.isNotBlank()) {
                    Spacer(Modifier.height(6.dp))
                    Box(
                        Modifier.fillMaxWidth().heightIn(max = 150.dp).clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFF0B1328)).padding(10.dp).verticalScroll(rememberScrollState())
                    ) { Text(log, color = Soft, fontSize = 11.sp) }
                } else {
                    Text(resultado, color = Soft, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(26.dp).border(2.dp, Soft, CircleShape), contentAlignment = Alignment.Center) {
                    Text("i", color = Soft, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.width(12.dp))
                Text(
                    "Última atividade: " + ultima, color = Soft, fontSize = 13.sp,
                    maxLines = 1, overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}
