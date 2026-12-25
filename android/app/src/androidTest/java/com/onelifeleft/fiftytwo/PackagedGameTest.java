package com.onelifeleft.fiftytwo;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.InputStream;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class PackagedGameTest {
    @Test
    public void gameIsBundledForOfflinePlay() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        assertEquals("52!", app.getString(R.string.app_name));
        for (String name : new String[]{"index.html", "game.html", "js/pips.js", "js/app-shell.js",
                "js/pips-fx.js", "js/pips-items.js", "js/pips-backs.js", "images/fonts/fredoka.woff2"}) {
            try (InputStream asset = app.getAssets().open("public/" + name)) {
                assertTrue(name, asset.read() >= 0);
            }
        }
    }
}
