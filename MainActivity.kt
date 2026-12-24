package com.dash.sundash

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.UUID

val Navy = Color(0xFF0E1330)
val Card = Color(0xFF1A2147)
val Orange = Color(0xFFFF9A2E)
val Cyan = Color(0xFF22D3EE)
val Soft = Color(0xFF8A90C0)

class MainActivity : ComponentActivity() {
    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = Orange, background = Navy, surface = Card)) { App() }
        }
    }
}

@Composable
fun App() {
    val ctx = LocalContext.current
    val st = remember { Storage(ctx) }
    var tab by remember { mutableStateOf(0) }
    var aberto by remember { mutableStateOf<String?>(null) }     // perfil aberto
    var modAberto by remember { mutableStateOf<String?>(null) }  // mod da loja aberto
    val tabs = listOf("Perfis", "Loja", "Configurações")
    BackHandler(aberto != null || modAberto != null) { if (modAberto != null) modAberto = null else aberto = null }
    Scaffold(
        containerColor = Navy,
        bottomBar = {
            if (aberto == null && modAberto == null) {
                NavigationBar(containerColor = Card) {
                    tabs.forEachIndexed { i, t ->
                        NavigationBarItem(
                            selected = tab == i, onClick = { tab = i }, icon = {}, label = { Text(t) },
                            colors = NavigationBarItemDefaults.colors(
                                selectedTextColor = Cyan, unselectedTextColor = Soft, indicatorColor = Color(0xFF263070)
                            )
                        )
                    }
                }
            }
        }
    ) { pad ->
        Box(Modifier.padding(pad).padding(16.dp).fillMaxSize()) {
            val pid = aberto
            val mid = modAberto
            if (pid != null) PerfilTela(st, pid) { aberto = null }
            else if (mid != null) ModTela(st, mid) { modAberto = null }
            else Crossfade(targetState = tab, label = "abas") { t ->
                when (t) {
                    0 -> Perfis(st) { aberto = it }
                    1 -> Loja(st) { modAberto = it }
                    else -> Configuracoes(st)
                }
            }
        }
    }
}

// ---------- componentes comuns ----------

@Composable
fun Title(t: String) = Text(t, color = Cyan, fontWeight = FontWeight.Black, style = MaterialTheme.typography.titleLarge)

