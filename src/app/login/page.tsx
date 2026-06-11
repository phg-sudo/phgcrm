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
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <style>{`
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
        body{font-family:'Inter',system-ui,sans-serif;background:#F8FAFC;color:#0F172A;min-height:100vh;-webkit-font-smoothing:antialiased}
        .wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;background:linear-gradient(135deg,#EFF6FF 0%,#F0FDF4 100%)}
        .box{width:100%;max-width:420px}
        .logo{text-align:center;margin-bottom:32px}
        .wordmark{font-size:28px;font-weight:700;color:#2563EB;letter-spacing:-0.5px}
        .logo-sub{font-size:12px;color:#64748B;letter-spacing:0.08em;text-transform:uppercase;margin-top:4px;font-weight:500}
        .card{background:#fff;border:1.5px solid #E2E8F0;border-radius:16px;padding:32px;box-shadow:0 4px 24px rgba(0,0,0,0.06)}
        .title{font-size:18px;font-weight:700;color:#0F172A;margin-bottom:4px}
        .desc{font-size:14px;color:#64748B;margin-bottom:22px}
        .divider{height:1px;background:#E2E8F0;margin:0 0 20px}
        .field{margin-bottom:14px}
        .field label{display:block;font-size:12px;color:#334155;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px}
        .field input{width:100%;padding:11px 14px;background:#F8FAFC;border:1.5px solid #CBD5E1;border-radius:8px;color:#0F172A;font-size:15px;font-family:inherit;outline:none;transition:all 0.15s}
        .field input:focus{border-color:#2563EB;box-shadow:0 0 0 3px rgba(37,99,235,0.1);background:#fff}
        .field input::placeholder{color:#94A3B8}
        .btn{width:100%;padding:12px;background:#2563EB;color:#fff;border:none;border-radius:8px;font-size:15px;font-weight:600;font-family:inherit;cursor:pointer;transition:background 0.15s;margin-top:6px}
        .btn:hover{background:#3B82F6}
        .btn:disabled{opacity:0.6;cursor:not-allowed}
        .error{background:#FEF2F2;border:1.5px solid rgba(220,38,38,0.2);border-radius:8px;padding:10px 14px;font-size:13px;color:#DC2626;margin-bottom:16px;font-weight:500}
        .footer{text-align:center;margin-top:24px;font-size:12px;color:#94A3B8}
        .dots{display:flex;gap:5px;justify-content:center;align-items:center}
        .dot{width:6px;height:6px;border-radius:50%;background:#fff;animation:b 1.1s ease infinite}
        .dot:nth-child(2){animation-delay:0.18s}
        .dot:nth-child(3){animation-delay:0.36s}
        @keyframes b{0%,100%{opacity:0.3;transform:scale(0.8)}50%{opacity:1;transform:scale(1)}}
      `}</style>
      <div className="wrap">
        <div className="box">
          <div className="logo">
            <div className="wordmark">PHG · RelIntel</div>
            <div className="logo-sub">Relationship Intelligence</div>
          </div>
          <div className="card">
            <div className="title">Sign in to your workspace</div>
            <div className="desc">Private access — authorized users only</div>
            <div className="divider"></div>
            {error && <div className="error">{error}</div>}
            <form onSubmit={handleLogin}>
              <div className="field">
                <label>Email address</label>
                <input type="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" autoFocus />
              </div>
              <div className="field">
                <label>Password</label>
                <input type="password" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password" />
              </div>
              <button className="btn" type="submit" disabled={loading}>
                {loading ? <span className="dots"><span className="dot"></span><span className="dot"></span><span className="dot"></span></span> : 'Sign in →'}
              </button>
            </form>
          </div>
          <div className="footer">PHG · Investors Guide to Joy · Private CRM</div>
        </div>
      </div>
    </>
  )
}
