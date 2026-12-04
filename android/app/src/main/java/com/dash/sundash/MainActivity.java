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

public class MainActivity extends Activity {
    private static final String HOME = "https://sundash.vercel.app/";
    private WebView web;
    private String pendingSharedUrl = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        pendingSharedUrl = readSharedUrl(getIntent());
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new SunDashBridge(), "SunDashNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost() == null ? "" : uri.getHost();
                if (host.equals("sundash.vercel.app")) return false;
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                deliverSharedUrl();
            }
        });
        setContentView(web);
        web.loadUrl(HOME);
    }

    private String readSharedUrl(Intent intent) {
        if (intent == null) return "";
        String action = intent.getAction();
        if (Intent.ACTION_SEND.equals(action)) {
            CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            return text == null ? "" : text.toString().trim();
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
            deliverSharedUrl();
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
                Intent launch = getPackageManager().getLaunchIntentForPackage("com.innersloth.spacemafia");
                if (launch == null) return "not_installed";
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(launch);
                return "opened";
            } catch (Exception error) {
                return "not_installed";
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
