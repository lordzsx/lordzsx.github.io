package io.github.lordzsx.myzord;

import android.app.ActivityOptions;
import android.app.KeyguardManager;
import android.os.PowerManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.service.notification.StatusBarNotification;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.content.LocusIdCompat;
import androidx.core.content.pm.ShortcutInfoCompat;
import androidx.core.content.pm.ShortcutManagerCompat;
import androidx.core.graphics.drawable.IconCompat;

import com.google.androidbrowserhelper.trusted.DelegationService;
import com.google.androidbrowserhelper.trusted.LauncherActivity;

import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Shows the site's notifications as the app's own. A chat message drops down from the top like any
 * messenger's. A call becomes a real incoming call: it rings with Zord's tune and fills the screen.
 * Over an unlocked phone Android asks for a permission first (CallSetupActivity); without it the call
 * is a banner that stays on top until it is answered.
 */
public class AlertService extends DelegationService {
    static final long RING_MS = 45_000;
    private static final String CHANNEL = "calls_ring";
    /** Rings the same, without a banner: the call's own screen is already open. */
    private static final String SCREEN = "calls_screen_ring";
    private static final String MESSAGES = "messages";
    private static final String QUIET = "messages_quiet";
    private static final String MISSED = "calls_missed";
    private static final String TALK = "calls_ongoing";
    /** The page repeats a running call's notification every 45 s; without that word it is over. */
    private static final long TALK_MS = 150_000;
    private static final long[] BUZZ = {0, 500, 200, 500, 1200};
    /** The member's own colour, which the site sends unseen at the end of the text: 12 digits of base 4. */
    private static final String DIGITS = "\u200b\u200c\u200d\u2060";
    private static final Pattern COLOUR = Pattern.compile("\u2063([" + DIGITS + "]{12})$");
    /** The browser puts its own mark and the site's address before the site's tag: p#https://site#1chat-7. */
    private static final Pattern KIND = Pattern.compile("(?:^|#[01]?)(chat|talk|call)-");
    private static final Pattern CALL = Pattern.compile("call-([0-9a-fA-F-]{36})");
    /** Which of the two, the open page or the server, told the last message. */
    private static final String TOLD = "zord.told";
    private static String ringing;
    private static long since;
    private static String settled;
    private static final Handler LATER = new Handler(Looper.getMainLooper());

    @Override
    public boolean onNotifyNotificationWithChannel(String tag, int id, Notification web, String channelName) {
        if (web == null) return false;
        if (own(tag).equals("app-note")) { Direct.heard(this, text(web)); return true; } // the page speaks to the app
        if (kind(tag).isEmpty()) return super.onNotifyNotificationWithChannel(tag, id, web, channelName);
        if (!onAreNotificationsEnabled(channelName)) { if (!rings(web)) stop(this, tag, id); return false; }
        String own = own(tag);
        // The site repeats a call for browsers that cannot ring; here it already does.
        if (rings(web) && (own.equals(settled) || own.equals(ringing) && SystemClock.elapsedRealtime() - since < RING_MS)) return true;
        if (actions(web) > 0 && !rings(web) && !kind(tag).equals("talk") && twice("browser", tag, text(web))) return true;
        // A malformed web notification must never take the whole app down.
        return alert(this, tag, id, web) || super.onNotifyNotificationWithChannel(tag, id, web, channelName);
    }

    /** What the notification is about: chat, talk, call or nothing of ours. */
    static String kind(String tag) {
        Matcher m = KIND.matcher(tag == null ? "" : tag);
        return m.find() ? m.group(1) : "";
    }

    /** The site's own tag, without what the browser wrote before it. */
    static String own(String tag) {
        Matcher m = KIND.matcher(tag == null ? "" : tag);
        return m.find() ? tag.substring(m.start(1)) : tag == null ? "" : tag.endsWith("app-note") ? "app-note" : tag;
    }

    private static final Map<String, Long> SAID = new HashMap<>();

