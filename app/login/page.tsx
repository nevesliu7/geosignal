"use client";

import { ArrowRight, KeyRound, ShieldCheck } from "lucide-react";
import { useState } from "react";

export default function LoginPage() {
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setLoading(true); setError("");
    try {
      const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sign-in failed");
      const next = new URLSearchParams(window.location.search).get("next") || "/";
      window.location.assign(next.startsWith("/") ? next : "/");
    } catch (err) { setError(err instanceof Error ? err.message : "Sign-in failed"); }
    finally { setLoading(false); }
  };
  return <main className="login-page"><div className="login-card"><div className="login-logo"><span className="brand-icon"><span/></span><strong>Signal<span>GEO</span></strong></div><div className="login-shield"><ShieldCheck/></div><h1>Enterprise access</h1><p>Enter the access token configured by your SignalGEO administrator.</p><form onSubmit={submit}><label>Access token<div><KeyRound/><input type="password" autoComplete="current-password" value={token} onChange={(event)=>setToken(event.target.value)} placeholder="Enter access token"/></div></label>{error&&<span className="login-error">{error}</span>}<button disabled={loading||!token}>{loading?"Signing in…":"Continue"}<ArrowRight/></button></form><small>For production deployments, place SignalGEO behind your enterprise SSO or zero-trust gateway and keep token authentication as a fallback.</small></div></main>;
}
