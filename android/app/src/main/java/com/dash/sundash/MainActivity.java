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

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WebView web = new WebView(this);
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
        });
        setContentView(web);
        web.loadUrl(HOME);
    }

    public class SunDashBridge {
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
        super.onBackPressed();
    }
}
