package io.github.lordzsx.myzord;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.Locale;

/**
 * The update window: the new version, what is new in it, Update now and Later. A version that must be
 * installed has no Later. It speaks Arabic whatever the phone's language, like the notes it shows.
 */
public class UpdateActivity extends Activity {
    private static final int OFFER = 0, ALLOW = 1, LOADING = 2, INSTALLING = 3, FAILED = 4;
    /** The window now on screen, for Android's answer. */
    private static UpdateActivity open;

    private Updates.Offer offer;
    private int state = OFFER;
    private boolean asked;
    private ProgressBar bar;
    private TextView line;

    @Override
    protected void attachBaseContext(Context base) {
        Configuration arabic = new Configuration(base.getResources().getConfiguration());
        arabic.setLocale(new Locale("ar"));
        super.attachBaseContext(base.createConfigurationContext(arabic));
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        offer = Updates.remembered(this);
        if (offer == null) { finish(); return; }
        Updates.shown(this, offer);
        if (offer.must && Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::leave);
        }
        // Android closes the app when its owner lets it install, so the wait for that switch outlives it
        asked = saved != null && saved.getBoolean("asked");
        draw(asked ? ALLOW : OFFER);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        out.putBoolean("asked", state == ALLOW && asked);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { leave(); } // Android 12 and older

    /** Later; or, when this version is no longer accepted, out of the app. */
    private void leave() {
        if (offer != null && offer.must) finishAndRemoveTask(); else finish();
    }

    @Override
    protected void onStart() {
        super.onStart();
        open = this;
        if (state == INSTALLING) draw(OFFER); // left while Android was asking
    }

    @Override
    protected void onStop() {
        if (open == this) open = null;
        super.onStop();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (state == ALLOW && asked && Updates.mayInstall(this)) load(); // back from the phone's settings
    }

    private void begin() {
        if (Updates.mayInstall(this)) { load(); return; }
        draw(ALLOW);
    }

