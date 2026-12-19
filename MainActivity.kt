package com.dash.sundash

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import android.widget.Toast
import androidx.compose.foundation.Image
import androidx.compose.ui.res.painterResource
import java.util.UUID
import kotlinx.coroutines.delay

val Navy = Color(0xFF12122A); val Card = Color(0xFF1E2145); val Orange = Color(0xFFFF9A2E); val Soft = Color(0xFF8A90C0)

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
    val tabs = listOf("Perfis", "Loja", "Config.", "Licenças")
    Scaffold(
        containerColor = Navy,
        bottomBar = {
            NavigationBar(containerColor = Card) {
                tabs.forEachIndexed { i, t ->
                    NavigationBarItem(selected = tab == i, onClick = { tab = i }, icon = {}, label = { Text(t) })
                }
            }
        }
    ) { pad ->
        Box(Modifier.padding(pad).padding(16.dp).fillMaxSize()) {
            when (tab) { 0 -> Profiles(st); 1 -> ShopScreen(st); 2 -> Settings(st); else -> Licenses() }
        }
    }
}

@Composable
fun TempoRestante(st: Storage) {
    var seg by remember { mutableStateOf(st.secondsLeft()) }
    LaunchedEffect(Unit) { while (true) { seg = st.secondsLeft(); delay(1000) } }
    val txt = if (seg > 0) "Login ativo · expira em %02d:%02d".format(seg / 60, seg % 60) else "Sem login ativo"
    Text(txt, color = if (seg > 0) Orange else Soft, fontWeight = FontWeight.Medium)
}

@Composable fun Title(t: String) = Text(t, color = Orange, fontWeight = FontWeight.Black, style = MaterialTheme.typography.titleLarge)

@Composable
fun Profiles(st: Storage) {
    val ctx = LocalContext.current
    var list by remember { mutableStateOf(st.profiles()) }
    var dialog by remember { mutableStateOf(false) }
    var alvo by remember { mutableStateOf<String?>(null) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        val pid = alvo
        if (uri != null && pid != null) {
            val modId = st.importDll(ctx, uri)
            if (modId == null) Toast.makeText(ctx, "Escolha um arquivo .dll", Toast.LENGTH_SHORT).show()
            else { list = list.map { if (it.id == pid) it.copy(mods = it.mods + modId) else it }; st.saveProfiles(list) }
        }
    }
    fun nomeDoMod(id: String) = CATALOG.find { it.id == id }?.name ?: (id.removePrefix("custom-") + ".dll")
    Column {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Image(painterResource(R.drawable.logo), null, Modifier.size(44.dp)); Spacer(Modifier.width(10.dp)); Title("SUNDASH · PERFIS")
        }
        Spacer(Modifier.height(4.dp))
        TempoRestante(st)
        Spacer(Modifier.height(8.dp))
        Button(onClick = { dialog = true }) { Text("Novo perfil") }
        LazyColumn(Modifier.padding(top = 12.dp)) {
            items(list) { p ->
                Column(Modifier.fillMaxWidth().padding(vertical = 6.dp).background(Card).padding(14.dp)) {
                    Text(p.name, fontWeight = FontWeight.Bold)
                    Text("${p.mods.size} mod(s)", color = Soft)
                    p.mods.forEach { m ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(nomeDoMod(m), color = Soft, modifier = Modifier.weight(1f))
                            TextButton(onClick = {
                                list = list.map { if (it.id == p.id) it.copy(mods = it.mods - m) else it }; st.saveProfiles(list)
                            }) { Text("Tirar") }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = {
                            if (!st.loggedIn()) { Toast.makeText(ctx, "Faça login em Configurações", Toast.LENGTH_SHORT).show(); return@Button }
                            ctx.startActivity(Intent(ctx, LoadingActivity::class.java).putExtra("perfil", p.id))
                        }) { Text("Iniciar") }
                        Button(onClick = { alvo = p.id; picker.launch(arrayOf("*/*")) }) { Text("+ DLL") }
                        TextButton(onClick = { list = list - p; st.saveProfiles(list) }) { Text("Excluir") }
                    }
                }
            }
        }
    }
    if (dialog) {
        var name by remember { mutableStateOf("") }
        var sel by remember { mutableStateOf(setOf<String>()) }
        AlertDialog(onDismissRequest = { dialog = false },
            title = { Text("Novo perfil") },
            text = {
                Column {
                    OutlinedTextField(name, { name = it }, label = { Text("Nome") })
                    CATALOG.filter { st.installed(it.id) }.forEach { m ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(m.id in sel, { sel = if (it) sel + m.id else sel - m.id }); Text(m.name)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    if (name.isNotBlank()) { list = list + Profile(UUID.randomUUID().toString(), name, sel); st.saveProfiles(list) }
                    dialog = false
                }) { Text("Criar") }
            })
    }
}

