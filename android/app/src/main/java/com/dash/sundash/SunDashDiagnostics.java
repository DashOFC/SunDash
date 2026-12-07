package com.dash.sundash;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.util.Log;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.List;

public final class SunDashDiagnostics {
    private static final String TAG = "SunDashDiag";
    private static final String PREFS = "sundash-diagnostics";

    private SunDashDiagnostics() {}

    public static void mark(Context context, String stage, String detail) {
        String safe = detail == null ? "" : detail;
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString("last_stage", stage)
                .putString("last_detail", safe)
                .putLong("last_time", System.currentTimeMillis())
                .apply();
        Log.i(TAG, stage + (safe.isEmpty() ? "" : ": " + safe));
    }

    public static String buildReport(Context context) {
        StringBuilder out = new StringBuilder();
        out.append("SUNDASH DIAGNOSTIC REPORT · SCHEMA 1.2.9\n");
        out.append("Generated: ").append(new java.util.Date()).append('\n');
        out.append("Android: ").append(Build.VERSION.RELEASE).append(" (API ").append(Build.VERSION.SDK_INT).append(")\n");
        out.append("ABI: ").append(Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "unknown").append('\n');
        try {
            PackageInfo app = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            out.append("SunDash: ").append(app.versionName).append(" (").append(app.versionCode).append(")\n");
        } catch (Exception e) { out.append("SunDash version: unavailable\n"); }
        try {
            PackageInfo game = context.getPackageManager().getPackageInfo("com.innersloth.spacemafia", 0);
            out.append("Among Us: installed, versionName=").append(game.versionName).append(", versionCode=").append(game.versionCode).append('\n');
        } catch (Exception e) { out.append("Among Us: NOT FOUND / package visibility blocked\n"); }

        android.content.SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        out.append("\nLAST SUN DASH STAGE\n");
        out.append("Stage: ").append(prefs.getString("last_stage", "not recorded")).append('\n');
        out.append("Detail: ").append(prefs.getString("last_detail", "—")).append('\n');
        long when = prefs.getLong("last_time", 0);
        out.append("Time: ").append(when == 0 ? "—" : new java.util.Date(when)).append('\n');

        out.append("\nRUNTIME FILE SCAN\n");
        File ext = context.getExternalFilesDir(null);
        File internal = context.getFilesDir();
        out.append("External app data root: ").append(ext == null ? "unavailable" : ext.getAbsolutePath()).append('\n');
        out.append("Internal app data root: ").append(internal.getAbsolutePath()).append('\n');
        if (ext != null) scan(ext, out, 0);
        if (internal != null && (ext == null || !internal.equals(ext))) scan(internal, out, 0);

        out.append("\nBEPINEX LOG (last 180 lines)\n");
        File log = ext == null ? null : findLog(ext, 0);
        if (log == null) log = findLog(internal, 0);
        if (log == null) out.append("LogOutput.log / LogOutput.txt not found\n");
        else {
            out.append("Path: ").append(log.getAbsolutePath()).append('\n');
            appendTail(log, out, 180);
        }

        out.append("\nANDROID LOGCAT (filtered, last 250 lines)\n");
        appendLogcat(out);
        if (out.length() > 45000) return out.substring(0, 45000) + "\n[report truncated]";
        return out.toString();
    }

    private static void scan(File dir, StringBuilder out, int depth) {
        if (dir == null || depth > 7) return;
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            String n = f.getName().toLowerCase(java.util.Locale.ROOT);
            if (f.isDirectory()) {
                if (depth < 5 && (n.contains("bepinex") || n.contains("fusion") || n.equals("dotnet") || n.equals("plugins"))) {
                    out.append("DIR ").append(f.getAbsolutePath()).append('\n');
                }
                scan(f, out, depth + 1);
            } else if (n.equals("libcoreclr.so") || n.equals("libdobby.so") ||
                    n.equals("bepinex.unity.il2cpp.dll") || n.equals("il2cppinterop.runtime.dll") ||
                    n.equals("cpp2il.core.dll") || n.equals("0harmony.dll") ||
                    n.equals("logoutput.log") || n.equals("logoutput.txt") || n.endsWith(".dll")) {
                out.append(f.isFile() ? "FILE " : "MISSING ").append(f.getAbsolutePath())
                        .append(" (").append(f.length()).append(" bytes)\n");
            }
        }
    }

    private static File findLog(File dir, int depth) {
        if (dir == null || depth > 8) return null;
        File[] files = dir.listFiles();
        if (files == null) return null;
        for (File f : files) {
            if (f.isFile() && (f.getName().equalsIgnoreCase("LogOutput.log") || f.getName().equalsIgnoreCase("LogOutput.txt"))) return f;
            if (f.isDirectory()) {
                File found = findLog(f, depth + 1);
                if (found != null) return found;
            }
        }
        return null;
    }

    private static void appendTail(File file, StringBuilder out, int maxLines) {
        try (BufferedReader reader = new BufferedReader(new java.io.FileReader(file))) {
            List<String> lines = new ArrayList<>();
            String line;
            while ((line = reader.readLine()) != null) {
                lines.add(line);
                if (lines.size() > maxLines) lines.remove(0);
            }
            for (String value : lines) out.append(value).append('\n');
        } catch (Exception e) { out.append("Could not read BepInEx log: ").append(e).append('\n'); }
    }

    private static void appendLogcat(StringBuilder out) {
        Process process = null;
        try {
            process = Runtime.getRuntime().exec(new String[]{"logcat", "-d", "-v", "time", "-t", "1800"});
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(process.getInputStream()))) {
                String line;
                int count = 0;
                while ((line = reader.readLine()) != null) {
                    String lower = line.toLowerCase(java.util.Locale.ROOT);
                    if (lower.contains("sundash") || lower.contains("fusioncore") || lower.contains("bepinex") ||
                            lower.contains("il2cpp") || lower.contains("coreclr") || lower.contains("dobby")) {
                        out.append(line).append('\n');
                        if (++count >= 250) break;
                    }
                }
            }
            process.destroy();
        } catch (Exception e) {
            out.append("Logcat unavailable: ").append(e.getClass().getSimpleName()).append('\n');
            if (process != null) process.destroy();
        }
    }
}
