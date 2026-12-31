package com.techzenpathshala.app;

import android.os.Bundle;
import android.webkit.CookieManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        CookieManager.getInstance().setAcceptCookie(true);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            CookieManager.getInstance().setAcceptThirdPartyCookies(this.bridge.getWebView(), true);
        }
    }
}
