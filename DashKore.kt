package com.dash.sundash

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import android.content.pm.PackageManager
import java.io.File
import java.util.zip.ZipFile

/** DashKore: motor do Sundash. Etapa 2: detectar o Among Us e extrair as bibliotecas do jogo. */
object DashKore {
    const val AMONG_US = "com.innersloth.spacemafia"
    // Nome da cópia modificada: precisa ter o mesmo tamanho (25 letras) do original.
    const val COPIA = "com.dashofc.sundashamong1"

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

    fun copiaInstalada(ctx: Context): Boolean = try {
        ctx.packageManager.getPackageInfo(COPIA, 0); true
    } catch (e: PackageManager.NameNotFoundException) { false }

    fun abrirCopia(ctx: Context): Boolean {
        val i = ctx.packageManager.getLaunchIntentForPackage(COPIA) ?: return false
        ctx.startActivity(i)
        return true
    }

    private fun nomesDeClasses(ctx: Context): Set<String> {
        val flags = PackageManager.GET_ACTIVITIES or PackageManager.GET_SERVICES or
            PackageManager.GET_RECEIVERS or PackageManager.GET_PROVIDERS
        val pi = ctx.packageManager.getPackageInfo(AMONG_US, flags)
        val nomes = HashSet<String>()
        pi.activities?.forEach { nomes += it.name }
        pi.services?.forEach { nomes += it.name }
        pi.receivers?.forEach { nomes += it.name }
        pi.providers?.forEach { nomes += it.name }
        pi.applicationInfo?.className?.let { nomes += it }
        return nomes
    }

    /** Cria a cópia modificada e pede ao Android para instalar. Devolve a mensagem de erro, ou null se tudo certo. */
    fun criarCopia(ctx: Context, progresso: (String) -> Unit): String? {
        val jogo = detectar(ctx) ?: return "Among Us não encontrado."
        try {
            val nomes = nomesDeClasses(ctx)
            val dir = File(ctx.filesDir, "copia")
            dir.deleteRecursively(); dir.mkdirs()
            val todos = listOf(jogo.apk) + jogo.splits
            val prontos = ArrayList<File>()
            todos.forEachIndexed { idx, caminho ->
                progresso("Reescrevendo APK ${idx + 1}/${todos.size}")
                val tmp = File(dir, "tmp$idx.apk")
                Copia.reescrever(File(caminho), tmp, AMONG_US, COPIA, nomes)
                progresso("Assinando APK ${idx + 1}/${todos.size}")
                val fim = File(dir, if (idx == 0) "base.apk" else "split$idx.apk")
                Copia.assinar(tmp, fim)
                tmp.delete()
                prontos += fim
            }
            progresso("Enviando para instalação")
            Copia.instalar(ctx, prontos)
            return null
        } catch (e: Throwable) {
            return e.javaClass.simpleName + ": " + e.message
        }
    }

    fun pastaDoJogo(ctx: Context) = File(ctx.filesDir, "jogo")

    /** Últimos passos registrados pela GameActivity (ajuda a achar onde o jogo travou). */
    fun ultimoLog(ctx: Context): String {
        val f = File(ctx.filesDir, "dashkore.log")
        return if (f.exists()) f.readText().takeLast(1500) else ""
    }

    private fun motivo(r: Int) = when (r) {
        ApplicationExitInfo.REASON_CRASH -> "falha Java"
        ApplicationExitInfo.REASON_CRASH_NATIVE -> "falha nativa (SIGSEGV/abort)"
        ApplicationExitInfo.REASON_LOW_MEMORY -> "pouca memória"
        ApplicationExitInfo.REASON_ANR -> "travou (ANR)"
        ApplicationExitInfo.REASON_SIGNALED -> "encerrado por sinal"
        ApplicationExitInfo.REASON_EXIT_SELF -> "saiu sozinho"
        else -> "código $r"
    }

    private fun saidaDoJogo(ctx: Context): String {
        if (Build.VERSION.SDK_INT < 30) return ""
        try {
            val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            val e = am.getHistoricalProcessExitReasons(ctx.packageName, 0, 8)
                .firstOrNull { it.processName.endsWith(":game") } ?: return ""
            return "Saída do processo do jogo: " + motivo(e.reason) + " · status " + e.status + " · " + (e.description ?: "")
        } catch (ex: Exception) { return "" }
    }

    /** Backtrace compacto do último crash (sem libart/libc), para ver se há frames do il2cpp/EOS. */
    private fun backtrace(todas: List<String>): String {
        val ini = todas.indexOfLast { it.contains("Fatal signal") }
        if (ini < 0) return ""
        val re = Regex("#(\\d+) pc [0-9a-f]+\\s+(\\S+)(?:\\s+\\((.*)\\))?")
        return todas.drop(ini).mapNotNull { l ->
            val m = re.find(l) ?: return@mapNotNull null
            val lib = m.groupValues[2].substringAfterLast('/')
            if (lib.startsWith("libart") || lib.startsWith("libc.so")) null
            else "#" + m.groupValues[1] + " " + lib + " " + m.groupValues[3].substringBefore(" (BuildId").take(70)
        }.take(30).joinToString("\n")
    }

