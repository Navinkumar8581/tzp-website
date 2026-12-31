package com.techzenpathshala.app;

import android.content.Context;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        CookieManager.getInstance().setAcceptCookie(true);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
            webView.addJavascriptInterface(new Object() {
                @JavascriptInterface
                public void print() {
                    runOnUiThread(() -> {
                        PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                        if (pm != null) {
                            pm.print(
                                "Tech Zen Pathshala",
                                webView.createPrintDocumentAdapter("TZP_Document"),
                                new PrintAttributes.Builder().build()
                            );
                        }
                    });
                }
            }, "AndroidPrint");
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().evaluateJavascript(
                "if (window.AndroidPrint) { window.print = function() { window.AndroidPrint.print(); }; }",
                null
            );
        }
    }
}
