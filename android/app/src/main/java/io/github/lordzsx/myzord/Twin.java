package io.github.lordzsx.myzord;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import java.util.concurrent.TimeUnit;

/**
 * A copy of My Zord that a browser put on the phone ("Install app" there). While it exists, Chrome hands
 * it every notification of the site and this app hears nothing, so calls never ring here
 * (NotificationPlatformBridge.displayNotificationInternal in Chromium). Only the owner can remove it.
 */
public final class Twin {
    private static final int NOTE = 73;
    private static final String CHANNEL = "setup";
    private static final long ASK_AGAIN = TimeUnit.DAYS.toMillis(1);

    private Twin() { }

    /** The copy's package, or null. */
    static String find(Context c) {
        Intent site = new Intent(Intent.ACTION_VIEW, Uri.parse(c.getString(R.string.launch_url))).addCategory(Intent.CATEGORY_BROWSABLE);
        for (ResolveInfo found : c.getPackageManager().queryIntentActivities(site, PackageManager.MATCH_ALL)) {
            if (found.activityInfo.packageName.startsWith("org.chromium.webapk")) return found.activityInfo.packageName;
        }
        return null;
    }

    static Intent remove(String copy) { return new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + copy)); }

    /** For MyZordApp, each time the app wakes up. */
    public static void warn(Context c) {
        try {
            NotificationManager manager = c.getSystemService(NotificationManager.class);
            if (manager == null) return;
            String copy = find(c);
            if (copy == null) { manager.cancel(NOTE); return; }
            SharedPreferences seen = c.getSharedPreferences("twin", Context.MODE_PRIVATE);
            if (!manager.areNotificationsEnabled() || System.currentTimeMillis() - seen.getLong("at", 0) < ASK_AGAIN) return;
            seen.edit().putLong("at", System.currentTimeMillis()).apply();
            if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(new NotificationChannel(CHANNEL, c.getString(R.string.setup), NotificationManager.IMPORTANCE_HIGH));
            PendingIntent open = PendingIntent.getActivity(c, NOTE, new Intent(c, CallSetupActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            manager.notify(NOTE, new NotificationCompat.Builder(c, CHANNEL)
                    .setSmallIcon(R.drawable.ic_notification).setColor(c.getColor(R.color.zord))
                    .setContentTitle(c.getString(R.string.twin_title)).setContentText(c.getString(R.string.twin_about))
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(c.getString(R.string.twin_about)))
                    .setPriority(NotificationCompat.PRIORITY_HIGH).setDefaults(NotificationCompat.DEFAULT_ALL)
                    .setAutoCancel(true).setContentIntent(open).build());
        } catch (RuntimeException refused) { Log.w("MyZord", "twin", refused); }
    }
}
