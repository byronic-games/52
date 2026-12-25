package com.onelifeleft.fiftytwo;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        super.onCreate(savedInstanceState);
        if (getBridge() == null) return;
        WebView table = getBridge().getWebView();
        table.setBackgroundColor(getColor(R.color.pips_sky));
        // The game's own history closes sheets and returns to the previous view.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (table.canGoBack()) table.goBack();
                else moveTaskToBack(true);
            }
        });
    }
}
