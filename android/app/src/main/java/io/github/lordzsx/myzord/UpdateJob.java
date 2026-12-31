package io.github.lordzsx.myzord;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.media.AudioManager;
import android.os.PowerManager;
import android.util.Log;

import java.util.concurrent.TimeUnit;

/**
 * Keeps the app up to date by itself. A few times a day it asks the site for a newer version (Updates).
 * From Android 12 on, an app whose owner once allowed it to install apps may update itself without asking;
 * that waits for a dark, silent screen, because installing closes the app. Until then, and on older
 * phones, a notification opens the update window.
 */
public class UpdateJob extends JobService {
    private static final String LOG = Updates.LOG;
    private static final int JOB = 71;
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
        Updates.Offer offer = Updates.latest(this);
        if (offer == null) return false;
        // A phone that wanted a yes for this version although it lets the app install alone would only ask again.
        if (!Updates.mayAlone(this) || Updates.seen(this).getBoolean("no" + offer.code, false)) {
            if (Updates.due(this)) Updates.tell(this, offer);
            return false;
        }
        if (busy()) return true;
        Updates.install(this, offer, () -> stopped || busy(), percent -> {});
        return false;
    }

    /** In use, in a call, or playing something with the screen off. */
    private boolean busy() {
        PowerManager power = getSystemService(PowerManager.class);
        AudioManager audio = getSystemService(AudioManager.class);
        return power == null || power.isInteractive()
                || audio == null || audio.getMode() != AudioManager.MODE_NORMAL || audio.isMusicActive();
    }

    /** What Android answered. */
    public static class Result extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent said) {
            if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(said.getAction())) { // waking up already scheduled the next check
                boolean watched = Updates.seen(c).getBoolean("watched", false);
                Updates.seen(c).edit().clear().apply();
                Updates.clear(c, true);
                if (watched) Updates.done(c);
                return;
            }
            int status = said.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            Intent confirm = said.getParcelableExtra(Intent.EXTRA_INTENT);
            Log.i(LOG, "Android said " + status + " " + said.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
            if (UpdateActivity.answered(status, confirm) || status != PackageInstaller.STATUS_PENDING_USER_ACTION) return;
            // Nobody is there to say yes: ask in a notification.
            Updates.seen(c).edit().putBoolean("no" + said.getLongExtra("version", 0), true).apply();
            Updates.Offer offer = Updates.remembered(c);
            if (offer != null) Updates.tell(c, offer);
        }
    }

    /** For MyZordApp, which lives in another package. */
    public static void start(Context c) {
        try { schedule(c); } catch (RuntimeException refused) { Log.w(LOG, "No update checks: " + refused); }
    }
}