    /** The same word already came the other way, straight from the server or through the browser, a moment ago. */
    static boolean twice(String way, String tag, String text) {
        synchronized (SAID) {
            long now = SystemClock.elapsedRealtime();
            SAID.values().removeIf(at -> now - at > 60_000);
            String word = own(tag) + " " + text;
            if (SAID.remove((way.equals("direct") ? "browser " : "direct ") + word) != null) return true;
            SAID.put(way + " " + word, now);
            return false;
        }
    }

    /** Shows it in the app's own way. False: it could not be shown at all. */
    static boolean alert(Context c, String tag, int id, Notification web) {
        try {
            String kind = kind(tag), own = own(tag);
            if (kind.equals("chat")) message(c, tag, id, web);
            else if (kind.equals("talk")) talk(c, tag, id, web);
            else if (!rings(web)) { stop(c, tag, id); missed(c, tag, id, web); } // missed, or settled elsewhere
            else if (!own.equals(settled) && !(own.equals(ringing) && SystemClock.elapsedRealtime() - since < RING_MS)) {
                Matcher m = CALL.matcher(own);
                if (!m.find()) return false;
                ring(c, tag, id, m.group(1), web);
            }
            return true;
        } catch (RuntimeException broken) {
            Log.w("MyZord", "plain notification", broken);
            Direct.trouble(c, kind(tag) + ": " + broken);
            return false;
        }
    }

    @Override
    public void onCancelNotification(String tag, int id) {
        if (own(tag).equals(ringing)) stop(this, tag, id);
        super.onCancelNotification(tag, id);
    }

