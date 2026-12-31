package io.github.lordzsx.myzord;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * Lets calls fill the screen. Android gives this only from its own settings, so each step opens the
 * right page there and shows whether it is done. The site opens this screen by the address myzord://calls.
 */
public class CallSetupActivity extends Activity {
    /** With this permission a call may open its own screen over whatever is in use. */
    static boolean mayFill(Context c) { return Settings.canDrawOverlays(c); }

    private static boolean mayFillLocked(Context c) {
        return Build.VERSION.SDK_INT < 34 || c.getSystemService(NotificationManager.class).canUseFullScreenIntent();
    }

    private boolean tried;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        tried = saved != null && saved.getBoolean("tried");
    }

    @Override
    protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); out.putBoolean("tried", tried); }

    @Override
    protected void onResume() { // back from the phone's settings: show what changed
        super.onResume();
        Direct.waiting = () -> { if (!isFinishing()) setContentView(draw()); };
        setContentView(draw());
        Direct.hurry(this);
    }

    @Override
    protected void onPause() { super.onPause(); Direct.waiting = null; }

    private View draw() {
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(24), dp(48), dp(24), dp(32));
        page.addView(text(R.string.setup_title, 26, 0xFFFFFFFF, true));
        page.addView(text(R.string.setup_about, 16, 0xCCFFFFFF, false));
        boolean heard = getSystemService(NotificationManager.class).areNotificationsEnabled();
        String copy = Twin.find(this);
        if (copy != null) { // first: with it, nothing below helps
            TextView t = text(R.string.twin_title, 18, 0xFFFFFFFF, true);
            t.setPadding(0, dp(26), 0, dp(6));
            page.addView(t);
            page.addView(text(R.string.twin_about, 15, 0xCCFFFFFF, false));
            page.addView(button(R.string.twin_remove, true, v -> open(Twin.remove(copy))));
        }
        step(page, R.string.setup_alerts, heard, v -> open(new Intent(Build.VERSION.SDK_INT >= 26 ? Settings.ACTION_APP_NOTIFICATION_SETTINGS : Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                .putExtra("android.provider.extra.APP_PACKAGE", getPackageName()).setData(Build.VERSION.SDK_INT >= 26 ? null : self())));
        boolean over = mayFill(this);
        step(page, R.string.setup_over, over, v -> { tried = true; open(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, self())); });
        if (!over && tried && Build.VERSION.SDK_INT >= 33) { // a phone may hold this switch back for apps from outside its store
            page.addView(text(R.string.setup_blocked, 15, 0xCCFFFFFF, false));
            page.addView(button(R.string.setup_info, false, v -> open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, self()))));
        }
        boolean locked = mayFillLocked(this);
        if (Build.VERSION.SDK_INT >= 34) step(page, R.string.setup_locked, locked, v -> open(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, self())));
        View gap = new View(this);
        page.addView(gap, new LinearLayout.LayoutParams(-1, dp(28)));
        android.content.SharedPreferences line = Direct.kept(this);
        boolean linked = line.contains("token"), ready = copy == null && heard && over && locked && linked;
        page.addView(text(R.string.setup_line, 18, 0xFFFFFFFF, true));
        if (linked) {
            page.addView(text(R.string.direct_on, 16, 0xFF2FBF71, true));
            long at = line.getLong("heard", 0);
            page.addView(words(at == 0 ? getString(R.string.direct_none) : getString(R.string.direct_last, android.text.format.DateUtils.formatDateTime(this, at,
                    android.text.format.DateUtils.FORMAT_SHOW_DATE | android.text.format.DateUtils.FORMAT_SHOW_TIME)), 14, 0x99FFFFFF, false));
        } else {
            String no = line.getString("no", null);
            page.addView(text(no == null ? R.string.direct_wait : R.string.direct_off, 16, 0xFFFFB020, true));
            if (no != null) {
                page.addView(words(no, 13, 0x99FFFFFF, false));
                page.addView(button(R.string.direct_again, true, v -> { v.setEnabled(false); line.edit().remove("no").apply(); setContentView(draw()); Direct.hurry(this); }));
            }
        }
        if (ready) page.addView(text(R.string.setup_ready, 17, 0xFF2FBF71, true));
        page.addView(text(R.string.trial_about, 15, 0xCCFFFFFF, false));
        page.addView(button(R.string.trial, false, v -> {
            v.setEnabled(false);
            android.widget.Toast.makeText(this, R.string.trial_soon, android.widget.Toast.LENGTH_LONG).show();
            android.content.Context app = getApplicationContext();
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> Direct.trial(app), 5000);
        }));
        String trouble = line.getString("trouble", null);
        if (trouble != null) {
            TextView t = words(trouble, 12, 0x99FFFFFF, false);
            t.setTextIsSelectable(true);
            page.addView(t);
        }
        page.addView(button(R.string.setup_back, ready, v -> finish()));
        ScrollView all = new ScrollView(this);
        all.setBackgroundColor(getColor(R.color.brand));
        all.setFillViewport(true);
        all.setFitsSystemWindows(true);
        all.addView(page);
        return all;
    }

    private void step(LinearLayout page, int what, boolean done, View.OnClickListener act) {
        TextView t = text(what, 18, 0xFFFFFFFF, true);
        t.setPadding(0, dp(26), 0, dp(6));
        page.addView(t);
        page.addView(done ? text(R.string.setup_done, 16, 0xFF2FBF71, true) : button(R.string.setup_allow, true, act));
    }

    private Uri self() { return Uri.parse("package:" + getPackageName()); }

    private void open(Intent to) {
        try { startActivity(to); } catch (ActivityNotFoundException | SecurityException none) { startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, self())); }
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private TextView text(int words, int size, int colour, boolean strong) { return words(getString(words), size, colour, strong); }

    private TextView words(String words, int size, int colour, boolean strong) {
        TextView t = new TextView(this);
        t.setText(words); t.setTextSize(size); t.setTextColor(colour); t.setLineSpacing(dp(3), 1);
        t.setGravity(Gravity.START);
        if (strong) t.setTypeface(t.getTypeface(), android.graphics.Typeface.BOLD);
        t.setPadding(0, dp(6), 0, dp(6));
        return t;
    }

    private Button button(int words, boolean main, View.OnClickListener act) {
        Button b = new Button(this);
        b.setText(words); b.setAllCaps(false); b.setTextSize(17); b.setTextColor(0xFFFFFFFF);
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(main ? getColor(R.color.zord) : 0xFF2A2A2A));
        b.setMinHeight(dp(54));
        b.setOnClickListener(act);
        return b;
    }
}