@Composable
fun ShopScreen(st: Storage) {
    val ctx = LocalContext.current
    var tick by remember { mutableStateOf(0) }
    Column {
        Title("LOJA · SÓ DLL")
        LazyColumn(Modifier.padding(top = 12.dp)) {
            items(CATALOG) { m ->
                key(tick) {
                    Column(Modifier.fillMaxWidth().padding(vertical = 6.dp).background(Card).padding(14.dp)) {
                        Text(m.name, fontWeight = FontWeight.Bold)
                        Text(m.desc, color = Soft)
                        if (st.installed(m.id)) Button(onClick = { st.remove(m.id); tick++ }) { Text("Remover") }
                        else Button(onClick = {
                            Thread {
                                val ok = st.install(m)
                                android.os.Handler(ctx.mainLooper).post {
                                    if (!ok) Toast.makeText(ctx, "Falha ao baixar a DLL", Toast.LENGTH_SHORT).show(); tick++
                                }
                            }.start()
                        }) { Text("Instalar") }
                    }
                }
            }
        }
    }
}

@Composable
fun Settings(st: Storage) {
    val ctx = LocalContext.current
    var tick by remember { mutableStateOf(0) }
    key(tick) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Title("CONFIGURAÇÕES")
            TempoRestante(st)
            Button(onClick = {
                ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://accounts.innersloth.com")))
            }) { Text("Abrir conta (Innersloth)") }
            Text("Depois de colocar o email, copie a URL e toque em colar.", color = Soft)
            Button(onClick = {
                val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                val t = cm.primaryClip?.getItemAt(0)?.text?.toString().orEmpty()
                if (st.loggedIn()) Toast.makeText(ctx, "Sessão ainda ativa: não dá para estender o tempo", Toast.LENGTH_SHORT).show()
                else if (t.startsWith("http")) { st.saveSession(t); tick++ }
                else Toast.makeText(ctx, "Nenhuma URL copiada", Toast.LENGTH_SHORT).show()
            }) { Text("Colar URL") }
        }
    }
}

@Composable
fun Licenses() {
    val lista = listOf(
        ".NET 10.0.12 (Microsoft) · MIT", "BepInEx (BepInExFusion, All-Of-Us-Mods) · LGPL-2.1",
        "Il2CppInterop · LGPL-3.0", "MonoMod e HarmonyX · MIT", "Dobby (jmpews) · Apache-2.0",
        "Cpp2IL · LibCpp2IL · AsmResolver · Iced · Disarm · Capstone · MIT", "Unity 2022.3.62f3 (Unity Technologies) · termos Unity")
    Column {
        Title("LICENÇAS")
        Text("Among Us é marca da Innersloth LLC. Unity é marca da Unity Technologies. O Sundash não é afiliado a nenhuma das duas.",
            color = Soft, modifier = Modifier.padding(vertical = 10.dp))
        Text("PEÇAS DE TERCEIROS", color = Orange, fontWeight = FontWeight.Black)
        LazyColumn { items(lista) { Text(it, Modifier.padding(vertical = 6.dp)) } }
        Spacer(Modifier.height(8.dp))
        Text("Sundash · motor DashKore · Feito por Dash", color = Soft)
    }
}