    /** A chat's messages gather in one notification, under the sender's name and picture. */
    static void message(Context c, String tag, int id, Notification web) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        String name = name(c, web), text = text(web);
        // Asked of the app's own list: what a browser builds for a channel carries no sound or buzz to tell by.
        boolean quiet = Direct.quiet(c, own(tag));
        channels(c);
        Bitmap face = round(picture(c, web.getLargeIcon()));
        Person.Builder who = new Person.Builder().setName(name).setKey(tag);
        if (face != null) who.setIcon(IconCompat.createWithBitmap(face));
        NotificationCompat.MessagingStyle talk = null;
        Notification before = null;
        StatusBarNotification other = null;
        for (StatusBarNotification old : manager.getActiveNotifications()) { // go on from what is still unread
            if (!own(tag).equals(own(old.getTag()))) continue;
            before = old.getNotification();
            talk = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(before);
            if (!tag.equals(old.getTag()) || old.getId() != id) other = old; // it came the other way
        }
        if (talk == null) talk = new NotificationCompat.MessagingStyle(new Person.Builder().setName(c.getString(R.string.you)).build());
        // The page and the server may both speak of one message.
        int told = talk.getMessages().size();
        NotificationCompat.MessagingStyle.Message last = told == 0 ? null : talk.getMessages().get(told - 1);
        String from = actions(web) > 0 ? "page" : "server"; // whose word this one would repeat
        boolean repeated = last != null && last.getText() != null && last.getText().toString().equals(text)
                && System.currentTimeMillis() - last.getTimestamp() < 15_000 && from.equals(before.extras.getString(TOLD));
        // Only the server's word carries Reply and Mark as read; keep them whichever of the two came first.
        Notification able = actions(web) > 0 ? web : before;
        if (!repeated) talk.addMessage(text, System.currentTimeMillis(), who.build());
        NotificationCompat.Builder n = new NotificationCompat.Builder(c, quiet ? QUIET : MESSAGES)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(colour(c, web))
                .setLargeIcon(face)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setOnlyAlertOnce(repeated)
                .setPriority(quiet ? NotificationCompat.PRIORITY_LOW : NotificationCompat.PRIORITY_HIGH)
                .setDefaults(quiet ? 0 : NotificationCompat.DEFAULT_ALL)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setAutoCancel(true)
                .setContentIntent(web.contentIntent).setDeleteIntent(web.deleteIntent)
                .setStyle(talk);
        if (own(tag).length() == 41) known(c, own(tag), name, face, who.build(), n);
        n.getExtras().putString(TOLD, repeated ? "both" : from.equals("page") ? "server" : "page");
        for (int i = 0; i < actions(able); i++) {
            NotificationCompat.Action a = NotificationCompat.getAction(able, i);
            if (a == null) continue;
            boolean reply = a.getRemoteInputs() != null && a.getRemoteInputs().length > 0;
            n.addAction(new NotificationCompat.Action.Builder(a)
                    .setSemanticAction(reply ? NotificationCompat.Action.SEMANTIC_ACTION_REPLY : NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ)
                    .setShowsUserInterface(false).build());
        }
        if (other != null) manager.cancel(other.getTag(), other.getId());
        manager.notify(tag, id, n.build());
    }

    /** The phone treats a chat it knows by name as a conversation: the sender's round picture stands first, as in other chat apps. */
    private static void known(Context c, String chat, String name, Bitmap face, Person who, NotificationCompat.Builder n) {
        try {
            Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(c.getString(R.string.launch_url) + "chat/" + chat.substring(5)), c, LauncherActivity.class);
            ShortcutInfoCompat.Builder s = new ShortcutInfoCompat.Builder(c, chat).setShortLabel(name).setLongLived(true).setPerson(who).setIntent(open).setLocusId(new LocusIdCompat(chat));
            if (face != null) s.setIcon(IconCompat.createWithBitmap(face));
            ShortcutManagerCompat.pushDynamicShortcut(c, s.build());
            n.setShortcutId(chat).setLocusId(new LocusIdCompat(chat));
        } catch (RuntimeException full) { Log.w("MyZord", "no shortcut", full); }
    }

    /** A missed call, with the caller's picture and the site's two buttons: call back, message. */
    static void missed(Context c, String tag, int id, Notification web) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        channels(c);
        boolean settledElsewhere = actions(web) == 0; // a word that leaves by itself
        NotificationCompat.Builder n = plain(c, web, settledElsewhere ? TALK : MISSED)
                .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
                .setPriority(settledElsewhere ? NotificationCompat.PRIORITY_LOW : NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true).setDeleteIntent(web.deleteIntent);
        if (!settledElsewhere) n.setDefaults(NotificationCompat.DEFAULT_ALL);
        manager.notify(tag, id, n.build());
    }

    /** The call that is running now: its time, and a button to end it. */
    static void talk(Context c, String tag, int id, Notification web) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        channels(c);
        manager.notify(tag, id, plain(c, web, TALK)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setOngoing(true).setOnlyAlertOnce(true).setTimeoutAfter(TALK_MS)
                .setWhen(web.when > 0 ? web.when : System.currentTimeMillis()).setShowWhen(true).setUsesChronometer(true)
                .build());
    }

    private static NotificationCompat.Builder plain(Context c, Notification web, String channel) {
        NotificationCompat.Builder n = new NotificationCompat.Builder(c, channel)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(name(c, web)).setContentText(text(web))
                .setLargeIcon(round(picture(c, web.getLargeIcon())))
                .setColor(colour(c, web))
                .setContentIntent(web.contentIntent);
        for (int i = 0; i < actions(web); i++) { NotificationCompat.Action a = NotificationCompat.getAction(web, i); if (a != null) n.addAction(a); }
        return n;
    }

    private static int actions(Notification n) { return n == null || n.actions == null ? 0 : n.actions.length; }

    private static String name(Context c, Notification web) {
        CharSequence title = web.extras.getCharSequence(Notification.EXTRA_TITLE);
        return title == null || title.length() == 0 ? c.getString(R.string.app_name) : title.toString();
    }

    private static String text(Notification web) {
        CharSequence text = web.extras.getCharSequence(Notification.EXTRA_TEXT);
        return text == null ? "" : COLOUR.matcher(text).replaceFirst("");
    }

    private static int colour(Context c, Notification web) {
        CharSequence text = web.extras.getCharSequence(Notification.EXTRA_TEXT);
        Matcher m = COLOUR.matcher(text == null ? "" : text);
        if (!m.find()) return Direct.kept(c).getInt("colour", c.getColor(R.color.zord));
        int out = 0;
        for (char digit : m.group(1).toCharArray()) out = out * 4 + DIGITS.indexOf(digit);
        return 0xFF000000 | out;
    }

    static void ring(Context c, String tag, int id, String call, Notification web) {
        if (web.extras == null || web.actions == null || web.actions.length < 2 || web.actions[1] == null) return;
        PendingIntent no = web.actions[1].actionIntent;
        if (no == null) return;
        PendingIntent decline = Direct.decline(c, no, tag, id);
        String name = name(c, web), text = text(web);
        boolean video = text.contains("فيديو") || text.toLowerCase().contains("video");
        Bitmap face = picture(c, web.getLargeIcon());

        Intent screen = new Intent(c, CallActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION)
                .putExtra("tag", tag).putExtra("id", id).putExtra("call", call).putExtra("name", name)
                .putExtra("text", text).putExtra("colour", colour(c, web)).putExtra("video", video).putExtra("decline", no).putExtra("face", face);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open = PendingIntent.getActivity(c, 1, screen, flags);
        PendingIntent answer = PendingIntent.getActivity(c, 2, new Intent(screen).putExtra("answer", true), flags);

        channels(c);
        Person.Builder who = new Person.Builder().setName(name).setImportant(true);
        if (face != null) who.setIcon(IconCompat.createWithBitmap(round(face)));
        NotificationCompat.Builder n = new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(name).setContentText(text)
                .setLargeIcon(round(face))
                .setColor(colour(c, web)).setColorized(true)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true).setAutoCancel(false).setTimeoutAfter(RING_MS)
                .setSound(tune(), AudioManager.STREAM_RING).setVibrate(BUZZ)
                .setContentIntent(open).setFullScreenIntent(open, true)
                .setStyle(NotificationCompat.CallStyle.forIncomingCall(who.build(), decline, answer).setIsVideo(video));
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        ringing = own(tag);
        since = SystemClock.elapsedRealtime();
        // In use: a banner from the top with Answer and Decline, as the phone's own calls come. Pressed, it opens the whole screen.
        if (inUse(c) || !CallSetupActivity.mayFill(c)) { manager.notify(tag, id, insist(n)); return; }
        try { c.startActivity(screen); } catch (RuntimeException refused) { /* the banner below */ }
        settleIn(manager, tag, id, n, 8);
    }

    /** The phone is open in someone's hand: lit, and past its lock. */
    private static boolean inUse(Context c) {
        PowerManager power = c.getSystemService(PowerManager.class);
        KeyguardManager lock = c.getSystemService(KeyguardManager.class);
        return power != null && power.isInteractive() && lock != null && !lock.isKeyguardLocked();
    }

    /** The site's own Decline, or the server's, whichever this call came with. */
    static void refuse(Context c, PendingIntent no) {
        try {
            if (no != null && Build.VERSION.SDK_INT >= 34) {
                no.send(c, 0, null, null, null, null, ActivityOptions.makeBasic().setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED).toBundle());
            } else if (no != null) no.send();
        } catch (PendingIntent.CanceledException gone) { /* it rings out for the caller */ }
    }

    /** Ring quietly under the call's screen once it is there; if the phone refused it, drop the banner instead. */
    private static void settleIn(NotificationManager manager, String tag, int id, NotificationCompat.Builder n, int tries) {
        LATER.postDelayed(() -> {
            if (!own(tag).equals(ringing)) return; // settled meanwhile
            boolean open = CallActivity.shows(tag);
            if (!open && tries > 0) { settleIn(manager, tag, id, n, tries - 1); return; }
            manager.notify(tag, id, insist(open ? n.setChannelId(SCREEN) : n));
        }, 150);
    }

    /** Keep ringing until it is settled. */
    private static Notification insist(NotificationCompat.Builder n) {
        Notification out = n.build();
        out.flags |= Notification.FLAG_INSISTENT;
        return out;
    }

    /** Answered or declined on this phone: the site may repeat the call once more before it hears. */
    static void settle(Context context, String tag, int id) { settled = own(tag); stop(context, tag, id); }

    static void forget() { settled = null; }

    /** Only a ringing call carries the site's two buttons, Answer then Decline. */
    private static boolean rings(Notification web) {
        if (web == null || web.actions == null || web.actions.length < 2) return false;
        if (web.actions[0] == null || web.actions[1] == null) return false;
        String first = String.valueOf(web.actions[0].title);
        return first.equals("رد") || first.equals("Answer");
    }

    /** The call is settled: silence, and the full screen leaves too. */
    static void stop(Context context, String tag, int id) {
        if (tag == null) return;
        if (own(tag).equals(ringing)) ringing = null;
        CallActivity.close(tag);
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        manager.cancel(tag, id);
        for (StatusBarNotification old : manager.getActiveNotifications()) if (own(tag).equals(own(old.getTag()))) manager.cancel(old.getTag(), old.getId());
    }

    /** The ringtone the owner chose for the phone's own calls. */
    private static Uri tune() { return android.provider.Settings.System.DEFAULT_RINGTONE_URI; }

    /** The names people see in the phone's own settings for My Zord, each with its own switch and sound. */
    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        // A channel keeps its first sound for ever: these two rang with Zord's own tune until 1.6.0.
        manager.deleteNotificationChannel("calls"); manager.deleteNotificationChannel("calls_screen");
        NotificationChannel calls = new NotificationChannel(CHANNEL, c.getString(R.string.calls), NotificationManager.IMPORTANCE_HIGH);
        calls.setSound(tune(), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        calls.enableVibration(true);
        calls.setVibrationPattern(BUZZ);
        calls.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        NotificationChannel screen = new NotificationChannel(SCREEN, c.getString(R.string.calls_screen), NotificationManager.IMPORTANCE_DEFAULT);
        screen.setSound(calls.getSound(), calls.getAudioAttributes());
        screen.enableVibration(true);
        screen.setVibrationPattern(BUZZ);
        screen.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        NotificationChannel messages = new NotificationChannel(MESSAGES, c.getString(R.string.messages), NotificationManager.IMPORTANCE_HIGH);
        messages.enableVibration(true);
        messages.enableLights(true);
        messages.setLightColor(c.getColor(R.color.zord));
        NotificationChannel quiet = new NotificationChannel(QUIET, c.getString(R.string.messages_quiet), NotificationManager.IMPORTANCE_LOW);
        NotificationChannel missed = new NotificationChannel(MISSED, c.getString(R.string.calls_missed), NotificationManager.IMPORTANCE_HIGH);
        missed.enableVibration(true);
        missed.enableLights(true);
        missed.setLightColor(c.getColor(R.color.zord));
        NotificationChannel talk = new NotificationChannel(TALK, c.getString(R.string.calls_ongoing), NotificationManager.IMPORTANCE_LOW);
        talk.setShowBadge(false);
        manager.createNotificationChannels(Arrays.asList(calls, screen, missed, talk, messages, quiet));
    }

    private static Bitmap picture(Context c, Icon icon) {
        Drawable d = icon == null ? null : icon.loadDrawable(c);
        Bitmap b = d instanceof BitmapDrawable ? ((BitmapDrawable) d).getBitmap() : null;
        Bitmap copy = b == null ? null : b.copy(Bitmap.Config.ARGB_8888, false);
        // Small enough to travel with the intent.
        return copy == null ? null : Bitmap.createScaledBitmap(copy, 192, 192, true);
    }

    private static Bitmap round(Bitmap face) {
        if (face == null) return null;
        Bitmap out = Bitmap.createBitmap(face.getWidth(), face.getHeight(), Bitmap.Config.ARGB_8888);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setShader(new BitmapShader(face, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        new Canvas(out).drawOval(0, 0, face.getWidth(), face.getHeight(), paint);
        return out;
    }
}
