package com.google.androidbrowserhelper.trusted; // restrictToPackageForTesting is only visible from here

import android.app.Application;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import io.github.lordzsx.myzord.Direct;
import io.github.lordzsx.myzord.Twin;
import io.github.lordzsx.myzord.UpdateJob;
import java.util.Arrays;
import java.util.List;

/**
 * Picks the browser engine that My Zord runs on. The library takes the phone's default
 * browser, but Samsung Internet, Firefox and Edge report site notifications as blocked
 * inside an app. When the default is one of those, use Chrome if the phone has it.
 * See trusted-web-activity-browser-support.md in GoogleChrome/android-browser-helper.
 */
public class MyZordApp extends Application {
    private static final String CHROME = "com.android.chrome";
    private static final List<String> CAN_NOTIFY = Arrays.asList(CHROME, "com.brave.browser", "com.vivaldi.browser");

    @Override
    public void onCreate() {
        super.onCreate();
        UpdateJob.start(this);
        Twin.warn(this);
        Direct.start(this);
        PackageManager pm = getPackageManager();
        TwaProviderPicker.Action usual = TwaProviderPicker.pickProvider(pm);
        if (usual.launchMode == TwaProviderPicker.LaunchMode.TRUSTED_WEB_ACTIVITY && CAN_NOTIFY.contains(usual.provider)) return;
        // Not installed, or switched off: leave the usual choice alone.
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.fromParts("http", "", null))
                .addCategory(Intent.CATEGORY_BROWSABLE).setPackage(CHROME);
        List<ResolveInfo> found = pm.queryIntentActivities(open, PackageManager.MATCH_DEFAULT_ONLY);
        if (found.isEmpty()) return;
        TwaProviderPicker.restrictToPackageForTesting(CHROME);
        if (TwaProviderPicker.pickProvider(pm).launchMode != TwaProviderPicker.LaunchMode.TRUSTED_WEB_ACTIVITY) {
            TwaProviderPicker.restrictToPackageForTesting(null);
        }
    }
}