    private fun logcat(): String {
        try {
            val p = Runtime.getRuntime().exec(arrayOf("logcat", "-d", "-t", "1500", "-v", "brief"))
            val todas = p.inputStream.bufferedReader().readLines()
            // Mensagem de aborto do Android (diz exatamente qual referência JNI estava inválida).
            val aborto = todas.filter {
                it.contains("Abort message") || it.contains("JNI DETECTED") || it.contains("invalid jobject") ||
                    it.contains("use of") || it.startsWith("F/art") || it.startsWith("E/art") || it.contains("Fatal signal")
            }.takeLast(8)
            val chaves = listOf("Unity", "AndroidRuntime", "il2cpp", "libunity", "FATAL", "dashkore")
            val resto = todas.filter { l -> chaves.any { l.contains(it) } }.takeLast(8)
            return (aborto.takeLast(3).joinToString("\n") + "\n" + backtrace(todas) + "\n" + resto.takeLast(4).joinToString("\n")).trim()
        } catch (ex: Exception) { return "" }
    }

    /** Última linha de log do BepInEx (se existir) ou do jogo, para a tela de carregamento. */
    fun ultimaAtividade(ctx: Context): String {
        val arquivos = listOf(File(ctx.filesDir, "BepInEx/LogOutput.log"), File(ctx.filesDir, "dashkore.log"))
        for (f in arquivos) {
            try {
                if (f.exists() && f.length() > 0) {
                    val linha = f.readLines().lastOrNull { it.isNotBlank() }
                    if (linha != null) return linha.trim()
                }
            } catch (e: Exception) { }
        }
        return ""
    }

    /** Resumo para achar por que o jogo fechou: passos + motivo da saída + trecho do logcat. */
    fun diagnostico(ctx: Context): String =
        // O motivo da queda vem primeiro; os passos do jogo vêm depois.
        (saidaDoJogo(ctx) + "\n" + logcat() + "\n--- passos do jogo ---\n" + ultimoLog(ctx)).trim().take(5000)

    /** Extrai libs arm64 e o global-metadata.dat de todos os APKs do jogo (base + splits). */
    private fun extrair(ctx: Context, jogo: Jogo, progresso: (String) -> Unit) {
        val raiz = pastaDoJogo(ctx)
        val marca = File(raiz, "versao.txt")
        val il2cpp = File(raiz, "lib/libil2cpp.so")
        val meta = File(raiz, "metadata/global-metadata.dat")
        if (marca.exists() && marca.readText() == jogo.versao && il2cpp.exists() && meta.exists()) {
            progresso("Arquivos do jogo já preparados")
            return
        }
        raiz.deleteRecursively(); raiz.mkdirs()
        for (apk in listOf(jogo.apk) + jogo.splits) {
            ZipFile(apk).use { z ->
                val en = z.entries()
                while (en.hasMoreElements()) {
                    val e = en.nextElement()
                    val n = e.name
                    val destino = when {
                        n.startsWith("lib/arm64-v8a/") && n.endsWith(".so") -> File(raiz, "lib/" + n.substringAfterLast('/'))
                        n.endsWith("global-metadata.dat") -> File(raiz, "metadata/global-metadata.dat")
                        else -> null
                    }
                    if (destino == null) continue
                    progresso("Copiando " + destino.name)
                    destino.parentFile?.mkdirs()
                    z.getInputStream(e).use { i -> destino.outputStream().use { i.copyTo(it) } }
                }
            }
        }
        marca.writeText(jogo.versao)
    }

    private fun mb(f: File) = if (f.exists()) "${f.length() / 1_048_576} MB" else "não achei"

    /** Devolve (sucesso, mensagem). */
    fun launch(ctx: Context, dlls: List<File>, progresso: (String) -> Unit): Pair<Boolean, String> {
        val jogo = detectar(ctx)
            ?: return false to "Among Us não encontrado. Instale o jogo e tente de novo."
        try {
            progresso("Lendo arquivos do Among Us ${jogo.versao}")
            extrair(ctx, jogo, progresso)
        } catch (e: Exception) {
            return false to "Erro ao preparar o jogo: ${e.javaClass.simpleName} ${e.message}"
        }
        val raiz = pastaDoJogo(ctx)
        val il2cpp = File(raiz, "lib/libil2cpp.so")
        val unity = File(raiz, "lib/libunity.so")
        val meta = File(raiz, "metadata/global-metadata.dat")
        val relatorio = "Among Us ${jogo.versao}. libil2cpp.so: ${mb(il2cpp)} · libunity.so: ${mb(unity)} · " +
            "global-metadata.dat: ${mb(meta)} · DLLs no perfil: ${dlls.size}."
        if (!il2cpp.exists() || !meta.exists())
            return false to "$relatorio Faltam arquivos do jogo (precisa ser a versão IL2CPP de 64 bits)."
        return true to "$relatorio Jogo preparado."
    }
}
