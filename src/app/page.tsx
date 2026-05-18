'use client'
import { useState, useEffect, useCallback, useRef } from 'react'
import { Contact, IntegrationStatus, FOLDER_WARMTH_DEFAULTS, SOURCE_FOLDERS, FOLDER_COLORS } from '@/types'
import { daysSince } from '@/lib/scoring/engine'

// ── Helpers ──────────────────────────────────────────────────────
const esc = (s: unknown) => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const fmt = (n: unknown) => typeof n === 'number' ? n.toLocaleString() : String(n ?? '–')
const scoreColor = (n: number) => n >= 70 ? 'var(--green)' : n >= 45 ? 'var(--gold)' : 'var(--red)'
const scoreBg = (n: number) => n >= 70 ? 'var(--green-dim)' : n >= 45 ? 'var(--gold-dim)' : 'var(--red-dim)'
const decayColor = (d: number) => d >= 90 ? 'var(--red)' : d >= 60 ? 'var(--amber)' : d >= 30 ? 'var(--gold)' : 'var(--green)'
const folderColor = (f: string) => FOLDER_COLORS[f] ?? { bg: 'rgba(139,143,168,0.08)', fg: 'var(--text3)' }
const initials = (name: string) => name.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase()

// ── Toast system ─────────────────────────────────────────────────
type ToastColor = 'green' | 'amber' | 'red' | 'gold' | 'blue'
let toastFn: ((msg: string, c?: ToastColor) => void) | null = null

function ToastProvider() {
  const [toasts, setToasts] = useState<Array<{id: number; msg: string; color: ToastColor}>>([])
  const counter = useRef(0)
  useEffect(() => {
    toastFn = (msg, color = 'green') => {
      const id = ++counter.current
      setToasts(t => [...t, { id, msg, color }])
      setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3800)
    }
  }, [])
  const COLORS: Record<ToastColor, string> = { green:'#4CA870', amber:'#D4923A', red:'#D45C4A', gold:'#C9A84C', blue:'#4A8FD8' }
  return (
    <div style={{ position:'fixed', top:16, right:18, zIndex:9999, display:'flex', flexDirection:'column', gap:6, pointerEvents:'none' }}>
      {toasts.map(t => (
        <div key={t.id} className="animate-toast" style={{ background:'var(--card2)', border:'1px solid var(--border2)', borderRadius:'var(--rs)', padding:'9px 14px', fontSize:12, color:'var(--text)', display:'flex', alignItems:'center', gap:7, minWidth:200, boxShadow:'0 8px 24px rgba(0,0,0,0.4)', pointerEvents:'all' }}>
          <span style={{ width:6, height:6, borderRadius:'50%', background:COLORS[t.color], flexShrink:0 }}/>
          {t.msg}
        </div>
      ))}
    </div>
  )
}
const toast = (msg: string, color?: ToastColor) => toastFn?.(msg, color)

// ── Components ────────────────────────────────────────────────────
function ScorePill({ label, score }: { label: string; score: number }) {
  return (
    <span style={{ background: scoreBg(score), color: scoreColor(score), padding: '3px 8px', borderRadius: 99, fontSize: 10, fontWeight: 500, display:'inline-flex', alignItems:'center' }}>
      {label} {score}
    </span>
  )
}

function BarThin({ score }: { score: number }) {
  return (
    <div style={{ height:4, background:'rgba(255,255,255,0.06)', borderRadius:99, overflow:'hidden' }}>
      <div style={{ height:'100%', width:`${score}%`, background: scoreColor(score), borderRadius:99, transition:'width 0.6s ease' }} />
    </div>
  )
}

function FolderTag({ folder }: { folder: string }) {
  const fc = folderColor(folder)
  return (
    <span style={{ background: fc.bg, color: fc.fg, padding:'2px 7px', borderRadius:99, fontSize:9, fontWeight:500 }}>
      {folder}
    </span>
  )
}

function ChannelPill({ channel }: { channel: string }) {
  const colors: Record<string, [string, string]> = {
    email: ['var(--blue-dim)', 'var(--blue)'],
    text: ['var(--green-dim)', 'var(--green)'],
    call: ['var(--gold-dim)', 'var(--gold)'],
    linkedin: ['var(--purple-dim)', 'var(--purple)'],
    wait: ['rgba(255,255,255,0.05)', 'var(--text3)'],
  }
  const [bg, fg] = colors[channel] ?? colors.wait
  return (
    <span style={{ background: bg, color: fg, padding:'3px 9px', borderRadius:99, fontSize:10, fontWeight:500 }}>
      {channel}
    </span>
  )
}

// ── Score block for expanded cards ───────────────────────────────
function ScoreBlock({ label, score }: { label: string; score: number }) {
  return (
    <div style={{ background:'var(--bg3)', borderRadius:'var(--rxs)', padding:'8px 10px' }}>
      <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, color:'var(--text3)', marginBottom:5 }}>
        <span>{label}</span><span style={{ color: scoreColor(score), fontWeight:500 }}>{score}</span>
      </div>
      <BarThin score={score} />
    </div>
  )
}

