package com.dash.sundash;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.CookieManager;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.graphics.Color;

public class MainActivity extends Activity {
    private static final String HOME = "https://sundash.vercel.app/";
    private static final String HOME_HOST = "sundash.vercel.app";
    private static final String ACCOUNT_HOST = "accounts.innersloth.com";
    private WebView web;
    private LinearLayout accountToolbar;
    private String pendingSharedUrl = "";
    private String pendingAccountReturnUrl = "";
    private int sharedDeliveryAttempts = 0;
    private boolean updateCheckStarted = false;
    private boolean updateRequired = false;
    private String requiredVersion = "";
    private String requiredApkUrl = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        pendingSharedUrl = readSharedUrl(getIntent());

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(8, 13, 27));

        accountToolbar = new LinearLayout(this);
        accountToolbar.setOrientation(LinearLayout.HORIZONTAL);
        accountToolbar.setPadding(12, 8, 12, 8);
        accountToolbar.setBackgroundColor(Color.rgb(15, 31, 51));
        accountToolbar.setVisibility(View.GONE);

        Button backToSunDash = new Button(this);
        backToSunDash.setText("← Voltar ao SunDash");
        backToSunDash.setAllCaps(false);
        accountToolbar.addView(backToSunDash, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new SunDashBridge(), "SunDashNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost() == null ? "" : uri.getHost();
                if (host.equals(HOME_HOST) || host.equals(ACCOUNT_HOST)) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                    // Keep the user in SunDash if the device has no app for this URL.
                }
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                updateAccountToolbar(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                updateAccountToolbar(url);
                deliverSharedUrl();
                deliverAccountReturnUrl(url);
                deliverPendingAccountReturnUrl();
                checkForSunDashUpdateAfterSplash();
            }
        });

        backToSunDash.setOnClickListener(v -> returnToSunDash());

        root.addView(accountToolbar, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        root.addView(web, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
        web.loadUrl(HOME);
    }


    private void checkForSunDashUpdateAfterSplash() {
        if (updateCheckStarted) return;
        updateCheckStarted = true;
        // The website splash screen hides itself after two seconds. Check only after it has finished.
        web.postDelayed(() -> new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                URL url = new URL("https://sundash.vercel.app/version.json?nativeCheck=" + System.currentTimeMillis());
                connection = (HttpURLConnection) url.openConnection();
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(10000);
                connection.setReadTimeout(10000);
                connection.setUseCaches(false);
                connection.setRequestProperty("Cache-Control", "no-cache");
                try (InputStream input = connection.getInputStream();
                     ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                    byte[] buffer = new byte[4096];
                    int count;
                    while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                    JSONObject info = new JSONObject(output.toString(StandardCharsets.UTF_8.name()));
                    String latestVersion = info.optString("version", "").trim();
                    String apkUrl = info.optString("apkUrl",
                        "https://github.com/DashOFC/SunDash/releases/download/latest-apk/app-debug.apk").trim();
                    String installedVersion = getPackageManager()
                        .getPackageInfo(getPackageName(), 0).versionName;
                    if (!latestVersion.isEmpty() && compareVersions(latestVersion, installedVersion) > 0) {
                        runOnUiThread(() -> showSunDashUpdateDialog(latestVersion, apkUrl));
                    }
                }
            } catch (Exception ignored) {
                // Do not block launcher usage if the update service is temporarily unavailable.
            } finally {
                if (connection != null) connection.disconnect();
            }
        }).start(), 2400);
    }

    private int compareVersions(String first, String second) {
        String[] a = first.split("\\.");
        String[] b = (second == null ? "" : second).split("\\.");
        for (int i = 0; i < Math.max(a.length, b.length); i++) {
            int av = i < a.length ? parseVersionPart(a[i]) : 0;
            int bv = i < b.length ? parseVersionPart(b[i]) : 0;
            if (av != bv) return av > bv ? 1 : -1;
        }
        return 0;
    }

    private int parseVersionPart(String part) {
        try {
            String digits = part.replaceAll("[^0-9].*$", "");
            return digits.isEmpty() ? 0 : Integer.parseInt(digits);
        } catch (Exception ignored) {
            return 0;
        }
    }

    private void showSunDashUpdateDialog(String latestVersion, String apkUrl) {
        if (isFinishing() || isDestroyed()) return;
        updateRequired = true;
        requiredVersion = latestVersion;
        requiredApkUrl = apkUrl;
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("Atualização obrigatória")
            .setMessage("O SunDash " + latestVersion + " é necessário para continuar.\\n\\nInstale a atualização para voltar a usar o launcher. Você não precisa desinstalar a versão atual.")
            .setCancelable(false)
            .setPositiveButton("Baixar e instalar", (d, which) -> {
                try {
                    Intent download = new Intent(Intent.ACTION_VIEW, Uri.parse(requiredApkUrl));
                    startActivity(download);
                } catch (Exception ignored) {
                    android.widget.Toast.makeText(this, "Não foi possível abrir o download. Tente novamente.", android.widget.Toast.LENGTH_LONG).show();
                    web.postDelayed(() -> showSunDashUpdateDialog(requiredVersion, requiredApkUrl), 500);
                }
            })
            .setNegativeButton("Fechar aplicativo", (d, which) -> finish())
            .create();
        dialog.setCanceledOnTouchOutside(false);
        dialog.show();
    }

    private boolean isInstalledVersionAtLeast(String targetVersion) {
        try {
            String installed = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            return compareVersions(installed, targetVersion) >= 0;
        } catch (Exception ignored) {
            return false;
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Android may keep this Activity alive while the package installer replaces the APK.
        // Re-read the installed package version before showing the mandatory dialog again.
        if (updateRequired && isInstalledVersionAtLeast(requiredVersion)) {
            updateRequired = false;
            requiredVersion = "";
            requiredApkUrl = "";
            updateCheckStarted = false;
            return;
        }
        if (updateRequired && !isFinishing() && web != null) {
            web.postDelayed(() -> {
                if (updateRequired && !isInstalledVersionAtLeast(requiredVersion)) {
                    showSunDashUpdateDialog(requiredVersion, requiredApkUrl);
                }
            }, 350);
        }
    }

    private void updateAccountToolbar(String url) {
        Uri uri = Uri.parse(url == null ? "" : url);
        String host = uri.getHost() == null ? "" : uri.getHost();
        accountToolbar.setVisibility(ACCOUNT_HOST.equals(host) ? View.VISIBLE : View.GONE);
    }

    private boolean isAccountManagementPage() {
        if (web == null || web.getUrl() == null) return false;
        return ACCOUNT_HOST.equals(Uri.parse(web.getUrl()).getHost());
    }

    private boolean isSunDashPage() {
        if (web == null || web.getUrl() == null) return false;
        return HOME_HOST.equals(Uri.parse(web.getUrl()).getHost());
    }

    private void returnToSunDash() {
        if (web == null) return;
        pendingSharedUrl = "";
        sharedDeliveryAttempts = 0;
        web.stopLoading();
        web.clearHistory();
        web.loadUrl(HOME);
    }

    private String readSharedUrl(Intent intent) {
        if (intent == null) return "";
        String action = intent.getAction();
        if (Intent.ACTION_SEND.equals(action)) {
            CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (text == null) return "";
            String raw = text.toString().trim();
            for (String part : raw.split("\\s+")) {
                if (part.startsWith("https://accounts.innersloth.com/")) return part;
            }
            return raw;
        }
        if (Intent.ACTION_VIEW.equals(action)) {
            Uri data = intent.getData();
            return data == null ? "" : data.toString();
        }
        return "";
    }

    // Detecta o retorno oficial dentro do WebView e volta ao painel automaticamente.
    // O link fica somente em memória; credenciais e tokens não são persistidos.
    private void deliverAccountReturnUrl(String url) {
        if (url == null || web == null) return;
        Uri uri = Uri.parse(url);
        String host = uri.getHost() == null ? "" : uri.getHost();
        String path = uri.getPath() == null ? "" : uri.getPath();
        if (!ACCOUNT_HOST.equals(host) || !path.startsWith("/account-management")) return;
        if (uri.getQueryParameter("token") == null || uri.getQueryParameter("store") == null) return;
        pendingAccountReturnUrl = url;
        web.loadUrl(HOME);
    }

    private void deliverPendingAccountReturnUrl() {
        if (web == null || pendingAccountReturnUrl.isEmpty() || !isSunDashPage()) return;
        final String returnedUrl = pendingAccountReturnUrl;
        final String quoted = JSONObject.quote(returnedUrl);
        web.evaluateJavascript(
            "(function(){if(typeof window.SunDashReceiveSharedUrl==='function'){window.SunDashReceiveSharedUrl(" + quoted + ");return true;}return false;})()",
            value -> {
                if ("true".equals(value)) pendingAccountReturnUrl = "";
                else web.postDelayed(this::deliverPendingAccountReturnUrl, 300);
            }
        );
    }

    private void deliverSharedUrl() {
        if (web == null || pendingSharedUrl.isEmpty()) return;
        final String shared = pendingSharedUrl;
        final String quoted = org.json.JSONObject.quote(shared);
        web.evaluateJavascript(
            "(function(){if(typeof window.SunDashReceiveSharedUrl==='function'){window.SunDashReceiveSharedUrl(" + quoted + ");return true;}return false;})()",
            value -> {
                if ("true".equals(value)) {
                    pendingSharedUrl = "";
                    sharedDeliveryAttempts = 0;
                } else if (sharedDeliveryAttempts++ < 12) {
                    web.postDelayed(this::deliverSharedUrl, 250);
                }
            }
        );
    }

    private void handleIncomingIntent(Intent intent) {
        String shared = readSharedUrl(intent);
        if (shared.isEmpty()) return;
        pendingSharedUrl = shared;
        sharedDeliveryAttempts = 0;
        if (web == null) return;
        web.stopLoading();
        // The shared link came from an external account page. Remove it from WebView history
        // so Android Back cannot trap the player in the Innersloth redirect chain.
        web.clearHistory();
        if (isSunDashPage()) {
            deliverSharedUrl();
        } else {
            web.loadUrl(HOME);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    public class SunDashBridge {
        @JavascriptInterface
        public String getSharedUrl() {
            return pendingSharedUrl;
        }

        @JavascriptInterface
        public String getInstalledAmongUsVersion() {
            try {
                android.content.pm.PackageInfo info = getPackageManager()
                        .getPackageInfo("com.innersloth.spacemafia", 0);
                return info.versionName == null ? "" : info.versionName;
            } catch (Exception ignored) {
                return "";
            }
        }

        @JavascriptInterface
        public String getSunDashVersion() {
            try {
                android.content.pm.PackageInfo info = getPackageManager()
                        .getPackageInfo(getPackageName(), 0);
                return info.versionName == null ? "" : info.versionName;
            } catch (Exception ignored) {
                return "";
            }
        }

        @JavascriptInterface
        public String openGooglePlayGames() {
            try {
                Intent launch = getPackageManager().getLaunchIntentForPackage("com.google.android.play.games");
                if (launch != null) {
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(launch);
                    return "opened";
                }
                Intent store = new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.play.games"));
                startActivity(store);
                return "store_opened";
            } catch (Exception ignored) { return "unavailable"; }
        }

        @JavascriptInterface
        public void openInnerslothAccounts() {
            runOnUiThread(() -> { if (web != null) web.loadUrl("https://accounts.innersloth.com/account-management?store=google"); });
        }

        @JavascriptInterface
        public String openAmongUs(String selectedModsJson) {
            return startAmongUsWithMods(selectedModsJson);
        }

        @JavascriptInterface
        public String openAmongUs() {
            return startAmongUsWithMods("[]");
        }

        @JavascriptInterface
        public String stopAmongUs() {
            try {
                ActivityManager manager = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
                if (manager != null) {
                    manager.killBackgroundProcesses("com.innersloth.spacemafia");
                }
                SunDashDiagnostics.mark(MainActivity.this, "stop_game_requested", "Requested Android to stop Among Us while it is in the background");
                return "stop_requested";
            } catch (Exception error) {
                SunDashDiagnostics.mark(MainActivity.this, "stop_game_error", error.toString());
                return "stop_failed";
            }
        }

        @JavascriptInterface
        public String getLoaderStatus() {
            try {
                org.json.JSONArray components = new org.json.JSONArray();
                boolean bepinex = hasBundledAsset("BepInEx-arm64.zip");
                boolean dotnet = hasBundledAsset("dotnet-arm64.zip");
                boolean mono = hasBundledAsset("il2cpp2mono-arm64.zip");
                File nativeDir = new File(getApplicationInfo().nativeLibraryDir);
                boolean dobby = new File(nativeDir, "libdobby.so").isFile();
                boolean coreclr = new File(nativeDir, "libcoreclr.so").isFile();
                addComponent(components, "BepInEx IL2CPP", bepinex);
                addComponent(components, ".NET ARM64", dotnet);
                addComponent(components, "Il2Cpp2Mono (alternativo)", mono);
                addComponent(components, "Dobby ARM64", dobby);
                addComponent(components, "CoreCLR ARM64", coreclr);
                JSONObject result = new JSONObject();
                result.put("ready", bepinex && dotnet && dobby && coreclr);
                result.put("components", components);
                return result.toString();
            } catch (Exception error) {
                return "{\"ready\":false,\"components\":[]}";
            }
        }

        private boolean hasBundledAsset(String name) {
            try (InputStream input = getAssets().open(name)) {
                return input.read() >= 0;
            } catch (Exception ignored) {
                return false;
            }
        }

        private void addComponent(org.json.JSONArray components, String name, boolean ok) throws Exception {
            JSONObject item = new JSONObject();
            item.put("name", name);
            item.put("ok", ok);
            components.put(item);
        }

        @JavascriptInterface
        public void exportDiagnostics() {
            runOnUiThread(() -> {
                String report = SunDashDiagnostics.buildReport(MainActivity.this);
                Intent share = new Intent(Intent.ACTION_SEND);
                share.setType("text/plain");
                share.putExtra(Intent.EXTRA_SUBJECT, "SunDash - Relatório de diagnóstico");
                share.putExtra(Intent.EXTRA_TEXT, report);
                startActivity(Intent.createChooser(share, "Enviar diagnóstico do SunDash"));
            });
        }
    }

    private String startAmongUsWithMods(String selectedModsJson) {
        SunDashDiagnostics.mark(this, "launcher_request", "Opening FusionCore bootstrap");
        try {
            if (getPackageManager().getLaunchIntentForPackage("com.innersloth.spacemafia") == null) {
                return "not_installed";
            }
            Intent launch = new Intent(MainActivity.this, FusionLaunchActivity.class);
            launch.putExtra(FusionLaunchActivity.EXTRA_SELECTED_MODS, selectedModsJson == null ? "[]" : selectedModsJson);
            startActivity(launch);
            SunDashDiagnostics.mark(this, "bootstrap_activity_started", "FusionLaunchActivity accepted launch request");
            return "loader_opened";
        } catch (Exception error) {
            SunDashDiagnostics.mark(this, "launcher_error", error.toString());
            try {
                Intent direct = getPackageManager().getLaunchIntentForPackage("com.innersloth.spacemafia");
                if (direct != null) {
                    direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(direct);
                    SunDashDiagnostics.mark(this, "game_direct_fallback", "FusionCore activity could not start; opened official game without mods: " + error);
                    return "opened";
                }
            } catch (Exception fallbackError) {
                SunDashDiagnostics.mark(this, "game_direct_fallback_failed", fallbackError.toString());
            }
            return "launch_failed";
        }
    }

    @Override
    public void onBackPressed() {
        if (isAccountManagementPage()) {
            returnToSunDash();
            return;
        }
        if (web != null && web.canGoBack()) {
            web.goBack();
            return;
        }
        super.onBackPressed();
    }
}
