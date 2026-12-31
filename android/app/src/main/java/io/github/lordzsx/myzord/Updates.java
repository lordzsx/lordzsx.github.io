package io.github.lordzsx.myzord;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BooleanSupplier;
import java.util.function.IntConsumer;

/**
 * What the app knows about newer versions of itself. The site announces the newest one in /my-zord.json;
 * UpdateActivity offers it when the app opens, and UpdateJob installs it while the phone lies unused.
 * The file goes straight from the network into Android's own installer: nothing is left in the phone's
 * storage, and Android refuses any file not signed with this app's key.
 */
public final class Updates {
    static final String LOG = "MyZordUpdate";
    private static final String SITE = "https://lordzsx.github.io/";
    private static final String CHANNEL = "updates";
    private static final String QUIET = "updates_progress";
    private static final int NOTE = 72;
    private static final int PROGRESS = 74; // 73 is Twin's
    private static final int BIGGEST = 60 << 20;
    /** After "Later", the same version is offered again a day on. */
    private static final long ASK_AGAIN = TimeUnit.DAYS.toMillis(1);
    private static final AtomicBoolean busy = new AtomicBoolean();

    private Updates() {}

    /** One announced version. */
    static final class Offer {
        final long code, size;
        final String name, apk, sha256;
        final List<String> notes = new ArrayList<>();
        final boolean must;

        Offer(JSONObject said) throws JSONException {
            code = said.getLong("versionCode");
            name = said.optString("versionName");
            size = said.getLong("size");
            sha256 = said.getString("sha256");
            apk = said.optString("apkUrl", SITE + "my-zord.apk");
            must = said.optBoolean("forceUpdate");
            JSONArray all = said.optJSONArray("releaseNotes");
            for (int i = 0; all != null && i < all.length(); i++) notes.add(all.getString(i));
        }
    }

    static SharedPreferences seen(Context c) { return c.getSharedPreferences("updates", Context.MODE_PRIVATE); }

    static long installed(Context c) {
        try {
            PackageInfo me = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? me.getLongVersionCode() : me.versionCode;
        } catch (PackageManager.NameNotFoundException never) { return Long.MAX_VALUE; }
    }

    /** Asks the site, and remembers the answer for the next opening. Null when this is the newest version. */
    static Offer latest(Context c) throws IOException, JSONException {
        String said = read(SITE + "my-zord.json");
        Offer offer = new Offer(new JSONObject(said));
        seen(c).edit().putString("offer", said).apply();
        return offer.code > installed(c) ? offer : null;
    }

    /** The newer version last heard of, or null. */
    static Offer remembered(Context c) {
        String said = seen(c).getString("offer", null);
        if (said == null) return null;
        try {
            Offer offer = new Offer(new JSONObject(said));
            return offer.code > installed(c) ? offer : null;
        } catch (JSONException broken) { return null; }
    }

    /** Whether the window should open for it now. */
    public static boolean due(Context c) {
        Offer offer = remembered(c);
        return offer != null && (offer.must || System.currentTimeMillis() - seen(c).getLong("at" + offer.code, 0) > ASK_AGAIN);
    }

    /** Whether the version now installed is no longer accepted. */
    public static boolean must(Context c) {
        Offer offer = remembered(c);
        return offer != null && offer.must;
    }

    /** Asks the site away from the screen, then answers on whatever thread it is. */
    public static void look(Context c, Runnable then) {
        Context app = c.getApplicationContext();
        new Thread(() -> {
            try { if (latest(app) != null && due(app)) then.run(); }
            catch (Exception e) { Log.w(LOG, "Not checked: " + e); }
        }, "update-look").start();
    }

    static void shown(Context c, Offer offer) { seen(c).edit().putLong("at" + offer.code, System.currentTimeMillis()).apply(); }

    /** The phone's own switch, "Install unknown apps", for this app. */
    static boolean mayInstall(Context c) { return Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls(); }

    static boolean mayAlone(Context c) { return Build.VERSION.SDK_INT >= 31 && mayInstall(c); }

    /** Downloads the version, checks it and hands it to Android, whose answer reaches UpdateJob.Result. */
    static void install(Context c, Offer offer, BooleanSupplier stop, IntConsumer percent) throws Exception {
        if (!busy.compareAndSet(false, true)) throw new IOException("already at it");
        try { fetch(c, offer, stop, percent); } finally { busy.set(false); }
    }

