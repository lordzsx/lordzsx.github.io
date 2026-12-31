package io.github.lordzsx.myzord;

import android.app.Activity;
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

/** The incoming call over the whole screen: while the phone is locked or dark, or once its banner is pressed. */
public class CallActivity extends Activity {
    private static CallActivity shown;
    private final Handler clock = new Handler(Looper.getMainLooper());
    private Intent call;

    /** Close the screen if it shows this call. */
    static void close(String tag) {
        CallActivity a = shown;
        if (a != null && AlertService.own(tag).equals(AlertService.own(a.call.getStringExtra("tag")))) a.runOnUiThread(a::finishAndRemoveTask);
    }

    /** Whether this call's screen is really open. */
    static boolean shows(String tag) {
        CallActivity a = shown;
        return a != null && AlertService.own(tag).equals(AlertService.own(a.call.getStringExtra("tag")));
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
    protected void onDestroy() { clock.removeCallbacksAndMessages(null); if (hinting != null) hinting.cancel(); if (shown == this) shown = null; super.onDestroy(); }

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
        if (hinting != null) hinting.cancel();
        setContentView(draw());
    }

    private void answer() {
        // The ringing stops, but this screen stays until the phone is unlocked: only a visible one may open the site.
        leaveFor("answer");
    }

    /** Decline with a message: the site rings on, with its ready replies open. */
    private void say() { leaveFor("say"); }

