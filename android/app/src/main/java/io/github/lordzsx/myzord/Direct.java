package io.github.lordzsx.myzord;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.Application;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.service.notification.StatusBarNotification;
import android.util.Base64;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.RemoteInput;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/**
 * Messages and calls straight from the server to this app, without the browser in between. The phone's
 * Google services give the app a Web Push address of its own (the same way a browser gets one, which needs
 * no Firebase project); the server seals each word for this phone only and Seal opens it. The site learns
 * the address when the app opens it (greet) and tells the app the member's choices back (heard).
 * The browser's own way stays as a second one: AlertService drops what already arrived here.
 */
public class Direct extends BroadcastReceiver {
    private static final String LOG = "MyZordDirect";
    /** The server's public key: supabase/functions/push-check?action=key. */
    private static final String SERVER = "BOHb30mvp7GVYEmByWJQH_7HzduHZApVNHEkA80MKgcM1Qv5bEohhRnHO1WZ7oFVoYh58RgmZl5TTtIN8JfkgD0";
    private static final long RENEW = TimeUnit.DAYS.toMillis(1);
    private static final int B64 = Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING;
    /** The site knows from this number what the app can do. */
    private static final int KNOWS = 7;

    // Its own file, kept out of backups: another phone must not wake up with this one's keys.
    static SharedPreferences kept(Context c) { return c.getSharedPreferences("direct", Context.MODE_PRIVATE); }

