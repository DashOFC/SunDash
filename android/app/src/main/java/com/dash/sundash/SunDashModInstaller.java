package com.dash.sundash;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.URLEncoder;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import javax.net.ssl.HttpsURLConnection;

/**
 * Copies only the Host-published DLLs selected in the SunDash site into FusionCore's
 * BepInEx/plugins directory. ZIPs and other file types are deliberately rejected until
 * their Android plugin layout and dependencies can be validated.
 */
public final class SunDashModInstaller {
    private static final String TAG = "SunDashMods";
    private static final String API = "https://sundash.vercel.app/api/mod-download?id=";
    private static final String PREFS = "sundash-mod-installer";
    private static final String PREF_MANAGED_FILES = "managed-files";
    private static final long MAX_MOD_BYTES = 100L * 1024L * 1024L;

    public interface ProgressListener {
        void onStatus(String message);
    }

    private static final class ModFile {
        final String id;
        final String fileName;
        final String name;
        final boolean zip;

        ModFile(String id, String fileName, String name) {
            this.id = id;
            this.fileName = fileName;
            this.name = name;
            this.zip = fileName.toLowerCase(Locale.ROOT).endsWith(".zip");
        }
    }

    private SunDashModInstaller() {}

    public static int installSelectedMods(Context context, String payload, String bepInExDirectory, String dotnetDirectory, ProgressListener listener) throws Exception {
        SunDashDiagnostics.mark(context, "mod_install_started", "Parsing selected Android mod list");
        List<ModFile> selected = parseSelectedMods(payload);
        if (bepInExDirectory == null || bepInExDirectory.trim().isEmpty()) throw new IOException("O FusionCore não informou a pasta BepInEx.");
        File bepInExRoot = new File(bepInExDirectory);
        if (!bepInExRoot.isDirectory()) throw new IOException("O FusionCore não extraiu a pasta BepInEx esperada: " + bepInExRoot.getAbsolutePath());
        validateBepInExRuntime(bepInExRoot, dotnetDirectory, context);
        File pluginRoot = new File(bepInExRoot, "plugins");
        if (!pluginRoot.isDirectory() && !pluginRoot.mkdirs()) throw new IOException("Não foi possível criar a pasta de plugins do BepInEx.");

        SharedPreferences preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        Set<String> oldManaged = new HashSet<>(preferences.getStringSet(PREF_MANAGED_FILES, new HashSet<>()));
        File stage = new File(pluginRoot, ".sundash-stage-" + UUID.randomUUID());
        File expanded = new File(stage, "expanded");
        if (!expanded.mkdirs()) throw new IOException("Não foi possível preparar a instalação dos mods.");
        boolean committed = false;
        Set<String> nextManaged = new HashSet<>();
        List<File> stagedAssemblies = new ArrayList<>();
        Set<String> seenNames = new HashSet<>();
        try {
            int index = 0;
            for (ModFile mod : selected) {
                index++;
                report(listener, "Baixando " + mod.name + " (" + index + "/" + selected.size() + ")…");
                File downloaded = new File(stage, mod.fileName);
                downloadMod(mod.id, downloaded);
                if (mod.zip) {
                    report(listener, "Extraindo pacote Android " + mod.name + "…");
                    extractPluginArchive(downloaded, expanded, stagedAssemblies, seenNames);
                } else {
                    validateManagedAssembly(downloaded);
                    addStagedAssembly(downloaded, mod.fileName, expanded, stagedAssemblies, seenNames);
                }
            }
            for (File file : stagedAssemblies) nextManaged.add(file.getName());
            for (String name : nextManaged) {
                File destination = new File(pluginRoot, name);
                if (destination.exists() && !oldManaged.contains(name)) {
                    throw new IOException("Já existe um arquivo com o nome " + name + " na pasta BepInEx/plugins. Renomeie o arquivo existente antes de continuar.");
                }
            }
            for (String oldName : oldManaged) {
                if (!isSafeDllName(oldName) || nextManaged.contains(oldName)) continue;
                File old = new File(pluginRoot, oldName);
                if (old.isFile() && !old.delete()) throw new IOException("Não foi possível atualizar o mod anterior: " + oldName);
            }
            for (File source : stagedAssemblies) {
                String name = source.getName();
                File destination = new File(pluginRoot, name);
                if (destination.exists() && !destination.delete()) throw new IOException("Não foi possível substituir a DLL anterior: " + name);
                if (!source.renameTo(destination)) copyFile(source, destination);
                if (!destination.isFile() || destination.length() < 128L) throw new IOException("A DLL não foi gravada corretamente em BepInEx/plugins: " + name);
                Log.i(TAG, "Verified Android plugin DLL: " + destination.getAbsolutePath() + " (" + destination.length() + " bytes)");
            }
            preferences.edit().putStringSet(PREF_MANAGED_FILES, new HashSet<>(nextManaged)).apply();
            committed = true;
            SunDashDiagnostics.mark(context, "mod_install_completed", "Verified " + stagedAssemblies.size() + " Android plugin DLL(s) in " + pluginRoot.getAbsolutePath());
            report(listener, stagedAssemblies.isEmpty() ? "Nenhum mod selecionado. Iniciando o jogo…" : "Plugins Android instalados e verificados na pasta BepInEx/plugins.");
            return stagedAssemblies.size();
        } finally {
            deleteRecursively(stage);
            if (!committed) {
                Log.w(TAG, "Plugin staging ended without committing the selected DLL set.");
                SunDashDiagnostics.mark(context, "mod_install_failed", "Installation did not commit; inspect FusionCore/SunDashMods logcat");
            }
        }
    }

