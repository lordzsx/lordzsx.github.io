package io.github.lordzsx.myzord;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.view.View;

/** The caller's picture, blurred behind and round in the middle, with waves in the member's own colour. */
final class GlowView extends View {
    private static final long BEAT = 2400;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Bitmap face;
    private final String letter;
    private final int accent;
    private final Bitmap behind;
    private final ValueAnimator beat = ValueAnimator.ofFloat(0, 1);
    private Shader light;

    GlowView(Context c, Bitmap face, String name, int colour) {
        super(c);
        this.face = face;
        String who = name == null ? "" : name;
        letter = who.isEmpty() ? "Z" : who.substring(0, who.offsetByCodePoints(0, 1));
        accent = colour & 0xFFFFFF;
        behind = face == null ? null : Bitmap.createScaledBitmap(soften(face, 24), 72, 72, true);
        beat.setDuration(BEAT); beat.setRepeatCount(ValueAnimator.INFINITE); beat.setInterpolator(null);
        beat.addUpdateListener(a -> invalidate());
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    /** A small copy, smoothed three times: stretched over the screen it reads as a deep blur. */
    private static Bitmap soften(Bitmap face, int n) {
        Bitmap b = Bitmap.createScaledBitmap(Bitmap.createScaledBitmap(face, 96, 96, true), n, n, true);
        int[] from = new int[n * n], to = new int[n * n];
        b.getPixels(from, 0, n, 0, 0, n, n);
        for (int pass = 0; pass < 3; pass++) {
            for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
                int r = 0, g = 0, l = 0, k = 0;
                for (int j = Math.max(0, y - 2); j <= Math.min(n - 1, y + 2); j++) for (int i = Math.max(0, x - 2); i <= Math.min(n - 1, x + 2); i++, k++) {
                    int p = from[j * n + i]; r += p >> 16 & 0xFF; g += p >> 8 & 0xFF; l += p & 0xFF;
                }
                to[y * n + x] = 0xFF000000 | r / k << 16 | g / k << 8 | l / k;
            }
            int[] swap = from; from = to; to = swap;
        }
        return Bitmap.createBitmap(from, n, n, Bitmap.Config.ARGB_8888);
    }

    @Override protected void onAttachedToWindow() { super.onAttachedToWindow(); beat.start(); }
    @Override protected void onDetachedFromWindow() { beat.cancel(); super.onDetachedFromWindow(); }
    @Override protected void onSizeChanged(int w, int h, int ow, int oh) {
        light = new RadialGradient(w / 2f, h * 0.48f, Math.max(w, h) * 0.6f, new int[]{0x99000000 | accent, 0x33000000 | accent, 0}, new float[]{0, 0.45f, 1}, Shader.TileMode.CLAMP);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        float t = beat.getAnimatedFraction(), x = getWidth() / 2f, y = getHeight() * 0.48f, r = Math.min(getWidth(), getHeight()) * 0.19f;
        if (behind != null) { // fills the screen, cut at the sides
            float side = Math.max(getWidth(), getHeight()) * 1.1f, left = x - side / 2, top = (getHeight() - side) / 2;
            paint.setAlpha(255);
            canvas.drawBitmap(behind, null, new RectF(left, top, left + side, top + side), paint);
            canvas.drawColor(0x8C000000);
        } else {
            paint.setShader(light);
            paint.setAlpha((int) (185 + 70 * Math.sin(t * 2 * Math.PI)));
            canvas.drawRect(0, 0, getWidth(), getHeight(), paint);
            paint.setShader(null);
        }
        for (int i = 0; i < 3; i++) {
            float p = (t + i / 3f) % 1, out = 1 - (1 - p) * (1 - p);
            paint.setColor(((int) (90 * (1 - p)) << 24) | accent);
            canvas.drawCircle(x, y, r * (1 + 1.3f * out), paint);
        }
        paint.setColor(0xFF262528);
        canvas.drawCircle(x, y, r, paint);
        if (face != null) {
            BitmapShader s = new BitmapShader(face, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            Matrix m = new Matrix();
            m.setScale(2 * r / face.getWidth(), 2 * r / face.getHeight());
            m.postTranslate(x - r, y - r);
            s.setLocalMatrix(m);
            paint.setShader(s);
            canvas.drawCircle(x, y, r, paint);
            paint.setShader(null);
        } else {
            paint.setColor(0xFFFFFFFF); paint.setTextAlign(Paint.Align.CENTER); paint.setTypeface(Typeface.DEFAULT_BOLD); paint.setTextSize(r * 0.9f);
            canvas.drawText(letter, x, y - (paint.ascent() + paint.descent()) / 2, paint);
        }
    }
}
