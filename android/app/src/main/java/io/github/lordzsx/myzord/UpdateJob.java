package io.github.lordzsx.myzord;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.TimeUnit;

/**
 * Keeps the app itself up to date. A few times a day it reads /my-zord.json on the site; when that names
 * a newer version, it downloads /my-zord.apk and hands it to Android, which refuses anything not signed
 * with this app's own key. From Android 12 on, an app whose owner once allowed it to install
 * apps may update itself without asking, so that waits for a dark, silent screen: installing closes the app.
 * Until then, and on older phones, a notification asks; its first tap leads through that permission.
 */
public class UpdateJob extends JobService {
    private static final String SITE = "https://lordzsx.github.io/";
    private static final String LOG = "MyZordUpdate";
    private static final String CHANNEL = "updates";
    private static final int JOB = 71;
    private static final int NOTE = 72;
    private static final int BIGGEST = 60 << 20;
    private static final long ASK_AGAIN = TimeUnit.DAYS.toMillis(3);
    private volatile boolean stopped;

    private static void schedule(Context c) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (jobs == null || jobs.getPendingJob(JOB) != null) return;
        jobs.schedule(new JobInfo.Builder(JOB, new ComponentName(c, UpdateJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(TimeUnit.HOURS.toMillis(6))
                .setBackoffCriteria(TimeUnit.MINUTES.toMillis(20), JobInfo.BACKOFF_POLICY_LINEAR)
                .setPersisted(true)
                .build());
    }

    @Override
    public boolean onStartJob(JobParameters job) {
        stopped = false;
        new Thread(() -> {
            boolean later = false;
            try { later = check(); }
            catch (Exception e) { Log.w(LOG, "Not updated: " + e); }
            if (!stopped) jobFinished(job, later);
        }, "update").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters job) { stopped = true; return true; }

    /** True when there is an update that should be tried again soon, at a better moment. */
    private boolean check() throws Exception {
        JSONObject latest = new JSONObject(read(SITE + "my-zord.json"));
        long version = latest.getLong("versionCode");
        if (version <= installed(this)) return false;
        boolean alone = mayAlone(this) && !refused(this, version);
        if (alone && busy()) return true;
        SharedPreferences seen = seen(this);
        if (!alone && System.currentTimeMillis() - seen.getLong("at" + version, 0) < ASK_AGAIN) return false;
        install(version, latest.getString("sha256"), latest.getLong("size"), alone);
        return false;
    }

    /** In use, in a call, or playing something with the screen off. */
    private boolean busy() {
        PowerManager power = getSystemService(PowerManager.class);
        AudioManager audio = getSystemService(AudioManager.class);
        return power == null || power.isInteractive()
                || audio == null || audio.getMode() != AudioManager.MODE_NORMAL || audio.isMusicActive();
    }

    private void install(long version, String sha256, long size, boolean alone) throws Exception {
        if (size <= 0 || size > BIGGEST) throw new IOException("size " + size);
        PackageInstaller installer = getPackageManager().getPackageInstaller();
        for (PackageInstaller.SessionInfo old : installer.getMySessions()) {
            try { installer.abandonSession(old.getSessionId()); } catch (RuntimeException gone) { /* already over */ }
        }
        PackageInstaller.SessionParams how = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        how.setAppPackageName(getPackageName());
        how.setSize(size);
        if (Build.VERSION.SDK_INT >= 31) how.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(how);
        boolean handed = false;
        try (PackageInstaller.Session session = installer.openSession(id)) {
            MessageDigest sum = MessageDigest.getInstance("SHA-256");
            long got = 0;
            // The version in the address steps past an older copy kept on the way.
            HttpURLConnection web = open(SITE + "my-zord.apk?v=" + version);
            try (InputStream in = web.getInputStream(); OutputStream out = session.openWrite("my-zord.apk", 0, size)) {
                byte[] part = new byte[65536];
                for (int n; (n = in.read(part)) > 0; ) {
                    if (stopped) throw new IOException("stopped");
                    if ((got += n) > size) throw new IOException("longer than announced");
                    out.write(part, 0, n);
                    sum.update(part, 0, n);
                }
                session.fsync(out);
            } finally { web.disconnect(); }
            if (got != size || !hex(sum.digest()).equalsIgnoreCase(sha256)) throw new IOException("not the announced file");
            if (alone && busy()) throw new IOException("picked up meanwhile");
            Intent result = new Intent(this, Result.class).putExtra("version", version);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getBroadcast(this, id, result, flags).getIntentSender());
            handed = true;
            Log.i(LOG, "Version " + version + " handed to Android");
        } finally {
            if (!handed) installer.abandonSession(id);
        }
    }

    private static HttpURLConnection open(String address) throws IOException {
        HttpURLConnection web = (HttpURLConnection) new URL(address).openConnection();
        web.setConnectTimeout(20_000);
        web.setReadTimeout(30_000);
        web.setUseCaches(false);
        if (web.getResponseCode() != 200) { web.disconnect(); throw new IOException(address + " " + web.getResponseCode()); }
        return web;
    }

    private static String read(String address) throws IOException {
        HttpURLConnection web = open(address);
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

    private static long installed(Context c) throws PackageManager.NameNotFoundException {
        PackageInfo me = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
        return Build.VERSION.SDK_INT >= 28 ? me.getLongVersionCode() : me.versionCode;
    }

    private static SharedPreferences seen(Context c) { return c.getSharedPreferences("updates", MODE_PRIVATE); }

    private static boolean mayAlone(Context c) { return Build.VERSION.SDK_INT >= 31 && c.getPackageManager().canRequestPackageInstalls(); }

    /** This phone wanted a yes for this version although it lets the app install alone: don't try that again. */
    private static boolean refused(Context c, long version) { return seen(c).getBoolean("no" + version, false); }

    /** What Android answered. */
    public static class Result extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent said) {
            NotificationManager manager = c.getSystemService(NotificationManager.class);
            if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(said.getAction())) { // waking up already scheduled the next check
                if (manager != null) manager.cancel(NOTE);
                seen(c).edit().clear().apply();
                return;
            }
            int status = said.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status != PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Log.i(LOG, "Android said " + status + " " + said.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
                return;
            }
            Intent confirm = said.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm == null || manager == null) return;
            long version = said.getLongExtra("version", 0);
            seen(c).edit().putLong("at" + version, System.currentTimeMillis()).putBoolean("no" + version, mayAlone(c)).apply();
            if (Build.VERSION.SDK_INT >= 26) {
                manager.createNotificationChannel(new NotificationChannel(CHANNEL, c.getString(R.string.updates), NotificationManager.IMPORTANCE_DEFAULT));
            }
            PendingIntent open = PendingIntent.getActivity(c, NOTE, confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification note = new NotificationCompat.Builder(c, CHANNEL)
                    .setSmallIcon(R.drawable.ic_notification)
                    .setColor(c.getColor(R.color.zord))
                    .setContentTitle(c.getString(R.string.update_ready))
                    .setContentText(c.getString(R.string.update_tap))
                    .setAutoCancel(true)
                    .setContentIntent(open)
                    .build();
            manager.notify(NOTE, note);
        }
    }

    /** For MyZordApp, which lives in another package. */
    public static void start(Context c) {
        try { schedule(c); } catch (RuntimeException refused) { Log.w(LOG, "No update checks: " + refused); }
    }
}
