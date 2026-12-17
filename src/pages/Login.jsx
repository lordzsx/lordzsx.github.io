import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44, isAuthProviderEnabled } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogIn, Mail, Lock, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import AppleIcon from "@/components/AppleIcon";
import FacebookIcon from "@/components/FacebookIcon";

const SOCIAL_PROVIDERS = [
  { key: "google", label: "Google", Icon: GoogleIcon },
  { key: "apple", label: "Apple", Icon: AppleIcon },
  { key: "facebook", label: "Facebook", Icon: FacebookIcon },
];

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [enabledProviders, setEnabledProviders] = useState([]);
  useEffect(() => {
    let on = true;
    Promise.all(SOCIAL_PROVIDERS.map((p) => isAuthProviderEnabled(p.key).then((v) => (v ? p.key : null))))
      .then((flags) => { if (on) setEnabledProviders(flags.filter(Boolean)); });
    return () => { on = false; };
  }, []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await base44.auth.loginViaEmailPassword(email, password);
      // Supabase persists the session before resolving, but verify it before
      // leaving the form so a storage/network hiccup cannot look like success.
      if (!(await base44.auth.isAuthenticated())) {
        throw new Error("تعذّر بدء الجلسة. أعد المحاولة.");
      }
      // Only same-site paths: "//evil.com" or "/\\evil.com" must not leave the app.
      const raw = new URLSearchParams(window.location.search).get("from_url");
      let dest = "/";
      try {
        const u = new URL(raw || "/", window.location.origin);
        if (u.origin === window.location.origin && !u.pathname.startsWith("/login")) dest = u.pathname + u.search + u.hash;
      } catch { /* keep "/" */ }
      window.location.replace(dest);
    } catch (err) {
      const message = err?.message || "البريد أو كلمة المرور غير صحيحة";
      setError(/failed to fetch|networkerror|network request/i.test(message)
        ? "تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة."
        : /quota|storage|localstorage|sessionstorage/i.test(message)
          ? "تعذّر حفظ جلسة الدخول. امسح مساحة من تخزين المتصفح أو اسمح بالتخزين ثم أعد المحاولة."
          : message);
    } finally {
      setLoading(false);
    }
  };

  const handleSocial = (provider) => {
    base44.auth.loginWithProvider(provider, "/");
  };

  return (
    <AuthLayout
      icon={LogIn}
      title="مرحباً بعودتك"
      subtitle="سجّل الدخول إلى مكتبتك"
      footer={
        <>
          ليس لديك حساب؟{" "}
          <Link to="/register" className="text-primary font-medium hover:underline">
            أنشئ حساباً
          </Link>
        </>
      }
    >
      {enabledProviders.length > 0 && (<>
      <div className="space-y-2.5 mb-6">
        {SOCIAL_PROVIDERS.filter((p) => enabledProviders.includes(p.key)).map(({ key, label, Icon }) => (
          <Button key={key} variant="outline" className="w-full h-12 text-sm font-medium" onClick={() => handleSocial(key)}>
            <Icon className="w-5 h-5 mr-2" />
            المتابعة باستخدام {label}
          </Button>
        ))}
      </div>

      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-3 text-muted-foreground">or</span>
        </div>
      </div>
      </>)}

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">البريد الإلكتروني</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com" dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">كلمة المرور</Label>
            <Link to="/forgot-password" className="text-xs text-primary hover:underline">
              نسيت كلمة المرور؟
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              جارٍ الدخول...
            </>
          ) : (
            "تسجيل الدخول"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