    private void allow() {
        asked = true;
        Uri self = Uri.parse("package:" + getPackageName());
        try { startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, self)); }
        catch (ActivityNotFoundException | SecurityException none) { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, self)); }
    }

    private void load() {
        draw(LOADING);
        Context app = getApplicationContext();
        new Thread(() -> {
            try {
                Updates.Offer now = Updates.latest(app); // it may have changed since it was heard of
                if (now == null) { runOnUiThread(this::finish); return; }
                Updates.seen(app).edit().putBoolean("watched", true).apply(); // Android may close the app before the next line
                Updates.install(app, now, () -> false, percent -> {
                    if (percent % 5 == 0) Updates.progress(app, percent);
                    runOnUiThread(() -> { if (state == LOADING) at(percent); });
                });
                runOnUiThread(() -> { if (state == LOADING) draw(INSTALLING); });
            } catch (Exception e) {
                Log.w(Updates.LOG, "Not updated: " + e);
                Updates.seen(app).edit().remove("watched").apply();
                runOnUiThread(() -> draw(FAILED));
            } finally { Updates.clear(app, false); }
        }, "update-window").start();
    }

    /** Android's answer, when this window is there to take it. */
    static boolean answered(int status, Intent confirm) {
        UpdateActivity here = open;
        if (here == null || here.isFinishing()) return false;
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION && confirm != null) {
            here.draw(INSTALLING);
            here.startActivity(confirm);
        } else if (status == PackageInstaller.STATUS_FAILURE_ABORTED) {
            if (here.state == INSTALLING) here.draw(OFFER); // the owner said no; an older download being cleared away says the same
        }
        else if (status != PackageInstaller.STATUS_SUCCESS) here.draw(FAILED);
        return true;
    }

    private void at(int percent) {
        bar.setProgress(percent);
        line.setText(getString(R.string.update_loading, percent));
    }

    private void draw(int now) {
        if (isFinishing() || isDestroyed()) return;
        state = now;
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(22), dp(24), dp(22), dp(18));
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(0xFF151517);
        shape.setCornerRadius(dp(26));
        shape.setStroke(dp(1), 0x22FFFFFF);
        card.setBackground(shape);

        ImageView face = new ImageView(this);
        face.setImageResource(R.mipmap.ic_launcher);
        LinearLayout.LayoutParams small = new LinearLayout.LayoutParams(dp(60), dp(60));
        small.gravity = Gravity.CENTER_HORIZONTAL;
        card.addView(face, small);
        card.addView(text(getString(R.string.update_title), 21, 0xFFFFFFFF, true, Gravity.CENTER));
        card.addView(text(getString(R.string.update_version, offer.name), 15, getColor(R.color.zord_soft), true, Gravity.CENTER));

        if (now == ALLOW) card.addView(text(getString(R.string.update_allow_about), 16, 0xDDFFFFFF, false, Gravity.START));
        else if (now == FAILED) card.addView(text(getString(R.string.update_failed), 16, 0xDDFFFFFF, false, Gravity.START));
        else if (now == OFFER || now == LOADING) {
            if (now == OFFER && offer.must) card.addView(text(getString(R.string.update_must), 15, 0xDDFFFFFF, false, Gravity.CENTER));
            LinearLayout notes = new LinearLayout(this);
            notes.setOrientation(LinearLayout.VERTICAL);
            for (String note : offer.notes) notes.addView(text("•  " + note, 16, 0xDDFFFFFF, false, Gravity.START));
            ScrollView scroll = new ScrollView(this) {
                @Override
                protected void onMeasure(int wide, int high) { // long notes scroll, and the buttons stay in view
                    super.onMeasure(wide, View.MeasureSpec.makeMeasureSpec(getResources().getDisplayMetrics().heightPixels * 2 / 5, View.MeasureSpec.AT_MOST));
                }
            };
            scroll.addView(notes);
            LinearLayout.LayoutParams room = new LinearLayout.LayoutParams(-1, -2, 1);
            room.topMargin = dp(8);
            card.addView(scroll, room);
        }

        if (now == LOADING || now == INSTALLING) {
            bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            bar.setMax(100);
            bar.setIndeterminate(now == INSTALLING);
            ColorStateList red = ColorStateList.valueOf(getColor(R.color.zord));
            bar.setProgressTintList(red);
            bar.setIndeterminateTintList(red);
            LinearLayout.LayoutParams wide = new LinearLayout.LayoutParams(-1, dp(18));
            wide.topMargin = dp(16);
            card.addView(bar, wide);
            card.addView(line = text(getString(R.string.update_installing), 15, 0xCCFFFFFF, false, Gravity.CENTER));
            if (now == LOADING) at(0);
        } else {
            card.addView(button(now == ALLOW ? R.string.update_allow : now == FAILED ? R.string.update_again : R.string.update_now, true,
                    v -> { if (state == ALLOW) allow(); else begin(); }));
            card.addView(button(offer.must ? R.string.update_leave : R.string.update_later, false, v -> leave()));
        }

        FrameLayout all = new FrameLayout(this);
        all.setFitsSystemWindows(true);
        FrameLayout.LayoutParams middle = new FrameLayout.LayoutParams(Math.min(getResources().getDisplayMetrics().widthPixels - dp(36), dp(420)), -2, Gravity.CENTER);
        middle.topMargin = middle.bottomMargin = dp(18);
        all.addView(card, middle);
        setContentView(all);
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private TextView text(String words, int size, int colour, boolean strong, int side) {
        TextView t = new TextView(this);
        t.setText(words); t.setTextSize(size); t.setTextColor(colour); t.setLineSpacing(dp(3), 1);
        t.setGravity(side);
        t.setTextDirection(View.TEXT_DIRECTION_RTL);
        if (strong) t.setTypeface(t.getTypeface(), Typeface.BOLD);
        t.setPadding(0, dp(7), 0, dp(3));
        t.setLayoutParams(new LinearLayout.LayoutParams(-1, -2));
        return t;
    }

    private Button button(int words, boolean main, View.OnClickListener act) {
        Button b = new Button(this);
        b.setText(words); b.setAllCaps(false); b.setTextSize(17); b.setTextColor(main ? 0xFFFFFFFF : 0xCCFFFFFF);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(main ? getColor(R.color.zord) : 0xFF26262A);
        shape.setCornerRadius(dp(16));
        b.setBackground(shape);
        b.setStateListAnimator(null);
        b.setMinHeight(dp(52));
        b.setOnClickListener(act);
        LinearLayout.LayoutParams wide = new LinearLayout.LayoutParams(-1, -2);
        wide.topMargin = dp(main ? 18 : 10);
        b.setLayoutParams(wide);
        return b;
    }
}
