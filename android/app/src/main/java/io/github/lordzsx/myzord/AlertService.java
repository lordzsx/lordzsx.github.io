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
 * messenger's. A call becomes a real incoming call: it rings with Zord's tune, sits on top like any
 * phone call, and fills the screen when the phone is locked.
 */
public class AlertService extends DelegationService {
    static final long RING_MS = 45_000;
    private static final String CHANNEL = "calls";
    private static final String MESSAGES = "messages";
    private static final String QUIET = "messages_quiet";
    private static final long[] BUZZ = {0, 500, 200, 500, 1200};
    private static final Pattern CALL = Pattern.compile("call-([0-9a-fA-F-]{36})");
    private static String ringing;
    private static long since;

    @Override
    public boolean onNotifyNotificationWithChannel(String tag, int id, Notification web, String channelName) {
        if (web == null) return false;
        if (tag != null && tag.startsWith("chat-")) {
            if (!onAreNotificationsEnabled(channelName)) return false;
            try { message(this, tag, id, web); return true; }
            catch (RuntimeException broken) { return super.onNotifyNotificationWithChannel(tag, id, web, channelName); }
        }
        Matcher m = CALL.matcher(tag == null ? "" : tag);
        if (!m.find()) return super.onNotifyNotificationWithChannel(tag, id, web, channelName);
        if (!rings(web)) { // missed, or settled elsewhere
            stop(this, tag, id);
            return super.onNotifyNotificationWithChannel(tag, id, web, channelName);
        }
        if (!onAreNotificationsEnabled(channelName)) return false;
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
        CharSequence title = web.extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence text = web.extras.getCharSequence(Notification.EXTRA_TEXT);
        String name = title == null || title.length() == 0 ? c.getString(R.string.app_name) : title.toString();
        // The site marks a muted chat's message as silent: no sound and no buzz.
        boolean quiet = web.defaults == 0 && (web.vibrate == null || web.vibrate.length == 0);
        channels(c);
        Bitmap face = round(picture(c, web.getLargeIcon()));
        Person.Builder who = new Person.Builder().setName(name).setKey(tag);
        if (face != null) who.setIcon(IconCompat.createWithBitmap(face));
        NotificationCompat.MessagingStyle talk = null;
        for (StatusBarNotification old : manager.getActiveNotifications()) { // go on from what is still unread
            if (tag.equals(old.getTag()) && old.getId() == id) talk = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(old.getNotification());
        }
        if (talk == null) talk = new NotificationCompat.MessagingStyle(new Person.Builder().setName(c.getString(R.string.you)).build());
        // The page and the server may both speak of one message.
        int told = talk.getMessages().size();
        NotificationCompat.MessagingStyle.Message last = told == 0 ? null : talk.getMessages().get(told - 1);
        if (last != null && last.getText() != null && last.getText().toString().contentEquals(text == null ? "" : text) && System.currentTimeMillis() - last.getTimestamp() < 3000) return;
        talk.addMessage(text == null ? "" : text, System.currentTimeMillis(), who.build());
        manager.notify(tag, id, new NotificationCompat.Builder(c, quiet ? QUIET : MESSAGES)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(c.getColor(R.color.zord))
                .setLargeIcon(face)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setPriority(quiet ? NotificationCompat.PRIORITY_LOW : NotificationCompat.PRIORITY_HIGH)
                .setDefaults(quiet ? 0 : NotificationCompat.DEFAULT_ALL)
                .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
                .setAutoCancel(true)
                .setContentIntent(web.contentIntent).setDeleteIntent(web.deleteIntent)
                .setStyle(talk)
                .build());
    }

    static void ring(Context c, String tag, int id, String call, Notification web) {
        if (web.extras == null || web.actions == null || web.actions.length < 2 || web.actions[1] == null) return;
        PendingIntent decline = web.actions[1].actionIntent;
        if (decline == null) return;
        CharSequence title = web.extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence text = web.extras.getCharSequence(Notification.EXTRA_TEXT);
        String name = title == null || title.length() == 0 ? c.getString(R.string.app_name) : title.toString();
        boolean video = text != null && (text.toString().contains("فيديو") || text.toString().toLowerCase().contains("video"));
        Bitmap face = picture(c, web.getLargeIcon());

        Intent screen = new Intent(c, CallActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION)
                .putExtra("tag", tag).putExtra("id", id).putExtra("call", call).putExtra("name", name)
                .putExtra("text", text == null ? "" : text.toString()).putExtra("video", video).putExtra("decline", decline).putExtra("face", face);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent open = PendingIntent.getActivity(c, 1, screen, flags);
        PendingIntent answer = PendingIntent.getActivity(c, 2, new Intent(screen).putExtra("answer", true), flags);

        channels(c);
        Person.Builder who = new Person.Builder().setName(name).setImportant(true);
        if (face != null) who.setIcon(IconCompat.createWithBitmap(face));
        Notification n = new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentTitle(name).setContentText(text)
                .setLargeIcon(face)
                .setColor(c.getColor(R.color.zord)).setColorized(true)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true).setAutoCancel(false).setTimeoutAfter(RING_MS)
                .setSound(tune(c), AudioManager.STREAM_RING).setVibrate(BUZZ)
                .setContentIntent(open).setFullScreenIntent(open, true)
                .setStyle(NotificationCompat.CallStyle.forIncomingCall(who.build(), decline, answer).setIsVideo(video))
                .build();
        n.flags |= Notification.FLAG_INSISTENT; // keep ringing until it is settled
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        ringing = tag;
        since = SystemClock.elapsedRealtime();
        manager.notify(tag, id, n);
    }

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
        NotificationChannel messages = new NotificationChannel(MESSAGES, c.getString(R.string.messages), NotificationManager.IMPORTANCE_HIGH);
        messages.enableVibration(true);
        messages.enableLights(true);
        messages.setLightColor(c.getColor(R.color.zord));
        NotificationChannel quiet = new NotificationChannel(QUIET, c.getString(R.string.messages_quiet), NotificationManager.IMPORTANCE_LOW);
        manager.createNotificationChannels(Arrays.asList(calls, messages, quiet));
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