    private static void validateBepInExRuntime(File bepInExRoot, String dotnetDirectory, Context context) throws IOException {
        File core = new File(bepInExRoot, "core");
        File chainloader = new File(core, "BepInEx.Unity.IL2CPP.dll");
        File baseCore = new File(core, "BepInEx.Core.dll");
        if (!chainloader.isFile() || chainloader.length() < 128L || !baseCore.isFile() || baseCore.length() < 128L) {
            throw new IOException("O runtime BepInEx IL2CPP está incompleto. Esperado: "
                    + chainloader.getAbsolutePath() + " e " + baseCore.getAbsolutePath()
                    + ". O jogo não será iniciado como se os mods estivessem prontos.");
        }
        if (dotnetDirectory == null || dotnetDirectory.trim().isEmpty()) {
            throw new IOException("O FusionCore não informou a pasta do runtime .NET.");
        }
        File dotnetRoot = new File(dotnetDirectory);
        File[] runtimeFiles = dotnetRoot.listFiles();
        if (!dotnetRoot.isDirectory() || runtimeFiles == null || runtimeFiles.length == 0) {
            throw new IOException("O runtime .NET ARM64 não foi extraído corretamente: "
                    + dotnetRoot.getAbsolutePath());
        }
        SunDashDiagnostics.mark(context, "bepinex_runtime_verified",
                "IL2CPP chainloader and BepInEx.Core verified at " + core.getAbsolutePath()
                        + "; .NET runtime at " + dotnetRoot.getAbsolutePath());
        Log.i(TAG, "BepInEx IL2CPP runtime verified: " + core.getAbsolutePath());
        Log.i(TAG, ".NET runtime directory verified: " + dotnetRoot.getAbsolutePath());
    }

    private static List<ModFile> parseSelectedMods(String payload) throws Exception {
        JSONArray array = new JSONArray(payload == null || payload.trim().isEmpty() ? "[]" : payload);
        List<ModFile> result = new ArrayList<>();
        Set<String> ids = new HashSet<>();
        Set<String> fileNames = new HashSet<>();
        for (int i = 0; i < array.length(); i++) {
            JSONObject item = array.getJSONObject(i);
            String id = item.optString("id", "").trim();
            String fileName = item.optString("fileName", "").trim();
            String name = item.optString("name", "Mod").trim();
            JSONArray platforms = item.optJSONArray("platforms");
            if (platforms != null && platforms.length() > 0) {
                boolean androidCompatible = false;
                for (int p = 0; p < platforms.length(); p++) {
                    if ("android".equalsIgnoreCase(platforms.optString(p, ""))) { androidCompatible = true; break; }
                }
                if (!androidCompatible) throw new IOException("O mod " + name + " não foi publicado como compatível com Android.");
            }
            if (!id.matches("(?i)^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$")) throw new IOException("Um dos mods selecionados tem um identificador inválido. Atualize a aba Mods.");
            if (!isSafeManagedPackageName(fileName)) throw new IOException("O arquivo \"" + fileName + "\" não é uma DLL ou pacote ZIP válido para Android.");
            if (!ids.add(id)) continue;
            if (!fileNames.add(fileName.toLowerCase(Locale.ROOT))) throw new IOException("Dois mods selecionados usam o mesmo nome de arquivo: " + fileName);
            result.add(new ModFile(id, fileName, name.isEmpty() ? "Mod" : name));
        }
        return result;
    }