    private static void fetch(Context c, Offer offer, BooleanSupplier stop, IntConsumer percent) throws Exception {
        if (offer.size <= 0 || offer.size > BIGGEST) throw new IOException("size " + offer.size);
        URL from = new URL(offer.apk + (offer.apk.contains("?") ? "&" : "?") + "v=" + offer.code); // steps past an older copy kept on the way
        if (!"https".equals(from.getProtocol())) throw new IOException("not https");
        PackageInstaller installer = c.getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo old : installer.getMySessions()) { // an earlier download that came to nothing
            try { installer.abandonSession(old.getSessionId()); } catch (RuntimeException gone) { /* already over */ }
        }
        PackageInstaller.SessionParams how = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        how.setAppPackageName(c.getPackageName());
        how.setSize(offer.size);
        if (Build.VERSION.SDK_INT >= 31) how.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(how);
        boolean handed = false;
        try (PackageInstaller.Session session = installer.openSession(id)) {
            MessageDigest sum = MessageDigest.getInstance("SHA-256");
            long got = 0;
            int told = -1;
            HttpURLConnection web = open(from);
            try (InputStream in = web.getInputStream(); OutputStream out = session.openWrite("my-zord.apk", 0, offer.size)) {
                byte[] part = new byte[65536];
                for (int n; (n = in.read(part)) > 0; ) {
                    if (stop.getAsBoolean()) throw new IOException("stopped");
                    if ((got += n) > offer.size) throw new IOException("longer than announced");
                    out.write(part, 0, n);
                    sum.update(part, 0, n);
                    int now = (int) (got * 100 / offer.size);
                    if (now != told) percent.accept(told = now);
                }
                session.fsync(out);
            } finally { web.disconnect(); }
            if (got != offer.size || !hex(sum.digest()).equalsIgnoreCase(offer.sha256)) throw new IOException("not the announced file");
            if (stop.getAsBoolean()) throw new IOException("stopped");
            Intent result = new Intent(c, UpdateJob.Result.class).putExtra("version", offer.code);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getBroadcast(c, id, result, flags).getIntentSender());
            handed = true;
            Log.i(LOG, "Version " + offer.code + " handed to Android");
        } finally {
            if (!handed) installer.abandonSession(id);
        }
    }

    private static HttpURLConnection open(URL address) throws IOException {
        HttpURLConnection web = (HttpURLConnection) address.openConnection();
        web.setConnectTimeout(20_000);
        web.setReadTimeout(30_000);
        web.setUseCaches(false);
        if (web.getResponseCode() != 200) { web.disconnect(); throw new IOException(address + " " + web.getResponseCode()); }
        return web;
    }

    private static String read(String address) throws IOException {
        HttpURLConnection web = open(new URL(address));
        try (InputStream in = web.getInputStream()) {
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] part = new byte[4096];
            for (int n; (n = in.read(part)) > 0; ) {
                all.write(part, 0, n);
                if (all.size() > 65536) throw new IOException("too long");
            }
            return all.toString("UTF-8");
        } finally { web.disconnect(); }
    }

    private static String hex(byte[] bytes) {
        StringBuilder out = new StringBuilder();
        for (byte b : bytes) out.append(Character.forDigit((b >> 4) & 15, 16)).append(Character.forDigit(b & 15, 16));
        return out.toString();
    }

    /** "A newer version is ready": opens the window. */
    static void tell(Context c, Offer offer) {
        shown(c, offer);
        note(c, NOTE, new NotificationCompat.Builder(c, CHANNEL)
                .setContentTitle(c.getString(R.string.update_ready))
                .setContentText(offer.notes.isEmpty() ? c.getString(R.string.update_tap) : offer.notes.get(0))
                .setContentIntent(leads(c, new Intent(c, UpdateActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP))));
    }

    /** The app closed to be replaced while its owner was watching: a way back in. */
    static void done(Context c) {
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (open != null) note(c, NOTE, new NotificationCompat.Builder(c, CHANNEL)
                .setContentTitle(c.getString(R.string.update_done))
                .setContentText(c.getString(R.string.update_open))
                .setContentIntent(leads(c, open)));
    }

    static void progress(Context c, int percent) {
        note(c, PROGRESS, new NotificationCompat.Builder(c, QUIET)
                .setContentTitle(c.getString(R.string.update_loading, percent))
                .setProgress(100, percent, false).setOngoing(true).setOnlyAlertOnce(true));
    }

    static void clear(Context c, boolean all) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        manager.cancel(PROGRESS);
        if (all) manager.cancel(NOTE);
    }

    private static PendingIntent leads(Context c, Intent to) {
        return PendingIntent.getActivity(c, NOTE, to, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void note(Context c, int id, NotificationCompat.Builder n) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, c.getString(R.string.updates), NotificationManager.IMPORTANCE_DEFAULT));
            manager.createNotificationChannel(new NotificationChannel(QUIET, c.getString(R.string.updates_progress), NotificationManager.IMPORTANCE_LOW));
        }
        Notification out = n.setSmallIcon(R.drawable.ic_notification).setColor(c.getColor(R.color.zord)).setAutoCancel(true).build();
        manager.notify(id, out);
    }
}
