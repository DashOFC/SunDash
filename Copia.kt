package com.dash.sundash

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.util.Base64
import android.widget.Toast
import com.android.apksig.ApkSigner
import java.io.BufferedOutputStream
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.FilterOutputStream
import java.io.OutputStream
import java.security.KeyFactory
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.security.spec.PKCS8EncodedKeySpec
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream

/** Reescreve os APKs do Among Us com outro nome de pacote, assina e instala como uma cópia ao lado do original. */
object Copia {
    private class Contador(o: OutputStream) : FilterOutputStream(o) {
        var n = 0L
        override fun write(b: Int) { out.write(b); n++ }
        override fun write(b: ByteArray, off: Int, len: Int) { out.write(b, off, len); n += len }
    }

    private fun u16(b: ByteArray, p: Int) = (b[p].toInt() and 0xFF) or ((b[p + 1].toInt() and 0xFF) shl 8)
    private fun i32(b: ByteArray, p: Int) = u16(b, p) or (u16(b, p + 2) shl 16)

    /** Troca o nome do pacote (e permissões/authorities) no AndroidManifest binário, sem mexer em nomes de classes. */
    fun patchManifest(entrada: ByteArray, antigo: String, novo: String, protegidos: Set<String>): ByteArray {
        require(antigo.length == novo.length) { "nomes de pacote precisam ter o mesmo tamanho" }
        val b = entrada.copyOf()
        val ini = 8
        require(u16(b, ini) == 0x0001) { "string pool não encontrado" }
        val hdr = u16(b, ini + 2)
        val n = i32(b, ini + 8)
        val utf8 = (i32(b, ini + 16) and 0x100) != 0
        val strStart = ini + i32(b, ini + 20)
        for (i in 0 until n) {
            var p = strStart + i32(b, ini + hdr + 4 * i)
            val txt: String
            if (utf8) {
                p += if ((b[p].toInt() and 0x80) != 0) 2 else 1
                var blen = b[p].toInt() and 0xFF
                if ((blen and 0x80) != 0) { blen = ((blen and 0x7F) shl 8) or (b[p + 1].toInt() and 0xFF); p += 2 } else p += 1
                txt = String(b, p, blen, Charsets.UTF_8)
                if (txt.startsWith(antigo) && txt !in protegidos) {
                    val nv = novo.toByteArray(Charsets.UTF_8)
                    System.arraycopy(nv, 0, b, p, nv.size)
                }
            } else {
                var len = u16(b, p); p += 2
                if ((len and 0x8000) != 0) { len = ((len and 0x7FFF) shl 16) or u16(b, p); p += 2 }
                txt = String(b, p, len * 2, Charsets.UTF_16LE)
                if (txt.startsWith(antigo) && txt !in protegidos) {
                    val nv = novo.toByteArray(Charsets.UTF_16LE)
                    System.arraycopy(nv, 0, b, p, nv.size)
                }
            }
        }
        return b
    }

    /** Copia o APK trocando o manifesto, removendo a assinatura antiga e alinhando o zip. */
    fun reescrever(origem: File, destino: File, antigo: String, novo: String, protegidos: Set<String>) {
        ZipFile(origem).use { z ->
            val c = Contador(BufferedOutputStream(FileOutputStream(destino), 1 shl 16))
            val zos = ZipOutputStream(c)
            val en = z.entries()
            while (en.hasMoreElements()) {
                val e = en.nextElement()
                val nome = e.name
                if (e.isDirectory) continue
                if (nome.startsWith("META-INF/") &&
                    (nome.endsWith(".SF") || nome.endsWith(".RSA") || nome.endsWith(".DSA") || nome.endsWith(".EC") || nome == "META-INF/MANIFEST.MF")) continue
                zos.closeEntry()
                val ne = ZipEntry(nome)
                if (nome == "AndroidManifest.xml") {
                    val bytes = patchManifest(z.getInputStream(e).readBytes(), antigo, novo, protegidos)
                    ne.method = ZipEntry.DEFLATED
                    zos.putNextEntry(ne); zos.write(bytes); zos.closeEntry()
                } else if (e.method == ZipEntry.STORED) {
                    val alinhar = if (nome.startsWith("lib/") && nome.endsWith(".so")) 16384 else 4
                    val off = c.n + 30 + nome.toByteArray(Charsets.UTF_8).size
                    var pad = ((alinhar - off % alinhar) % alinhar).toInt()
                    if (pad in 1..3) pad += alinhar
                    ne.method = ZipEntry.STORED; ne.size = e.size; ne.compressedSize = e.size; ne.crc = e.crc
                    if (pad > 0) {
                        val ex = ByteArray(pad)
                        ex[0] = 0x35; ex[1] = 0xD9.toByte()
                        ex[2] = ((pad - 4) and 0xFF).toByte(); ex[3] = (((pad - 4) shr 8) and 0xFF).toByte()
                        ne.extra = ex
                    }
                    zos.putNextEntry(ne)
                    z.getInputStream(e).use { it.copyTo(zos) }
                    zos.closeEntry()
                } else {
                    ne.method = ZipEntry.DEFLATED
                    zos.putNextEntry(ne)
                    z.getInputStream(e).use { it.copyTo(zos) }
                    zos.closeEntry()
                }
            }
            zos.finish(); zos.close()
        }
    }

    fun assinar(entrada: File, saida: File) {
        val pk = KeyFactory.getInstance("RSA").generatePrivate(PKCS8EncodedKeySpec(Base64.decode(Chave.PK8, Base64.DEFAULT)))
        val cert = CertificateFactory.getInstance("X.509")
            .generateCertificate(ByteArrayInputStream(Base64.decode(Chave.CRT, Base64.DEFAULT))) as X509Certificate
        val cfg = ApkSigner.SignerConfig.Builder("sundash", pk, listOf(cert)).build()
        ApkSigner.Builder(listOf(cfg))
            .setInputApk(entrada).setOutputApk(saida)
            .setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true)
            .setMinSdkVersion(26)
            .build().sign()
    }

    fun instalar(ctx: Context, apks: List<File>) {
        val inst = ctx.packageManager.packageInstaller
        val id = inst.createSession(PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL))
        inst.openSession(id).use { s ->
            for (f in apks) {
                f.inputStream().use { i -> s.openWrite(f.name, 0, f.length()).use { o -> i.copyTo(o); s.fsync(o) } }
            }
            val pi = PendingIntent.getBroadcast(ctx, id, Intent(ctx, InstalarReceiver::class.java),
                PendingIntent.FLAG_MUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            s.commit(pi.intentSender)
        }
    }
}

class InstalarReceiver : BroadcastReceiver() {
    @Suppress("DEPRECATION")
    override fun onReceive(ctx: Context, i: Intent) {
        when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, -1)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirmar = i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                if (confirmar != null) { confirmar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); ctx.startActivity(confirmar) }
            }
            PackageInstaller.STATUS_SUCCESS -> Toast.makeText(ctx, "Cópia do Among Us instalada!", Toast.LENGTH_LONG).show()
            else -> Toast.makeText(ctx, "Falha na instalação: " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE), Toast.LENGTH_LONG).show()
        }
    }
}
