'use client'
import { useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'

function AuthorizeContent() {
  const params = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const scopes = (params.get('scope') || '').split(' ')
  const isReadOnly = scopes.includes('crm:read') && !scopes.includes('mcp:tools')

  async function handleAuthorize(e: React.FormEvent) {
    e.preventDefault()
    setError(''); setLoading(true)
    try {
      const res = await fetch('/api/oauth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email, password,
          client_id: params.get('client_id'),
          redirect_uri: params.get('redirect_uri'),
          state: params.get('state'),
          code_challenge: params.get('code_challenge'),
          code_challenge_method: params.get('code_challenge_method'),
          scope: params.get('scope') || 'mcp:tools'
        })
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error_description || data.error || 'Login failed'); setLoading(false); return }
      window.location.href = data.redirect_url
    } catch { setError('Something went wrong'); setLoading(false) }
  }

  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <style>{`
        *{box-sizing:border-box;margin:0;padding:0}
        body{font-family:'Inter',system-ui,sans-serif;background:linear-gradient(135deg,#EFF6FF,#F0FDF4);min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px}
        .card{background:#fff;border:1.5px solid #E2E8F0;border-radius:16px;padding:32px;max-width:400px;width:100%;box-shadow:0 4px 24px rgba(0,0,0,0.06)}
        .logo{font-size:24px;font-weight:700;color:#2563EB;margin-bottom:4px}
        .sub{font-size:12px;color:#64748B;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:20px}
        .box{background:#EFF6FF;border:1.5px solid rgba(37,99,235,0.15);border-radius:10px;padding:14px;margin-bottom:20px}
        .box-title{font-size:12px;font-weight:600;color:#2563EB;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px}
        .scope{font-size:12px;color:#64748B;display:flex;align-items:center;gap:6px;margin-top:4px}
        .scope::before{content:'✓';color:#059669;font-weight:700}
        .divider{height:1px;background:#E2E8F0;margin:16px 0}
        h2{font-size:16px;font-weight:700;color:#0F172A;margin-bottom:4px}
        p{font-size:13px;color:#64748B;margin-bottom:20px}
        .field{margin-bottom:14px}
        .field label{display:block;font-size:11px;font-weight:600;color:#334155;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:5px}
        .field input{width:100%;padding:10px 13px;background:#F8FAFC;border:1.5px solid #CBD5E1;border-radius:8px;font-size:14px;font-family:inherit;outline:none;color:#0F172A;transition:all 0.15s}
        .field input:focus{border-color:#2563EB;box-shadow:0 0 0 3px rgba(37,99,235,0.1);background:#fff}
        .btn{width:100%;padding:12px;background:#2563EB;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;font-family:inherit;cursor:pointer}
        .btn:hover{background:#3B82F6}
        .btn:disabled{opacity:0.6;cursor:not-allowed}
        .error{background:#FEF2F2;border:1.5px solid rgba(220,38,38,0.2);border-radius:8px;padding:10px 13px;font-size:12px;color:#DC2626;margin-bottom:14px;font-weight:500}
        .footer{text-align:center;font-size:11px;color:#94A3B8;margin-top:20px}
      `}</style>
      <div className="card">
        <div className="logo">PHG · RelIntel</div>
        <div className="sub">Relationship Intelligence CRM</div>
        <div className="box">
          <div className="box-title">Claude is requesting access</div>
          <div className="scope">Read contacts and scores</div>
          <div className="scope">View tasks and focus list</div>
          {!isReadOnly && <div className="scope">Log interactions and notes</div>}
          {!isReadOnly && <div className="scope">Add contacts and tasks</div>}
        </div>
        <div className="divider"></div>
        <h2>Sign in to authorize</h2>
        <p>Use your CRM credentials to approve this connection.</p>
        {error && <div className="error">{error}</div>}
        <form onSubmit={handleAuthorize}>
          <div className="field"><label>Email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="paul@investorsguidetojoy.com" required autoFocus /></div>
          <div className="field"><label>Password</label><input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required /></div>
          <button className="btn" type="submit" disabled={loading}>{loading ? 'Authorizing...' : 'Authorize Claude →'}</button>
        </form>
        <div className="footer">PHG RelIntel · Private CRM · Authorized users only</div>
      </div>
    </>
  )
}

export default function AuthorizePage() {
  return (
    <Suspense fallback={<div style={{display:'flex',alignItems:'center',justifyContent:'center',minHeight:'100vh',fontFamily:'system-ui',color:'#64748B'}}>Loading...</div>}>
      <AuthorizeContent />
    </Suspense>
  )
}