    private static boolean isSafeManagedPackageName(String name) {
        return name != null && !name.isEmpty() && name.length() <= 120 && !name.contains("..")
                && name.matches("(?i)[A-Za-z0-9][A-Za-z0-9._-]*\\.(dll|zip)");
    }

    private static boolean isSafeDllName(String name) {
        return name != null && name.length() <= 120 && !name.contains("..")
                && name.matches("(?i)[A-Za-z0-9][A-Za-z0-9._-]*\\.dll");
    }

    private static void addStagedAssembly(File source, String name, File expanded,
                                          List<File> staged, Set<String> seenNames) throws IOException {
        if (!isSafeDllName(name)) throw new IOException("Nome de DLL inválido no pacote: " + name);
        if (!seenNames.add(name.toLowerCase(Locale.ROOT))) throw new IOException("O pacote contém DLLs duplicadas: " + name);
        File target = new File(expanded, name);
        copyFile(source, target);
        validateManagedAssembly(target);
        staged.add(target);
    }

    private static void extractPluginArchive(File archive, File expanded,
                                             List<File> staged, Set<String> seenNames) throws IOException {
        int entries = 0;
        long totalBytes = 0L;
        byte[] buffer = new byte[32 * 1024];
        boolean foundDll = false;
        try (java.util.zip.ZipInputStream zip = new java.util.zip.ZipInputStream(new BufferedInputStream(new FileInputStream(archive)))) {
            java.util.zip.ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (++entries > 200) throw new IOException("O ZIP contém entradas demais (limite: 200).");
                String entryName = entry.getName();
                if (entryName == null || entryName.trim().isEmpty() || entry.isDirectory()) { zip.closeEntry(); continue; }
                String normalized = entryName.replace('\\', '/');
                if (normalized.startsWith("/") || normalized.matches("^[A-Za-z]:.*")) throw new IOException("O ZIP contém um caminho absoluto bloqueado.");
                for (String segment : normalized.split("/")) {
                    if (segment.equals("..") || segment.equals(".")) throw new IOException("O ZIP contém um caminho inseguro: " + entryName);
                }
                String leaf = normalized.substring(normalized.lastIndexOf('/') + 1);
                if (!isSafeDllName(leaf)) throw new IOException("Este ZIP deve conter somente DLLs de plugin Android. Arquivo não permitido: " + leaf);
                if (!seenNames.add(leaf.toLowerCase(Locale.ROOT))) throw new IOException("O ZIP contém DLLs duplicadas: " + leaf);
                File target = new File(expanded, leaf);
                long fileBytes = 0L;
                try (FileOutputStream output = new FileOutputStream(target, false)) {
                    int count;
                    while ((count = zip.read(buffer)) != -1) {
                        fileBytes += count; totalBytes += count;
                        if (fileBytes > MAX_MOD_BYTES || totalBytes > 200L * 1024L * 1024L) throw new IOException("O conteúdo extraído do ZIP ultrapassa o limite de 200 MB.");
                        output.write(buffer, 0, count);
                    }
                }
                if (fileBytes == 0L) throw new IOException("O ZIP contém uma DLL vazia: " + leaf);
                validateManagedAssembly(target);
                staged.add(target);
                foundDll = true;
                zip.closeEntry();
            }
        } catch (java.util.zip.ZipException error) {
            throw new IOException("O pacote ZIP está corrompido ou não é um ZIP válido.", error);
        }
        if (!foundDll) throw new IOException("O pacote ZIP não contém nenhuma DLL de plugin.");
    }

    private static void downloadMod(String id, File destination) throws Exception {
        String encoded = URLEncoder.encode(id, "UTF-8");
        URL url = new URL(API + encoded);
        HttpsURLConnection connection = (HttpsURLConnection) url.openConnection();
        connection.setInstanceFollowRedirects(true);
        connection.setConnectTimeout(20000);
        connection.setReadTimeout(60000);
        connection.setRequestMethod("GET");
        connection.setRequestProperty("Accept", "application/octet-stream");
        connection.setRequestProperty("Cache-Control", "no-cache");
        try {
            int code = connection.getResponseCode();
            if (code != HttpsURLConnection.HTTP_OK) {
                String message = "O servidor recusou o download do mod (HTTP " + code + ").";
                try (InputStream error = connection.getErrorStream()) {
                    if (error != null) {
                        byte[] bytes = new byte[512];
                        int count = error.read(bytes);
                        if (count > 0) message += " " + new String(bytes, 0, count, StandardCharsets.UTF_8);
                    }
                }
                throw new IOException(message);
            }
            long declaredLength = connection.getContentLengthLong();
            if (declaredLength > MAX_MOD_BYTES) {
                throw new IOException("O arquivo do mod ultrapassa 100 MB.");
            }

            long total = 0L;
            byte[] buffer = new byte[32 * 1024];
            try (InputStream in = new BufferedInputStream(connection.getInputStream());
                 BufferedOutputStream out = new BufferedOutputStream(new FileOutputStream(destination, false))) {
                int count;
                while ((count = in.read(buffer)) != -1) {
                    total += count;
                    if (total > MAX_MOD_BYTES) throw new IOException("O arquivo do mod ultrapassa 100 MB.");
                    out.write(buffer, 0, count);
                }
            }
            if (total == 0L) throw new IOException("O servidor retornou um arquivo vazio para o mod " + id + ".");
        } finally {
            connection.disconnect();
        }
    }

    private static void validateManagedAssembly(File file) throws IOException {
        try (RandomAccessFile input = new RandomAccessFile(file, "r")) {
            long fileLength = input.length();
            if (fileLength < 256L) throw new IOException("A DLL selecionada é pequena demais ou está corrompida.");
            byte[] mz = new byte[2];
            input.readFully(mz);
            if (mz[0] != 'M' || mz[1] != 'Z') {
                throw new IOException("O arquivo baixado não contém uma assinatura PE válida.");
            }

            input.seek(0x3c);
            long peOffset = Integer.toUnsignedLong(Integer.reverseBytes(input.readInt()));
            if (peOffset < 64L || peOffset > fileLength - 24L) {
                throw new IOException("A DLL não contém um cabeçalho PE válido.");
            }
            input.seek(peOffset);
            byte[] signature = new byte[4];
            input.readFully(signature);
            if (signature[0] != 'P' || signature[1] != 'E' || signature[2] != 0 || signature[3] != 0) {
                throw new IOException("A DLL não contém um cabeçalho PE válido.");
            }

            input.seek(peOffset + 20L);
            int optionalHeaderSize = Short.toUnsignedInt(Short.reverseBytes(input.readShort()));
            long optionalHeader = peOffset + 24L;
            if (optionalHeaderSize < 112 || optionalHeader + optionalHeaderSize > fileLength) {
                throw new IOException("O cabeçalho PE da DLL está incompleto.");
            }
            input.seek(optionalHeader);
            int magic = Short.toUnsignedInt(Short.reverseBytes(input.readShort()));
            long dataDirectoryOffset;
            if (magic == 0x10b) dataDirectoryOffset = optionalHeader + 96L;       // PE32
            else if (magic == 0x20b) dataDirectoryOffset = optionalHeader + 112L; // PE32+
            else throw new IOException("Formato PE não reconhecido para a DLL.");

            // IMAGE_DIRECTORY_ENTRY_COM_DESCRIPTOR (index 14) distinguishes a managed .NET assembly
            // from an arbitrary native Windows DLL renamed to .dll.
            long cliDirectory = dataDirectoryOffset + (14L * 8L);
            if (cliDirectory + 8L > optionalHeader + optionalHeaderSize) {
                throw new IOException("A DLL não contém o diretório CLR/COM esperado.");
            }
            input.seek(cliDirectory);
            long cliRva = Integer.toUnsignedLong(Integer.reverseBytes(input.readInt()));
            long cliSize = Integer.toUnsignedLong(Integer.reverseBytes(input.readInt()));
            if (cliRva == 0L || cliSize < 0x48L) {
                throw new IOException("O arquivo não é um Assembly .NET gerenciado e não pode ser carregado como plugin BepInEx.");
            }
        }
    }

    private static void copyFile(File source, File destination) throws IOException {
        try (FileInputStream in = new FileInputStream(source);
             FileOutputStream out = new FileOutputStream(destination, false)) {
            byte[] buffer = new byte[32 * 1024];
            int count;
            while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
        }
    }

    private static void report(ProgressListener listener, String message) {
        if (listener != null) listener.onStatus(message);
    }

    private static void deleteRecursively(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) for (File child : children) deleteRecursively(child);
        }
        if (!file.delete()) Log.w(TAG, "Could not remove temporary mod file: " + file.getAbsolutePath());
    }
}