@Composable
fun Cabecalho(titulo: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Image(painterResource(R.drawable.logo), null, Modifier.size(40.dp))
        Spacer(Modifier.width(10.dp))
        Column {
            Title(titulo)
            Text("SunDash · Feito por Dash", color = Soft, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
fun Cartao(modifier: Modifier = Modifier, conteudo: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.fillMaxWidth().padding(vertical = 6.dp).clip(RoundedCornerShape(18.dp)).then(modifier)
            .background(Card).padding(16.dp).animateContentSize(),
        content = conteudo
    )
}

/** Modal com aparência nativa (cantos arredondados, tema do app). */
@Composable
fun Modal(titulo: String, texto: String, ok: String, cancelar: String, onOk: () -> Unit, onCancelar: () -> Unit) {
    AlertDialog(
        onDismissRequest = onCancelar,
        shape = RoundedCornerShape(24.dp),
        containerColor = Card,
        title = { Text(titulo, color = Cyan, fontWeight = FontWeight.Bold) },
        text = { Text(texto, modifier = Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState())) },
        confirmButton = { Button(onClick = onOk, shape = RoundedCornerShape(14.dp)) { Text(ok) } },
        dismissButton = { TextButton(onClick = onCancelar) { Text(cancelar) } }
    )
}

@Composable
fun TempoRestante(st: Storage) {
    var seg by remember { mutableStateOf(st.secondsLeft()) }
    LaunchedEffect(Unit) { while (true) { seg = st.secondsLeft(); delay(1000) } }
    val txt = if (seg > 0) "Sessão ativa · expira em %02d:%02d".format(seg / 60, seg % 60) else "Sessão expirada ou não iniciada"
    Text(txt, color = if (seg > 0) Cyan else Soft, fontWeight = FontWeight.Medium)
}

fun nomeDoMod(id: String) = CATALOG.find { it.id == id }?.name ?: (id.removePrefix("custom-") + ".dll")

// ---------- Perfis ----------

@Composable
fun Perfis(st: Storage, onAbrir: (String) -> Unit) {
    var lista by remember { mutableStateOf(st.profiles()) }
    var novo by remember { mutableStateOf(false) }
    Column {
        Cabecalho("PERFIS")
        Spacer(Modifier.height(6.dp))
        TempoRestante(st)
        Spacer(Modifier.height(10.dp))
        Button(onClick = { novo = true }, shape = RoundedCornerShape(14.dp)) { Text("Novo perfil") }
        if (lista.isEmpty()) Text("Nenhum perfil ainda. Crie um para começar.", color = Soft, modifier = Modifier.padding(top = 16.dp))
        LazyColumn(Modifier.padding(top = 10.dp)) {
            items(lista) { p ->
                Cartao(Modifier.clickable { onAbrir(p.id) }) {
                    Text(p.name, fontWeight = FontWeight.Bold)
                    Text("${p.mods.size} DLL(s)", color = Soft)
                }
            }
        }
    }
    if (novo) {
        var nome by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { novo = false },
            shape = RoundedCornerShape(24.dp),
            containerColor = Card,
            title = { Text("Novo perfil", color = Cyan, fontWeight = FontWeight.Bold) },
            text = { OutlinedTextField(nome, { nome = it }, label = { Text("Nome do perfil") }, singleLine = true) },
            confirmButton = {
                Button(shape = RoundedCornerShape(14.dp), onClick = {
                    if (nome.isNotBlank()) {
                        val p = Profile(UUID.randomUUID().toString(), nome.trim(), emptySet())
                        lista = lista + p; st.saveProfiles(lista)
                    }
                    novo = false
                }) { Text("Criar") }
            },
            dismissButton = { TextButton(onClick = { novo = false }) { Text("Cancelar") } }
        )
    }
}

@Composable
fun PerfilTela(st: Storage, id: String, onVoltar: () -> Unit) {
    val ctx = LocalContext.current
    var perfil by remember { mutableStateOf(st.profiles().find { it.id == id }) }
    var semConta by remember { mutableStateOf(false) }
    var excluir by remember { mutableStateOf(false) }

    fun salvar(novo: Profile) {
        st.saveProfiles(st.profiles().map { if (it.id == novo.id) novo else it })
        perfil = novo
    }
    fun iniciar() { ctx.startActivity(Intent(ctx, LoadingActivity::class.java).putExtra("perfil", id)) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val p = perfil
        if (uri != null && p != null) {
            val modId = st.importDll(ctx, uri, p.id)
            if (modId == null) Toast.makeText(ctx, "Arquivo inválido: escolha uma DLL válida", Toast.LENGTH_LONG).show()
            else salvar(p.copy(mods = p.mods + modId))
        }
    }

    val p = perfil
    if (p == null) { onVoltar(); return }
    Column {
        TextButton(onClick = onVoltar) { Text("‹ Voltar", color = Cyan) }
        Title(p.name)
        Text("${p.mods.size} DLL(s) neste perfil", color = Soft)
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(onClick = { if (st.loggedIn()) iniciar() else semConta = true }, shape = RoundedCornerShape(14.dp)) { Text("Jogar") }
            OutlinedButton(onClick = { picker.launch(arrayOf("*/*")) }, shape = RoundedCornerShape(14.dp)) { Text("Adicionar DLL", color = Cyan) }
        }
        LazyColumn(Modifier.padding(top = 10.dp).weight(1f)) {
            items(p.mods.toList()) { m ->
                Cartao {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(nomeDoMod(m), modifier = Modifier.weight(1f))
                        TextButton(onClick = {
                            if (m.startsWith("custom-")) st.dllPara(p.id, m).delete()
                            salvar(p.copy(mods = p.mods - m))
                        }) { Text("Remover", color = Orange) }
                    }
                }
            }
        }
        TextButton(onClick = { excluir = true }) { Text("Excluir perfil", color = Orange) }
    }
    if (semConta) Modal(
        "Sem conta vinculada",
        "Você não está com uma conta vinculada ao SunDash. Deseja continuar e abrir o Among Us sem a sessão do launcher?",
        "Continuar", "Voltar",
        onOk = { semConta = false; iniciar() }, onCancelar = { semConta = false }
    )
    if (excluir) Modal(
        "Excluir perfil?", "O perfil \"${p.name}\" e as DLLs dele serão apagados. Outros perfis não são afetados.",
        "Excluir", "Cancelar",
        onOk = {
            st.apagarPerfil(p.id)
            st.saveProfiles(st.profiles().filter { it.id != p.id })
            excluir = false; onVoltar()
        }, onCancelar = { excluir = false }
    )
}

