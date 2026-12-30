import React from "react";
import { useLang } from "@/lib/i18n";

export default function AuthLayout({ icon: _Icon, title, subtitle, footer, children, embedded = false }) {
  const { dir } = useLang();
  const Heading = embedded ? "p" : "h1";
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10" dir={dir} style={{ backgroundImage: "radial-gradient(ellipse at top, rgb(var(--neon-rgb) / 0.16), transparent 60%)" }}>
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <img decoding="async" src="/my-zord-logo.jpg" alt="My Zord" className="zord-logo-img mx-auto mb-4 h-24 w-24 rounded-3xl" style={{ boxShadow: '0 0 36px rgba(220,20,60,0.4)' }} />
          <Heading className="text-3xl font-bold tracking-tight text-foreground">{title}</Heading>
          {subtitle && <p className="text-muted-foreground mt-2">{subtitle}</p>}
        </div>
        <div className="bg-card rounded-2xl shadow-sm border border-border p-8">
          {children}
        </div>
        {footer && (
          <p className="text-center text-sm text-muted-foreground mt-6">{footer}</p>
        )}
      </div>
    </div>
  );
}
