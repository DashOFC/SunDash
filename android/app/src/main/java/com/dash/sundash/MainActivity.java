package com.dash.sundash;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.CookieManager;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.graphics.Color;

public class MainActivity extends Activity {
    private static final String HOME = "https://sundash.vercel.app/";
    private WebView web;
    private LinearLayout accountToolbar;
    private String pendingSharedUrl = "";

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
        backToSunDash.setText("← Voltar");
        backToSunDash.setAllCaps(false);
        accountToolbar.addView(backToSunDash, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));

        Button shareLink = new Button(this);
        shareLink.setText("Compartilhar link");
        shareLink.setAllCaps(false);
        accountToolbar.addView(shareLink, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));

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
                if (host.equals("sundash.vercel.app") || host.equals("accounts.innersloth.com")) return false;
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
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
            }
        });

        backToSunDash.setOnClickListener(v -> web.loadUrl(HOME));
        shareLink.setOnClickListener(v -> shareCurrentAccountUrl());

        root.addView(accountToolbar, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        root.addView(web, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
        web.loadUrl(HOME);
    }

    private void updateAccountToolbar(String url) {
        Uri uri = Uri.parse(url == null ? "" : url);
        String host = uri.getHost() == null ? "" : uri.getHost();
        accountToolbar.setVisibility("accounts.innersloth.com".equals(host) ? View.VISIBLE : View.GONE);
    }

    private void shareCurrentAccountUrl() {
        String url = web == null ? null : web.getUrl();
        if (url == null || !"accounts.innersloth.com".equals(Uri.parse(url).getHost())) return;
        Intent share = new Intent(Intent.ACTION_SEND);
        share.setType("text/plain");
        share.putExtra(Intent.EXTRA_TEXT, url);
        startActivity(Intent.createChooser(share, "Compartilhar link com SunDash"));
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

    private void deliverSharedUrl() {
        if (web == null || pendingSharedUrl.isEmpty()) return;
        String shared = pendingSharedUrl;
        pendingSharedUrl = "";
        String quoted = org.json.JSONObject.quote(shared);
        web.evaluateJavascript(
            "if (window.SunDashReceiveSharedUrl) window.SunDashReceiveSharedUrl(" + quoted + ");",
            null
        );
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String shared = readSharedUrl(intent);
        if (!shared.isEmpty()) {
            pendingSharedUrl = shared;
            web.loadUrl(HOME);
        }
    }

    public class SunDashBridge {
        @JavascriptInterface
        public String getSharedUrl() {
            String shared = pendingSharedUrl;
            pendingSharedUrl = "";
            return shared;
        }

        @JavascriptInterface
        public String openAmongUs() {
            try {
                if (getPackageManager().getLaunchIntentForPackage("com.innersloth.spacemafia") == null) {
                    return "not_installed";
                }
                Intent launch = new Intent(MainActivity.this, FusionLaunchActivity.class);
                startActivity(launch);
                return "loader_opened";
            } catch (Exception error) {
                return "launch_failed";
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
            return;
        }
        super.onBackPressed();
    }
}
