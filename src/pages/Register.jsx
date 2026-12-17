import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44, isAuthProviderEnabled } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Mail, Lock, Loader2 } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import AppleIcon from "@/components/AppleIcon";
import FacebookIcon from "@/components/FacebookIcon";

import { toast } from "@/components/ui/use-toast";

const SOCIAL_PROVIDERS = [
  { key: "google", label: "Google", Icon: GoogleIcon },
  { key: "apple", label: "Apple", Icon: AppleIcon },
  { key: "facebook", label: "Facebook", Icon: FacebookIcon },
];

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [enabledProviders, setEnabledProviders] = useState([]);
  useEffect(() => {
    let on = true;
    Promise.all(SOCIAL_PROVIDERS.map((p) => isAuthProviderEnabled(p.key).then((v) => (v ? p.key : null))))
      .then((flags) => { if (on) setEnabledProviders(flags.filter(Boolean)); });
    return () => { on = false; };
  }, []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOtp, setShowOtp] = useState(false);
  const [otpCode, setOtpCode] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("كلمتا المرور غير متطابقتين");
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError("كلمة المرور يجب أن تكون 8 أحرف على الأقل وتحتوي على حروف وأرقام");
      return;
    }
    setLoading(true);
    try {
      const res = await base44.auth.register({ email, password });
      if (res?.access_token) { window.location.href = "/"; return; }
      setShowOtp(true);
    } catch (err) {
      setError(err.message || "تعذّر إنشاء الحساب");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await base44.auth.verifyOtp({ email, otpCode });
      if (result?.access_token) {
        base44.auth.setToken(result.access_token);
      }
      window.location.href = "/";
    } catch (err) {
      setError(err.message || "رمز التحقق غير صحيح");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    try {
      await base44.auth.resendOtp(email);
      toast({
        title: "تم إرسال الرمز",
        description: "تحقق من بريدك للحصول على الرمز الجديد.",
      });
    } catch (err) {
      setError(err.message || "تعذّر إعادة إرسال الرمز");
    }
  };

  const handleSocial = (provider) => {
    base44.auth.loginWithProvider(provider, "/");
  };

  if (showOtp) {
    return (
      <AuthLayout
        icon={Mail}
        title="تأكيد بريدك الإلكتروني"
        subtitle={`We sent a code to ${email}`}
      >
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        <div className="flex justify-center mb-6">
          <InputOTP
            maxLength={6}
            value={otpCode}
            onChange={setOtpCode}
            autoFocus
            autoComplete="one-time-code"
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button
          className="w-full h-12 font-medium"
          onClick={handleVerify}
          disabled={loading || otpCode.length < 6}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              جارٍ التحقق...
            </>
          ) : (
            "تأكيد"
          )}
        </Button>
        <p className="text-center text-sm text-muted-foreground mt-4">
          لم يصلك الرمز؟{" "}
          <button onClick={handleResend} className="text-primary font-medium hover:underline">
            إعادة الإرسال
          </button>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      title="إنشاء حساب جديد"
      subtitle="سجّل لتبدأ مكتبتك في My Zord"
      footer={
        <>
          لديك حساب؟{" "}
          <Link to="/login" className="text-primary font-medium hover:underline">
            سجّل الدخول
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
          <Label htmlFor="password">كلمة المرور</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">تأكيد كلمة المرور</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              جارٍ إنشاء الحساب...
            </>
          ) : (
            "إنشاء الحساب"
          )}
        </Button>
      </form>
      <p className="mt-4 text-center text-[11px] leading-6 text-muted-foreground">
        بإنشاء الحساب، أنت توافق على{' '}
        <Link to="/about#terms" className="font-bold text-primary hover:underline">شروط الاستخدام</Link>
        {' '}وتقرّ باطلاعك على{' '}
        <Link to="/about#privacy" className="font-bold text-primary hover:underline">سياسة الخصوصية</Link>.
      </p>
    </AuthLayout>
  );
}