    private void leaveFor(String how) {
        if (shown == this) shown = null;
        clock.removeCallbacksAndMessages(null);
        AlertService.settle(this, call.getStringExtra("tag"), call.getIntExtra("id", 0));
        KeyguardManager lock = getSystemService(KeyguardManager.class);
        if (Build.VERSION.SDK_INT >= 26 && lock != null && lock.isKeyguardLocked()) {
            lock.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override public void onDismissSucceeded() { enter(how); }
                @Override public void onDismissCancelled() { enter(how); } // it waits behind the lock screen, for when the phone is opened
                @Override public void onDismissError() { enter(how); }
            });
        } else enter(how);
    }

    /** The site answers once it opens on this address. */
    private void enter(String how) {
        // The site plays a trial call by itself when its name starts so (lib/chat/call.js).
        String id = Direct.TRIAL.equals(call.getStringExtra("call")) ? "test-" + System.currentTimeMillis() : call.getStringExtra("call");
        Uri to = Uri.parse(getString(R.string.launch_url)).buildUpon().path("/chat")
                .appendQueryParameter("call", id).appendQueryParameter(how, "1").build();
        startActivity(new Intent(Intent.ACTION_VIEW, to, this, LauncherActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finishAndRemoveTask();
    }

    private void decline() {
        PendingIntent no = Build.VERSION.SDK_INT >= 33 ? call.getParcelableExtra("decline", PendingIntent.class) : call.getParcelableExtra("decline");
        AlertService.refuse(this, no);
        AlertService.settle(this, call.getStringExtra("tag"), call.getIntExtra("id", 0));
        finishAndRemoveTask();
    }

    /** Light enough to read on the dark picture. */
    private static int soft(int c) {
        int out = 0xFF;
        for (int shift = 16; shift >= 0; shift -= 8) { int v = c >> shift & 0xFF; out = out << 8 | v + (255 - v) * 45 / 100; }
        return out;
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private View draw() {
        FrameLayout page = new FrameLayout(this);
        page.setBackgroundColor(getColor(R.color.brand));
        int colour = call.getIntExtra("colour", getColor(R.color.zord));
        String name = call.getStringExtra("name");
        Bitmap face = Build.VERSION.SDK_INT >= 33 ? call.getParcelableExtra("face", Bitmap.class) : call.getParcelableExtra("face");
        page.addView(new GlowView(this, face, name, colour), new FrameLayout.LayoutParams(-1, -1));

        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setGravity(Gravity.CENTER_HORIZONTAL);
        words.addView(line(name, 28, 0xFFFFFFFF, true));
        words.addView(line(call.getStringExtra("text"), 16, 0xD9FFFFFF, false));
        words.addView(line(getString(R.string.app_name), 14, soft(colour), true));
        FrameLayout.LayoutParams top = new FrameLayout.LayoutParams(-1, -2, Gravity.TOP);
        top.setMargins(dp(24), dp(40), dp(24), 0);
        page.addView(words, top);

        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.BOTTOM);
        boolean video = call.getBooleanExtra("video", false);
        row.addView(button(R.drawable.ic_decline, R.drawable.round_red, R.string.decline, v -> decline(), true), new LinearLayout.LayoutParams(0, -2, 1));
        row.addView(button(R.drawable.ic_say, R.drawable.round_grey, R.string.say, v -> say(), false), new LinearLayout.LayoutParams(0, -2, 1));
        row.addView(button(video ? R.drawable.ic_video : R.drawable.ic_answer, R.drawable.round_green, R.string.answer, v -> answer(), true), new LinearLayout.LayoutParams(0, -2, 1));
        FrameLayout.LayoutParams low = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        low.setMargins(dp(20), 0, dp(20), dp(56));
        page.addView(row, low);
        row.setClipChildren(false); row.setClipToPadding(false); page.setClipChildren(false); // a pulled button rises above its row
        TextView hint = line(getString(R.string.pull), 14, 0xB3FFFFFF, false);
        FrameLayout.LayoutParams over = new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM);
        over.setMargins(dp(24), 0, dp(24), dp(56 + 72 + 34 + 26));
        page.addView(hint, page.indexOfChild(row), over);
        // The picture runs under the phone's bars; the words and buttons keep clear of them.
        page.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        page.setOnApplyWindowInsetsListener((v, in) -> {
            words.setPadding(0, in.getSystemWindowInsetTop(), 0, 0);
            row.setPadding(0, 0, 0, in.getSystemWindowInsetBottom());
            hint.setPadding(0, 0, 0, in.getSystemWindowInsetBottom());
            return in;
        });
        return page;
    }

    private TextView line(String s, int size, int colour, boolean strong) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(size); t.setTextColor(colour); t.setGravity(Gravity.CENTER); t.setMaxLines(2);
        if (strong) t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        t.setPadding(0, dp(4), 0, dp(4));
        return t;
    }

    /** Pulled up far enough, a button does what a press on it does; let go early, it falls back. */
    @android.annotation.SuppressLint("ClickableViewAccessibility") // a press still goes through performClick
    private void pull(View b) {
        int far = dp(110), slop = android.view.ViewConfiguration.get(this).getScaledTouchSlop();
        float[] from = new float[2];
        boolean[] is = new boolean[2]; // moved, far enough
        b.setOnTouchListener((v, e) -> {
            float up = Math.max(0, from[1] - e.getRawY()), side = e.getRawX() - from[0];
            switch (e.getActionMasked()) {
                case android.view.MotionEvent.ACTION_DOWN:
                    if (hinting != null) hinting.cancel();
                    v.animate().cancel();
                    from[0] = e.getRawX(); from[1] = e.getRawY();
                    is[0] = is[1] = false;
                    v.setPressed(true);
                    return true;
                case android.view.MotionEvent.ACTION_MOVE:
                    if (!is[0] && Math.hypot(up, side) < slop) return true;
                    is[0] = true;
                    v.setPressed(false);
                    v.setTranslationY(-Math.min(up, far * 1.4f));
                    v.setTranslationX(side * 0.25f);
                    float part = Math.min(1, up / far);
                    v.setScaleX(1 + part * 0.22f); v.setScaleY(1 + part * 0.22f);
                    if (up >= far != is[1]) { is[1] = up >= far; if (is[1]) v.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY); }
                    return true;
                case android.view.MotionEvent.ACTION_UP:
                    v.setPressed(false);
                    if (!is[0] || is[1]) { v.performClick(); return true; }
                    // fall through: let go too early
                default:
                    v.setPressed(false);
                    v.animate().translationX(0).translationY(0).scaleX(1).scaleY(1).setDuration(220).start();
                    return true;
            }
        });
    }

    private android.animation.ObjectAnimator hinting;

    /** Answer rises a little now and then, to show that it can be pulled. */
    private void nudge(View b) {
        hinting = android.animation.ObjectAnimator.ofFloat(b, View.TRANSLATION_Y, 0, -dp(14), 0, -dp(7), 0, 0, 0, 0);
        hinting.setDuration(2200);
        hinting.setRepeatCount(android.animation.ValueAnimator.INFINITE);
        hinting.start();
    }

    private View button(int icon, int back, int label, View.OnClickListener act, boolean pulled) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        ImageButton b = new ImageButton(this);
        b.setImageResource(icon); b.setBackgroundResource(back); b.setContentDescription(getString(label)); b.setOnClickListener(act);
        if (pulled) pull(b);
        if (pulled && label == R.string.answer) nudge(b);
        box.setClipChildren(false);
        int size = dp(back == R.drawable.round_grey ? 56 : 72);
        box.addView(b, new ViewGroup.LayoutParams(size, size));
        box.addView(line(getString(label), 15, 0xFFFFFFFF, false));
        return box;
    }
}
