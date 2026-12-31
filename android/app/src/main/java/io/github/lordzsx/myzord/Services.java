package io.github.lordzsx.myzord;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.RemoteException;

/**
 * One question to the phone's Google services, and their answer. They used to take such questions as a
 * broadcast too; newer versions leave a broadcast unanswered, without an error, so it goes over a
 * connection of its own. Everything here happens on the main thread.
 */
final class Services implements ServiceConnection {
    static final String NAME = "com.google.android.gms";
    static final int REGISTER = 1, ARRIVED = 2, HANDLED = 3;
    private static final long PATIENCE = 25_000;

    interface Answer { /** Either the answer, or in a word why there is none. */ void got(Bundle data, String why); }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Context app;
    private final int what;
    private final Bundle data;
    private final Answer then;
    private boolean over;

    private Services(Context app, int what, Bundle data, Answer then) { this.app = app; this.what = what; this.data = data; this.then = then; }

    static void ask(Context c, int what, Bundle data, Answer then) {
        Services s = new Services(c.getApplicationContext(), what, data, then);
        s.main.post(s::reach);
    }

    private void reach() {
        main.postDelayed(() -> end(null, "no answer"), PATIENCE);
        try {
            if (!app.bindService(new Intent("com.google.android.c2dm.intent.REGISTER").setPackage(NAME), this, Context.BIND_AUTO_CREATE)) end(null, "not there");
        } catch (RuntimeException refused) { end(null, String.valueOf(refused)); }
    }

    @Override
    public void onServiceConnected(ComponentName who, IBinder line) {
        if (over) return;
        Bundle all = new Bundle();
        all.putBoolean("oneWay", what != REGISTER);
        all.putString("pkg", app.getPackageName());
        all.putBundle("data", data);
        Message m = Message.obtain();
        m.what = what;
        m.arg1 = 1;
        m.setData(all);
        m.replyTo = new Messenger(new Handler(Looper.getMainLooper(), said -> {
            Bundle b = said.getData();
            if (b.getBoolean("unsupported", false)) end(null, "unsupported");
            else end(b.getBundle("data") == null ? b : b.getBundle("data"), null);
            return true;
        }));
        try { new Messenger(line).send(m); } catch (RemoteException | RuntimeException lost) { end(null, String.valueOf(lost)); }
    }

    @Override public void onServiceDisconnected(ComponentName who) { end(null, "cut off"); }
    @Override public void onBindingDied(ComponentName who) { end(null, "cut off"); }
    @Override public void onNullBinding(ComponentName who) { end(null, "closed"); }

    private void end(Bundle got, String why) {
        if (over) return;
        over = true;
        main.removeCallbacksAndMessages(null);
        try { app.unbindService(this); } catch (RuntimeException never) { /* it was not connected */ }
        then.got(got, why);
    }
}
