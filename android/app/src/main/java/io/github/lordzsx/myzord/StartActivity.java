package io.github.lordzsx.myzord;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Opens the site, and the update window when there is a newer version. One already heard of is offered
 * before the site opens. Otherwise the site opens at once while the app asks, and the window comes over
 * it. Only a plain opening is met by the window: a link, a message or a call always goes straight in.
 */
public class StartActivity extends LauncherActivity {
    private static final int WINDOW = 7;
    /** Android lets the app open a window only shortly after its own screen was in view. */
    private static final long SOON = 8_000;
    private boolean plain, ours, held, back, awaited, away, found;
    private long since;

    @Override
    protected void onCreate(Bundle saved) {
        back = saved != null && saved.getBoolean("held");
        since = SystemClock.elapsedRealtime();
        // Asked now: Direct adds an address to the intent during super.onCreate
        plain = Intent.ACTION_MAIN.equals(getIntent().getAction()) && getIntent().getData() == null;
        super.onCreate(saved);
        if (!ours || !plain) return;
        if (awaited) hold();
        else if (held) {
            if (!back) startActivityForResult(new Intent(this, UpdateActivity.class), WINDOW);
            return;
        }
        Updates.look(this, () -> new Handler(Looper.getMainLooper()).post(() -> { found = true; over(); }));
    }

    @Override
    protected boolean shouldLaunchImmediately() {
        ours = true; // not reached when the library starts this screen over in a task of its own
        awaited = !back && plain && !Updates.due(this) && Direct.worthWaiting(this);
        held = back || awaited || (plain && Updates.due(this));
        return !held;
    }

    /** The very first opening: the page must take the app's own address to the server, or calls would not find it. */
    private void hold() {
        Handler main = new Handler(Looper.getMainLooper());
        Runnable go = () -> {
            if (!awaited || isDestroyed()) return;
            awaited = held = false;
            Direct.waiting = null;
            open();
        };
        Direct.waits(this);
        Direct.waiting = go;
        main.postDelayed(go, 3_000);
        Direct.hurry(this);
    }

    private void open() {
        Direct.greet(this); // the address may have come since this screen was made
        launchTwa();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); out.putBoolean("held", held && !awaited); }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != WINDOW) return;
        held = false;
        if (Updates.must(this)) finish(); else open();
    }

    @Override
    protected void onStop() {
        super.onStop();
        gone();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        gone(); // closed before it was ever in view, so never stopped
    }

    private void gone() {
        if (!isFinishing()) return; // the owner went elsewhere, the site did not open
        away = true;
        over();
    }

    /** Once the site is in view, or the window would end up beneath it. */
    private void over() {
        if (!found || !away || SystemClock.elapsedRealtime() - since > SOON) return;
        found = false;
        Context app = getApplicationContext();
        try { app.startActivity(new Intent(app, UpdateActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (RuntimeException refused) { /* the next opening starts with it */ }
    }
}
