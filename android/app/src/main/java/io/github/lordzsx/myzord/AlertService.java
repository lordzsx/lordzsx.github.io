package io.github.lordzsx.myzord;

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

import androidx.core.app.NotificationCompat;
import androidx.core.app.Person;
import androidx.core.graphics.drawable.IconCompat;

import com.google.androidbrowserhelper.trusted.DelegationService;

import java.util.Arrays;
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
    private static final String CHANNEL = "calls";
    /** Rings the same, without a banner: the call's own screen is already open. */
    private static final String SCREEN = "calls_screen";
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
        if (tag != null && tag.startsWith("chat-")) {
            if (!onAreNotificationsEnabled(channelName)) return false;
            try { message(this, tag, id, web); return true; }
            catch (RuntimeException broken) { return super.onNotifyNotificationWithChannel(tag, id, web, channelName); }
        }
        if (tag != null && tag.startsWith("talk-")) {
            if (!onAreNotificationsEnabled(channelName)) return false;
            try { talk(this, tag, id, web); return true; }
            catch (RuntimeException broken) { return super.onNotifyNotificationWithChannel(tag, id, web, channelName); }
        }
        Matcher m = CALL.matcher(tag == null ? "" : tag);
        if (!m.find()) return super.onNotifyNotificationWithChannel(tag, id, web, channelName);
        if (!rings(web)) { // missed, or settled elsewhere
            stop(this, tag, id);
            if (!onAreNotificationsEnabled(channelName)) return false;
            try { missed(this, tag, id, web); return true; } catch (RuntimeException broken) { /* as the browser would show it */ }
            return super.onNotifyNotificationWithChannel(tag, id, web, channelName);
        }
        if (!onAreNotificationsEnabled(channelName)) return false;
        if (tag.equals(settled)) return true; // answered here a moment ago, while the site was still opening
        // The site repeats a call for browsers that cannot ring; here it already does.
        if (tag.equals(ringing) && SystemClock.elapsedRealtime() - since < RING_MS) return true;
        try {
            ring(this, tag, id, m.group(1), web);
        } catch (RuntimeException broken) {
            // A malformed web notification must never take the whole app down.
            return super.onNotifyNotificationWithChannel(tag, id, web, channelName);
        }
        return true;
    }

    @Override
    public void onCancelNotification(String tag, int id) {
        if (tag != null && tag.equals(ringing)) stop(this, tag, id);
        super.onCancelNotification(tag, id);
    }

    /** A chat's messages gather in one notification, under the sender's name and picture. */
    static void message(Context c, String tag, int id, Notification web) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        String name = name(c, web), text = text(web);
        // The site marks a muted chat's message as silent: no sound and no buzz.
        boolean quiet = web.defaults == 0 && (web.vibrate == null || web.vibrate.length == 0);
        channels(c);
        Bitmap face = round(picture(c, web.getLargeIcon()));
        Person.Builder who = new Person.Builder().setName(name).setKey(tag);
        if (face != null) who.setIcon(IconCompat.createWithBitmap(face));
        NotificationCompat.MessagingStyle talk = null;
        Notification before = null;
        for (StatusBarNotification old : manager.getActiveNotifications()) { // go on from what is still unread
            if (tag.equals(old.getTag()) && old.getId() == id) { before = old.getNotification(); talk = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(before); }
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
        n.getExtras().putString(TOLD, repeated ? "both" : from.equals("page") ? "server" : "page");
        for (int i = 0; i < actions(able); i++) {
            NotificationCompat.Action a = NotificationCompat.getAction(able, i);
            if (a == null) continue;
            boolean reply = a.getRemoteInputs() != null && a.getRemoteInputs().length > 0;
            n.addAction(new NotificationCompat.Action.Builder(a)
                    .setSemanticAction(reply ? NotificationCompat.Action.SEMANTIC_ACTION_REPLY : NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ)
                    .setShowsUserInterface(false).build());
        }
        manager.notify(tag, id, n.build());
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
        if (!m.find()) return c.getColor(R.color.zord);
        int out = 0;
        for (char digit : m.group(1).toCharArray()) out = out * 4 + DIGITS.indexOf(digit);
        return 0xFF000000 | out;
    }

    static void ring(Context c, String tag, int id, String call, Notification web) {
        if (web.extras == null || web.actions == null || web.actions.length < 2 || web.actions[1] == null) return;
        PendingIntent decline = web.actions[1].actionIntent;
        if (decline == null) return;
        String name = name(c, web), text = text(web);
        boolean video = text.contains("فيديو") || text.toLowerCase().contains("video");
        Bitmap face = picture(c, web.getLargeIcon());

        Intent screen = new Intent(c, CallActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION)
                .putExtra("tag", tag).putExtra("id", id).putExtra("call", call).putExtra("name", name)
                .putExtra("text", text).putExtra("colour", colour(c, web)).putExtra("video", video).putExtra("decline", decline).putExtra("face", face);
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
                .setSound(tune(c), AudioManager.STREAM_RING).setVibrate(BUZZ)
                .setContentIntent(open).setFullScreenIntent(open, true)
                .setStyle(NotificationCompat.CallStyle.forIncomingCall(who.build(), decline, answer).setIsVideo(video));
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        ringing = tag;
        since = SystemClock.elapsedRealtime();
        if (!CallSetupActivity.mayFill(c)) { manager.notify(tag, id, insist(n)); return; }
        try { c.startActivity(screen); } catch (RuntimeException refused) { /* the banner below */ }
        settleIn(manager, tag, id, n, 8);
    }

    /** Ring quietly under the call's screen once it is there; if the phone refused it, drop the banner instead. */
    private static void settleIn(NotificationManager manager, String tag, int id, NotificationCompat.Builder n, int tries) {
        LATER.postDelayed(() -> {
            if (!tag.equals(ringing)) return; // settled meanwhile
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
    static void settle(Context context, String tag, int id) { settled = tag; stop(context, tag, id); }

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
        ringing = null;
        CallActivity.close(tag);
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager != null) manager.cancel(tag, id);
    }

    /** By name: the phone remembers this address, and numbers change between versions. */
    private static Uri tune(Context c) { return Uri.parse("android.resource://" + c.getPackageName() + "/raw/" + c.getResources().getResourceEntryName(R.raw.zord_ring)); }

    /** The names people see in the phone's own settings for My Zord, each with its own switch and sound. */
    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        NotificationChannel calls = new NotificationChannel(CHANNEL, c.getString(R.string.calls), NotificationManager.IMPORTANCE_HIGH);
        calls.setSound(tune(c), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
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