    /** For MyZordApp, each time the app wakes up. */
    public static void start(Application app) {
        try { ask(app); } catch (Exception e) { Log.w(LOG, "no address", e); }
        app.registerActivityLifecycleCallbacks(new Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityCreated(Activity a, Bundle saved) { if (a instanceof LauncherActivity) greet(a); }
            @Override public void onActivityStarted(Activity a) { }
            @Override public void onActivityResumed(Activity a) { }
            @Override public void onActivityPaused(Activity a) { }
            @Override public void onActivityStopped(Activity a) { }
            @Override public void onActivitySaveInstanceState(Activity a, Bundle out) { }
            @Override public void onActivityDestroyed(Activity a) { }
        });
    }

    private static void ask(Context c) throws GeneralSecurityException {
        SharedPreferences kept = kept(c);
        if (!kept.contains("private")) {
            KeyPair pair = Seal.keys();
            byte[] auth = new byte[16];
            new SecureRandom().nextBytes(auth);
            kept.edit().putString("private", Base64.encodeToString(pair.getPrivate().getEncoded(), B64)).putString("public", Base64.encodeToString(pair.getPublic().getEncoded(), B64))
                    .putString("auth", Base64.encodeToString(auth, B64)).putString("line", UUID.randomUUID().toString()).commit();
        }
        if (kept.contains("token") && System.currentTimeMillis() - kept.getLong("at", 0) < RENEW) return;
        question(c.getApplicationContext(), 0);
    }

    private static final long[] AGAIN = {5_000, 30_000, 120_000};
    private static boolean asking;
    /** Told once there is an answer, good or bad: the screen that waits for one. */
    static Runnable waiting;

    /** No address yet, and Google's services have not kept the app waiting for nothing before. */
    static boolean worthWaiting(Context c) { return !kept(c).contains("token") && kept(c).getInt("waited", 0) < 3; }

    static void waits(Context c) { kept(c).edit().putInt("waited", kept(c).getInt("waited", 0) + 1).apply(); }

    /** Asks for the address now, if there is none yet. */
    static void hurry(Context c) {
        try { ask(c); } catch (GeneralSecurityException | RuntimeException e) { failed(c, String.valueOf(e)); }
    }

    private static void question(Context app, int turn) {
        if (asking) return;
        asking = true;
        String line = kept(app).getString("line", ""), kind = "wp:" + line;
        Bundle q = new Bundle();
        q.putString("scope", "GCM");
        q.putString("sender", SERVER);
        q.putString("subscription", SERVER);
        q.putString("X-subscription", SERVER);
        q.putString("subtype", kind);
        q.putString("X-subtype", kind);
        q.putString("kid", "0:" + line); // comes back in front of the token
        Services.ask(app, Services.REGISTER, q, (said, why) -> {
            asking = false;
            if (said != null && took(app, said.getString("registration_id"))) return;
            String error = said == null ? why : said.getString("error", "empty answer");
            Log.w(LOG, "no address: " + error);
            failed(app, error);
            if (said == null) { // services too old for a connection listen to a broadcast
                try {
                    app.sendBroadcast(new Intent("com.google.iid.TOKEN_REQUEST").setPackage(Services.NAME).putExtras(q)
                            .putExtra("app", PendingIntent.getBroadcast(app, 0, new Intent(), PendingIntent.FLAG_IMMUTABLE)));
                } catch (RuntimeException refused) { Log.w(LOG, "no broadcast", refused); }
            }
            if (turn < AGAIN.length) new Handler(Looper.getMainLooper()).postDelayed(() -> question(app, turn + 1), AGAIN[turn]);
        });
    }

    private static void failed(Context c, String error) {
        kept(c).edit().putString("no", error == null ? "?" : error.length() > 120 ? error.substring(0, 120) : error).apply();
        answered();
    }

    private static void answered() { Runnable r = waiting; if (r != null) new Handler(Looper.getMainLooper()).post(r); }

    /** Keeps the address in Google's answer, 0:line:address. */
    private static boolean took(Context c, String said) {
        SharedPreferences kept = kept(c);
        String before = "0:" + kept.getString("line", "") + ":";
        if (said == null || !said.startsWith(before) || said.length() == before.length()) return false;
        String token = said.substring(before.length());
        SharedPreferences.Editor e = kept.edit().putLong("at", System.currentTimeMillis()).remove("no").remove("trouble");
        if (!token.equals(kept.getString("token", null))) e.putString("token", token).putBoolean("ok", false);
        e.apply();
        answered();
        return true;
    }

    private static ECPublicKey open(SharedPreferences kept) throws GeneralSecurityException {
        return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(Base64.decode(kept.getString("public", ""), B64)));
    }

    /**
     * The first page the app opens carries the address behind a #, which never leaves the phone. Anything there
     * already came from outside and is thrown away, so no link can point someone's messages elsewhere.
     */
    static void greet(Activity a) {
        try {
            Intent in = a.getIntent();
            Uri to = in.getData();
            boolean plain = to == null;
            if (plain) to = Uri.parse(a.getString(R.string.launch_url));
            String word = "";
            SharedPreferences kept = kept(a);
            if (kept.contains("token")) {
                JSONObject o = new JSONObject().put("v", KNOWS).put("e", "https://fcm.googleapis.com/fcm/send/" + kept.getString("token", ""))
                        .put("p", Base64.encodeToString(Seal.point(open(kept)), B64)).put("a", kept.getString("auth", "")).put("ok", kept.getBoolean("ok", false));
                word = "zapp=" + Base64.encodeToString(o.toString().getBytes(StandardCharsets.UTF_8), B64);
            }
            String given = to.getEncodedFragment();
            if (given != null && !given.startsWith("zapp=")) word = given; // the page's own; the address goes with the next opening
            if (word.isEmpty() && plain) return;
            a.setIntent(new Intent(in).setData(to.buildUpon().encodedFragment(word.isEmpty() ? null : word).build()));
            sweep(a);
        } catch (Exception e) { Log.w(LOG, "no greeting", e); }
    }

    /** Opened: the messages that waited are about to be seen. */
    private static void sweep(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        if (m != null) for (StatusBarNotification n : m.getActiveNotifications()) if ("chat".equals(AlertService.kind(n.getTag())) && n.getId() == ID) m.cancel(n.getTag(), ID);
    }

    /** What the page tells the app, dressed as a notification that is never shown. */
    static void heard(Context c, String said) {
        try {
            JSONObject o = new JSONObject(said);
            SharedPreferences.Editor e = kept(c).edit();
            if (o.optString("colour").matches("[0-9a-fA-F]{6}")) e.putInt("colour", 0xFF000000 | Integer.parseInt(o.getString("colour"), 16));
            if (o.has("quiet")) e.putString("quiet", o.getJSONArray("quiet").toString());
            e.apply();
            NotificationManager m = c.getSystemService(NotificationManager.class);
            if (m != null && o.has("read")) m.cancel(o.getString("read"), ID);
        } catch (JSONException odd) { Log.w(LOG, "unheard", odd); }
    }

    static final int ID = 7;
    private static final List<String> WORDS = new ArrayList<>();

    @Override
    public void onReceive(Context c, Intent in) {
        SharedPreferences kept = kept(c);
        if ("com.google.android.c2dm.intent.REGISTRATION".equals(in.getAction())) {
            if (!took(c, in.getStringExtra("registration_id"))) failed(c, in.getStringExtra("error"));
            return;
        }
        String word = in.getStringExtra("google.message_id");
        Bundle seen = new Bundle();
        if (word != null) {
            // Without this Google may think the word was lost, and say it again or hold back the next one.
            seen.putString("google.message_id", word);
            if (in.hasExtra("google.product_id")) seen.putInt("google.product_id", in.getIntExtra("google.product_id", 0));
            Bundle arrived = new Bundle(seen);
            arrived.putBoolean("supports_message_handled", true);
            Services.ask(c, Services.ARRIVED, arrived, (ok, why) -> { });
            synchronized (WORDS) { if (WORDS.contains(word)) return; WORDS.add(word); if (WORDS.size() > 50) WORDS.remove(0); }
        }
        byte[] sealed = in.getByteArrayExtra("rawData");
        if (sealed == null || !("wp:" + kept.getString("line", "")).equals(in.getStringExtra("subtype"))) return;
        PendingResult wait = goAsync();
        Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                byte[] plain = Seal.open(sealed, KeyFactory.getInstance("EC").generatePrivate(new PKCS8EncodedKeySpec(Base64.decode(kept.getString("private", ""), B64))), open(kept), Base64.decode(kept.getString("auth", ""), B64));
                kept.edit().putBoolean("ok", true).putLong("heard", System.currentTimeMillis()).apply();
                show(app, new JSONObject(new String(plain, StandardCharsets.UTF_8)));
            } catch (Exception e) {
                Log.w(LOG, "lost", e);
                trouble(app, String.valueOf(e));
            } finally {
                if (word != null) Services.ask(app, Services.HANDLED, seen, (ok, why) -> { });
                wait.finish();
            }
        }, "direct").start();
    }

    /** The server writes the old section's addresses (chatPath in firebase-messaging-sw.js does the same). */
    static String path(String p) {
        if (p.startsWith("/social/chat/")) return "/chat" + p.substring(12);
        if (p.matches("/social/(alerts|people|u/).*")) return "/chat/people";
        int q = p.indexOf('?');
        return "/chat" + (q < 0 ? "" : p.substring(q));
    }

    private static void show(Context c, JSONObject p) throws JSONException {
        String tag = p.optString("tag"), kind = AlertService.kind(tag);
        if (p.optBoolean("done")) { AlertService.stop(c, tag, ID); return; }
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null || !manager.areNotificationsEnabled()) return;
        if (watched(c)) { if (kind.equals("call") && !p.optBoolean("call")) AlertService.stop(c, tag, ID); return; } // the open page says it itself
        boolean en = "en".equals(p.optString("lang")), rings = p.optBoolean("call");
        if (!rings && AlertService.twice("direct", tag, p.optString("body"))) return;
        String to = path(p.optString("path"));
        NotificationCompat.Builder n = new NotificationCompat.Builder(c, "messages").setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(p.optString("title", "My Zord")).setContentText(p.optString("body"))
                .setLargeIcon(face(p.optString("icon"))).setContentIntent(open(c, to));
        if (rings) {
            n.addAction(0, en ? "Answer" : "رد", open(c, to + "&answer=1")).addAction(0, en ? "Decline" : "رفض", post(c, p.optJSONObject("decline"), "decline", tag, en, false));
            say(c, tag, n);
            return;
        }
        if (kind.equals("call")) {
            n.addAction(0, en ? "Call back" : "معاودة الاتصال", open(c, to + "?start=" + ("video".equals(p.optString("kind")) ? "video" : "audio"))).addAction(0, en ? "Message" : "رسالة", open(c, to));
        } else if (p.optJSONObject("msg") != null) {
            n.addAction(new NotificationCompat.Action.Builder(0, en ? "Reply" : "رد", post(c, p.getJSONObject("msg"), "reply", tag, en, true))
                    .addRemoteInput(new RemoteInput.Builder("text").setLabel(en ? "Message" : "رسالة").build()).build())
                    .addAction(0, en ? "Mark as read" : "تمييز كمقروءة", post(c, p.getJSONObject("msg"), "read", tag, en, false));
        }
        say(c, tag, n);
    }

    /** Better a plain line than silence. */
    private static void say(Context c, String tag, NotificationCompat.Builder n) {
        AlertService.channels(c);
        Notification all = n.build();
        if (!AlertService.alert(c, tag, ID, all)) c.getSystemService(NotificationManager.class).notify(tag, ID, all);
    }

    /** Kept for the setup screen, so that a phone nobody here has can say what went wrong. */
    static void trouble(Context c, String what) { kept(c).edit().putString("trouble", what.length() > 200 ? what.substring(0, 200) : what).apply(); }

    static final String TRIAL = "00000000-0000-0000-0000-000000000000";

    /** A call from nobody, to see and hear how one arrives. */
    static void trial(Context c) {
        PendingIntent nothing = PendingIntent.getBroadcast(c, 0, new Intent(c, Said.class).setData(Uri.parse("zord:trial")), PendingIntent.FLAG_IMMUTABLE);
        AlertService.forget();
        say(c, "call-" + TRIAL, new NotificationCompat.Builder(c, "messages").setSmallIcon(R.drawable.ic_notification)
                .setContentTitle("My Zord").setContentText(c.getString(R.string.trial_text)).setContentIntent(nothing)
                .addAction(0, "Answer", nothing).addAction(0, "Decline", nothing));
    }

    static boolean quiet(Context c, String tag) {
        try {
            JSONArray all = new JSONArray(kept(c).getString("quiet", "[]"));
            for (int i = 0; i < all.length(); i++) if (tag.equals("chat-" + all.getString(i))) return true;
        } catch (JSONException none) { /* it rings */ }
        return false;
    }

    /** The site is open in front of the person: it lives in this app's own task. */
    @SuppressWarnings("deprecation") // the old list still shows an app its own tasks, first the one in front
    static boolean watched(Context c) {
        PowerManager power = c.getSystemService(PowerManager.class);
        ActivityManager all = c.getSystemService(ActivityManager.class);
        if (power == null || !power.isInteractive() || all == null) return false;
        try {
            for (ActivityManager.AppTask t : all.getAppTasks()) {
                ActivityManager.RecentTaskInfo i = t.getTaskInfo();
                if (i.topActivity == null || i.topActivity.getPackageName().equals(c.getPackageName())) continue;
                if (Build.VERSION.SDK_INT >= 31) { if (i.isVisible()) return true; continue; }
                List<ActivityManager.RunningTaskInfo> front = all.getRunningTasks(1);
                if (!front.isEmpty() && front.get(0).id == i.id) return true;
            }
        } catch (RuntimeException hidden) { /* then say it */ }
        return false;
    }

    private static PendingIntent open(Context c, String path) {
        Intent to = new Intent(Intent.ACTION_VIEW, Uri.parse(c.getString(R.string.launch_url) + path.substring(1)), c, LauncherActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, to, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Decline pressed in the banner: silence at once, then the caller hears. */
    static PendingIntent decline(Context c, PendingIntent no, String tag, int id) {
        Intent to = new Intent(c, Said.class).setData(Uri.parse("zord:no/" + Uri.encode(tag))).putExtra("action", "no").putExtra("no", no).putExtra("tag", tag).putExtra("id", id);
        return PendingIntent.getBroadcast(c, 0, to, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent post(Context c, JSONObject pass, String action, String tag, boolean en, boolean typed) {
        Intent to = new Intent(c, Said.class).setData(Uri.parse("zord:" + action + "/" + tag)).putExtra("pass", String.valueOf(pass)).putExtra("action", action).putExtra("tag", tag).putExtra("en", en);
        return PendingIntent.getBroadcast(c, 0, to, PendingIntent.FLAG_UPDATE_CURRENT | (typed ? (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0) : PendingIntent.FLAG_IMMUTABLE));
    }

    /** The sender's picture, if it comes quickly: a call must not wait for it. */
    private static Bitmap face(String from) {
        if (!from.startsWith("https://")) return null;
        Bitmap[] got = {null};
        Thread t = new Thread(() -> {
            try {
                byte[] all = fetch(from, null, 2 << 20);
                BitmapFactory.Options size = new BitmapFactory.Options();
                size.inJustDecodeBounds = true;
                BitmapFactory.decodeByteArray(all, 0, all.length, size);
                size.inJustDecodeBounds = false;
                size.inSampleSize = Math.max(1, Math.min(size.outWidth, size.outHeight) / 256);
                got[0] = BitmapFactory.decodeByteArray(all, 0, all.length, size);
            } catch (IOException | RuntimeException none) { /* a letter stands in for it */ }
        }, "face");
        t.start();
        try { t.join(1500); } catch (InterruptedException stop) { Thread.currentThread().interrupt(); }
        return got[0];
    }

    private static byte[] fetch(String url, byte[] body, int most) throws IOException {
        HttpURLConnection line = (HttpURLConnection) new URL(url).openConnection();
        line.setConnectTimeout(6000);
        line.setReadTimeout(8000);
        try {
            if (body != null) {
                line.setRequestMethod("POST");
                line.setDoOutput(true);
                line.setRequestProperty("Content-Type", "application/json");
                line.getOutputStream().write(body);
            }
            if (line.getResponseCode() / 100 != 2) throw new IOException("HTTP " + line.getResponseCode());
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] part = new byte[8192];
            try (InputStream in = line.getInputStream()) { for (int n; (n = in.read(part)) > 0; ) { out.write(part, 0, n); if (out.size() > most) throw new IOException("big"); } }
            return out.toByteArray();
        } finally { line.disconnect(); }
    }

    /** A button in the notification: reply, mark as read, decline. The server's own pass lets it through. */
    public static class Said extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent in) {
            String action = in.getStringExtra("action"), tag = in.getStringExtra("tag");
            if ("no".equals(action)) {
                AlertService.settle(c, tag, in.getIntExtra("id", 0));
                AlertService.refuse(c, Build.VERSION.SDK_INT >= 33 ? in.getParcelableExtra("no", PendingIntent.class) : in.getParcelableExtra("no"));
                return;
            }
            boolean en = in.getBooleanExtra("en", false);
            Bundle typed = RemoteInput.getResultsFromIntent(in);
            String text = typed == null ? "" : String.valueOf(typed.getCharSequence("text")).trim();
            NotificationManager manager = c.getSystemService(NotificationManager.class);
            if (action == null || manager == null) return;
            if (action.equals("reply") && text.isEmpty()) return;
            PendingResult wait = goAsync();
            new Thread(() -> {
                try {
                    JSONObject o = new JSONObject(in.getStringExtra("pass"));
                    String url = o.getString("url");
                    o.remove("url");
                    o.put("action", action);
                    if (action.equals("reply")) o.put("id", UUID.randomUUID().toString()).put("text", text.substring(0, Math.min(4000, text.length())));
                    byte[] body = o.toString().getBytes(StandardCharsets.UTF_8);
                    boolean sent = false;
                    for (int i = 0; i < 2 && !sent && url.startsWith("https://"); i++) { // the id lets a second try arrive once
                        try { fetch(url, body, 1 << 16); sent = true; } catch (IOException again) { Log.w(LOG, action + " " + again); }
                    }
                    if (action.equals("decline")) return;
                    if (sent || action.equals("read")) { manager.cancel(tag, ID); return; }
                    AlertService.channels(c);
                    manager.notify(tag, ID, new NotificationCompat.Builder(c, "messages").setSmallIcon(R.drawable.ic_notification).setColor(c.getColor(R.color.zord))
                            .setContentTitle("My Zord").setContentText(en ? "Your reply was not sent. Press to try again." : "لم يصل ردك. اضغط للمحاولة مرة أخرى.")
                            .setAutoCancel(true).setContentIntent(open(c, "/chat/" + tag.replace("chat-", ""))).build());
                } catch (JSONException odd) { Log.w(LOG, "no pass", odd); }
                finally { wait.finish(); }
            }, "said").start();
        }
    }
}
