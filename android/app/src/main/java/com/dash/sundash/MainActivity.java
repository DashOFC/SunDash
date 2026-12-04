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
        // Keep Android's normal back behavior for now.
        super.onBackPressed();
    }
}