// ── Contact card ─────────────────────────────────────────────────
function ContactCard({ contact, onDraft, onDetail, onEdit, onMarkContacted }: {
  contact: Contact
  onDraft: (c: Contact) => void
  onDetail: (c: Contact) => void
  onEdit: (c: Contact) => void
  onMarkContacted: (c: Contact) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const days = contact.daysSince ?? daysSince(contact.lastContactDate)
  const fc = folderColor(contact.sourceFolder)
  const decayStyle = days >= 90 ? 'var(--red)' : days >= 60 ? 'var(--amber)' : days >= 30 ? 'var(--gold)' : 'var(--green)'
  const leftBorder = days >= 90 ? 'var(--red)' : days >= 60 ? 'var(--amber)' : days >= 30 ? 'var(--gold)' : 'var(--green)'

  return (
    <div style={{ background:'var(--card)', border:`1px solid var(--border)`, borderLeft:`2px solid ${leftBorder}`, borderRadius:'var(--r)', overflow:'hidden', transition:'border-color 0.15s' }}>
      {/* Main row */}
      <div
        onClick={() => setExpanded(e => !e)}
        style={{ display:'grid', gridTemplateColumns:'38px 1fr auto auto auto', gap:'10px', alignItems:'center', padding:'12px 14px', cursor:'pointer' }}
        className="contact-card-row"
      >
        {/* Avatar */}
        <div style={{ width:38, height:38, borderRadius:'50%', background:fc.bg, color:fc.fg, display:'flex', alignItems:'center', justifyContent:'center', fontFamily:"'DM Serif Display', serif", fontStyle:'italic', fontSize:14, flexShrink:0 }}>
          {initials(contact.name)}
        </div>
        {/* Identity */}
        <div style={{ minWidth:0 }}>
          <div style={{ fontSize:13, fontWeight:500, color:'var(--text)', display:'flex', alignItems:'center', gap:6, flexWrap:'wrap' }}>
            {contact.name}
            {days >= 90 && <span style={{ background:'var(--red-dim)', color:'var(--red)', fontSize:9, padding:'2px 6px', borderRadius:99 }}>⚠ {days}d — re-engage</span>}
            {days >= 60 && days < 90 && <span style={{ background:'var(--amber-dim)', color:'var(--amber)', fontSize:9, padding:'2px 6px', borderRadius:99 }}>◆ {days}d — follow up</span>}
            <FolderTag folder={contact.sourceFolder} />
          </div>
          <div style={{ fontSize:11, color:'var(--text3)', marginTop:1, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
            {[contact.role, contact.company, contact.location].filter(Boolean).join(' · ')}
          </div>
        </div>
        {/* Scores — hidden on mobile */}
        <div className="scores-cell" style={{ display:'flex', gap:5, flexWrap:'wrap', justifyContent:'flex-end' }}>
          <ScorePill label="Engage" score={contact.engagementScore} />
          <ScorePill label="Client" score={contact.clientPotentialScore} />
          <ScorePill label="Ref" score={contact.referralScore} />
        </div>
        {/* Channel */}
        <div className="channel-cell" style={{ textAlign:'center', minWidth:80 }}>
          <ChannelPill channel={contact.recommendedChannel ?? 'wait'} />
          <div style={{ fontSize:9, color:'var(--text3)', marginTop:3, maxWidth:85, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
            {contact.recommendedAngle}
          </div>
        </div>
        {/* Days */}
        <div style={{ textAlign:'right', flexShrink:0, minWidth:46 }}>
          <div style={{ fontSize:17, fontWeight:300, color: decayStyle }}>{days >= 999 ? '–' : days}</div>
          <div style={{ fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.06em' }}>days ago</div>
        </div>
      </div>

      {/* Expanded */}
      {expanded && (
        <div style={{ padding:'0 14px 14px', borderTop:'1px solid var(--border)' }}>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginTop:10 }}>
            <ScoreBlock label="Engagement" score={contact.engagementScore} />
            <ScoreBlock label="Client Potential" score={contact.clientPotentialScore} />
            <ScoreBlock label="Relationship" score={contact.relationshipScore} />
            <ScoreBlock label="Referral Prob." score={contact.referralScore} />
          </div>
          {contact.lastNoteText && (
            <div style={{ background:'var(--bg3)', borderLeft:'2px solid var(--gold-dim2)', padding:'8px 11px', borderRadius:'0 var(--rxs) var(--rxs) 0', marginTop:10, fontSize:12, color:'var(--text2)', lineHeight:1.6 }}>
              <div style={{ fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:4 }}>Last note</div>
              {contact.lastNoteText}
            </div>
          )}
          <div style={{ background:'var(--gold-dim)', border:'1px solid rgba(201,168,76,0.2)', borderRadius:'var(--rs)', padding:'8px 11px', marginTop:10, fontSize:12 }}>
            <div style={{ fontSize:9, color:'var(--gold)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:4 }}>AI recommendation</div>
            Reach via <strong>{contact.recommendedChannel}</strong> · <span style={{ color:'var(--text2)' }}>{contact.recommendedAngle}</span> · <span style={{ color:'var(--text3)' }}>{contact.recommendedTiming}</span>
          </div>
          <div style={{ display:'flex', gap:7, marginTop:10, flexWrap:'wrap' }}>
            <button className="btn-gold-sm" onClick={() => onDraft(contact)}>✦ Draft {contact.recommendedChannel}</button>
            <button className="btn-outline-sm" onClick={() => onMarkContacted(contact)}>✓ Mark contacted</button>
            <button className="btn-outline-sm" onClick={() => onDetail(contact)}>Full profile</button>
            <button className="btn-outline-sm" onClick={() => onEdit(contact)}>Edit</button>
            {contact.email && <a href={`mailto:${contact.email}`} className="btn-outline-sm">Email</a>}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────
export default function HomePage() {
  const [view, setView] = useState<'queue'|'contacts'|'decay'|'analytics'|'drafts'|'import'|'settings'>('queue')
  const [contacts, setContacts] = useState<Contact[]>([])
  const [integrations, setIntegrations] = useState<IntegrationStatus[]>([])
  const [warmthScores, setWarmthScores] = useState<Record<string,number>>(FOLDER_WARMTH_DEFAULTS)
  const [search, setSearch] = useState('')
  const [folderFilter, setFolderFilter] = useState('all')
  const [sortKey, setSortKey] = useState<keyof Contact>('engagementScore')
  const [sortDir, setSortDir] = useState(-1)
  const [loading, setLoading] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [detailContact, setDetailContact] = useState<Contact | null>(null)
  const [draftContact, setDraftContact] = useState<Contact | null>(null)
  const [draftText, setDraftText] = useState('')
  const [draftChannel, setDraftChannel] = useState('email')
  const [draftLoading, setDraftLoading] = useState(false)
  const [draftNeedsReview, setDraftNeedsReview] = useState(false)
  const [addModal, setAddModal] = useState(false)
  const [editContact, setEditContact] = useState<Contact | null>(null)
  const [form, setForm] = useState<Record<string,string>>({})
  const [importing, setImporting] = useState(false)

  // Fetch data
  const fetchContacts = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: '200' })
      if (search) params.set('search', search)
      if (folderFilter !== 'all') params.set('folder', folderFilter)
      const res = await fetch(`/api/contacts?${params}`)
      const data = await res.json()
      setContacts(data.contacts ?? [])
    } catch { toast('Failed to load contacts', 'red') }
    finally { setLoading(false) }
  }, [search, folderFilter])

  const fetchIntegrations = useCallback(async () => {
    try {
      const res = await fetch('/api/integrations')
      const data = await res.json()
      setIntegrations(data.integrations ?? [])
      if (data.settings?.folderWarmthScores) setWarmthScores(data.settings.folderWarmthScores)
    } catch {}
  }, [])

  useEffect(() => { fetchContacts() }, [fetchContacts])
  useEffect(() => { fetchIntegrations() }, [fetchIntegrations])

  // Sort contacts
  const sorted = [...contacts].sort((a, b) => {
    const av = a[sortKey] as number ?? 0, bv = b[sortKey] as number ?? 0
    return av < bv ? sortDir : av > bv ? -sortDir : 0
  })

  const queueContacts = [...contacts].sort((a,b) => b.engagementScore - a.engagementScore).slice(0, 12)
  const decayContacts = [...contacts].filter(c => (c.daysSince ?? 999) >= 60).sort((a,b) => (b.daysSince??0) - (a.daysSince??0))
  const draftedContacts = contacts.filter(c => c.draftMessage)
  const folders = [...new Set(contacts.map(c => c.sourceFolder).filter(Boolean))].sort()

  // Stats
  const avgScore = contacts.length ? Math.round(contacts.reduce((s,c) => s + c.engagementScore, 0) / contacts.length) : 0

  // Actions
  const handleMarkContacted = async (c: Contact) => {
    await fetch(`/api/contacts/${c.id}`, { method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ channel:'manual' }) })
    toast(`${c.name} marked contacted ✓`, 'green')
    fetchContacts()
  }

  const handleRescore = async () => {
    toast('Re-scoring all contacts…', 'gold')
    await fetch('/api/score', { method:'POST' })
    fetchContacts()
    toast('All contacts re-scored ✓', 'green')
  }

  const handleDraft = (c: Contact) => {
    setDraftContact(c)
    setDraftChannel(c.recommendedChannel ?? 'email')
    setDraftText(c.draftMessage ?? '')
    setDraftNeedsReview(c.draftNeedsReview ?? (c.daysSince ?? 0) > 60)
  }

  const generateDraft = async () => {
    if (!draftContact) return
    setDraftLoading(true)
    try {
      const res = await fetch('/api/drafts', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contactId: draftContact.id, channel: draftChannel }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setDraftText(data.draft)
      setDraftNeedsReview(data.needsReview)
      toast('Draft generated ✓', 'green')
      fetchContacts()
    } catch(e: any) { toast('Draft error: ' + e.message, 'red') }
    finally { setDraftLoading(false) }
  }

  const handleSaveContact = async () => {
    if (!form.name) { toast('Name is required', 'amber'); return }
    const body = {
      name: form.name, email: form.email, phone: form.phone, company: form.company,
      role: form.role, industry: form.industry, location: form.location, linkedin: form.linkedin,
      sourceFolder: form.sourceFolder, lastContactDate: form.lastContactDate,
      estimatedNetWorth: form.estimatedNetWorth, taxComplexity: form.taxComplexity,
      investorStatus: form.investorStatus, businessOwner: form.businessOwner,
      lastNoteText: form.lastNoteText, status: 'active'
    }
    const url = editContact ? `/api/contacts/${editContact.id}` : '/api/contacts'
    const method = editContact ? 'PUT' : 'POST'
    const res = await fetch(url, { method, headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) })
    if (res.ok) { toast(editContact ? 'Contact updated ✓' : 'Contact added ✓', 'green'); setAddModal(false); setEditContact(null); setForm({}); fetchContacts() }
    else toast('Failed to save', 'red')
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this contact? Cannot be undone.')) return
    await fetch(`/api/contacts/${id}`, { method:'DELETE' })
    toast('Contact deleted', 'amber')
    setDetailContact(null); fetchContacts()
  }

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return
    setImporting(true)
    const text = await file.text()
    const rows = text.trim().split(/\r?\n/)
    const headers = rows[0].split(',').map(h => h.replace(/"/g,'').trim().toLowerCase().replace(/\s+/g,'_'))
    const hmap: Record<string,string> = { name:'name', full_name:'name', company:'company', organization:'company', title:'role', role:'role', email:'email', phone:'phone', linkedin:'linkedin', linkedin_url:'linkedin', source_folder:'sourceFolder', source:'sourceFolder', folder:'sourceFolder', last_contact:'lastContactDate', last_contacted:'lastContactDate', notes:'lastNoteText', note:'lastNoteText', context:'lastNoteText', estimated_net_worth:'estimatedNetWorth', net_worth:'estimatedNetWorth', business_owner:'businessOwner', investor_status:'investorStatus', tax_complexity:'taxComplexity', industry:'industry', location:'location' }
    let added = 0
    for (const row of rows.slice(1)) {
      if (!row.trim()) continue
      const cells = row.split(',').map(c => c.replace(/^"|"$/g,'').trim())
      const obj: Record<string,string> = {}
      headers.forEach((h,i) => { const key = hmap[h]; if (key) obj[key] = cells[i] || '' })
      if (!obj.name) continue
      const res = await fetch('/api/contacts', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(obj) })
      if (res.ok) added++
    }
    setImporting(false)
    toast(`Imported ${added} contacts ✓`, 'green')
    fetchContacts(); setView('contacts')
    e.target.value = ''
  }

  const handleWarmthChange = async (folder: string, val: number) => {
    const updated = { ...warmthScores, [folder]: val }
    setWarmthScores(updated)
    await fetch('/api/integrations', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ type:'settings', settings:{ folderWarmthScores: updated } }) })
  }

  const handleExport = () => {
    const heads = ['name','company','role','email','phone','sourceFolder','lastContactDate','engagementScore','clientPotentialScore','referralScore','recommendedChannel','estimatedNetWorth','investorStatus','taxComplexity','lastNoteText']
    const csv = [heads, ...contacts.map(c => heads.map(h => `"${String((c as any)[h]||'').replace(/"/g,'""')}"`))].map(r => r.join(',')).join('\n')
    const blob = new Blob([csv], {type:'text/csv'})
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `phg-contacts-${new Date().toISOString().slice(0,10)}.csv`; a.click()
    toast(`${contacts.length} contacts exported ✓`, 'green')
  }

  const downloadTemplate = () => {
    const heads = ['name','company','title','email','phone','linkedin','source_folder','last_contact','notes','estimated_net_worth','business_owner','investor_status','tax_complexity','industry','location']
    const ex = ['Sarah Mitchell','Mitchell Capital','CPA','sarah@example.com','555-1234','https://linkedin.com/in/sarah','GoBundance','2026-04-15','Interested in cost seg','1m-5m','yes','active','high','Finance','Austin TX']
    const csv = [heads, ex].map(r => r.map(v => `"${v}"`).join(',')).join('\n')
    const blob = new Blob([csv], {type:'text/csv'})
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'phg-contacts-template.csv'; a.click()
  }

  const navTo = (v: typeof view) => { setView(v); setSidebarOpen(false) }

  // ── Render ────────────────────────────────────────────────────
  const navItems: Array<{ id: typeof view; label: string; badge?: number | string; badgeColor?: string }> = [
    { id:'queue', label:'Priority Queue', badge: Math.min(contacts.length,12), badgeColor:'var(--gold)' },
    { id:'contacts', label:'All Contacts', badge: contacts.length, badgeColor:'var(--gold)' },
    { id:'decay', label:'Decay Alerts', badge: decayContacts.length, badgeColor: decayContacts.length > 0 ? 'var(--red)' : 'var(--green)' },
    { id:'analytics', label:'Analytics' },
    { id:'drafts', label:'AI Drafts', badge: draftedContacts.length, badgeColor:'var(--gold)' },
    { id:'import', label:'Import CSV' },
    { id:'settings', label:'Settings' },
  ]

  return (
    <>
      <ToastProvider />

      <style>{`
      .app { display:grid; grid-template-columns:240px 1fr; min-height:100vh; width:100%; }
        .main-content { min-width:0; width:100%; overflow-x:hidden; }
        .sidebar { background:var(--card); border-right:1px solid var(--border); display:flex; flex-direction:column; position:sticky; top:0; height:100vh; overflow-y:auto; z-index:20; }
        .mobile-header { display:none; }
        .contact-card-row:hover { background:rgba(255,255,255,0.01); }
        .scores-cell, .channel-cell { }
        .btn-gold-sm { padding:5px 11px; background:var(--gold); color:#0B0D12; border:none; border-radius:var(--rs); font-size:11px; font-weight:600; cursor:pointer; font-family:'DM Sans',sans-serif; }
        .btn-gold-sm:hover { background:var(--gold2); }
        .btn-outline-sm { padding:5px 11px; background:var(--card2); color:var(--text2); border:1px solid var(--border2); border-radius:var(--rs); font-size:11px; cursor:pointer; font-family:'DM Sans',sans-serif; text-decoration:none; display:inline-flex; align-items:center; }
        .btn-outline-sm:hover { background:var(--card3); color:var(--text); }
        .btn-primary { padding:8px 16px; background:var(--gold); color:#0B0D12; border:1px solid var(--gold); border-radius:var(--rs); font-size:12px; font-weight:600; cursor:pointer; font-family:'DM Sans',sans-serif; display:inline-flex; align-items:center; gap:6px; }
        .btn-primary:hover { background:var(--gold2); }
        .btn-secondary { padding:8px 16px; background:var(--card2); color:var(--text2); border:1px solid var(--border2); border-radius:var(--rs); font-size:12px; cursor:pointer; font-family:'DM Sans',sans-serif; display:inline-flex; align-items:center; gap:6px; }
        .btn-secondary:hover { background:var(--card3); color:var(--text); }
        .btn-danger { color:var(--red); border-color:var(--red-dim); }
        .field-input { width:100%; padding:8px 11px; background:var(--bg3); border:1px solid var(--border2); border-radius:var(--rs); color:var(--text); font-size:13px; font-family:'DM Sans',sans-serif; outline:none; }
        .field-input:focus { border-color:rgba(201,168,76,0.5); }
        .field-input::placeholder { color:var(--text3); }
        .ct-row:hover td { background:var(--bg3); cursor:pointer; }
        .overlay { position:fixed; inset:0; background:rgba(0,0,0,0.65); z-index:100; display:flex; align-items:center; justify-content:center; padding:20px; backdrop-filter:blur(3px); }
        .modal { background:var(--card); border:1px solid var(--border2); border-radius:var(--r); padding:26px; max-width:600px; width:100%; max-height:90vh; overflow-y:auto; box-shadow:0 24px 64px rgba(0,0,0,0.5); }
        .int-badge { font-size:10px; padding:3px 8px; border-radius:99px; font-weight:500; white-space:nowrap; }
        .drop-zone { border:1.5px dashed var(--border2); border-radius:var(--r); padding:28px; text-align:center; cursor:pointer; background:var(--bg3); transition:all 0.15s; }
        .drop-zone:hover { border-color:rgba(201,168,76,0.5); background:var(--gold-dim); }
        @media (max-width: 900px) {
          .app { grid-template-columns:1fr; }
          .sidebar { position:fixed; left:-260px; top:0; height:100vh; z-index:50; transition:left 0.25s ease; width:240px; }
          .sidebar.open { left:0; box-shadow:8px 0 32px rgba(0,0,0,0.5); }
          .mobile-header { display:flex; align-items:center; justify-content:space-between; padding:12px 16px; background:var(--card); border-bottom:1px solid var(--border); position:sticky; top:0; z-index:19; }
          .scores-cell { display:none; }
          .view-pad { padding:16px; }
          .fields-2 { grid-template-columns:1fr !important; }
          .strip-4 { grid-template-columns:1fr 1fr !important; }
          .analytics-grid { grid-template-columns:1fr !important; }
          .ct-hide { display:none; }
          .sidebar-overlay { position:fixed; inset:0; background:rgba(0,0,0,0.5); z-index:40; display:none; }
          .sidebar-overlay.open { display:block; }
        }
      `}</style>

      <div className="app">
        {/* Sidebar overlay (mobile) */}
        <div className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`} onClick={() => setSidebarOpen(false)} />

        {/* Sidebar */}
        <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
          <div style={{ padding:'20px 18px 16px', borderBottom:'1px solid var(--border)' }}>
            <div style={{ fontFamily:"'DM Serif Display',serif", fontSize:19, color:'var(--gold)', letterSpacing:'-0.3px' }}>PHG · RelIntel</div>
            <div style={{ fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.12em', marginTop:2 }}>Relationship Intelligence</div>
            <div style={{ marginTop:10, padding:'7px 9px', background:'var(--bg3)', borderRadius:'var(--rxs)', border:'1px solid var(--border)' }}>
              <div style={{ fontSize:10, color:'var(--text3)', display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                <span>Portfolio health</span><span style={{ color:'var(--gold)', fontWeight:500 }}>{avgScore}/100</span>
              </div>
              <div style={{ height:3, background:'rgba(255,255,255,0.06)', borderRadius:99, overflow:'hidden' }}>
                <div style={{ height:'100%', width:`${avgScore}%`, background:'linear-gradient(90deg,var(--gold),var(--gold2))', borderRadius:99, transition:'width 0.6s' }}/>
              </div>
            </div>
          </div>
          <nav style={{ padding:'12px 10px', flex:1 }}>
            <div style={{ fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.12em', padding:'0 10px', marginBottom:5 }}>Intelligence</div>
            {navItems.slice(0,5).map(item => (
              <button key={item.id} onClick={() => navTo(item.id)}
                style={{ display:'flex', alignItems:'center', gap:9, width:'100%', padding:'8px 10px', borderRadius:'var(--rs)', background: view===item.id ? 'var(--gold-dim2)' : 'none', border:'none', cursor:'pointer', color: view===item.id ? 'var(--gold)' : 'var(--text2)', fontSize:13, fontFamily:"'DM Sans',sans-serif", textAlign:'left', transition:'all 0.15s', marginBottom:1 }}>
                {item.label}
                {item.badge !== undefined && item.badge !== 0 && (
                  <span style={{ marginLeft:'auto', fontSize:10, padding:'1px 6px', borderRadius:99, background: `${item.badgeColor}22`, color: item.badgeColor, fontWeight:500 }}>{item.badge}</span>
                )}
              </button>
            ))}
            <div style={{ fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.12em', padding:'0 10px', margin:'12px 0 5px' }}>Data</div>
            {navItems.slice(5).map(item => (
              <button key={item.id} onClick={() => navTo(item.id)}
                style={{ display:'flex', alignItems:'center', gap:9, width:'100%', padding:'8px 10px', borderRadius:'var(--rs)', background: view===item.id ? 'var(--gold-dim2)' : 'none', border:'none', cursor:'pointer', color: view===item.id ? 'var(--gold)' : 'var(--text2)', fontSize:13, fontFamily:"'DM Sans',sans-serif", textAlign:'left', transition:'all 0.15s', marginBottom:1 }}>
                {item.label}
              </button>
            ))}
          </nav>
          <div style={{ padding:'12px 16px', borderTop:'1px solid var(--border)' }}>
            <button onClick={handleRescore} style={{ width:'100%', padding:'7px', background:'var(--gold-dim)', border:'1px solid rgba(201,168,76,0.3)', color:'var(--gold)', borderRadius:'var(--rs)', fontSize:12, fontWeight:500, cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
              ↻ Re-score all
            </button>
          </div>
        </aside>

        {/* Main */}
      <main style={{ minWidth:0 }} className="main-content">
          {/* Mobile header */}
          <div className="mobile-header">
            <button onClick={() => setSidebarOpen(true)} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text)', padding:4 }}>
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><line x1="2" y1="5" x2="18" y2="5"/><line x1="2" y1="10" x2="18" y2="10"/><line x1="2" y1="15" x2="18" y2="15"/></svg>
            </button>
            <div style={{ fontFamily:"'DM Serif Display',serif", fontSize:16, color:'var(--gold)' }}>PHG RelIntel</div>
            <div style={{ fontSize:12, color:'var(--text3)' }}>{contacts.length} contacts</div>
          </div>

          <div style={{ padding:'28px 30px' }} className="view-pad animate-fade">

            {/* ── PRIORITY QUEUE ── */}
            {view === 'queue' && (
              <>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:22 }}>
                  <div>
                    <h1 style={{ fontFamily:"'DM Serif Display',serif", fontSize:26, color:'var(--text)', letterSpacing:'-0.3px' }}>Priority Queue</h1>
                    <div style={{ fontSize:12, color:'var(--text3)', marginTop:3 }}>{new Date().toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric' })}</div>
                  </div>
                  <div style={{ display:'flex', gap:8 }}>
                    <button className="btn-secondary" onClick={handleExport}>↓ Export</button>
                    <button className="btn-primary" onClick={() => queueContacts[0] && handleDraft(queueContacts[0])}>✦ Draft top</button>
                  </div>
                </div>
                <div className="strip-4" style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10, marginBottom:20 }}>
                  {[
                    { label:'Decay risk (90d+)', val: contacts.filter(c=>(c.daysSince??999)>=90).length, color:'var(--red)' },
                    { label:'Reach today', val: Math.min(contacts.filter(c=>c.engagementScore>=55&&c.recommendedChannel!=='wait').length,12), color:'var(--gold)' },
                    { label:'Warm (≤30d)', val: contacts.filter(c=>(c.daysSince??999)<=30).length, color:'var(--green)' },
                    { label:'Total contacts', val: contacts.length, color:'var(--blue)' },
                  ].map(s => (
                    <div key={s.label} style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:'13px 15px', position:'relative', overflow:'hidden' }}>
                      <div style={{ position:'absolute', top:0, left:0, right:0, height:2, background:s.color }}/>
                      <div style={{ fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.1em' }}>{s.label}</div>
                      <div style={{ fontSize:22, fontWeight:300, color:'var(--text)', margin:'5px 0 0', letterSpacing:'-0.5px' }}>{s.val}</div>
                    </div>
                  ))}
                </div>
                {loading ? <div style={{ color:'var(--text3)', padding:28 }}>Loading contacts…</div> : (
                  <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                    {queueContacts.length === 0 ? (
                      <div style={{ textAlign:'center', padding:40, color:'var(--text3)' }}>No contacts yet — import a CSV or add contacts to get started.</div>
                    ) : queueContacts.map(c => (
                      <ContactCard key={c.id} contact={c} onDraft={handleDraft} onDetail={setDetailContact} onEdit={c => { setEditContact(c); setForm(c as any); setAddModal(true) }} onMarkContacted={handleMarkContacted} />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* ── ALL CONTACTS ── */}
            {view === 'contacts' && (
              <>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20 }}>
                  <div><h1 style={{ fontFamily:"'DM Serif Display',serif", fontSize:26, color:'var(--text)' }}>All Contacts</h1><div style={{ fontSize:12, color:'var(--text3)', marginTop:3 }}>Full relationship database</div></div>
                  <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                    <button className="btn-secondary" onClick={handleExport}>↓ Export CSV</button>
                    <button className="btn-primary" onClick={() => { setEditContact(null); setForm({}); setAddModal(true) }}>+ Add contact</button>
                  </div>
                </div>
                <div style={{ position:'relative', marginBottom:12 }}>
                  <svg style={{ position:'absolute', left:12, top:'50%', transform:'translateY(-50%)', color:'var(--text3)', pointerEvents:'none' }} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="7" cy="7" r="4.5"/><line x1="10.5" y1="10.5" x2="14" y2="14"/></svg>
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, company, folder, notes…" style={{ width:'100%', padding:'9px 14px 9px 34px', background:'var(--card2)', border:'1px solid var(--border)', borderRadius:'var(--r)', color:'var(--text)', fontSize:13, fontFamily:"'DM Sans',sans-serif", outline:'none' }}/>
                </div>
                <div style={{ display:'flex', gap:6, marginBottom:14, flexWrap:'wrap' }}>
                  {['all', ...folders].map(f => (
                    <button key={f} onClick={() => setFolderFilter(f)} style={{ padding:'4px 10px', borderRadius:99, border:'1px solid', borderColor: folderFilter===f ? 'rgba(201,168,76,0.35)' : 'var(--border)', background: folderFilter===f ? 'var(--gold-dim2)' : 'none', color: folderFilter===f ? 'var(--gold)' : 'var(--text3)', fontSize:11, cursor:'pointer', fontFamily:"'DM Sans',sans-serif" }}>
                      {f === 'all' ? `All (${contacts.length})` : `${f} (${contacts.filter(c=>c.sourceFolder===f).length})`}
                    </button>
                  ))}
                </div>
                <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', overflow:'hidden' }}>
                  <div style={{ overflowX:'auto' }}>
                    <table style={{ width:'100%', borderCollapse:'collapse', fontSize:12 }}>
                      <thead>
                        <tr>
                          {[['name','Name'],['engagementScore','Engage'],['clientPotentialScore','Client'],['referralScore','Ref'],['sourceFolder','Folder'],['daysSince','Last Contact']].map(([k,l]) => (
                            <th key={k} onClick={() => { setSortKey(k as any); setSortDir(sortKey===k ? sortDir*-1 : -1) }} style={{ textAlign:'left', padding:'8px 12px', fontSize:9, fontWeight:500, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.1em', borderBottom:'1px solid var(--border)', background:'var(--card2)', cursor:'pointer', whiteSpace:'nowrap' }}>{l} ↕</th>
                          ))}
                          <th className="ct-hide" style={{ textAlign:'left', padding:'8px 12px', fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.1em', borderBottom:'1px solid var(--border)', background:'var(--card2)' }}>Channel</th>
                          <th style={{ padding:'8px 12px', borderBottom:'1px solid var(--border)', background:'var(--card2)' }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {sorted.map(c => (
                          <tr key={c.id} className="ct-row" onClick={() => setDetailContact(c)}>
                            <td style={{ padding:'9px 12px', borderBottom:'1px solid var(--border)', color:'var(--text)', fontWeight:500 }}>{c.name}</td>
                            <td style={{ padding:'9px 12px', borderBottom:'1px solid var(--border)', color: scoreColor(c.engagementScore), fontWeight:500 }}>{c.engagementScore}</td>
                            <td style={{ padding:'9px 12px', borderBottom:'1px solid var(--border)', color: scoreColor(c.clientPotentialScore), fontWeight:500 }}>{c.clientPotentialScore}</td>
                            <td style={{ padding:'9px 12px', borderBottom:'1px solid var(--border)', color: scoreColor(c.referralScore), fontWeight:500 }}>{c.referralScore}</td>
                            <td style={{ padding:'9px 12px', borderBottom:'1px solid var(--border)' }}><FolderTag folder={c.sourceFolder} /></td>
                            <td style={{ padding:'9px 12px', borderBottom:'1px solid var(--border)', color: decayColor(c.daysSince??999) }}>{(c.daysSince??999)>=999?'–':`${c.daysSince}d`}</td>
                            <td className="ct-hide" style={{ padding:'9px 12px', borderBottom:'1px solid var(--border)' }}><ChannelPill channel={c.recommendedChannel??'wait'}/></td>
                            <td style={{ padding:'9px 12px', borderBottom:'1px solid var(--border)' }} onClick={e=>e.stopPropagation()}>
                              <button className="btn-outline-sm" onClick={() => handleDraft(c)}>Draft</button>
                            </td>
                          </tr>
                        ))}
                        {sorted.length === 0 && <tr><td colSpan={8} style={{ textAlign:'center', padding:28, color:'var(--text3)' }}>No contacts match</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {/* ── DECAY ALERTS ── */}
            {view === 'decay' && (
              <>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:22 }}>
                  <div><h1 style={{ fontFamily:"'DM Serif Display',serif", fontSize:26, color:'var(--text)' }}>Decay Alerts</h1><div style={{ fontSize:12, color:'var(--text3)', marginTop:3 }}>Contacts at risk of going cold</div></div>
                  <button className="btn-primary" onClick={() => decayContacts[0] && handleDraft(decayContacts[0])}>✦ Draft re-engagement</button>
                </div>
                {decayContacts.length === 0 ? <div style={{ textAlign:'center', padding:40, color:'var(--green)' }}>✓ No contacts at decay risk. Great work staying in touch!</div> : (
                  <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                    {decayContacts.map(c => <ContactCard key={c.id} contact={c} onDraft={handleDraft} onDetail={setDetailContact} onEdit={c => { setEditContact(c); setForm(c as any); setAddModal(true) }} onMarkContacted={handleMarkContacted} />)}
                  </div>
                )}
              </>
            )}

            {/* ── ANALYTICS ── */}
            {view === 'analytics' && (
              <>
                <div style={{ marginBottom:22 }}><h1 style={{ fontFamily:"'DM Serif Display',serif", fontSize:26, color:'var(--text)' }}>Analytics</h1><div style={{ fontSize:12, color:'var(--text3)', marginTop:3 }}>Relationship portfolio performance</div></div>
                <div className="strip-4" style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10, marginBottom:20 }}>
                  {[
                    ['Avg engagement', Math.round(contacts.reduce((s,c)=>s+c.engagementScore,0)/(contacts.length||1)), 'var(--gold)'],
                    ['Avg client potential', Math.round(contacts.reduce((s,c)=>s+c.clientPotentialScore,0)/(contacts.length||1)), 'var(--green)'],
                    ['Avg referral prob.', Math.round(contacts.reduce((s,c)=>s+c.referralScore,0)/(contacts.length||1)), 'var(--purple)'],
                    ['Avg relationship', Math.round(contacts.reduce((s,c)=>s+c.relationshipScore,0)/(contacts.length||1)), 'var(--blue)'],
                  ].map(([l,v,c]) => (
                    <div key={String(l)} style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:'13px 15px', position:'relative', overflow:'hidden' }}>
                      <div style={{ position:'absolute', top:0, left:0, right:0, height:2, background:String(c) }}/>
                      <div style={{ fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.1em' }}>{l}</div>
                      <div style={{ fontSize:22, fontWeight:300, color:'var(--text)', margin:'5px 0 0' }}>{v}</div>
                    </div>
                  ))}
                </div>
                <div className="analytics-grid" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 }}>
                  {/* Folder performance */}
                  <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:18 }}>
                    <div style={{ fontSize:12, fontWeight:500, color:'var(--text2)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:14 }}>Folder performance</div>
                    {[...new Set(contacts.map(c=>c.sourceFolder).filter(Boolean))].map(f => {
                      const cs = contacts.filter(c=>c.sourceFolder===f)
                      const avg = Math.round(cs.reduce((s,c)=>s+c.engagementScore,0)/cs.length)
                      return (
                        <div key={f} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                          <div style={{ fontSize:12, color:'var(--text2)', width:140, flexShrink:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{f}</div>
                          <div style={{ flex:1, height:5, background:'rgba(255,255,255,0.06)', borderRadius:99, overflow:'hidden' }}><div style={{ height:'100%', width:`${avg}%`, background:'var(--gold)', borderRadius:99 }}/></div>
                          <div style={{ fontSize:11, color:'var(--text3)', minWidth:24, textAlign:'right' }}>{avg}</div>
                          <div style={{ fontSize:10, color:'var(--text3)', minWidth:18, textAlign:'right' }}>{cs.length}</div>
                        </div>
                      )
                    })}
                  </div>
                  {/* Decay distribution */}
                  <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:18 }}>
                    <div style={{ fontSize:12, fontWeight:500, color:'var(--text2)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:14 }}>Decay distribution</div>
                    {[
                      ['Active (≤30d)','var(--green)', (c: Contact) => (c.daysSince??999)<=30],
                      ['Amber (31–60d)','var(--gold)', (c: Contact) => (c.daysSince??999)>30&&(c.daysSince??999)<=60],
                      ['Warning (61–90d)','var(--amber)', (c: Contact) => (c.daysSince??999)>60&&(c.daysSince??999)<=90],
                      ['Danger (91–150d)','var(--red)', (c: Contact) => (c.daysSince??999)>90&&(c.daysSince??999)<=150],
                      ['Cold (150d+)','var(--red)', (c: Contact) => (c.daysSince??999)>150],
                    ].map(([l,color,fn]) => (
                      <div key={String(l)} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8, fontSize:12 }}>
                        <div style={{ width:8, height:8, borderRadius:'50%', background:String(color), flexShrink:0 }}/>
                        <div style={{ flex:1, color:'var(--text2)' }}>{String(l)}</div>
                        <div style={{ color:'var(--text3)', fontWeight:500 }}>{contacts.filter(fn as any).length}</div>
                      </div>
                    ))}
                  </div>
                  {/* Top client potential */}
                  <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:18 }}>
                    <div style={{ fontSize:12, fontWeight:500, color:'var(--text2)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:14 }}>Top client potential</div>
                    {[...contacts].sort((a,b)=>b.clientPotentialScore-a.clientPotentialScore).slice(0,6).map(c => (
                      <div key={c.id} onClick={() => setDetailContact(c)} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8, cursor:'pointer' }}>
                        <div style={{ fontSize:12, color:'var(--text2)', width:130, flexShrink:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{c.name}</div>
                        <div style={{ flex:1, height:5, background:'rgba(255,255,255,0.06)', borderRadius:99, overflow:'hidden' }}><div style={{ height:'100%', width:`${c.clientPotentialScore}%`, background:'var(--gold)', borderRadius:99 }}/></div>
                        <div style={{ fontSize:11, color:'var(--gold)', minWidth:24, textAlign:'right' }}>{c.clientPotentialScore}</div>
                      </div>
                    ))}
                  </div>
                  {/* Channel distribution */}
                  <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:18 }}>
                    <div style={{ fontSize:12, fontWeight:500, color:'var(--text2)', textTransform:'uppercase', letterSpacing:'0.06em', marginBottom:14 }}>Recommended channels</div>
                    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
                      {['email','text','linkedin','call','wait'].map(ch => {
                        const n = contacts.filter(c=>c.recommendedChannel===ch).length
                        if (!n) return null
                        return <div key={ch} style={{ background:'var(--bg3)', borderRadius:'var(--rs)', padding:'10px 12px', textAlign:'center' }}>
                          <div style={{ fontSize:18, fontWeight:300, color:'var(--text)', marginBottom:2 }}>{n}</div>
                          <div style={{ fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em' }}>{ch}</div>
                        </div>
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ── AI DRAFTS ── */}
            {view === 'drafts' && (
              <>
                <div style={{ marginBottom:22 }}><h1 style={{ fontFamily:"'DM Serif Display',serif", fontSize:26, color:'var(--text)' }}>AI Drafts</h1><div style={{ fontSize:12, color:'var(--text3)', marginTop:3 }}>Always review before sending</div></div>
                {draftedContacts.length === 0 ? <div style={{ textAlign:'center', padding:40, color:'var(--text3)' }}>No drafts yet. Open any contact and click "Draft" to generate an AI message.</div> : (
                  <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                    {draftedContacts.map(c => (
                      <div key={c.id} style={{ background:'var(--card)', border:'1px solid var(--border)', borderLeft:'2px solid var(--green)', borderRadius:'var(--r)', padding:'14px 16px' }}>
                        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8, flexWrap:'wrap', gap:8 }}>
                          <div style={{ fontSize:13, fontWeight:500, color:'var(--text)' }}>{c.name} <span style={{ fontSize:10, color:'var(--text3)', fontWeight:400 }}>· {c.draftMessageChannel || c.recommendedChannel}</span></div>
                          {c.draftNeedsReview && <span style={{ fontSize:9, color:'var(--amber)', background:'var(--amber-dim)', padding:'2px 7px', borderRadius:99 }}>⚠ REVIEW NEEDED</span>}
                        </div>
                        <div style={{ fontSize:12, color:'var(--text2)', lineHeight:1.6, whiteSpace:'pre-wrap', background:'var(--bg3)', padding:'10px 12px', borderRadius:'var(--rxs)' }}>{c.draftMessage}</div>
                        <div style={{ display:'flex', gap:7, marginTop:10, flexWrap:'wrap' }}>
                          <button className="btn-gold-sm" onClick={() => handleDraft(c)}>Edit / Re-generate</button>
                          <button className="btn-outline-sm" onClick={() => { navigator.clipboard.writeText(c.draftMessage??'').then(()=>toast('Copied ✓','green')) }}>Copy</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* ── IMPORT ── */}
            {view === 'import' && (
              <>
                <div style={{ marginBottom:22 }}><h1 style={{ fontFamily:"'DM Serif Display',serif", fontSize:26, color:'var(--text)' }}>Import Contacts</h1><div style={{ fontSize:12, color:'var(--text3)', marginTop:3 }}>Upload CSV from Clay, OneNote, LinkedIn, or any source</div></div>
                <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:20, marginBottom:14 }}>
                  <div style={{ fontSize:14, fontWeight:500, color:'var(--text)', marginBottom:4 }}>CSV Upload</div>
                  <div style={{ fontSize:12, color:'var(--text3)', marginBottom:16, lineHeight:1.6 }}>Download the template, fill it in with your Clay contacts, and upload. All columns except name are optional.</div>
                  <label className="drop-zone" style={{ display:'block', cursor: importing ? 'not-allowed' : 'pointer', opacity: importing ? 0.7 : 1 }}>
                    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="var(--text3)" strokeWidth="1.5"><path d="M14 4v16M9 9l5-5 5 5"/><path d="M5 22v1a1 1 0 001 1h16a1 1 0 001-1v-1"/></svg>
                    <div style={{ fontSize:13, fontWeight:500, color:'var(--text)', margin:'10px 0 4px' }}>{importing ? 'Importing…' : 'Click to upload or drag & drop'}</div>
                    <div style={{ fontSize:11, color:'var(--text3)' }}>CSV files only · Name column required</div>
                    <input type="file" accept=".csv" style={{ display:'none' }} onChange={handleCsvUpload} disabled={importing}/>
                  </label>
                  <div style={{ display:'flex', gap:10, marginTop:14, flexWrap:'wrap' }}>
                    <button className="btn-primary" onClick={downloadTemplate}>↓ Download template</button>
                  </div>
                </div>
                <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:20 }}>
                  <div style={{ fontSize:14, fontWeight:500, color:'var(--text)', marginBottom:4 }}>Supported column names</div>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:5, fontSize:11, color:'var(--text3)' }}>
                    {[['name','full_name'],['company','organization'],['title','role'],['email'],['phone','mobile'],['linkedin','linkedin_url'],['source_folder','source','folder'],['last_contact','last_contacted'],['notes','context','onenote'],['net_worth','estimated_net_worth'],['business_owner (yes/no)'],['investor_status'],['tax_complexity'],['industry'],['location']].map((cols,i) => (
                      <div key={i}><strong style={{ color:'var(--text)' }}>{cols[0]}</strong>{cols.length > 1 ? ` / ${cols.slice(1).join(' / ')}` : ''}</div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* ── SETTINGS ── */}
            {view === 'settings' && (
              <>
                <div style={{ marginBottom:22 }}><h1 style={{ fontFamily:"'DM Serif Display',serif", fontSize:26, color:'var(--text)' }}>Settings</h1><div style={{ fontSize:12, color:'var(--text3)', marginTop:3 }}>Scoring configuration, integrations, webhooks</div></div>
                {/* Warmth sliders */}
                <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:20, marginBottom:14 }}>
                  <div style={{ fontSize:14, fontWeight:500, color:'var(--text)', marginBottom:4 }}>Source folder warmth scores</div>
                  <div style={{ fontSize:12, color:'var(--text3)', marginBottom:16, lineHeight:1.6 }}>Higher warmth = lower friction. Drives engagement scores, channel recommendations, and message tone. Changes apply on next re-score.</div>
                  {SOURCE_FOLDERS.map(folder => (
                    <div key={folder} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 0', borderBottom:'1px solid var(--border)' }}>
                      <span style={{ fontSize:12, color:'var(--text2)', flex:1 }}>{folder}</span>
                      <input type="range" min={0} max={100} value={warmthScores[folder] ?? 50} onChange={e => handleWarmthChange(folder, parseInt(e.target.value))} style={{ width:110, accentColor:'var(--gold)' }}/>
                      <span style={{ fontSize:11, color:'var(--gold)', fontWeight:500, minWidth:28, textAlign:'right' }}>{warmthScores[folder] ?? 50}</span>
                    </div>
                  ))}
                </div>
                {/* Integrations */}
                <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:20, marginBottom:14 }}>
                  <div style={{ fontSize:14, fontWeight:500, color:'var(--text)', marginBottom:4 }}>Integrations</div>
                  <div style={{ fontSize:12, color:'var(--text3)', marginBottom:16, lineHeight:1.6 }}>Connect data sources to auto-sync contacts. OAuth flows for Gmail, OneNote, and Calendar connect in the full deployment.</div>
                  {[
                    { name:'gmail', label:'Gmail', icon:'G', bg:'#EA4335', desc:'Pull last email date, response rate, reply direction' },
                    { name:'onenote', label:'OneNote', icon:'O', bg:'#0078D4', desc:'Parse meeting notes → extract context, sentiment, last-contact date' },
                    { name:'calendar', label:'Google Calendar', icon:'C', bg:'#1a73e8', desc:'Sync last meeting date, flag already-booked contacts' },
                    { name:'clay', label:'Clay', icon:'CL', bg:'var(--bg3)', desc:'Webhook receiver — enriched contact data, LinkedIn signals, net worth' },
                    { name:'ghl', label:'GoHighLevel', icon:'GH', bg:'#FF6B35', desc:'When contact books via GHL → auto-update to Booked status' },
                    { name:'linkedin', label:'LinkedIn (Proxycurl)', icon:'in', bg:'#0077B5', desc:'LinkedIn activity score, job changes, connection depth' },
                  ].map(int => {
                    const status = integrations.find(i => i.name === int.name)
                    const isOk = status?.status === 'connected'
                    return (
                      <div key={int.name} style={{ display:'flex', alignItems:'center', gap:12, padding:'11px 0', borderBottom:'1px solid var(--border)' }}>
                        <div style={{ width:32, height:32, borderRadius:'var(--rxs)', background:int.bg, color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:600, flexShrink:0 }}>{int.icon}</div>
                        <div style={{ flex:1, minWidth:0 }}>
                          <div style={{ fontSize:13, fontWeight:500, color:'var(--text)' }}>{int.label}</div>
                          <div style={{ fontSize:11, color:'var(--text3)', marginTop:1 }}>{int.desc}</div>
                          {status?.lastSyncAt && <div style={{ fontSize:10, color:'var(--text3)', marginTop:2 }}>Last sync: {new Date(status.lastSyncAt).toLocaleString()}</div>}
                        </div>
                        <span className="int-badge" style={{ background: isOk ? 'var(--green-dim)' : 'rgba(255,255,255,0.05)', color: isOk ? 'var(--green)' : 'var(--text3)' }}>{isOk ? '✓ Connected' : 'Not connected'}</span>
                        <button className="btn-outline-sm" onClick={() => toast(`${int.label} OAuth — available in full Next.js deployment`, 'amber')}>Configure</button>
                      </div>
                    )
                  })}
                </div>
                {/* Webhook endpoints */}
                <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:20, marginBottom:14 }}>
                  <div style={{ fontSize:14, fontWeight:500, color:'var(--text)', marginBottom:4 }}>Webhook endpoints</div>
                  <div style={{ fontSize:12, color:'var(--text3)', marginBottom:14, lineHeight:1.6 }}>Configure these URLs in Clay and GoHighLevel to receive real-time contact data.</div>
                  {[
                    { label:'Clay webhook', url:'/api/webhooks/clay', secret:'CLAY_WEBHOOK_SECRET' },
                    { label:'GoHighLevel webhook', url:'/api/webhooks/ghl', secret:'GHL_WEBHOOK_SECRET' },
                  ].map(wh => (
                    <div key={wh.url} style={{ background:'var(--bg3)', borderRadius:'var(--rs)', padding:'10px 12px', marginBottom:8 }}>
                      <div style={{ fontSize:11, color:'var(--text2)', fontWeight:500, marginBottom:4 }}>{wh.label}</div>
                      <div style={{ fontSize:11, color:'var(--gold)', fontFamily:'monospace', marginBottom:2 }}>POST {typeof window !== 'undefined' ? window.location.origin : 'https://your-domain.com'}{wh.url}</div>
                      <div style={{ fontSize:10, color:'var(--text3)' }}>Set secret in .env → {wh.secret}</div>
                    </div>
                  ))}
                </div>
                {/* Decay thresholds */}
                <div style={{ background:'var(--card)', border:'1px solid var(--border)', borderRadius:'var(--r)', padding:20 }}>
                  <div style={{ fontSize:14, fontWeight:500, color:'var(--text)', marginBottom:14 }}>Decay thresholds</div>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:10 }}>
                    {[['30d','Amber flag','var(--gold)'],['60d','Alert','var(--amber)'],['90d','Re-engage draft','var(--red)'],['150d','Move to cold','var(--red)']].map(([d,l,c]) => (
                      <div key={d} style={{ background:'var(--bg3)', borderRadius:'var(--rs)', padding:12, textAlign:'center' }}>
                        <div style={{ fontSize:18, fontWeight:300, color:c, marginBottom:3 }}>{d}</div>
                        <div style={{ fontSize:10, color:'var(--text3)' }}>{l}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* ── DETAIL MODAL ── */}
      {detailContact && (
        <div className="overlay" onClick={e => { if(e.target===e.currentTarget) setDetailContact(null) }}>
          <div className="modal animate-modal" style={{ maxWidth:660 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:18 }}>
              <div style={{ display:'flex', gap:13, alignItems:'center' }}>
                <div style={{ width:48, height:48, borderRadius:'50%', background: folderColor(detailContact.sourceFolder).bg, color: folderColor(detailContact.sourceFolder).fg, display:'flex', alignItems:'center', justifyContent:'center', fontFamily:"'DM Serif Display',serif", fontStyle:'italic', fontSize:16, flexShrink:0 }}>
                  {initials(detailContact.name)}
                </div>
                <div>
                  <div style={{ fontFamily:"'DM Serif Display',serif", fontSize:20, color:'var(--text)', letterSpacing:'-0.3px' }}>{detailContact.name}</div>
                  <div style={{ fontSize:12, color:'var(--text3)', marginTop:2 }}>{[detailContact.role, detailContact.company].filter(Boolean).join(' · ')}</div>
                  <div style={{ display:'flex', gap:5, marginTop:5, flexWrap:'wrap' }}>
                    <FolderTag folder={detailContact.sourceFolder} />
                    <span style={{ background: scoreBg(detailContact.engagementScore), color: scoreColor(detailContact.engagementScore), padding:'2px 7px', borderRadius:99, fontSize:9 }}>{detailContact.daysSince ?? 0}d ago</span>
                  </div>
                </div>
              </div>
              <button onClick={() => setDetailContact(null)} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text3)', fontSize:18, lineHeight:1 }}>✕</button>
            </div>
            {/* Score breakdown */}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:14 }}>
              {[['Engagement',detailContact.engagementScore],['Client Potential',detailContact.clientPotentialScore],['Relationship',detailContact.relationshipScore],['Referral Prob.',detailContact.referralScore]].map(([l,v]) => (
                <div key={String(l)} style={{ background:'var(--bg3)', borderRadius:'var(--rxs)', padding:'9px 11px' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, color:'var(--text3)', marginBottom:5 }}>
                    <span>{l}</span><span style={{ color: scoreColor(v as number), fontWeight:500 }}>{v}</span>
                  </div>
                  <BarThin score={v as number} />
                </div>
              ))}
            </div>
            {/* Recommendation */}
            <div style={{ background:'var(--gold-dim)', border:'1px solid rgba(201,168,76,0.2)', borderRadius:'var(--rs)', padding:'10px 13px', marginBottom:14, fontSize:12 }}>
              <div style={{ fontSize:9, color:'var(--gold)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:4 }}>AI recommendation</div>
              Reach via <strong>{detailContact.recommendedChannel}</strong> · <span style={{ color:'var(--text2)' }}>{detailContact.recommendedAngle}</span> · <span style={{ color:'var(--text3)' }}>{detailContact.recommendedTiming}</span>
            </div>
            {/* Contact info grid */}
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:14 }}>
              <div style={{ background:'var(--bg3)', borderRadius:'var(--rs)', padding:'10px 12px' }}>
                <div style={{ fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:7 }}>Contact info</div>
                {detailContact.email && <div style={{ fontSize:11, color:'var(--text2)', marginBottom:3 }}><a href={`mailto:${detailContact.email}`} style={{ color:'var(--gold)', textDecoration:'none' }}>{detailContact.email}</a></div>}
                {detailContact.phone && <div style={{ fontSize:11, color:'var(--text2)', marginBottom:3 }}>{detailContact.phone}</div>}
                {detailContact.linkedinUrl && <div style={{ fontSize:11, marginBottom:3 }}><a href={detailContact.linkedinUrl} target="_blank" style={{ color:'var(--gold)', textDecoration:'none' }}>LinkedIn ↗</a></div>}
                {detailContact.location && <div style={{ fontSize:11, color:'var(--text3)' }}>📍 {detailContact.location}</div>}
              </div>
              <div style={{ background:'var(--bg3)', borderRadius:'var(--rs)', padding:'10px 12px' }}>
                <div style={{ fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:7 }}>Profile signals</div>
                {detailContact.estimatedNetWorth && <div style={{ fontSize:11, color:'var(--text2)', marginBottom:3 }}>💰 {detailContact.estimatedNetWorth}</div>}
                {detailContact.taxComplexity && <div style={{ fontSize:11, color:'var(--text2)', marginBottom:3 }}>🧾 Tax: {detailContact.taxComplexity}</div>}
                {detailContact.investorStatus && <div style={{ fontSize:11, color:'var(--text2)', marginBottom:3 }}>📈 {detailContact.investorStatus} investor</div>}
                {detailContact.businessOwner && <div style={{ fontSize:11, color:'var(--text2)' }}>🏢 Business owner</div>}
              </div>
            </div>
            {detailContact.lastNoteText && (
              <div style={{ background:'var(--bg3)', borderLeft:'2px solid var(--gold-dim2)', padding:'9px 12px', borderRadius:'0 var(--rs) var(--rs) 0', marginBottom:14, fontSize:12, color:'var(--text2)', lineHeight:1.6 }}>
                <div style={{ fontSize:9, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:4 }}>Last note</div>
                {detailContact.lastNoteText}
              </div>
            )}
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              <button className="btn-primary" onClick={() => { setDetailContact(null); handleDraft(detailContact) }}>✦ Draft {detailContact.recommendedChannel}</button>
              <button className="btn-secondary" onClick={() => { handleMarkContacted(detailContact); setDetailContact(null) }}>✓ Mark contacted</button>
              <button className="btn-secondary" onClick={() => { setDetailContact(null); setEditContact(detailContact); setForm(detailContact as any); setAddModal(true) }}>Edit</button>
              <button className="btn-secondary btn-danger" onClick={() => handleDelete(detailContact.id)}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* ── DRAFT MODAL ── */}
      {draftContact && (
        <div className="overlay" onClick={e => { if(e.target===e.currentTarget) setDraftContact(null) }}>
          <div className="modal animate-modal" style={{ maxWidth:520 }}>
            <div style={{ fontFamily:"'DM Serif Display',serif", fontSize:20, color:'var(--text)', marginBottom:4 }}>Draft · {draftContact.name}</div>
            <div style={{ fontSize:12, color:'var(--text3)', marginBottom:16 }}>{draftContact.recommendedAngle} · {draftContact.recommendedTiming}</div>
            <div style={{ marginBottom:12 }}>
              <label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Channel</label>
              <select value={draftChannel} onChange={e => setDraftChannel(e.target.value)} className="field-input">
                <option value="email">Email</option>
                <option value="text">Text message</option>
                <option value="linkedin">LinkedIn DM</option>
                <option value="call">Call script opener</option>
              </select>
            </div>
            {draftLoading && (
              <div style={{ display:'flex', alignItems:'center', gap:8, color:'var(--text3)', fontSize:12, padding:'12px 0' }}>
                <span className="ai-dot" style={{ width:5, height:5, borderRadius:'50%', background:'var(--gold)', display:'inline-block' }}/>
                <span className="ai-dot" style={{ width:5, height:5, borderRadius:'50%', background:'var(--gold)', display:'inline-block' }}/>
                <span className="ai-dot" style={{ width:5, height:5, borderRadius:'50%', background:'var(--gold)', display:'inline-block' }}/>
                <span>Claude is drafting…</span>
              </div>
            )}
            <div style={{ background:'var(--bg3)', border:'1px solid var(--border2)', borderRadius:'var(--rs)', padding:14, opacity: draftLoading ? 0.4 : 1, transition:'opacity 0.2s' }}>
              <div contentEditable suppressContentEditableWarning onInput={e => setDraftText(e.currentTarget.textContent ?? '')} style={{ fontSize:13, color:'var(--text)', lineHeight:1.7, whiteSpace:'pre-wrap', minHeight:80, outline:'none' }}>
                {draftText || 'Click Re-generate to create a message.'}
              </div>
            </div>
            {draftNeedsReview && (
              <div style={{ fontSize:11, color:'var(--amber)', marginTop:8, padding:'7px 11px', background:'var(--amber-dim)', borderRadius:'var(--rxs)', border:'1px solid rgba(212,146,58,0.2)' }}>
                ⚠ REVIEW NEEDED — context older than 60 days or low confidence. Verify before sending.
              </div>
            )}
            <div style={{ display:'flex', gap:8, justifyContent:'flex-end', marginTop:16, flexWrap:'wrap' }}>
              <button className="btn-secondary" onClick={() => setDraftContact(null)}>Close</button>
              <button className="btn-secondary" onClick={generateDraft} disabled={draftLoading}>↻ Re-generate</button>
              <button className="btn-primary" onClick={() => { navigator.clipboard.writeText(draftText).then(()=>toast('Draft copied ✓','green')) }}>Copy draft</button>
            </div>
          </div>
        </div>
      )}

      {/* ── ADD/EDIT CONTACT MODAL ── */}
      {addModal && (
        <div className="overlay" onClick={e => { if(e.target===e.currentTarget) { setAddModal(false); setEditContact(null); setForm({}) } }}>
          <div className="modal animate-modal" style={{ maxWidth:580 }}>
            <div style={{ fontFamily:"'DM Serif Display',serif", fontSize:20, color:'var(--text)', marginBottom:4 }}>{editContact ? 'Edit contact' : 'Add contact'}</div>
            <div style={{ fontSize:12, color:'var(--text3)', marginBottom:18 }}>All fields except Name are optional. Scores calculate automatically.</div>
            <div className="fields-2" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:12 }}>
              {[['name','Name *','text'],['company','Company','text'],['role','Title / Role','text'],['email','Email','email'],['phone','Phone','tel'],['linkedin','LinkedIn URL','url']].map(([k,l,t]) => (
                <div key={k}><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>{l}</label>
                  <input type={t} className="field-input" value={form[k] ?? ''} onChange={e => setForm(f => ({...f,[k]:e.target.value}))} placeholder={l}/></div>
              ))}
            </div>
            <div className="fields-2" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:12 }}>
              <div><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Source folder</label>
                <select className="field-input" value={form.sourceFolder ?? ''} onChange={e => setForm(f => ({...f,sourceFolder:e.target.value}))}>
                  <option value="">Select…</option>
                  {SOURCE_FOLDERS.map(f => <option key={f} value={f}>{f}</option>)}
                </select></div>
              <div><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Last contact date</label>
                <input type="date" className="field-input" value={form.lastContactDate ?? ''} onChange={e => setForm(f => ({...f,lastContactDate:e.target.value}))}/></div>
              <div><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Est. net worth</label>
                <select className="field-input" value={form.estimatedNetWorth ?? ''} onChange={e => setForm(f => ({...f,estimatedNetWorth:e.target.value}))}>
                  <option value="">Unknown</option><option value="&lt;500k">Under $500k</option><option value="500k-1m">$500k–$1M</option><option value="1m-5m">$1M–$5M</option><option value="5m+">$5M+</option><option value="10m+">$10M+</option>
                </select></div>
              <div><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Tax complexity</label>
                <select className="field-input" value={form.taxComplexity ?? ''} onChange={e => setForm(f => ({...f,taxComplexity:e.target.value}))}>
                  <option value="">Unknown</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                </select></div>
              <div><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Investor status</label>
                <select className="field-input" value={form.investorStatus ?? ''} onChange={e => setForm(f => ({...f,investorStatus:e.target.value}))}>
                  <option value="">Unknown</option><option value="active">Active</option><option value="passive">Passive</option><option value="none">Non-investor</option>
                </select></div>
              <div><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Business owner</label>
                <select className="field-input" value={form.businessOwner ?? ''} onChange={e => setForm(f => ({...f,businessOwner:e.target.value}))}>
                  <option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option>
                </select></div>
              <div><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Industry</label>
                <input type="text" className="field-input" value={form.industry ?? ''} onChange={e => setForm(f => ({...f,industry:e.target.value}))} placeholder="e.g. Real Estate"/></div>
              <div><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Location</label>
                <input type="text" className="field-input" value={form.location ?? ''} onChange={e => setForm(f => ({...f,location:e.target.value}))} placeholder="e.g. Austin TX"/></div>
            </div>
            <div><label style={{ display:'block', fontSize:10, color:'var(--text3)', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:5 }}>Notes / OneNote context</label>
              <textarea className="field-input" rows={3} value={form.lastNoteText ?? ''} onChange={e => setForm(f => ({...f,lastNoteText:e.target.value}))} placeholder="Key context, last conversation topics, personal details…" style={{ resize:'vertical' }}/></div>
            <div style={{ display:'flex', gap:8, justifyContent:'flex-end', marginTop:18 }}>
              <button className="btn-secondary" onClick={() => { setAddModal(false); setEditContact(null); setForm({}) }}>Cancel</button>
              <button className="btn-primary" onClick={handleSaveContact}>Save contact</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
