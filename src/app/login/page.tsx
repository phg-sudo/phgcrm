'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError(''); setLoading(true)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'Invalid credentials'); setLoading(false); return }
      router.push('/')
      router.refresh()
    } catch {
      setError('Something went wrong. Try again.'); setLoading(false)
    }
  }

  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600&display=swap" rel="stylesheet" />
      <style>{`
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
        body{font-family:'DM Sans',sans-serif;background:#0B0D12;color:#EDE9E0;min-height:100vh;-webkit-font-smoothing:antialiased}
        .login-wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:radial-gradient(ellipse at 50% 0%,rgba(201,168,76,0.08) 0%,transparent 60%)}
        .login-box{width:100%;max-width:400px}
        .login-logo{text-align:center;margin-bottom:36px}
        .login-wordmark{font-family:'DM Serif Display',serif;font-size:32px;color:#C9A84C;letter-spacing:-0.5px}
        .login-sub{font-size:11px;color:#56524A;letter-spacing:0.14em;text-transform:uppercase;margin-top:5px}
        .login-card{background:#14171F;border:1px solid rgba(255,255,255,0.06);border-radius:14px;padding:32px}
        .login-title{font-size:16px;font-weight:500;color:#EDE9E0;margin-bottom:4px}
        .login-desc{font-size:12px;color:#56524A;margin-bottom:24px}
        .field{margin-bottom:14px}
        .field label{display:block;font-size:10px;color:#56524A;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:5px}
        .field input{width:100%;padding:10px 12px;background:#101318;border:1px solid rgba(255,255,255,0.1);border-radius:8px;color:#EDE9E0;font-size:13px;font-family:'DM Sans',sans-serif;outline:none;transition:border-color 0.15s}
        .field input:focus{border-color:rgba(201,168,76,0.5)}
        .field input::placeholder{color:#56524A}
        .login-btn{width:100%;padding:11px;background:#C9A84C;color:#0B0D12;border:none;border-radius:8px;font-size:13px;font-weight:600;font-family:'DM Sans',sans-serif;cursor:pointer;transition:background 0.15s;margin-top:6px}
        .login-btn:hover{background:#E8C97A}
        .login-btn:disabled{opacity:0.6;cursor:not-allowed}
        .login-error{background:rgba(212,92,74,0.1);border:1px solid rgba(212,92,74,0.2);border-radius:8px;padding:9px 12px;font-size:12px;color:#D45C4A;margin-bottom:14px}
        .login-footer{text-align:center;margin-top:24px;font-size:11px;color:#56524A}
        .login-divider{height:1px;background:rgba(255,255,255,0.06);margin:20px 0}
        .dots{display:flex;gap:5px;justify-content:center;align-items:center}
        .dot{width:5px;height:5px;border-radius:50%;background:#C9A84C;animation:blink 1.1s ease infinite}
        .dot:nth-child(2){animation-delay:0.18s}
        .dot:nth-child(3){animation-delay:0.36s}
        @keyframes blink{0%,100%{opacity:0.25;transform:scale(0.8)}50%{opacity:1;transform:scale(1)}}
      `}</style>
      <div className="login-wrap">
        <div className="login-box">
          <div className="login-logo">
            <div className="login-wordmark">PHG · RelIntel</div>
            <div className="login-sub">Relationship Intelligence</div>
          </div>
          <div className="login-card">
            <div className="login-title">Sign in to your workspace</div>
            <div className="login-desc">Private access only — authorized users only</div>
            <div className="login-divider"></div>
            {error && <div className="login-error">{error}</div>}
            <form onSubmit={handleLogin}>
              <div className="field">
                <label>Email address</label>
                <input type="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" autoFocus />
              </div>
              <div className="field">
                <label>Password</label>
                <input type="password" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password" />
              </div>
              <button className="login-btn" type="submit" disabled={loading}>
                {loading ? <span className="dots"><span className="dot"></span><span className="dot"></span><span className="dot"></span></span> : 'Sign in →'}
              </button>
            </form>
          </div>
          <div className="login-footer">PHG · Investors Guide to Joy · Private CRM</div>
        </div>
      </div>
    </>
  )
}
