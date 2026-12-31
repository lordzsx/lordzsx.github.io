package io.github.lordzsx.myzord;

import android.app.Activity;
import android.app.ActivityOptions;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** The incoming call over the whole screen, also when the phone is locked. */
public class CallActivity extends Activity {
    private static CallActivity shown;
    private final Handler clock = new Handler(Looper.getMainLooper());
    private Intent call;

    /** Close the screen if it shows this call. */
    static void close(String tag) {
        CallActivity a = shown;
        if (a != null && tag.equals(a.call.getStringExtra("tag"))) a.runOnUiThread(a::finishAndRemoveTask);
    }

    /** Whether this call's screen is really open. */
    static boolean shows(String tag) {
        CallActivity a = shown;
        return a != null && tag.equals(a.call.getStringExtra("tag"));
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        take(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) { super.onNewIntent(intent); take(intent); }

    @Override
    protected void onDestroy() { clock.removeCallbacksAndMessages(null); if (shown == this) shown = null; super.onDestroy(); }

    @Override
    public void onBackPressed() { moveTaskToBack(true); } // keeps ringing, as phones do

    private void take(Intent intent) {
        if (intent == null) { finish(); return; }
        call = intent;
        if (call.getStringExtra("call") == null) { finish(); return; }
        if (call.getBooleanExtra("answer", false)) { answer(); return; }
        shown = this;
        clock.removeCallbacksAndMessages(null);
        clock.postDelayed(this::finishAndRemoveTask, AlertService.RING_MS);
        setContentView(draw());
    }

    private void answer() {
        // The ringing stops, but this screen stays until the phone is unlocked: only a visible one may open the site.
        if (shown == this) shown = null;
        clock.removeCallbacksAndMessages(null);
        AlertService.settle(this, call.getStringExtra("tag"), call.getIntExtra("id", 0));
        KeyguardManager lock = getSystemService(KeyguardManager.class);
        if (Build.VERSION.SDK_INT >= 26 && lock != null && lock.isKeyguardLocked()) {
            lock.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override public void onDismissSucceeded() { enter(); }
                @Override public void onDismissCancelled() { enter(); } // it waits behind the lock screen, for when the phone is opened
                @Override public void onDismissError() { enter(); }
            });
        } else enter();
    }

    /** The site answers once it opens on this address. */
    private void enter() {
        Uri to = Uri.parse(getString(R.string.launch_url)).buildUpon().path("/chat")
                .appendQueryParameter("call", call.getStringExtra("call")).appendQueryParameter("answer", "1").build();
        startActivity(new Intent(Intent.ACTION_VIEW, to, this, LauncherActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finishAndRemoveTask();
    }

    private void decline() {
        PendingIntent no = Build.VERSION.SDK_INT >= 33 ? call.getParcelableExtra("decline", PendingIntent.class) : call.getParcelableExtra("decline");
        try {
            if (no != null && Build.VERSION.SDK_INT >= 34) {
                Bundle o = ActivityOptions.makeBasic().setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED).toBundle();
                no.send(this, 0, null, null, null, null, o);
            } else if (no != null) no.send();
        } catch (PendingIntent.CanceledException gone) { /* it rings out for the caller */ }
        AlertService.settle(this, call.getStringExtra("tag"), call.getIntExtra("id", 0));
        finishAndRemoveTask();
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private View draw() {
        FrameLayout page = new FrameLayout(this);
        page.setBackgroundColor(getColor(R.color.brand));
        String name = call.getStringExtra("name");
        Bitmap face = Build.VERSION.SDK_INT >= 33 ? call.getParcelableExtra("face", Bitmap.class) : call.getParcelableExtra("face");
        page.addView(new GlowView(this, face, name), new FrameLayout.LayoutParams(-1, -1));

        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setGravity(Gravity.CENTER_HORIZONTAL);
        words.addView(line(name, 32, 0xFFFFFFFF, true));
        words.addView(line(call.getStringExtra("text"), 17, 0xD9FFFFFF, false));
        words.addView(line(getString(R.string.app_name), 14, getColor(R.color.zord_soft), true));
        FrameLayout.LayoutParams top = new FrameLayout.LayoutParams(-1, -2, Gravity.TOP);
        top.setMargins(dp(24), dp(84), dp(24), 0);
        page.addView(words, top);

        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER);
        boolean video = call.getBooleanExtra("video", false);
        row.addView(button(R.drawable.ic_decline, R.drawable.round_red, R.string.decline, v -> decline()), new LinearLayout.LayoutParams(0, -2, 1));
        row.addView(button(video ? R.drawable.ic_video : R.drawable.ic_answer, R.drawable.round_green, R.string.answer, v -> answer()), new LinearLayout.LayoutParams(0, -2, 1));
        FrameLayout.LayoutParams low = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        low.setMargins(dp(20), 0, dp(20), dp(56));
        page.addView(row, low);
        page.setOnApplyWindowInsetsListener((v, in) -> { page.setPadding(0, in.getSystemWindowInsetTop(), 0, in.getSystemWindowInsetBottom()); return in; });
        return page;
    }

    private TextView line(String s, int size, int colour, boolean strong) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(size); t.setTextColor(colour); t.setGravity(Gravity.CENTER); t.setMaxLines(2);
        if (strong) t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        t.setPadding(0, dp(4), 0, dp(4));
        return t;
    }

    private View button(int icon, int back, int label, View.OnClickListener act) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        ImageButton b = new ImageButton(this);
        b.setImageResource(icon); b.setBackgroundResource(back); b.setContentDescription(getString(label)); b.setOnClickListener(act);
        box.addView(b, new ViewGroup.LayoutParams(dp(76), dp(76)));
        box.addView(line(getString(label), 15, 0xFFFFFFFF, false));
        return box;
    }
}