// ---------- Loja ----------

@Composable
fun Loja(st: Storage, onAbrir: (String) -> Unit) {
    val ctx = LocalContext.current
    Column {
        Cabecalho("LOJA")
        Text("Toque num mod para ver o que ele faz e ativar.", color = Soft, modifier = Modifier.padding(vertical = 8.dp))
        LazyColumn {
            items(CATALOG) { m ->
                val existe = remember(m.id) { st.assetExiste(ctx, m.arquivo) }
                val ativo = m.id in st.ativos()
                Cartao(Modifier.clickable { onAbrir(m.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(m.name, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        Text("v${m.versao}", color = Cyan)
                    }
                    if (m.resumo.isNotBlank()) Text(m.resumo, color = Soft)
                    Spacer(Modifier.height(4.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            when { !existe -> "Indisponível"; ativo -> "Ativo"; else -> "Desativado" },
                            color = if (!existe) Orange else if (ativo) Cyan else Soft,
                            modifier = Modifier.weight(1f)
                        )
                        Text("›", color = Soft)
                    }
                }
            }
        }
    }
}

/** Página de um mod dentro do launcher: explicação e botão de ativar. */
@Composable
fun ModTela(st: Storage, id: String, onVoltar: () -> Unit) {
    val ctx = LocalContext.current
    val escopo = rememberCoroutineScope()
    val m = CATALOG.find { it.id == id }
    if (m == null) { onVoltar(); return }
    val existe = remember(id) { st.assetExiste(ctx, m.arquivo) }
    var ativo by remember { mutableStateOf(id in st.ativos()) }
    var ocupado by remember { mutableStateOf(false) }

    Column(Modifier.verticalScroll(rememberScrollState())) {
        TextButton(onClick = onVoltar) { Text("‹ Voltar", color = Cyan) }
        Title(m.name)
        Text(
            "v${m.versao}" + (if (m.autor.isNotBlank()) " · por ${m.autor}" else ""),
            color = Soft
        )
        if (m.credito.isNotBlank()) Text(m.credito, color = Orange, fontWeight = FontWeight.Medium)
        Spacer(Modifier.height(10.dp))
        val imgId = remember(m.imagem) {
            if (m.imagem.isBlank()) 0 else ctx.resources.getIdentifier(m.imagem, "drawable", ctx.packageName)
        }
        if (imgId != 0) {
            Image(
                painterResource(imgId), contentDescription = m.name, contentScale = ContentScale.FillWidth,
                modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp))
            )
            Spacer(Modifier.height(10.dp))
        }

        Cartao {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Ativar este mod", fontWeight = FontWeight.Bold)
                    Text(
                        when { !existe -> "Indisponível: o arquivo deste mod não está no app"; ativo -> "Ativo: entra em todos os perfis ao jogar"; else -> "Desativado" },
                        color = if (!existe) Orange else Soft, style = MaterialTheme.typography.bodySmall
                    )
                }
                Switch(
                    checked = ativo, enabled = existe && !ocupado,
                    colors = SwitchDefaults.colors(checkedTrackColor = Cyan),
                    onCheckedChange = { quer ->
                        if (!quer) { st.setAtivo(m.id, false); ativo = false }
                        else {
                            ocupado = true
                            escopo.launch {
                                val ok = withContext(Dispatchers.IO) { st.instalarDoAsset(ctx, m) }
                                if (ok) { st.setAtivo(m.id, true); ativo = true }
                                else Toast.makeText(ctx, "Não foi possível ativar: arquivo do mod inválido", Toast.LENGTH_LONG).show()
                                ocupado = false
                            }
                        }
                    }
                )
            }
        }

        Cartao {
            Text("O que esse mod faz", color = Cyan, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            m.explicacao.forEach { linha ->
                Text(linha, modifier = Modifier.padding(bottom = 8.dp))
            }
        }
    }
}

