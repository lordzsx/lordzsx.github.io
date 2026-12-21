import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

function runtimeCaptcha() {
  try {
    const raw = window.__ZORD_CAPTCHA__ || localStorage.getItem('zord_captcha');
    const cfg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (cfg?.siteKey && (cfg.provider === 'turnstile' || cfg.provider === 'hcaptcha')) return cfg;
  } catch { /* ignore malformed override */ }
  return null;
}

const override = typeof window !== 'undefined' ? runtimeCaptcha() : null;
const TURNSTILE_KEY = override?.provider === 'turnstile' ? override.siteKey : (import.meta.env.VITE_TURNSTILE_SITE_KEY || '');
const HCAPTCHA_KEY = override?.provider === 'hcaptcha' ? override.siteKey : (import.meta.env.VITE_HCAPTCHA_SITE_KEY || '');
const PROVIDER = TURNSTILE_KEY ? 'turnstile' : HCAPTCHA_KEY ? 'hcaptcha' : null;
const SITE_KEY = TURNSTILE_KEY || HCAPTCHA_KEY;

export const captchaConfigured = Boolean(PROVIDER && SITE_KEY);

function loadScript(src, id) {
  if (document.getElementById(id)) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

/**
 * Renders the captcha that the Supabase project is configured to require.
 * If no site key is provided the field is absent and the auth client reports
 * the server's captcha error clearly instead of hanging.
 */
const CaptchaField = forwardRef(function CaptchaField({ onToken, onError }, ref) {
  const boxRef = useRef(null);
  const widgetRef = useRef(null);
  const resolverRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const finish = (token) => {
    onToken?.(token || '');
    if (resolverRef.current) {
      resolverRef.current(token || '');
      resolverRef.current = null;
    }
  };

  useImperativeHandle(ref, () => ({
    async execute() {
      if (!captchaConfigured || !ready) return '';
      try {
        if (PROVIDER === 'turnstile') {
          window.turnstile?.reset(widgetRef.current);
          return await new Promise((resolve) => {
            resolverRef.current = resolve;
            window.turnstile?.execute(widgetRef.current);
            setTimeout(() => {
              if (resolverRef.current) { resolverRef.current(''); resolverRef.current = null; }
            }, 15000);
          });
        }
        return await new Promise((resolve) => {
          resolverRef.current = resolve;
          window.hcaptcha?.execute(widgetRef.current);
          setTimeout(() => {
            if (resolverRef.current) { resolverRef.current(''); resolverRef.current = null; }
          }, 15000);
        });
      } catch {
        return '';
      }
    },
    reset() {
      try {
        if (PROVIDER === 'turnstile') window.turnstile?.reset(widgetRef.current);
        else window.hcaptcha?.reset(widgetRef.current);
      } catch { /* ignore */ }
      finish('');
    },
  }), [ready]);

  useEffect(() => {
    if (!captchaConfigured) return undefined;
    let alive = true;
    const src = PROVIDER === 'turnstile'
      ? 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      : 'https://js.hcaptcha.com/1/api.js?render=explicit';
    loadScript(src, `zord-${PROVIDER}-script`).then(() => {
      if (!alive || !boxRef.current) return;
      try {
        if (PROVIDER === 'turnstile') {
          widgetRef.current = window.turnstile.render(boxRef.current, {
            sitekey: SITE_KEY,
            theme: 'dark',
            callback: finish,
            'expired-callback': () => finish(''),
            'error-callback': () => { setFailed(true); onError?.(); },
          });
        } else {
          widgetRef.current = window.hcaptcha.render(boxRef.current, {
            sitekey: SITE_KEY,
            theme: 'dark',
            callback: finish,
            'expired-callback': () => finish(''),
            'error-callback': () => { setFailed(true); onError?.(); },
          });
        }
        setReady(true);
      } catch {
        setFailed(true);
      }
    }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
    // The widget is created once per mount; callbacks are read from props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!captchaConfigured) return null;
  return (
    <div className="space-y-1">
      <div ref={boxRef} className="min-h-[65px] flex justify-center" />
      {failed && (
        <p className="text-center text-[10px] font-bold text-orange-400">
          Security check unavailable. Check your connection and retry.
        </p>
      )}
    </div>
  );
});

export default CaptchaField;