// ---------- Configurações ----------

@Composable
fun Configuracoes(st: Storage) {
    val ctx = LocalContext.current
    val escopo = rememberCoroutineScope()
    var tick by remember { mutableStateOf(0) }
    var logTexto by remember { mutableStateOf<String?>(null) }
    var licencas by remember { mutableStateOf(false) }
    var limpar by remember { mutableStateOf(false) }
    val jogo = remember { DashKore.detectar(ctx) }
    val versao = remember { try { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: "?" } catch (e: Exception) { "?" } }

    Column(Modifier.verticalScroll(rememberScrollState())) {
        Cabecalho("CONFIGURAÇÕES")
        Spacer(Modifier.height(8.dp))

        Cartao {
            Text("Conta", color = Cyan, fontWeight = FontWeight.Bold)
            key(tick) { TempoRestante(st) }
            Text("Abra a conta da Innersloth, coloque o email, copie a URL e toque em colar. A sessão do launcher dura 1 hora e não é a autenticação oficial do jogo.", color = Soft, style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(shape = RoundedCornerShape(14.dp), onClick = {
                    ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://accounts.innersloth.com")))
                }) { Text("Conta") }
                OutlinedButton(shape = RoundedCornerShape(14.dp), onClick = {
                    val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    val t = cm.primaryClip?.getItemAt(0)?.text?.toString().orEmpty()
                    if (st.loggedIn()) Toast.makeText(ctx, "Sessão ainda ativa: não dá para estender o tempo", Toast.LENGTH_SHORT).show()
                    else if (t.startsWith("http")) { st.saveSession(t); tick++ }
                    else Toast.makeText(ctx, "Nenhuma URL copiada", Toast.LENGTH_SHORT).show()
                }) { Text("Colar URL", color = Cyan) }
                TextButton(onClick = { st.encerrarSessao(); tick++ }) { Text("Encerrar", color = Orange) }
            }
        }

        Cartao {
            Text("Informações do aplicativo", color = Cyan, fontWeight = FontWeight.Bold)
            Text("SunDash $versao · Feito por Dash")
            Text("Motor DashKore (carregador de mods em desenvolvimento)", color = Soft, style = MaterialTheme.typography.bodySmall)
            TextButton(onClick = { licencas = true }) { Text("Licenças de terceiros", color = Cyan) }
            TextButton(onClick = {
                ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/DashOFC/SunDash/releases")))
            }) { Text("Verificar atualização (abre as versões no GitHub)", color = Cyan) }
        }

        Cartao {
            Text("Compatibilidade", color = Cyan, fontWeight = FontWeight.Bold)
            Text("Aparelho: ${Build.SUPPORTED_ABIS.firstOrNull() ?: "?"} · Android ${Build.VERSION.RELEASE}")
            Text(if (Build.SUPPORTED_64_BIT_ABIS.isNotEmpty()) "64 bits: sim" else "64 bits: não (o jogo exige 64 bits)")
            Text(if (jogo != null) "Among Us ${jogo.versao} encontrado" else "Among Us não encontrado: instale o jogo original", color = if (jogo != null) Color.Unspecified else Orange)
        }

        Cartao {
            Text("Componentes do carregador", color = Cyan, fontWeight = FontWeight.Bold)
            var compTick by remember { mutableStateOf(0) }
            var aviso by remember { mutableStateOf("") }
            var lista by remember { mutableStateOf<List<Pair<Componente, List<String>>>>(emptyList()) }
            LaunchedEffect(compTick) {
                lista = withContext(Dispatchers.IO) { Componentes.LISTA.map { it to Componentes.problemas(ctx, it) } }
            }
            val escolher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
                if (uri != null) escopo.launch {
                    aviso = "Lendo o arquivo…"
                    aviso = withContext(Dispatchers.IO) { Componentes.extrairDeArquivo(ctx, uri) }
                    compTick++
                }
            }
            Text("${lista.count { it.second.isEmpty() }} de ${Componentes.LISTA.size} prontos. Os mods só carregam com todos.", color = Soft, style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(6.dp))
            lista.forEach { (c, f) ->
                Text(
                    (if (f.isEmpty()) "✓ " else "✗ ") + c.nome + (if (f.isEmpty()) "" else " · falta: " + f.joinToString()),
                    color = if (f.isEmpty()) Cyan else Orange, style = MaterialTheme.typography.bodySmall
                )
            }
            Spacer(Modifier.height(8.dp))
            Text("libunity.so: extraída do Among Us que você já tem instalado (ou de um APK/XAPK que você escolher).", color = Soft, style = MaterialTheme.typography.bodySmall)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(shape = RoundedCornerShape(14.dp), onClick = {
                    escopo.launch {
                        aviso = "Extraindo…"
                        aviso = withContext(Dispatchers.IO) { Componentes.extrairDoJogoInstalado(ctx) }
                        compTick++
                    }
                }) { Text("Extrair do jogo") }
                OutlinedButton(shape = RoundedCornerShape(14.dp), onClick = { escolher.launch(arrayOf("*/*")) }) { Text("Escolher APK", color = Cyan) }
            }
            if (aviso.isNotBlank()) Text(aviso, color = Orange, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp))
        }

        Cartao {
            Text("Diagnóstico e logs", color = Cyan, fontWeight = FontWeight.Bold)
            Text("Mostra os passos do jogo, o motivo da última queda e o trecho do log do sistema.", color = Soft, style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(shape = RoundedCornerShape(14.dp), onClick = {
                    escopo.launch {
                        val t = withContext(Dispatchers.IO) { DashKore.diagnostico(ctx) }
                        logTexto = t.ifBlank { "Sem registros ainda. Toque em Jogar para gerar o log." }
                    }
                }) { Text("Ver logs") }
                OutlinedButton(shape = RoundedCornerShape(14.dp), onClick = { limpar = true }) { Text("Limpar temporários", color = Cyan) }
            }
        }
    }

    val lt = logTexto
    if (lt != null) Modal("Logs do carregador", lt, "Copiar", "Fechar", onOk = {
        (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("log", lt))
        Toast.makeText(ctx, "Log copiado", Toast.LENGTH_SHORT).show()
    }, onCancelar = { logTexto = null })

    if (limpar) Modal(
        "Limpar arquivos temporários?",
        "Apaga os arquivos do jogo extraídos pelo Sundash e o cache. Perfis, DLLs e mods não são apagados; o jogo será preparado de novo no próximo Jogar.",
        "Limpar", "Cancelar",
        onOk = {
            val bytes = st.limparTemporarios(ctx)
            Toast.makeText(ctx, "Liberados ${bytes / 1_048_576} MB", Toast.LENGTH_SHORT).show()
            limpar = false
        }, onCancelar = { limpar = false }
    )

    if (licencas) Modal(
        "Licenças de terceiros",
        ".NET (Microsoft) · MIT\nBepInEx / BepInExFusion · LGPL-2.1\nIl2CppInterop · LGPL-3.0\nMonoMod e HarmonyX · MIT\nDobby · Apache-2.0\nCpp2IL, LibCpp2IL, AsmResolver, Iced, Disarm, Capstone · MIT\nUnity (Unity Technologies) · termos Unity\n\nAmong Us é marca da Innersloth LLC. Unity é marca da Unity Technologies. O SunDash não é afiliado a nenhuma das duas.",
        "Fechar", "Voltar", onOk = { licencas = false }, onCancelar = { licencas = false }
    )
}
