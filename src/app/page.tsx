'use client'
export const dynamic = 'force-dynamic'

import { useEffect, useRef } from 'react'

export default function HomePage() {
  const booted = useRef(false)

  useEffect(() => {
    if (booted.current) return
    booted.current = true

    // ── Scoring engine ──────────────────────────────────────────────
    const DEFAULT_WARMTH: Record<string, number> = {
      'GoBundance':90,'Referral':85,'Existing Client':95,'Mastermind':70,
      'Podcast Guest':75,'Gentle Networking':65,'APEX Event':60,
      'Real Estate Community':65,'Investor Event':55,'Conference':45,
      'LinkedIn Cold':30,'Twitter/X':25
    }
    const FOLDER_COLORS: Record<string, {bg:string,fg:string}> = {
      'GoBundance':{bg:'rgba(201,168,76,0.12)',fg:'var(--gold)'},
      'Referral':{bg:'rgba(76,168,112,0.12)',fg:'var(--green)'},
      'Existing Client':{bg:'rgba(76,168,112,0.16)',fg:'var(--green)'},
      'Podcast Guest':{bg:'rgba(139,114,216,0.12)',fg:'var(--purple)'},
      'Mastermind':{bg:'rgba(201,168,76,0.12)',fg:'var(--gold)'},
      'Gentle Networking':{bg:'rgba(74,143,216,0.12)',fg:'var(--blue)'},
      'APEX Event':{bg:'rgba(212,146,58,0.12)',fg:'var(--amber)'},
      'Real Estate Community':{bg:'rgba(76,168,112,0.12)',fg:'var(--green)'},
      'Investor Event':{bg:'rgba(212,146,58,0.1)',fg:'var(--amber)'},
      'Conference':{bg:'rgba(74,143,216,0.1)',fg:'var(--blue)'},
      'LinkedIn Cold':{bg:'rgba(74,143,216,0.08)',fg:'var(--blue)'},
      'Twitter/X':{bg:'rgba(139,143,168,0.1)',fg:'var(--text3)'}
    }
    const TC: Record<string,string> = {green:'#4CA870',gold:'#C9A84C',amber:'#D4923A',red:'#D45C4A',blue:'#4A8FD8'}

    let CONTACTS: any[] = []
    let sortKey = 'engagementScore', sortDir = -1
    let folderFilter = 'all'
    let currentDraftId: string|null = null
    let anthropicKey = ''
    let WARMTH: Record<string,number> = {...DEFAULT_WARMTH}

    const clamp = (v: number) => Math.min(100, Math.max(0, v))
    const el = (id: string) => document.getElementById(id)
    const set = (id: string, v: any) => { const e = el(id); if(e) e.textContent = String(v) }
    const esc = (s: any) => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    const folderColor = (f: string) => FOLDER_COLORS[f] || {bg:'rgba(139,143,168,0.08)',fg:'var(--text3)'}

    function daysSince(d: any) {
      if (!d) return 999
      const dt = new Date(d); if (isNaN(dt.getTime())) return 999
      return Math.max(0, Math.floor((Date.now() - dt.getTime()) / 86400000))
    }

    function guessTopicRelevance(c: any) {
      const text = `${c.lastNoteText||''} ${c.industry||''} ${c.title||''} ${c.company||''}`.toLowerCase()
      let s = 40
      if (/tax|cost seg|depreciation|1031|write.off|deduct/.test(text)) s += 30
      if (/real estate|multifamily|rental|property|apartment/.test(text)) s += 20
      if (/business|owner|ceo|founder|entrepreneur|partner/.test(text)) s += 15
      if (/invest|private equity|oil|gas|fund|alternative/.test(text)) s += 15
      return clamp(s)
    }

    function recommendChannel(c: any) {
      const days = c.daysSince ?? daysSince(c.lastContactDate)
      const warmth = WARMTH[c.sourceFolder] || 50
      const topic = c.topicRelevanceScore || 50
      if (warmth >= 75 && days <= 30) return {channel:'text',angle:'personal check-in',timing:'this week'}
      if (c.lastContactChannel === 'text' && c.lastContactDirection === 'received') return {channel:'text',angle:'continue thread',timing:'today'}
      if (warmth >= 60 && days <= 60) return {channel:'email',angle:topic >= 70 ? 'tax strategy case study' : 'business growth insight',timing:'this week'}
      if (topic >= 70 && days <= 90) return {channel:'email',angle:'tax strategy hook',timing:'this week'}
      if ((c.relationshipScore||0) >= 70 && days <= 120) return {channel:'email',angle:'reconnect + podcast invite',timing:'next 2 weeks'}
      if (days > 90 && days <= 150) return {channel:'email',angle:'re-engagement — value first',timing:'next 30 days'}
      if (days > 150 && warmth >= 50) return {channel:'linkedin',angle:'comment on their post first',timing:'when they post'}
      return {channel:'wait',angle:'monitor for re-entry signal',timing:'review in 30 days'}
    }

    function scoreContact(c: any) {
      c.daysSince = daysSince(c.lastContactDate)
      c.topicRelevanceScore = c.topicRelevanceScore ?? guessTopicRelevance(c)
      const warmth = WARMTH[c.sourceFolder] || 50
      const days = c.daysSince
      const recency = 100 * Math.exp(-0.02 * days)
      const sentiment = ((c.lastNoteSentiment ?? 0) + 1) / 2 * 100
      const topic = c.topicRelevanceScore || 50
      const linkedin = c.linkedinActivityScore || 30
      c.engagementScore = clamp(Math.round(recency*0.30 + warmth*0.25 + sentiment*0.20 + topic*0.15 + linkedin*0.10))
      const freq = Math.min((c.interactionCount||0)/20,1)*100
      const recency2 = 100 * Math.exp(-0.015 * days)
      const rr = (c.responseRate ?? 0.5)*100
      const mtg = Math.min((c.meetingCount||0)/5,1)*100
      const trust = c.trustLevel || warmth
      c.relationshipScore = clamp(Math.round(recency2*0.25 + freq*0.20 + rr*0.20 + mtg*0.20 + trust*0.15))
      const nwMap: Record<string,number> = {'<500k':20,'500k-1m':50,'1m-5m':75,'5m+':90,'10m+':100}
      const nw = nwMap[c.estimatedNetWorth] || 40
      const inv = c.investorStatus==='active'?80:c.investorStatus==='passive'?50:20
      const tax = c.taxComplexity==='high'?100:c.taxComplexity==='medium'?60:20
      const biz = c.businessOwner===true||c.businessOwner==='true'?80:30
      c.clientPotentialScore = clamp(Math.round(nw*0.30 + tax*0.25 + topic*0.20 + biz*0.15 + inv*0.10))
      const depth = (c.meetingCount||0)>2?80:(c.meetingCount||0)>0?50:20
      c.referralScore = clamp(Math.round(warmth*0.35 + depth*0.30 + rr*0.20 + linkedin*0.15))
      const rec = recommendChannel(c)
      c.recommendedChannel = rec.channel; c.recommendedAngle = rec.angle; c.recommendedTiming = rec.timing
      c.decayLevel = days>=90?'danger':days>=60?'warning':days>=30?'amber':'good'
      return c
    }

    function persist() {
      localStorage.setItem('phg_contacts', JSON.stringify(CONTACTS))
    }

    // ── Supabase sync ───────────────────────────────────────────────
    async function loadFromSupabase() {
      try {
        const res = await fetch('/api/contacts')
        const data = await res.json()
        if (data.contacts?.length) {
          // Map DB columns back to app format
          const mapped = data.contacts.map((c: any) => ({
            id: c.id,
            name: c.name,
            company: c.company,
            title: c.title,
            email: c.email,
            phone: c.phone,
            linkedin: c.linkedin,
            sourceFolder: c.source_folder,
            lastContactDate: c.last_contact,
            lastNoteText: c.notes,
            estimatedNetWorth: c.estimated_net_worth,
            businessOwner: c.business_owner === 'true' ? true : c.business_owner === 'false' ? false : undefined,
            investorStatus: c.investor_status,
            taxComplexity: c.tax_complexity,
            industry: c.industry,
            location: c.location,
            topicRelevanceScore: undefined,
            linkedinActivityScore: 35,
            responseRate: 0.5,
            interactionCount: 0,
            meetingCount: 0,
          }))
          CONTACTS = mapped.map(scoreContact)
          persist()
          renderAll()
          toast(`${CONTACTS.length} contacts loaded ✓`, 'green')
        }
      } catch(e) {
        console.error('Supabase load error:', e)
      }
    }

    async function saveToSupabase(contact: any) {
      try {
        await fetch('/api/contacts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(contact)
        })
      } catch(e) { console.error('Supabase save error:', e) }
    }

    async function bulkSaveToSupabase(contacts: any[]) {
      try {
        const res = await fetch('/api/contacts/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contacts })
        })
        return await res.json()
      } catch(e) { console.error('Supabase bulk save error:', e); return null }
    }

    async function deleteFromSupabase(id: string) {
      try {
        await fetch('/api/contacts', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: [id] })
        })
      } catch(e) { console.error('Supabase delete error:', e) }
    }

    // ── Toast ──────────────────────────────────────────────────────
    function toast(msg: string, color='green') {
      const wrap = el('toasts'); if(!wrap) return
      const div = document.createElement('div')
      div.className = 'toast'
      div.innerHTML = `<span class="t-dot" style="background:${TC[color]||TC.green}"></span>${msg}`
      wrap.appendChild(div)
      setTimeout(() => { div.style.opacity='0'; div.style.transform='translateX(14px)'; div.style.transition='all 0.25s'; setTimeout(()=>div.remove(),250) }, 3800)
    }

    // ── Helpers ─────────────────────────────────────────────────────
    function spill(label: string, score: number) {
      const c = score>=70?'var(--green)':score>=45?'var(--gold)':'var(--red)'
      const bg = score>=70?'var(--green-dim)':score>=45?'var(--gold-dim)':'var(--red-dim)'
      return `<span class="spill" style="background:${bg};color:${c}">${label} ${score}</span>`
    }
    function scoreCell(score: number) {
      const c = score>=70?'var(--green)':score>=45?'var(--gold)':'var(--red)'
      return `<span style="color:${c};font-weight:500;font-size:12px">${score}</span>`
    }
    function scoreBlock(label: string, score: number) {
      const c = score>=70?'var(--green)':score>=45?'var(--gold)':'var(--red)'
      return `<div class="score-block"><div class="score-block-label"><span>${label}</span><span class="score-block-num" style="color:${c}">${score}</span></div><div class="bar-thin"><div class="bar-fill" style="width:${score}%;background:${c}"></div></div></div>`
    }
    function detailScore(label: string, score: number) {
      const c = score>=70?'var(--green)':score>=45?'var(--gold)':'var(--red)'
      return `<div style="background:var(--bg3);border-radius:var(--rxs);padding:10px 12px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px"><span style="font-size:11px;color:var(--text3)">${label}</span><span style="font-size:14px;font-weight:500;color:${c}">${score}</span></div><div class="bar-thin"><div class="bar-fill" style="width:${score}%;background:${c}"></div></div></div>`
    }

    // ── Render all ──────────────────────────────────────────────────
    function renderAll() {
      renderStats(); renderQueueList(); renderTable(); renderDecayList()
      renderDraftsList(); renderAnalytics(); renderWarmthSliders()
      updateNavBadges(); updateSidebarHealth()
    }

    function updateSidebarHealth() {
      if (!CONTACTS.length) { set('sb-avg','–'); const b=el('sb-avg-bar'); if(b)(b as HTMLElement).style.width='0%'; return }
      const avg = Math.round(CONTACTS.reduce((s,c)=>s+c.engagementScore,0)/CONTACTS.length)
      set('sb-avg', avg+'/100')
      const b=el('sb-avg-bar'); if(b)(b as HTMLElement).style.width=avg+'%'
    }

    function updateNavBadges() {
      set('nb-queue', Math.min(CONTACTS.length,12))
      set('nb-all', CONTACTS.length)
      const decay = CONTACTS.filter(c=>c.daysSince>=60).length
      set('nb-decay', decay)
      const nb = el('nb-decay'); if(nb) nb.className='nav-badge'+(CONTACTS.filter(c=>c.daysSince>=90).length>0?'':' ok')
      set('nb-drafts', CONTACTS.filter(c=>c.draftMessage).length)
      const pendingTasks = ALL_TASKS.filter((t:any) => !t.completed).length
      set('nb-tasks', pendingTasks)
      const nt = el('nb-tasks'); if(nt) nt.className = pendingTasks > 0 ? 'nav-badge' : 'nav-badge ok'
      const pendingFocus = (typeof FOCUS_LIST !== 'undefined' ? FOCUS_LIST.filter((f:any) => !f.completed).length : 0)
      set('nb-focus', pendingFocus)
      const nf = el('nb-focus'); if(nf) nf.className = pendingFocus > 0 ? 'nav-badge gold' : 'nav-badge ok'
    }

    function renderStats() {
      set('st-decay', CONTACTS.filter(c=>c.daysSince>=90).length)
      set('st-reach', Math.min(CONTACTS.filter(c=>c.engagementScore>=55&&c.recommendedChannel!=='wait').length,12))
      set('st-warm', CONTACTS.filter(c=>c.daysSince<=30).length)
      set('st-total', CONTACTS.length)
    }

    // ── Contact card builder ────────────────────────────────────────
    function buildCard(c: any) {
      const dColor = c.daysSince>=90?'var(--red)':c.daysSince>=60?'var(--amber)':c.daysSince>=30?'var(--gold)':'var(--green)'
      const cardClass = c.decayLevel==='danger'?'decay-danger':c.decayLevel==='warning'?'decay-warning':c.decayLevel==='amber'?'decay-amber':'decay-good'
      const initials = (c.name||'?').split(' ').map((w:string)=>w[0]).join('').slice(0,2).toUpperCase()
      const fc = folderColor(c.sourceFolder)
      const decayTag = c.daysSince>=90
        ? `<span class="decay-tag" style="background:var(--red-dim);color:var(--red)">⚠ ${c.daysSince}d — re-engage</span>`
        : c.daysSince>=60 ? `<span class="decay-tag" style="background:var(--amber-dim);color:var(--amber)">◆ ${c.daysSince}d — follow up</span>` : ''
      return `<div class="ccard ${cardClass}">
        <div class="cc-row" onclick="window.__phg.toggleExpand('${c.id}')">
          <div class="cc-av" style="background:${fc.bg};color:${fc.fg}">${initials}</div>
          <div>
            <div class="cc-name">${esc(c.name)} ${decayTag} <span class="tag" style="background:${fc.bg};color:${fc.fg};font-size:9px">${esc(c.sourceFolder||'–')}</span></div>
            <div class="cc-meta">${esc(c.title||'')}${c.title&&c.company?' · ':''}${esc(c.company||'')}${c.location?' · '+esc(c.location):''}</div>
            ${strengthBar(c)}
            ${c.tags?.length ? `<div style="display:flex;flex-wrap:wrap;gap:3px;margin-top:4px">${c.tags.slice(0,3).map((t:string)=>`<span style="font-size:9px;padding:2px 6px;border-radius:99px;background:var(--gold-dim);color:var(--gold)">${esc(t)}</span>`).join('')}</div>` : ''}
          </div>
          <div class="cc-scores">${spill('Engage',c.engagementScore)}${spill('Client',c.clientPotentialScore)}${spill('Referral',c.referralScore)}</div>
          <div class="cc-channel">
            <div class="ch-pill ch-${c.recommendedChannel}">${c.recommendedChannel}</div>
            <div style="font-size:10px;color:var(--text3);margin-top:3px;max-width:90px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.recommendedAngle||'')}</div>
          </div>
          <div class="cc-days">
            <div class="days-n" style="color:${dColor}">${c.daysSince>=999?'–':c.daysSince}</div>
            <div class="days-l">days ago</div>
          </div>
        </div>
        <div class="cc-expand" id="exp-${c.id}">
          <div class="score-grid">${scoreBlock('Engagement',c.engagementScore)}${scoreBlock('Client Potential',c.clientPotentialScore)}${scoreBlock('Relationship',c.relationshipScore)}${scoreBlock('Referral Prob.',c.referralScore)}</div>
          ${c.lastNoteText?`<div class="note-box"><div class="note-label">Last note · context</div>${esc(c.lastNoteText)}</div>`:''}
          <div class="rec-box"><div class="rec-label">AI recommendation</div>Reach via <strong>${c.recommendedChannel}</strong> · <span style="color:var(--text2)">${esc(c.recommendedAngle)}</span> · ${esc(c.recommendedTiming)}</div>
          <div class="card-actions">
            <button class="btn btn-primary btn-sm" onclick="window.__phg.openDraft('${c.id}')">✦ Draft ${c.recommendedChannel}</button>
            <button class="btn btn-sm" onclick="window.__phg.markContacted('${c.id}')">✓ Mark contacted today</button>
            <button class="btn btn-sm" onclick="window.__phg.openDetail('${c.id}')">Full profile</button>
            <button class="btn btn-sm" onclick="window.__phg.openEdit('${c.id}')">Edit</button>
            ${c.email?`<a href="mailto:${esc(c.email)}" class="btn btn-sm">Send email</a>`:''}
            ${c.phone?`<a href="tel:${esc(c.phone)}" class="btn btn-sm">📞 Call</a><a href="sms:${esc(c.phone)}" class="btn btn-sm">✉ Text</a>`:''}
          </div>
        </div>
      </div>`
    }

    function renderQueueList() {
      const sorted = [...CONTACTS].sort((a,b)=>b.engagementScore-a.engagementScore).slice(0,12)
      const wrap = el('queue-list'); if(!wrap) return
      wrap.innerHTML = sorted.length ? sorted.map(buildCard).join('') : '<div class="empty">No contacts yet — import a CSV or add contacts manually to get started.</div>'
    }

    function renderTable() {
      const q = ((el('ct-search') as HTMLInputElement)?.value||'').toLowerCase()
      let filtered = CONTACTS.filter(c => {
        if (folderFilter!=='all' && c.sourceFolder!==folderFilter) return false
        if (q) return `${c.name} ${c.company} ${c.sourceFolder} ${c.title} ${c.lastNoteText||''}`.toLowerCase().includes(q)
        return true
      }).sort((a,b) => {
        const av=a[sortKey]??'', bv=b[sortKey]??''
        return av<bv?sortDir:av>bv?-sortDir:0
      })
      const folders = [...new Set(CONTACTS.map((c:any)=>c.sourceFolder).filter(Boolean))].sort() as string[]
      const fc = el('folder-chips')
      if (fc) fc.innerHTML = `<button class="fchip ${folderFilter==='all'?'active':''}" onclick="window.__phg.setFolder('all',this)">All (${CONTACTS.length})</button>`+
        folders.map(f=>`<button class="fchip ${folderFilter===f?'active':''}" onclick="window.__phg.setFolder('${esc(f)}',this)">${esc(f)} (${CONTACTS.filter((c:any)=>c.sourceFolder===f).length})</button>`).join('')
      const body = el('ct-body'); if(!body) return
      if (!filtered.length) { body.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:28px;color:var(--text3)">No contacts match</td></tr>`; return }
      body.innerHTML = filtered.map(c=>`
        <tr onclick="window.__phg.openDetail('${c.id}')">
          <td>${esc(c.name)}</td>
          <td>${scoreCell(c.engagementScore)}</td>
          <td>${scoreCell(c.clientPotentialScore)}</td>
          <td>${scoreCell(c.referralScore)}</td>
          <td><span class="tag" style="background:${folderColor(c.sourceFolder).bg};color:${folderColor(c.sourceFolder).fg};font-size:9px">${esc(c.sourceFolder||'–')}</span></td>
          <td style="color:${c.daysSince>=90?'var(--red)':c.daysSince>=60?'var(--amber)':c.daysSince>=30?'var(--gold)':'var(--text3)'};font-size:12px">${c.daysSince>=999?'–':c.daysSince+'d ago'}</td>
          <td><span class="ch-pill ch-${c.recommendedChannel}" style="font-size:9px;padding:3px 8px">${c.recommendedChannel}</span></td>
          <td><span style="font-size:10px;color:${c.decayLevel==='danger'?'var(--red)':c.decayLevel==='warning'?'var(--amber)':'var(--text3)'}">${c.status||'active'}</span></td>
          <td onclick="event.stopPropagation()"><button class="btn btn-ghost btn-sm" onclick="window.__phg.openDraft('${c.id}')">Draft</button></td>
        </tr>`).join('')
    }

    function renderDecayList() {
      const decaying = [...CONTACTS].filter(c=>c.daysSince>=60).sort((a,b)=>b.daysSince-a.daysSince)
      const wrap = el('decay-list'); if(!wrap) return
      wrap.innerHTML = decaying.length ? decaying.map(buildCard).join('') : '<div class="empty">✓ No contacts at decay risk. You\'re staying on top of your relationships.</div>'
    }

    function renderDraftsList() {
      const drafted = CONTACTS.filter(c=>c.draftMessage)
      const wrap = el('drafts-list'); if(!wrap) return
      if (!drafted.length) { wrap.innerHTML = '<div class="empty">No drafts yet. Open any contact card and click "Draft" to generate an AI message.</div>'; return }
      wrap.innerHTML = drafted.map(c=>`
        <div class="ccard decay-good" style="padding:14px 16px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <div style="font-size:13px;font-weight:500;color:var(--text)">${esc(c.name)} <span style="font-size:10px;color:var(--text3);font-weight:400">· ${esc(c.draftMessageChannel||c.recommendedChannel)}</span></div>
            ${c.draftNeedsReview?'<span style="font-size:9px;color:var(--amber);background:var(--amber-dim);padding:2px 7px;border-radius:99px">⚠ REVIEW NEEDED</span>':''}
          </div>
          <div style="font-size:12px;color:var(--text2);line-height:1.6;white-space:pre-wrap;background:var(--bg3);padding:10px 12px;border-radius:var(--rxs)">${esc(c.draftMessage)}</div>
          <div style="display:flex;gap:7px;margin-top:10px">
            <button class="btn btn-primary btn-sm" onclick="window.__phg.openDraft('${c.id}')">Edit / Re-generate</button>
            <button class="btn btn-sm" onclick="navigator.clipboard.writeText(${JSON.stringify(c.draftMessage||'')}).then(()=>window.__phg.toast('Copied ✓','green'))">Copy</button>
            <button class="btn btn-ghost btn-sm" onclick="window.__phg.clearDraft('${c.id}')">Clear draft</button>
          </div>
        </div>`).join('')
    }

    function renderAnalytics() {
      if (!CONTACTS.length) return
      const avg = (f: string) => Math.round(CONTACTS.reduce((s,c)=>s+(c[f]||0),0)/CONTACTS.length)
      set('an-avg-eng', avg('engagementScore'))
      set('an-avg-client', avg('clientPotentialScore'))
      set('an-avg-ref', avg('referralScore'))
      set('an-avg-rel', avg('relationshipScore'))
      const folders = [...new Set(CONTACTS.map((c:any)=>c.sourceFolder).filter(Boolean))] as string[]
      const fp = el('an-folder-perf')
      if (fp) {
        const folderAvgs = folders.map(f=>{
          const cs = CONTACTS.filter((c:any)=>c.sourceFolder===f)
          return {folder:f, avg:Math.round(cs.reduce((s:number,c:any)=>s+c.engagementScore,0)/cs.length), count:cs.length}
        }).sort((a,b)=>b.avg-a.avg)
        fp.innerHTML = folderAvgs.map(({folder,avg,count})=>`
          <div class="folder-perf-row">
            <div class="fp-label" title="${esc(folder)}">${esc(folder)}</div>
            <div class="fp-bar"><div class="fp-fill" style="width:${avg}%"></div></div>
            <div class="fp-num">${avg}</div>
            <div style="font-size:10px;color:var(--text3);min-width:22px;text-align:right">${count}</div>
          </div>`).join('')
      }
      const channels: Record<string,number> = {email:0,text:0,linkedin:0,call:0,wait:0}
      CONTACTS.forEach((c:any)=>{ channels[c.recommendedChannel]=(channels[c.recommendedChannel]||0)+1 })
      const cd = el('an-channels')
      if (cd) {
        const colors: Record<string,string> = {email:'var(--blue)',text:'var(--green)',linkedin:'var(--purple)',call:'var(--gold)',wait:'var(--text3)'}
        cd.innerHTML = Object.entries(channels).filter(([,n])=>n>0).map(([ch,n])=>
          `<div class="ch-stat"><div class="ch-stat-val" style="color:${colors[ch]||'var(--text)'}">${n}</div><div class="ch-stat-label">${ch}</div></div>`).join('')
      }
      const dd = el('an-decay-dist')
      if (dd) {
        const buckets = [
          {label:'Active (≤30d)',color:'var(--green)',f:(c:any)=>c.daysSince<=30},
          {label:'Amber (31–60d)',color:'var(--gold)',f:(c:any)=>c.daysSince>30&&c.daysSince<=60},
          {label:'Warning (61–90d)',color:'var(--amber)',f:(c:any)=>c.daysSince>60&&c.daysSince<=90},
          {label:'Danger (91–150d)',color:'var(--red)',f:(c:any)=>c.daysSince>90&&c.daysSince<=150},
          {label:'Cold (150d+)',color:'var(--red)',f:(c:any)=>c.daysSince>150}
        ]
        dd.innerHTML = buckets.map(b=>`<div class="dd-row"><div class="dd-dot" style="background:${b.color}"></div><div class="dd-label">${b.label}</div><div class="dd-num">${CONTACTS.filter(b.f).length}</div></div>`).join('')
      }
      const tc = el('an-top-clients')
      if (tc) {
        const top = [...CONTACTS].sort((a,b)=>b.clientPotentialScore-a.clientPotentialScore).slice(0,5)
        tc.innerHTML = top.map(c=>`
          <div class="folder-perf-row" onclick="window.__phg.openDetail('${c.id}')" style="cursor:pointer">
            <div class="fp-label" title="${esc(c.name)}">${esc(c.name)}</div>
            <div class="fp-bar"><div class="fp-fill" style="width:${c.clientPotentialScore}%;background:var(--gold)"></div></div>
            <div class="fp-num" style="color:var(--gold)">${c.clientPotentialScore}</div>
          </div>`).join('')
      }
    }

    function renderWarmthSliders() {
      const wrap = el('warmth-sliders'); if(!wrap) return
      wrap.innerHTML = Object.entries(WARMTH).map(([folder,score])=>`
        <div class="slider-row">
          <span class="slider-label">${esc(folder)}</span>
          <input type="range" min="0" max="100" value="${score}" oninput="window.__phg.setWarmth('${folder}',this.value,this.nextElementSibling)">
          <span class="slider-pct">${score}</span>
        </div>`).join('')
    }

    // ── Navigation ──────────────────────────────────────────────────
    function nav(name: string) {
      document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'))
      document.querySelectorAll('.nav-item').forEach(b=>b.classList.remove('active'))
      const v = el('view-'+name); if(v) v.classList.add('active')
      const map: Record<string,number> = {focus:0,queue:1,contacts:2,decay:3,analytics:4,drafts:5,tasks:6,import:8,settings:9}
      const items = document.querySelectorAll('.nav-item')
      if(items[map[name]]) items[map[name]].classList.add('active')
      if(name === 'settings') renderUsers()
    }

    // ── Detail modal ────────────────────────────────────────────────
    function openDetail(id: string) {
      const c = CONTACTS.find((x:any)=>x.id===id); if(!c) return
      const fc = folderColor(c.sourceFolder)
      const initials = (c.name||'?').split(' ').map((w:string)=>w[0]).join('').slice(0,2).toUpperCase()
      const rec = recommendChannel(c)
      const body = el('detail-body'); if(!body) return
      body.innerHTML = `
        <div class="detail-header-row" style="margin-bottom:18px">
          <div style="display:flex;gap:13px;align-items:center;min-width:0">
            <div class="cc-av" style="width:48px;height:48px;font-size:16px;background:${fc.bg};color:${fc.fg};flex-shrink:0">${initials}</div>
            <div style="min-width:0">
              <div style="font-size:20px;font-weight:700;color:var(--text);letter-spacing:-0.3px">${esc(c.name)}</div>
              <div style="font-size:13px;color:var(--text3);margin-top:2px">${esc(c.title||'')}${c.title&&c.company?' · ':''}${esc(c.company||'')}</div>
              <div style="margin-top:6px;display:flex;gap:5px;flex-wrap:wrap">
                <span class="tag" style="background:${fc.bg};color:${fc.fg}">${esc(c.sourceFolder||'–')}</span>
                <span class="tag tag-${c.daysSince<=30?'green':c.daysSince<=60?'gold':c.daysSince<=90?'amber':'red'}">${c.daysSince>=999?'No contact date':c.daysSince+'d ago'}</span>
                ${c.status?`<span class="tag tag-blue">${esc(c.status)}</span>`:''}
              </div>
            </div>
          </div>
          <button class="btn btn-ghost btn-sm" style="width:32px;height:32px;padding:0;display:flex;align-items:center;justify-content:center" onclick="window.__phg.closeDetail()">✕</button>
        </div>
        <div class="detail-section">
          <div class="detail-section-title">AI scores</div>
          <div class="detail-grid-2">${detailScore('Engagement',c.engagementScore)}${detailScore('Client Potential',c.clientPotentialScore)}${detailScore('Relationship',c.relationshipScore)}${detailScore('Referral Probability',c.referralScore)}</div>
        </div>
        <div style="background:var(--gold-dim);border:1px solid rgba(201,168,76,0.2);border-radius:var(--rs);padding:12px 14px;margin-bottom:14px">
          <div style="font-size:9px;color:var(--gold);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:5px">AI recommendation</div>
          <div style="font-size:13px;color:var(--text)">Reach via <strong>${rec.channel}</strong> · <span style="color:var(--text2)">${esc(rec.angle)}</span> · <span style="color:var(--text3)">${esc(rec.timing)}</span></div>
        </div>
        <div class="detail-grid-2" style="margin-bottom:14px">
          <div>
            <div class="detail-section-title">Contact info</div>
            ${c.email?`<div class="detail-field" style="margin-bottom:6px"><div class="detail-field-label">Email</div><a href="mailto:${esc(c.email)}" style="font-size:12px;color:var(--gold);text-decoration:none">${esc(c.email)}</a></div>`:''}
            ${c.phone?`<div class="detail-field" style="margin-bottom:6px"><div class="detail-field-label">Phone</div><div style="display:flex;gap:8px;align-items:center"><a href="tel:${esc(c.phone)}" style="font-size:12px;color:var(--blue);text-decoration:none">📞 ${esc(c.phone)}</a><a href="sms:${esc(c.phone)}" style="font-size:11px;color:var(--green);text-decoration:none">✉ Text</a></div></div>`:''}
            ${c.linkedin?`<div class="detail-field" style="margin-bottom:6px"><div class="detail-field-label">LinkedIn</div><a href="${esc(c.linkedin)}" target="_blank" style="font-size:12px;color:var(--gold);text-decoration:none">View profile ↗</a></div>`:''}
            ${c.facebook?`<div class="detail-field" style="margin-bottom:6px"><div class="detail-field-label">Facebook</div><a href="${esc(c.facebook)}" target="_blank" style="font-size:12px;color:var(--blue);text-decoration:none">View profile ↗</a></div>`:''}
            ${c.location?`<div class="detail-field"><div class="detail-field-label">Location</div><div class="detail-field-val">${esc(c.location)}</div></div>`:''}
          </div>
          <div>
            <div class="detail-section-title">Profile signals</div>
            ${c.estimatedNetWorth?`<div class="detail-field" style="margin-bottom:6px"><div class="detail-field-label">Est. net worth</div><div class="detail-field-val">${esc(c.estimatedNetWorth)}</div></div>`:''}
            ${c.taxComplexity?`<div class="detail-field" style="margin-bottom:6px"><div class="detail-field-label">Tax complexity</div><div class="detail-field-val">${esc(c.taxComplexity)}</div></div>`:''}
            ${c.investorStatus?`<div class="detail-field" style="margin-bottom:6px"><div class="detail-field-label">Investor</div><div class="detail-field-val">${esc(c.investorStatus)}</div></div>`:''}
            ${c.businessOwner!==undefined&&c.businessOwner!==''?`<div class="detail-field"><div class="detail-field-label">Business owner</div><div class="detail-field-val">${c.businessOwner===true||c.businessOwner==='true'?'Yes':'No'}</div></div>`:''}
          </div>
        </div>
        ${c.lastNoteText?`<div class="note-box" style="margin-bottom:14px"><div class="note-label">Last note / context</div>${esc(c.lastNoteText)}</div>`:''}
        ${(c.businessSize||c.accreditationStatus)?`<div class="detail-grid-2" style="margin-bottom:14px">
          ${c.businessSize?`<div class="detail-field"><div class="detail-field-label">Business size</div><div class="detail-field-val">${esc(c.businessSize)}</div></div>`:''}
          ${c.accreditationStatus?`<div class="detail-field"><div class="detail-field-label">Accreditation</div><div class="detail-field-val">${esc(c.accreditationStatus)}</div></div>`:''}
        </div>`:''}
        <div style="margin-bottom:14px"><div id="detail-strength">${strengthBar(c)}</div></div>
        <div id="detail-research" style="margin-bottom:14px"></div>
        <div id="detail-tags" style="margin-bottom:14px"></div>
        <div id="detail-tasks" style="margin-bottom:14px"></div>
        <div id="detail-timeline" style="margin-bottom:14px"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary btn-sm" onclick="window.__phg.closeDetail();window.__phg.openDraft('${c.id}')">✦ Draft ${rec.channel}</button>
          <button class="btn btn-sm" style="background:var(--purple-dim);color:var(--purple);border-color:rgba(124,58,237,0.2)" onclick="window.__phg.runResearch('${c.id}')">🔍 Research</button>
          <button class="btn btn-sm" onclick="window.__phg.closeDetail();window.__phg.openEdit('${c.id}')">✏️ Edit</button>
          <button class="btn btn-sm" onclick="window.__phg.markContacted('${c.id}')">✓ Mark contacted</button>
          <button class="btn btn-green btn-sm" onclick="window.__phg.openSchedule('${c.id}')">📅 Schedule meeting</button>
          <button class="btn btn-sm" onclick="window.__phg.openFollowup('${c.id}')">✉ Follow-up</button>
          <button class="btn btn-sm" onclick="window.__phg.sendNewsletterInvite('${c.id}','${esc(c.email||'')}','${esc(c.name||'')}')">📰 Newsletter invite</button>
          <button class="btn btn-sm" onclick="window.__phg.addToFocusList('${c.id}')">⭐ Focus list</button>
          <button class="btn btn-danger btn-sm" onclick="window.__phg.deleteContact('${c.id}')">Delete</button>
        </div>`
      const ov = el('detail-overlay'); if(ov) ov.classList.remove('hidden')
      // Load async sections
      renderContactTags(id, 'detail-tags')
      renderContactTasks(id, 'detail-tasks')
      renderTimeline(id, 'detail-timeline')
      renderResearchBox(id, 'detail-research')
    }
    function closeDetail() { const ov=el('detail-overlay'); if(ov) ov.classList.add('hidden') }

    // ── Add / Edit contact ──────────────────────────────────────────
    function openAddContact() {
      const t = el('add-modal-title'); if(t) t.textContent='Add contact'
      const id = el('add-id') as HTMLInputElement; if(id) id.value=''
      const fields = ['a-name','a-company','a-title','a-email','a-phone','a-linkedin','a-facebook','a-notes','a-industry','a-location']
      fields.forEach(fid => { const e = el(fid) as HTMLInputElement; if(e) e.value='' })
      const selects = ['a-folder','a-networth','a-tax','a-investor','a-bizowner','a-bizsize','a-accreditation','a-leadtype','a-leadstage']
      selects.forEach(fid => { const e = el(fid) as HTMLSelectElement; if(e) e.value='' })
      const lc = el('a-lastcontact') as HTMLInputElement; if(lc) lc.value=''
      const ov = el('add-overlay'); if(ov) ov.classList.remove('hidden')
    }
    function openEdit(id: string) {
      const c = CONTACTS.find((x:any)=>x.id===id); if(!c) return
      const t = el('add-modal-title'); if(t) t.textContent='Edit contact'
      const idF = el('add-id') as HTMLInputElement; if(idF) idF.value=id
      const sf = (fid: string, v: any) => { const e = el(fid) as HTMLInputElement; if(e) e.value=v||'' }
      sf('a-name',c.name); sf('a-company',c.company); sf('a-title',c.title)
      sf('a-email',c.email); sf('a-phone',c.phone); sf('a-linkedin',c.linkedin); sf('a-facebook',c.facebook)
      sf('a-folder',c.sourceFolder); sf('a-lastcontact',c.lastContactDate)
      sf('a-networth',c.estimatedNetWorth); sf('a-tax',c.taxComplexity)
      sf('a-investor',c.investorStatus)
      const biz = el('a-bizowner') as HTMLSelectElement
      if(biz) biz.value = c.businessOwner===true||c.businessOwner==='true'?'true':c.businessOwner===false||c.businessOwner==='false'?'false':''
      sf('a-bizsize',c.businessSize); sf('a-accreditation',c.accreditationStatus)
      sf('a-leadtype',c.leadType); sf('a-leadstage',c.leadStage)
      sf('a-industry',c.industry); sf('a-location',c.location); sf('a-notes',c.lastNoteText)
      const ov = el('add-overlay'); if(ov) ov.classList.remove('hidden')
    }
    function closeAdd() { const ov=el('add-overlay'); if(ov) ov.classList.add('hidden') }
    function saveContact() {
      const nameEl = el('a-name') as HTMLInputElement
      const name = nameEl?.value.trim(); if(!name){toast('Name is required','amber');return}
      const idEl = el('add-id') as HTMLInputElement; const id=idEl?.value
      const g = (fid: string) => (el(fid) as HTMLInputElement)?.value.trim()||''
      const bizVal = (el('a-bizowner') as HTMLSelectElement)?.value
      const obj: any = {
        name, company:g('a-company'), title:g('a-title'), email:g('a-email'), phone:g('a-phone'), linkedin:g('a-linkedin'), facebook:g('a-facebook'),
        sourceFolder:(el('a-folder') as HTMLSelectElement)?.value,
        lastContactDate:(el('a-lastcontact') as HTMLInputElement)?.value,
        estimatedNetWorth:(el('a-networth') as HTMLSelectElement)?.value,
        taxComplexity:(el('a-tax') as HTMLSelectElement)?.value,
        investorStatus:(el('a-investor') as HTMLSelectElement)?.value,
        businessOwner:bizVal==='true'?true:bizVal==='false'?false:undefined,
        businessSize:(el('a-bizsize') as HTMLSelectElement)?.value,
        accreditationStatus:(el('a-accreditation') as HTMLSelectElement)?.value,
        leadType:(el('a-leadtype') as HTMLSelectElement)?.value,
        leadStage:(el('a-leadstage') as HTMLSelectElement)?.value,
        industry:g('a-industry'), location:g('a-location'), lastNoteText:g('a-notes')
      }
      if (id) {
        const idx = CONTACTS.findIndex((c:any)=>c.id===id)
        if(idx>-1){Object.assign(CONTACTS[idx],obj);CONTACTS[idx]=scoreContact(CONTACTS[idx])}
        // Save edits to Supabase — works for ALL contacts including Google-synced ones
        fetch('/api/contacts/' + id, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: obj.name,
            company: obj.company,
            title: obj.title,
            email: obj.email,
            phone: obj.phone,
            linkedin: obj.linkedin,
            facebook: obj.facebook,
            source_folder: obj.sourceFolder,
            last_contact: obj.lastContactDate,
            notes: obj.lastNoteText,
            estimated_net_worth: obj.estimatedNetWorth,
            business_owner: obj.businessOwner,
            investor_status: obj.investorStatus,
            tax_complexity: obj.taxComplexity,
            industry: obj.industry,
            location: obj.location,
            business_size: obj.businessSize,
            accreditation_status: obj.accreditationStatus,
          })
        }).catch(e => console.error('Supabase update error:', e))
      } else {
        obj.id = name.toLowerCase().replace(/\s+/g,'-')+'-'+Date.now()
        obj.topicRelevanceScore=guessTopicRelevance(obj)
        obj.linkedinActivityScore=35; obj.responseRate=0.5
        obj.interactionCount=0; obj.meetingCount=0
        CONTACTS.push(scoreContact(obj))
        saveToSupabase(obj)
      }
      persist(); renderAll(); closeAdd()
      toast(id?'Contact updated ✓':'Contact added ✓','green')
    }
    function deleteContact(id: string) {
      if(!confirm('Delete this contact? This can be recovered from Supabase if needed.')) return
      CONTACTS=CONTACTS.filter((c:any)=>c.id!==id)
      persist(); renderAll(); closeDetail()
      // Soft delete — sets deleted_at timestamp instead of hard delete
      fetch('/api/contacts/' + id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deleted_at: new Date().toISOString() })
      }).then(() => {
        toast('Contact deleted (recoverable from Supabase)','amber')
      }).catch(() => {
        // Fallback to hard delete
        fetch('/api/contacts', { method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ ids: [id] }) })
        toast('Contact deleted','amber')
      })
    }
    function markContacted(id: string) {
      const idx=CONTACTS.findIndex((c:any)=>c.id===id); if(idx===-1) return
      CONTACTS[idx].lastContactDate=new Date().toISOString().slice(0,10)
      CONTACTS[idx].interactionCount=(CONTACTS[idx].interactionCount||0)+1
      CONTACTS[idx]=scoreContact(CONTACTS[idx])
      persist(); renderAll()
      fetch('/api/daily-tracking', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ type: 'outreach_action' }) }).then(()=>loadDailyTracker()).catch(()=>{})
      toast(`${CONTACTS[idx].name} marked contacted today ✓`,'green')
    }

    // ── Draft ───────────────────────────────────────────────────────
    function openDraft(id: string) {
      const c=CONTACTS.find((x:any)=>x.id===id); if(!c) return
      currentDraftId=id
      set('dm-title',`Draft · ${c.name}`)
      set('dm-sub',`${c.recommendedAngle||''} · ${c.recommendedTiming||''}`)
      const ch=el('dm-channel') as HTMLSelectElement; if(ch) ch.value=c.draftMessageChannel||c.recommendedChannel||'email'
      const dt=el('dm-text'); if(dt) dt.textContent=c.draftMessage||'Click Re-generate to create a message.'
      const fl=el('dm-flag'); if(fl)(fl as HTMLElement).style.display=(c.draftNeedsReview||c.daysSince>60)?'':'none'
      const ov=el('draft-overlay'); if(ov) ov.classList.remove('hidden')
    }
    function closeDraft() { const ov=el('draft-overlay'); if(ov) ov.classList.add('hidden'); currentDraftId=null }

    async function generateDraft() {
      if(!currentDraftId) return
      const c=CONTACTS.find((x:any)=>x.id===currentDraftId); if(!c) return
      if(!anthropicKey){toast('Add your Anthropic API key in Settings first','amber');closeDraft();openApiKey();return}
      const channel=(el('dm-channel') as HTMLSelectElement)?.value||'email'
      const loading=el('dm-loading'); const box=el('dm-box')
      if(loading)(loading as HTMLElement).style.display='flex'
      if(box)(box as HTMLElement).style.opacity='0.4'
      const warmth=WARMTH[c.sourceFolder]||50
      const angle=(c.topicRelevanceScore||50)>=70?'tax strategy or cost segregation':'business growth or alternative investments'
      const contextNote=c.lastNoteText?`Context from last conversation: ${c.lastNoteText}`:`No prior note. Use their industry (${c.industry||'unknown'}) and source (${c.sourceFolder}) for context.`
      try {
        const res = await fetch('/api/draft',{
          method:'POST',
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({contactName:c.name,title:c.title,company:c.company,sourceFolder:c.sourceFolder,warmth,contextNote,angle,daysSince:c.daysSince>=999?'unknown':c.daysSince,channel})
        })
        const data = await res.json()
        if(!res.ok) throw new Error(data.error||'API error')
        const draft=data.draft||''
        const dt=el('dm-text'); if(dt) dt.textContent=draft
        const idx=CONTACTS.findIndex((x:any)=>x.id===currentDraftId)
        if(idx>-1){CONTACTS[idx].draftMessage=draft;CONTACTS[idx].draftMessageChannel=channel;CONTACTS[idx].draftNeedsReview=c.daysSince>60;persist();renderDraftsList();updateNavBadges()}
        toast('Draft generated ✓','green')
      } catch(e:any){toast('Draft error: '+e.message,'red');const dt=el('dm-text');if(dt)dt.textContent='Error — check API key in Settings.'}
      finally{if(loading)(loading as HTMLElement).style.display='none';if(box)(box as HTMLElement).style.opacity='1'}
    }

    function copyDraft() {
      const dt=el('dm-text'); if(dt) navigator.clipboard.writeText(dt.textContent||'').then(()=>toast('Draft copied ✓','green'))
    }
    function clearDraft(id: string) {
      const idx=CONTACTS.findIndex((c:any)=>c.id===id)
      if(idx>-1){delete CONTACTS[idx].draftMessage;delete CONTACTS[idx].draftNeedsReview;persist();renderDraftsList();updateNavBadges()}
    }

    // ── API Key ─────────────────────────────────────────────────────
    function openApiKey() {
      const ki=el('api-key-input') as HTMLInputElement; if(ki) ki.value=anthropicKey?'••••••••':''
      const ov=el('apikey-overlay'); if(ov) ov.classList.remove('hidden')
    }
    function saveApiKey() {
      const ki=el('api-key-input') as HTMLInputElement; const k=ki?.value.trim()
      if(!k||k==='••••••••'){const ov=el('apikey-overlay');if(ov)ov.classList.add('hidden');return}
      anthropicKey=k
      saveSettingToDB('anthropic_key', k)
      const ov=el('apikey-overlay'); if(ov) ov.classList.add('hidden')
      const cb=el('claude-badge'); if(cb){cb.textContent='✓ Configured';cb.className='ibadge ibadge-ok'}
      toast('API key saved to all devices ✓','green')
    }

    // ── Warmth ──────────────────────────────────────────────────────
    function setWarmth(folder: string, val: string, disp: HTMLElement) {
      WARMTH[folder]=parseInt(val)
      if(disp) disp.textContent=val
      CONTACTS=CONTACTS.map(scoreContact)
      persist(); renderAll()
      saveSettingToDB('warmth_scores', JSON.stringify(WARMTH))
    }

    // ── CSV Import ──────────────────────────────────────────────────
    function mapHeader(h: string) {
      const s=h.toLowerCase().replace(/[^a-z0-9]/g,'')
      const m: Record<string,string> = {name:'name',fullname:'name',contactname:'name',company:'company',organization:'company',title:'title',role:'title',jobtitle:'title',email:'email',phone:'phone',mobile:'phone',linkedin:'linkedin',linkedinurl:'linkedin',sourcefolder:'sourceFolder',source:'sourceFolder',folder:'sourceFolder',network:'sourceFolder',lastcontact:'lastContactDate',lastcontacted:'lastContactDate',lastcontactdate:'lastContactDate',notes:'lastNoteText',note:'lastNoteText',context:'lastNoteText',onenote:'lastNoteText',estimatednetworth:'estimatedNetWorth',networth:'estimatedNetWorth',businessowner:'businessOwner',investorstatus:'investorStatus',taxcomplexity:'taxComplexity',industry:'industry',location:'location',businesssize:'businessSize',business_size:'businessSize',accreditationstatus:'accreditationStatus',accreditation:'accreditationStatus',accreditation_status:'accreditationStatus',tags:'tags'}
      return m[s]||null
    }
    function parseCsv(text: string) {
      return text.trim().split(/\r?\n/).map(line=>{
        const cells: string[]=[];let cur='',inQ=false
        for(let i=0;i<line.length;i++){
          const ch=line[i]
          if(ch==='"'){if(inQ&&line[i+1]==='"'){cur+='"';i++;}else inQ=!inQ}
          else if(ch===','&&!inQ){cells.push(cur.trim());cur=''}
          else cur+=ch
        }
        cells.push(cur.trim());return cells
      })
    }
    function handleCsv(e: Event) {
      const file=(e.target as HTMLInputElement).files?.[0]; if(!file) return
      const reader=new FileReader()
      reader.onload=async (ev)=>{
        try {
          const rows=parseCsv(ev.target?.result as string)
          if(rows.length<2){toast('CSV needs header + data rows','amber');return}
          const headers=rows[0]; const fieldMap=headers.map((h:string)=>mapHeader(h.trim()))
          const contacts: any[]=[]
          rows.slice(1).filter((r:string[])=>r.some(c=>c.trim())).forEach((row:string[])=>{
            const obj: any={}; fieldMap.forEach((f:string|null,j:number)=>{if(f) obj[f]=(row[j]||'').trim()})
            if(!obj.name) return
            const biz=(obj.businessOwner||'').toLowerCase()
            obj.businessOwner=/yes|true|1/.test(biz)?true:/no|false|0/.test(biz)?false:undefined
            contacts.push(obj)
          })
          toast(`Processing ${contacts.length} contacts — checking for duplicates...`, 'gold')
          const res = await fetch('/api/contacts/bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contacts })
          })
          const data = await res.json()
          if (!res.ok) throw new Error(data.error || 'Import failed')
          await loadFromSupabase()
          nav('contacts')
          const parts = []
          if (data.inserted > 0) parts.push(`${data.inserted} new contacts added`)
          if (data.enriched > 0) parts.push(`${data.enriched} existing contacts enriched`)
          if (data.skipped > 0) parts.push(`${data.skipped} duplicates skipped`)
          toast(parts.join(' · ') || 'Import complete', 'green')
        } catch(err:any){toast('CSV error: '+err.message,'red')}
      }
      reader.readAsText(file);(e.target as HTMLInputElement).value=''
    }
    function dzOver(e: Event, id: string){e.preventDefault();el(id)?.classList.add('drag-over')}
    function dzLeave(id: string){el(id)?.classList.remove('drag-over')}
    function dzDrop(e: DragEvent, id: string){
      e.preventDefault();el(id)?.classList.remove('drag-over')
      const file=e.dataTransfer?.files[0]; if(file){handleCsv({target:{files:[file],value:''}} as any)}
    }
    function downloadTemplate() {
      const heads=['name','company','title','email','phone','linkedin','source_folder','last_contact','notes','estimated_net_worth','business_owner','investor_status','tax_complexity','industry','location','business_size','accreditation_status','tags']
      const ex=['Sarah Mitchell','Mitchell Capital','Managing Partner','sarah@example.com','555-1234','https://linkedin.com/in/sarah','GoBundance','2026-04-15','Interested in cost seg. Has 3 partners all high earners.','1m-5m','yes','active','high','Finance','Austin TX','11-50','accredited','Investor,Warm Lead']
      const csv=[heads,ex].map(r=>r.map(v=>`"${v}"`).join(',')).join('\n')
      const blob=new Blob([csv],{type:'text/csv'})
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='phg-contacts-template.csv';a.click()
      toast('Template downloaded ✓','green')
    }

    // ── Demo data ───────────────────────────────────────────────────
    function loadDemo() {
      const demos = [
        {name:'Marcus Webb',company:'Webb Capital Group',title:'Managing Partner',email:'marcus@webbcap.com',sourceFolder:'GoBundance',lastContactDate:'2026-03-20',lastNoteText:'Discussed cost segregation for his TX apartment complex. Very interested.',estimatedNetWorth:'5m+',businessOwner:true,investorStatus:'active',taxComplexity:'high',industry:'Real Estate',location:'Dallas TX',responseRate:0.8,meetingCount:3,interactionCount:8,trustLevel:85,linkedinActivityScore:70},
        {name:'Jennifer Okafor',company:'Okafor Medical Group',title:'CEO & Physician',email:'jennifer@okaformed.com',sourceFolder:'Referral',lastContactDate:'2026-04-10',lastNoteText:'Referred by Marcus. High earner, no current tax strategy.',estimatedNetWorth:'1m-5m',businessOwner:true,investorStatus:'passive',taxComplexity:'high',industry:'Healthcare',location:'Austin TX',responseRate:0.7,meetingCount:1,interactionCount:3,trustLevel:80,linkedinActivityScore:45},
        {name:'Sarah Mitchell',company:'Mitchell Law Group',title:'Managing Attorney',email:'sarah@mitchelllaw.com',sourceFolder:'GoBundance',lastContactDate:'2025-12-01',lastNoteText:'Said she has 3 partners all earning $800k+ looking for tax solutions.',estimatedNetWorth:'1m-5m',businessOwner:true,investorStatus:'passive',taxComplexity:'high',industry:'Legal',location:'Denver CO',responseRate:0.6,meetingCount:4,interactionCount:12,trustLevel:90,linkedinActivityScore:55},
        {name:'David Torres',company:'Torres Dental DSO',title:'CEO',email:'david@torresdso.com',sourceFolder:'APEX Event',lastContactDate:'2026-02-28',lastNoteText:'Owns 12 dental practices, $8M revenue. Very interested in cost seg.',estimatedNetWorth:'5m+',businessOwner:true,investorStatus:'active',taxComplexity:'high',industry:'Healthcare',location:'San Diego CA',responseRate:0.4,meetingCount:1,interactionCount:2,trustLevel:60,linkedinActivityScore:35},
        {name:'Michelle DeSouza',company:'DeSouza Ventures',title:'Managing Director',email:'mdesouza@desouzavc.com',sourceFolder:'Mastermind',lastContactDate:'2026-04-01',lastNoteText:'Long-time mastermind member. Refers 2-3 people per year consistently.',estimatedNetWorth:'5m+',businessOwner:false,investorStatus:'active',taxComplexity:'high',industry:'Venture Capital',location:'Miami FL',responseRate:0.85,meetingCount:6,interactionCount:20,trustLevel:95,linkedinActivityScore:75}
      ]
      let added=0
      demos.forEach((d:any)=>{
        d.topicRelevanceScore=guessTopicRelevance(d)
        d.id=d.name.toLowerCase().replace(/\s+/g,'-')+'-demo'
        if(!CONTACTS.find((c:any)=>c.id===d.id)){CONTACTS.push(scoreContact(d));added++}
      })
      persist();renderAll();nav('queue')
      toast(`${added} demo contacts loaded ✓`,'green')
    }

    // ── Export ──────────────────────────────────────────────────────
    function exportCsv() {
      if(!CONTACTS.length){toast('No contacts to export','amber');return}
      const heads=['name','company','title','email','phone','sourceFolder','lastContactDate','engagementScore','clientPotentialScore','referralScore','relationshipScore','recommendedChannel','estimatedNetWorth','investorStatus','taxComplexity','lastNoteText']
      const csv=[heads,...CONTACTS.map((c:any)=>heads.map(h=>`"${String(c[h]||'').replace(/"/g,'""')}"`))] .map(r=>r.join(',')).join('\n')
      const blob=new Blob([csv],{type:'text/csv'})
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`phg-contacts-${new Date().toISOString().slice(0,10)}.csv`;a.click()
      toast(`${CONTACTS.length} contacts exported ✓`,'green')
    }
    function exportJson() {
      const blob=new Blob([JSON.stringify({contacts:CONTACTS,warmth:WARMTH},null,2)],{type:'application/json'})
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`phg-backup-${new Date().toISOString().slice(0,10)}.json`;a.click()
      toast('JSON backup exported ✓','green')
    }
    function importJson(e: Event) {
      const file=(e.target as HTMLInputElement).files?.[0]; if(!file) return
      const reader=new FileReader()
      reader.onload=(ev)=>{
        try {
          const data=JSON.parse(ev.target?.result as string)
          if(data.contacts){CONTACTS=data.contacts.map(scoreContact)}
          if(data.warmth){WARMTH=data.warmth}
          persist();renderAll();toast('Backup imported ✓','green')
        } catch{toast('Invalid JSON file','red')}
      }
      reader.readAsText(file);(e.target as HTMLInputElement).value=''
    }

    function rescore() { CONTACTS=CONTACTS.map(scoreContact); persist(); renderAll(); toast('All contacts re-scored ✓','green') }
    function setFolder(f: string, btn: HTMLElement) {
      folderFilter=f
      document.querySelectorAll('.fchip').forEach(b=>b.classList.remove('active'))
      btn.classList.add('active')
      renderTable()
    }
    function sortBy(key: string) { sortKey===key?sortDir*=-1:(sortKey=key,sortDir=-1); renderTable() }
    function comingSoon(label: string) { toast(`${label} — connecting now in Settings`,'amber') }

    function updateTime() {
      set('sb-time','Updated '+new Date().toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'}))
      set('queue-date',new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}))
    }

    // ── Tags ────────────────────────────────────────────────────────
    let ALL_TAGS: any[] = []

    async function loadTags() {
      try {
        const res = await fetch('/api/tags')
        const data = await res.json()
        ALL_TAGS = data.tags || []
      } catch(e) {}
    }

    async function renderContactTags(contactId: string, wrapId: string) {
      const wrap = el(wrapId); if(!wrap) return
      const contact = CONTACTS.find((c:any) => c.id === contactId)
      const assignedTags: string[] = contact?.tags || []
      wrap.innerHTML = `
        <div style="margin-bottom:8px">
          <div class="detail-section-title">Tags / Groups</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
            ${assignedTags.length ? assignedTags.map((t:string) => `
              <span style="display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:99px;background:var(--gold-dim);color:var(--gold);font-size:11px;font-weight:600">
                ${esc(t)} <span style="cursor:pointer;opacity:0.6" onclick="window.__phg.removeTag('${contactId}','${t}')">✕</span>
              </span>`).join('') : '<span style="font-size:13px;color:var(--text3)">No tags yet</span>'}
          </div>
          <select class="tag-select-row" onchange="window.__phg.addTag('${contactId}', this.value, this)">
            <option value="">+ Add tag...</option>
            ${ALL_TAGS.filter((t:any) => !assignedTags.includes(t.name)).map((t:any) => `<option value="${t.id}|${esc(t.name)}">${esc(t.name)}</option>`).join('')}
          </select>
        </div>`
    }

    async function addTag(contactId: string, val: string, sel: HTMLSelectElement) {
      if (!val) return
      const [tagId, tagName] = val.split('|')
      try {
        await fetch('/api/tags', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contact_id: contactId, tag_id: tagId }) })
        const idx = CONTACTS.findIndex((c:any) => c.id === contactId)
        if (idx > -1) { CONTACTS[idx].tags = [...(CONTACTS[idx].tags || []), tagName]; persist(); renderAll() }
        renderContactTags(contactId, 'detail-tags')
        toast(`Tag "${tagName}" added ✓`, 'green')
      } catch(e) { toast('Failed to add tag', 'red') }
      sel.value = ''
    }

    async function removeTag(contactId: string, tagName: string) {
      const tag = ALL_TAGS.find((t:any) => t.name === tagName)
      if (!tag) return
      try {
        await fetch('/api/tags', { method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contact_id: contactId, tag_id: tag.id }) })
        const idx = CONTACTS.findIndex((c:any) => c.id === contactId)
        if (idx > -1) { CONTACTS[idx].tags = (CONTACTS[idx].tags || []).filter((t:string) => t !== tagName); persist(); renderAll() }
        renderContactTags(contactId, 'detail-tags')
        toast(`Tag removed`, 'amber')
      } catch(e) {}
    }

    // ── Tasks ────────────────────────────────────────────────────────
    let ALL_TASKS: any[] = []

    async function loadAllTasks() {
      try {
        const res = await fetch('/api/tasks')
        const data = await res.json()
        ALL_TASKS = data.tasks || []
        renderTasksView()
      } catch(e) {}
    }

    function renderTasksView() {
      const wrap = el('tasks-list'); if(!wrap) return
      const pending = ALL_TASKS.filter((t:any) => !t.completed)
      const done = ALL_TASKS.filter((t:any) => t.completed)
      const today = new Date().toISOString().slice(0,10)
      if (!ALL_TASKS.length) { wrap.innerHTML = '<div class="empty">No tasks yet. Open a contact and add a follow-up task.</div>'; return }
      wrap.innerHTML = `
        ${pending.length ? `
          <div style="font-size:9px;color:var(--text3);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:8px">Pending (${pending.length})</div>
          ${pending.map((t:any) => `
            <div class="ccard decay-${t.due_date && t.due_date < today ? 'danger' : 'good'}" style="padding:12px 16px;margin-bottom:6px">
              <div style="display:flex;align-items:center;gap:10px">
                <div style="width:16px;height:16px;border-radius:3px;border:1.5px solid var(--border2);cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center" onclick="window.__phg.completeTask('${t.id}')"></div>
                <div style="flex:1;min-width:0">
                  <div style="font-size:13px;color:var(--text);font-weight:500">${esc(t.title)}</div>
                  <div style="font-size:11px;color:var(--text3);margin-top:2px">${esc(t.contacts?.name || '')} ${t.due_date ? '· Due: <span style="color:'+( t.due_date < today ? 'var(--red)' : 'var(--gold)')+'">'+t.due_date+'</span>' : ''}</div>
                </div>
                <button class="btn btn-ghost btn-sm" onclick="window.__phg.deleteTask('${t.id}')">✕</button>
              </div>
            </div>`).join('')}` : ''}
        ${done.length ? `
          <div style="font-size:9px;color:var(--text3);text-transform:uppercase;letter-spacing:0.1em;margin:16px 0 8px">Completed (${done.length})</div>
          ${done.slice(0,5).map((t:any) => `
            <div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px;opacity:0.5">
              <div style="width:16px;height:16px;border-radius:3px;background:var(--green-dim);display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:9px;color:var(--green)">✓</div>
              <div style="font-size:12px;color:var(--text2);text-decoration:line-through;flex:1">${esc(t.title)}</div>
              <div style="font-size:10px;color:var(--text3)">${esc(t.contacts?.name || '')}</div>
              <button class="btn btn-ghost btn-sm" onclick="window.__phg.deleteTask('${t.id}')">✕</button>
            </div>`).join('')}` : ''}
      `
    }

    async function renderContactTasks(contactId: string, wrapId: string) {
      const wrap = el(wrapId); if(!wrap) return
      const res = await fetch(`/api/tasks?contact_id=${contactId}`)
      const { tasks } = await res.json()
      const today = new Date().toISOString().slice(0,10)
      wrap.innerHTML = `
        <div style="margin-bottom:8px">
          <div style="font-size:9px;color:var(--text3);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:6px">Follow-up tasks</div>
          ${tasks.length ? tasks.map((t:any) => `
            <div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--border)">
              <div style="width:14px;height:14px;border-radius:3px;border:1.5px solid var(--border2);cursor:pointer;flex-shrink:0;${t.completed?'background:var(--green-dim)':''}" onclick="window.__phg.completeTask('${t.id}')"></div>
              <div style="flex:1;font-size:12px;color:${t.completed?'var(--text3)':'var(--text)'};${t.completed?'text-decoration:line-through':''}">${esc(t.title)}</div>
              ${t.due_date ? `<span style="font-size:10px;color:${t.due_date<today?'var(--red)':'var(--text3)'}">${t.due_date}</span>` : ''}
              <button class="btn btn-ghost btn-sm" style="padding:2px 6px" onclick="window.__phg.deleteTask('${t.id}')">✕</button>
            </div>`).join('') : '<div style="font-size:11px;color:var(--text3);margin-bottom:6px">No tasks</div>'}
          <div class="task-input-row">
            <input type="text" id="new-task-title-${contactId}" placeholder="Add a task..." onkeydown="if(event.key==='Enter')window.__phg.addTask('${contactId}')">
            <input type="date" id="new-task-date-${contactId}">
            <button class="btn btn-sm" onclick="window.__phg.addTask('${contactId}')">Add</button>
          </div>
        </div>`
    }

    async function addTask(contactId: string) {
      const titleEl = el(`new-task-title-${contactId}`) as HTMLInputElement
      const dateEl = el(`new-task-date-${contactId}`) as HTMLInputElement
      const title = titleEl?.value.trim()
      if (!title) return
      try {
        const res = await fetch('/api/tasks', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contact_id: contactId, title, due_date: dateEl?.value || null }) })
        const data = await res.json()
        ALL_TASKS.unshift(data.task)
        await renderContactTasks(contactId, 'detail-tasks')
        renderTasksView()
        toast(`Task added ✓`, 'green')
      } catch(e) { toast('Failed to add task', 'red') }
    }

    async function completeTask(id: string) {
      try {
        await fetch('/api/tasks', { method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ id, completed: true }) })
        ALL_TASKS = ALL_TASKS.map((t:any) => t.id === id ? {...t, completed: true} : t)
        renderTasksView()
        const wrap = document.querySelector(`[onclick="window.__phg.completeTask('${id}')"]`) as HTMLElement
        if (wrap) { wrap.style.background = 'var(--green-dim)'; wrap.innerHTML = '<span style="font-size:9px;color:var(--green)">✓</span>' }
        toast('Task completed ✓', 'green')
      } catch(e) {}
    }

    async function deleteTask(id: string) {
      try {
        await fetch('/api/tasks', { method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ id }) })
        ALL_TASKS = ALL_TASKS.filter((t:any) => t.id !== id)
        renderTasksView()
        toast('Task deleted', 'amber')
      } catch(e) {}
    }

    // ── Interaction timeline ─────────────────────────────────────────
    async function renderTimeline(contactId: string, wrapId: string) {
      const wrap = el(wrapId); if(!wrap) return
      wrap.innerHTML = '<div style="font-size:11px;color:var(--text3)">Loading...</div>'
      try {
        const res = await fetch(`/api/interactions?contact_id=${contactId}`)
        const { interactions } = await res.json()
        const typeColors: Record<string,string> = { email:'var(--blue)', call:'var(--gold)', text:'var(--green)', meeting:'var(--purple)', linkedin:'var(--blue)', note:'var(--text3)', task_completed:'var(--green)' }
        const typeIcons: Record<string,string> = { email:'✉', call:'📞', text:'💬', meeting:'📅', linkedin:'in', note:'📝', task_completed:'✓' }
        wrap.innerHTML = `
          <div style="font-size:9px;color:var(--text3);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:8px">Relationship timeline</div>
          ${interactions.length ? interactions.map((i:any) => `
            <div style="display:flex;gap:10px;padding:6px 0;border-bottom:1px solid var(--border)">
              <div style="width:22px;height:22px;border-radius:50%;background:${typeColors[i.type]||'var(--bg3)'};opacity:0.2;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:9px;color:${typeColors[i.type]||'var(--text3)'}">${typeIcons[i.type]||'·'}</div>
              <div style="flex:1;min-width:0">
                <div style="font-size:11px;color:var(--text2)">${esc(i.summary||i.type)}</div>
                <div style="font-size:10px;color:var(--text3)">${new Date(i.occurred_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</div>
              </div>
            </div>`).join('') : '<div style="font-size:11px;color:var(--text3)">No interactions logged yet. Mark as contacted to start building the timeline.</div>'}
          <div class="task-input-row">
            <select id="new-int-type-${contactId}" class="tag-select-row" style="flex:0 0 110px;padding:8px 10px;background:var(--bg2);border:1.5px solid var(--border2);border-radius:var(--rs);color:var(--text2);font-size:13px;font-family:inherit;outline:none">
              <option value="note">Note</option><option value="email">Email</option><option value="call">Call</option><option value="text">Text</option><option value="meeting">Meeting</option><option value="linkedin">LinkedIn</option>
            </select>
            <input type="text" id="new-int-note-${contactId}" placeholder="What happened?">
            <button class="btn btn-sm" onclick="window.__phg.logInteraction('${contactId}')">Log</button>
          </div>`
      } catch(e) { wrap.innerHTML = '<div style="font-size:11px;color:var(--text3)">Could not load timeline.</div>' }
    }

    async function logInteraction(contactId: string) {
      const type = (el(`new-int-type-${contactId}`) as HTMLSelectElement)?.value
      const summary = (el(`new-int-note-${contactId}`) as HTMLInputElement)?.value.trim()
      if (!summary) { toast('Add a note about the interaction', 'amber'); return }
      try {
        await fetch('/api/interactions', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contact_id: contactId, type, summary }) })
        const idx = CONTACTS.findIndex((c:any) => c.id === contactId)
        if (idx > -1) { CONTACTS[idx].lastContactDate = new Date().toISOString().slice(0,10); CONTACTS[idx] = scoreContact(CONTACTS[idx]); persist(); renderAll() }
        await renderTimeline(contactId, 'detail-timeline')
        loadDailyTracker()
        toast('Interaction logged ✓', 'green')
      } catch(e) { toast('Failed to log interaction', 'red') }
    }

    // ── Relationship strength indicator ─────────────────────────────
    function relationshipStrength(c: any) {
      const days = c.daysSince ?? 999
      const score = c.relationshipScore ?? 0
      const interactions = c.interactionCount ?? 0
      if (days <= 14 && score >= 70) return { label: 'Strong', color: 'var(--green)', pct: 90 }
      if (days <= 30 && score >= 55) return { label: 'Active', color: 'var(--green)', pct: 75 }
      if (days <= 60 && score >= 40) return { label: 'Warm', color: 'var(--gold)', pct: 55 }
      if (days <= 90) return { label: 'Cooling', color: 'var(--amber)', pct: 35 }
      if (days <= 150) return { label: 'Cold', color: 'var(--red)', pct: 20 }
      return { label: 'Dormant', color: 'var(--red)', pct: 5 }
    }

    function strengthBar(c: any) {
      const s = relationshipStrength(c)
      return `<div style="display:flex;align-items:center;gap:6px;margin-top:4px">
        <div style="flex:1;height:3px;background:rgba(255,255,255,0.06);border-radius:99px;overflow:hidden"><div style="height:100%;width:${s.pct}%;background:${s.color};border-radius:99px;transition:width 0.6s ease"></div></div>
        <span style="font-size:9px;color:${s.color};font-weight:500;text-transform:uppercase;letter-spacing:0.06em;white-space:nowrap">${s.label}</span>
      </div>`
    }

    // ── Google Contacts sync ─────────────────────────────────────────
    async function pushToGoogleContacts(id: string) {
      const c = CONTACTS.find((x:any) => x.id === id); if(!c) return
      try {
        const res = await fetch('/api/google-contacts', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ action: 'push', contact: c }) })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        toast(`${c.name} pushed to Google Contacts ✓`, 'green')
      } catch(e: any) { toast('Sync failed: ' + e.message, 'red') }
    }

    async function pullFromGoogleContacts() {
      try {
        toast('Pulling from Google Contacts...', 'gold')
        const res = await fetch('/api/google-contacts', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ action: 'pull' }) })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        await loadFromSupabase()
        renderAll()
        const parts = []
        if (data.added > 0) parts.push(`${data.added} new contacts added`)
        if (data.enriched > 0) parts.push(`${data.enriched} contacts enriched`)
        if (data.skipped > 0) parts.push(`${data.skipped} already up to date`)
        toast(parts.join(' · ') || 'Sync complete ✓', 'green')
      } catch(e: any) { toast('Pull failed: ' + e.message, 'red') }
    }

    async function manualSync() {
      toast('Syncing with Google Contacts...', 'gold')
      await pullFromGoogleContacts()
      await saveSettingToDB('google_last_sync', new Date().toISOString())
      const label = el('last-sync-label')
      if (label) label.textContent = 'Last sync: ' + new Date().toLocaleString()
      const gcBadge = el('gcontacts-badge')
      if (gcBadge) { gcBadge.textContent = '✓ Auto-syncing'; gcBadge.className = 'ibadge ibadge-ok' }
    }

    async function syncCalendar() {
      const calBadge = el('cal-badge')
      const calLabel = el('cal-sync-label')
      if (calBadge) { calBadge.textContent = 'Syncing...'; calBadge.className = 'ibadge ibadge-idle' }
      toast('Syncing Google Calendar attendees...', 'gold')
      try {
        const res = await fetch('/api/calendar-sync', { method: 'POST' })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Sync failed')
        const now = new Date().toLocaleString()
        if (calBadge) { calBadge.textContent = '✓ Connected'; calBadge.className = 'ibadge ibadge-ok' }
        if (calLabel) calLabel.textContent = 'Last sync: ' + now
        await saveSettingToDB('calendar_last_sync', new Date().toISOString())
        // Reload contacts to show newly added ones
        await loadFromSupabase()
        toast(`Calendar sync done — ${data.added} new contacts added, ${data.updated} updated ✓`, 'green')
      } catch(e: any) {
        if (calBadge) { calBadge.textContent = 'Error'; calBadge.className = 'ibadge ibadge-err' }
        toast('Calendar sync failed: ' + e.message, 'red')
      }
    }

    // ── Email & Scheduling ────────────────────────────────────────────
    let emailState: any = {
      contactId: null, contact: null, slots: [], selectedSlot: null,
      subject: '', body: '', mode: 'followup' // 'followup' | 'schedule'
    }

    async function openSchedule(contactId: string) {
      const c = CONTACTS.find((x:any) => x.id === contactId); if (!c) return
      if (!c.email) { toast('This contact has no email address', 'amber'); return }
      emailState = { ...emailState, contactId, contact: c, mode: 'schedule', slots: [], selectedSlot: null }

      const ov = el('email-overlay'); if (ov) ov.classList.remove('hidden')
      set('email-modal-title', `Schedule meeting with ${c.name}`)
      set('email-to', c.email || '')
      set('email-contact-name', c.name)

      const slotWrap = el('email-slots')
      if (slotWrap) slotWrap.innerHTML = '<div style="font-size:12px;color:var(--text3)">Loading your available slots...</div>'

      const subEl = el('email-subject') as HTMLInputElement
      const bodyEl = el('email-body') as HTMLTextAreaElement
      if (subEl) subEl.value = `Let's find a time — ${c.name.split(' ')[0]}`

      try {
        const res = await fetch('/api/email/availability?slots=3&days=10')
        const data = await res.json()
        emailState.slots = data.slots || []

        if (!emailState.slots.length) {
          if (slotWrap) slotWrap.innerHTML = '<div style="font-size:12px;color:var(--amber)">No free slots found in the next 10 days. Check your Google Calendar.</div>'
          return
        }

        // Render slot picker
        if (slotWrap) {
          slotWrap.innerHTML = `
            <div style="font-size:11px;color:var(--text3);font-weight:600;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px">Pick times to propose:</div>
            ${emailState.slots.map((s:any, i:number) => `
              <label style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1.5px solid var(--border);border-radius:var(--rs);margin-bottom:6px;cursor:pointer;font-size:13px;color:var(--text2)">
                <input type="checkbox" checked style="width:16px;height:16px;accent-color:var(--blue)" id="slot-${i}" data-idx="${i}">
                ${s.display}
              </label>`).join('')}
          `
        }

        // Generate template with slots
        await generateFollowupEmail(contactId, 'schedule', emailState.slots)
      } catch(e: any) {
        toast('Could not load calendar slots: ' + e.message, 'red')
      }
    }

    async function openFollowup(contactId: string) {
      const c = CONTACTS.find((x:any) => x.id === contactId); if (!c) return
      if (!c.email) { toast('This contact has no email address', 'amber'); return }
      emailState = { ...emailState, contactId, contact: c, mode: 'followup', slots: [], selectedSlot: null }

      const ov = el('email-overlay'); if (ov) ov.classList.remove('hidden')
      set('email-modal-title', `Follow-up email to ${c.name}`)
      set('email-to', c.email || '')
      set('email-contact-name', c.name)

      const slotWrap = el('email-slots')
      if (slotWrap) slotWrap.innerHTML = ''

      // Generate template
      await generateFollowupEmail(contactId, 'auto', [])
    }

    async function generateFollowupEmail(contactId: string, templateKey: string, slots: any[]) {
      const subEl = el('email-subject') as HTMLInputElement
      const bodyEl = el('email-body') as HTMLTextAreaElement
      if (subEl) subEl.value = 'Generating...'
      if (bodyEl) bodyEl.value = 'Generating...'

      try {
        const res = await fetch('/api/email/followup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contactId, slots, templateKey: templateKey === 'auto' ? undefined : templateKey })
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        emailState.subject = data.subject
        emailState.body = data.body
        if (subEl) subEl.value = data.subject
        if (bodyEl) bodyEl.value = data.body
      } catch(e: any) {
        if (subEl) subEl.value = 'Follow-up'
        if (bodyEl) bodyEl.value = 'Error generating template. Edit manually.'
        toast('Template error: ' + e.message, 'amber')
      }
    }

    function closeEmailModal() {
      const ov = el('email-overlay'); if (ov) ov.classList.add('hidden')
    }

    async function sendEmail(asDraft: boolean) {
      const subEl = el('email-subject') as HTMLInputElement
      const bodyEl = el('email-body') as HTMLTextAreaElement
      const subject = subEl?.value.trim()
      const body = bodyEl?.value.trim()
      const to = emailState.contact?.email

      if (!to) { toast('No email address for this contact', 'amber'); return }
      if (!subject || !body) { toast('Subject and message are required', 'amber'); return }

      // Get selected slots for scheduling emails
      let selectedSlots: any[] = []
      if (emailState.mode === 'schedule') {
        emailState.slots.forEach((s: any, i: number) => {
          const cb = document.getElementById(`slot-${i}`) as HTMLInputElement
          if (cb?.checked) selectedSlots.push(s)
        })
      }

      const sendBtn = el('email-send-btn') as HTMLButtonElement
      const draftBtn = el('email-draft-btn') as HTMLButtonElement
      if (sendBtn) sendBtn.disabled = true
      if (draftBtn) draftBtn.disabled = true

      try {
        const res = await fetch('/api/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contactId: emailState.contactId,
            to,
            subject,
            emailBody: body,
            asDraft,
            proposedSlots: selectedSlots
          })
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)

        closeEmailModal()
        const msg = asDraft
          ? `Draft saved to Gmail ✓ — review it in Gmail before sending`
          : `Email sent to ${emailState.contact?.name} ✓`
        toast(msg, 'green')

        // Refresh contact scores
        const idx = CONTACTS.findIndex((c:any) => c.id === emailState.contactId)
        if (idx > -1) {
          CONTACTS[idx].lastContactDate = new Date().toISOString().slice(0, 10)
          CONTACTS[idx] = scoreContact(CONTACTS[idx])
          persist(); renderAll()
        }
      } catch(e: any) {
        toast('Send failed: ' + e.message, 'red')
      } finally {
        if (sendBtn) sendBtn.disabled = false
        if (draftBtn) draftBtn.disabled = false
      }
    }

    // ── Weekly Focus List ─────────────────────────────────────────────
    let FOCUS_LIST: any[] = []

    function getMonday(d: Date) {
      const date = new Date(d)
      const day = date.getDay()
      const diff = date.getDate() - day + (day === 0 ? -6 : 1)
      date.setDate(diff)
      return date
    }

    async function loadFocusList() {
      try {
        const res = await fetch('/api/focus-list')
        const data = await res.json()
        FOCUS_LIST = data.focusList || []
        // Auto-suggest if empty: top 10 by engagement score not already pinned
        if (FOCUS_LIST.length < 10 && CONTACTS.length) {
          const pinnedIds = new Set(FOCUS_LIST.map((f:any) => f.contact_id))
          const suggestions = [...CONTACTS]
            .filter((c:any) => !pinnedIds.has(c.id))
            .sort((a:any,b:any) => b.engagementScore - a.engagementScore)
            .slice(0, 10 - FOCUS_LIST.length)
          for (const c of suggestions) {
            try {
              const r = await fetch('/api/focus-list', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contact_id: c.id, pinned_by_user: false }) })
              const d = await r.json()
              if (d.entry) FOCUS_LIST.push(d.entry)
            } catch(e) {}
          }
        }
        renderFocusList()
      } catch(e) { console.error('Focus list load error:', e) }
    }

    function renderFocusList() {
      const wrap = el('focus-list'); if(!wrap) return
      const monday = getMonday(new Date())
      const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6)
      set('focus-week-range', `${monday.toLocaleDateString('en-US',{month:'short',day:'numeric'})} – ${sunday.toLocaleDateString('en-US',{month:'short',day:'numeric'})}`)

      const pending = FOCUS_LIST.filter((f:any) => !f.completed)
      const done = FOCUS_LIST.filter((f:any) => f.completed)
      set('focus-progress', `${done.length}/${FOCUS_LIST.length}`)
      const bar = el('focus-progress-bar'); if (bar) (bar as HTMLElement).style.width = FOCUS_LIST.length ? `${(done.length/FOCUS_LIST.length)*100}%` : '0%'
      updateNavBadges()

      if (!FOCUS_LIST.length) { wrap.innerHTML = '<div class="empty">No focus list yet — add contacts to your weekly list or wait for AI suggestions to load.</div>'; return }

      wrap.innerHTML = `
        ${pending.length ? pending.map((f:any) => {
          const c = f.contacts; if (!c) return ''
          const cScored = CONTACTS.find((x:any) => x.id === c.id) || c
          const initials = (c.name||'?').split(' ').map((w:string)=>w[0]).join('').slice(0,2).toUpperCase()
          return `<div class="ccard decay-good" style="padding:0">
            <div class="cc-row" onclick="window.__phg.openDetail('${c.id}')" style="grid-template-columns:42px 1fr auto">
              <div class="cc-av" style="background:var(--blue-dim2);color:var(--blue)">${initials}</div>
              <div>
                <div class="cc-name">${esc(c.name)} ${!f.pinned_by_user ? '<span style="font-size:9px;padding:2px 7px;border-radius:99px;background:var(--blue-dim);color:var(--blue)">AI suggested</span>' : '<span style="font-size:9px;padding:2px 7px;border-radius:99px;background:var(--gold-dim);color:var(--gold)">Pinned</span>'}</div>
                <div class="cc-meta">${esc(c.title||'')}${c.title&&c.company?' · ':''}${esc(c.company||'')} · Engagement: ${cScored.engagementScore||'–'}</div>
              </div>
              <div style="display:flex;gap:6px" onclick="event.stopPropagation()">
                <button class="btn btn-primary btn-sm" onclick="window.__phg.completeFocusItem('${f.id}')">✓ Done</button>
                <button class="btn btn-ghost btn-sm" onclick="window.__phg.removeFocusItem('${f.id}')">✕</button>
              </div>
            </div>
          </div>`
        }).join('') : '<div class="empty">All done for this week! 🎉</div>'}
        ${done.length ? `<div style="font-size:11px;color:var(--text3);text-transform:uppercase;letter-spacing:0.08em;margin:16px 0 8px;font-weight:600">Completed (${done.length})</div>
        ${done.map((f:any) => { const c = f.contacts; if(!c) return ''; return `
          <div style="padding:10px 14px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px;opacity:0.6">
            <div style="width:18px;height:18px;border-radius:50%;background:var(--green-dim2);display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--green);flex-shrink:0">✓</div>
            <div style="font-size:13px;color:var(--text2);flex:1">${esc(c.name)}</div>
            <button class="btn btn-ghost btn-sm" onclick="window.__phg.removeFocusItem('${f.id}')">✕</button>
          </div>`}).join('')}` : ''}
      `
    }

    async function addToFocusList(contactId: string) {
      try {
        const res = await fetch('/api/focus-list', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contact_id: contactId, pinned_by_user: true }) })
        const data = await res.json()
        if (data.entry) {
          FOCUS_LIST = FOCUS_LIST.filter((f:any) => f.contact_id !== contactId)
          FOCUS_LIST.push(data.entry)
          renderFocusList()
          toast("Added to this week's focus list ✓", 'green')
        }
      } catch(e) { toast('Failed to add to focus list', 'red') }
    }

    async function completeFocusItem(id: string) {
      try {
        await fetch('/api/focus-list', { method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ id, completed: true }) })
        FOCUS_LIST = FOCUS_LIST.map((f:any) => f.id === id ? {...f, completed: true} : f)
        renderFocusList()
        toast('Marked complete ✓', 'green')
      } catch(e) {}
    }

    async function removeFocusItem(id: string) {
      try {
        await fetch('/api/focus-list', { method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ id }) })
        FOCUS_LIST = FOCUS_LIST.filter((f:any) => f.id !== id)
        renderFocusList()
      } catch(e) {}
    }

    // ── Daily 5-a-day Tracker ─────────────────────────────────────────
    async function loadDailyTracker() {
      try {
        const res = await fetch('/api/daily-tracking')
        const data = await res.json()
        renderDailyTracker(data)
      } catch(e) { console.error('Daily tracker load error:', e) }
    }

    function renderDailyTracker(data: any) {
      const wrap = el('daily-tracker'); if (!wrap) return
      const todayAdded = data.today?.contacts_added || 0
      const todayOutreach = data.today?.outreach_actions || 0
      const goalContacts = 5, goalOutreach = 5
      const pctContacts = Math.min(100, (todayAdded/goalContacts)*100)
      const pctOutreach = Math.min(100, (todayOutreach/goalOutreach)*100)

      // Build 7-day streak strip
      const days = data.last7days || []
      const dayMap: Record<string, any> = {}
      days.forEach((d:any) => { dayMap[d.activity_date] = d })
      const streakHtml = Array.from({length:7}).map((_,i) => {
        const d = new Date(); d.setDate(d.getDate() - (6-i))
        const dateStr = d.toISOString().slice(0,10)
        const rec = dayMap[dateStr]
        const hit = rec && (rec.contacts_added >= goalContacts || rec.outreach_actions >= goalOutreach)
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:4px">
          <div style="width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;background:${hit?'var(--green)':'var(--bg3)'};color:${hit?'#fff':'var(--text3)'}">${hit?'✓':d.getDate()}</div>
          <div style="font-size:9px;color:var(--text3)">${d.toLocaleDateString('en-US',{weekday:'short'}).slice(0,1)}</div>
        </div>`
      }).join('')

      wrap.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:16px">
          <div style="background:var(--blue-dim);border:1.5px solid rgba(37,99,235,0.15);border-radius:var(--rs);padding:16px">
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px">
              <span style="font-size:12px;color:var(--text3);font-weight:600;text-transform:uppercase;letter-spacing:0.06em">New contacts today</span>
              <span style="font-size:22px;font-weight:700;color:var(--blue)">${todayAdded}<span style="font-size:13px;color:var(--text3)">/${goalContacts}</span></span>
            </div>
            <div class="bar-thin"><div class="bar-fill" style="width:${pctContacts}%;background:var(--blue)"></div></div>
          </div>
          <div style="background:var(--green-dim2);border:1.5px solid rgba(5,150,105,0.15);border-radius:var(--rs);padding:16px">
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px">
              <span style="font-size:12px;color:var(--text3);font-weight:600;text-transform:uppercase;letter-spacing:0.06em">Outreach actions today</span>
              <span style="font-size:22px;font-weight:700;color:var(--green)">${todayOutreach}<span style="font-size:13px;color:var(--text3)">/${goalOutreach}</span></span>
            </div>
            <div class="bar-thin"><div class="bar-fill" style="width:${pctOutreach}%;background:var(--green)"></div></div>
          </div>
        </div>
        <div style="background:var(--card);border:1.5px solid var(--border);border-radius:var(--rs);padding:14px 16px">
          <div style="font-size:11px;color:var(--text3);font-weight:600;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:10px">Last 7 days</div>
          <div style="display:flex;justify-content:space-between">${streakHtml}</div>
        </div>
      `
    }

    // ── Research ──────────────────────────────────────────────────────
    async function renderResearchBox(contactId: string, wrapId: string) {
      const wrap = el(wrapId); if (!wrap) return
      try {
        const res = await fetch(`/api/research?contact_id=${contactId}`)
        const data = await res.json()
        if (!data.research) {
          wrap.innerHTML = `
            <div style="background:var(--purple-dim);border:1.5px solid rgba(124,58,237,0.15);border-radius:var(--rs);padding:12px 14px">
              <div style="font-size:10px;color:var(--purple);font-weight:600;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:6px">Research</div>
              <div style="font-size:13px;color:var(--text3)">No research yet. Click <strong>🔍 Research</strong> to gather info from Google about this contact.</div>
            </div>`
          return
        }
        const ts = data.timestamp ? new Date(data.timestamp).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : ''
        wrap.innerHTML = `
          <div style="background:var(--purple-dim);border:1.5px solid rgba(124,58,237,0.15);border-radius:var(--rs);padding:12px 14px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
              <div style="font-size:10px;color:var(--purple);font-weight:600;text-transform:uppercase;letter-spacing:0.06em">Research ${ts ? '· ' + ts : ''}</div>
              <button class="btn btn-ghost btn-sm" style="font-size:11px;padding:3px 8px" onclick="window.__phg.runResearch('${contactId}')">↻ Refresh</button>
            </div>
            <div style="font-size:13px;color:var(--text2);line-height:1.7;white-space:pre-wrap">${esc(data.research)}</div>
          </div>`
      } catch(e) { wrap.innerHTML = '' }
    }

    async function runResearch(contactId: string) {
      const wrap = el('detail-research')
      if (wrap) wrap.innerHTML = `
        <div style="background:var(--purple-dim);border:1.5px solid rgba(124,58,237,0.15);border-radius:var(--rs);padding:12px 14px">
          <div style="font-size:10px;color:var(--purple);font-weight:600;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px">Research</div>
          <div style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text3)">
            <div class="ai-dot"></div><div class="ai-dot"></div><div class="ai-dot"></div>
            Searching Google and summarizing...
          </div>
        </div>`
      try {
        const res = await fetch('/api/research', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contactId })
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        // Refresh the research box
        await renderResearchBox(contactId, 'detail-research')
        // Update contact notes in local state
        const idx = CONTACTS.findIndex((c:any) => c.id === contactId)
        if (idx > -1 && data.research) {
          CONTACTS[idx].researchSummary = data.research
          CONTACTS[idx].researchTimestamp = data.timestamp
        }
        toast('Research complete ✓', 'green')
      } catch(e: any) {
        if (wrap) wrap.innerHTML = `<div style="background:var(--red-dim);border:1.5px solid rgba(220,38,38,0.15);border-radius:var(--rs);padding:12px 14px;font-size:13px;color:var(--red)">Research failed: ${e.message}</div>`
        toast('Research failed: ' + e.message, 'red')
      }
    }

    // ── Newsletter invite ─────────────────────────────────────────────
    async function sendNewsletterInvite(contactId: string, email: string, name: string) {
      if (!email) { toast('This contact has no email address', 'amber'); return }
      if (!confirm(`Send newsletter invite to ${name} (${email})?`)) return

      const firstName = name.split(' ')[0] || name
      const subject = `You should be on this list, ${firstName}`

      const htmlBody = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Join Taxes &amp; Exits</title>
<style>
@media screen and (max-width: 600px) {
  .container { width: 100% !important; border-radius: 0 !important; }
  .padding-mobile { padding: 30px 20px !important; }
  .headline { font-size: 24px !important; }
}
</style>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f7f6; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #333333; -webkit-font-smoothing: antialiased;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f4f7f6; padding: 40px 10px;">
<tr><td align="center">
<table class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08);">
<!-- Header -->
<tr>
<td align="center" style="background-color: #0f172a; padding: 45px 20px;">
<h1 style="color: #ffffff; margin: 0; font-size: 32px; font-weight: 700; letter-spacing: -0.5px;">Taxes &amp; Exits</h1>
<p style="color: #ff751f; margin: 10px 0 0 0; font-size: 16px;">Strategic insights for your financial future.</p>
</td>
</tr>
<!-- Body -->
<tr>
<td class="padding-mobile" style="padding: 50px 50px 40px 50px; text-align: left;">
<h2 class="headline" style="margin: 0 0 20px 0; color: #0f172a; font-size: 26px; font-weight: 700;">Master your wealth. Maximize your exit.</h2>
<p style="margin: 0 0 20px 0; font-size: 16px; line-height: 1.6; color: #475569;">Hi ${firstName},</p>
<p style="margin: 0 0 20px 0; font-size: 16px; line-height: 1.6; color: #475569;">I put out a weekly newsletter for business owners focused on tax strategy, alternative investments, and building real wealth — the stuff most advisors don't talk about.</p>
<p style="margin: 0 0 30px 0; font-size: 16px; line-height: 1.6; color: #475569;">Whether you're building a business, planning a lucrative exit, or simply looking to optimize your tax liabilities, we deliver actionable, high-level strategies directly to your inbox.</p>
<!-- CTA Button -->
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 40px 0;">
<tr><td align="center">
<a href="https://taxesandexits.beehiiv.com" target="_blank" style="display: inline-block; padding: 16px 40px; background-color: #ff751f; color: #ffffff; font-size: 18px; font-weight: 600; text-decoration: none; border-radius: 30px; box-shadow: 0 4px 6px rgba(59,130,246,0.25);">Subscribe Now</a>
</td></tr>
</table>
<p style="margin: 0; font-size: 16px; line-height: 1.6; color: #475569;">See you on the inside,<br>
<a href="https://www.linkedin.com/in/investorsguidetojoy/" target="_blank" style="color: #0f172a; text-decoration: none; font-weight: 700;">Paul H. Graham</a></p>
</td>
</tr>
<!-- Footer -->
<tr>
<td style="background-color: #f8fafc; padding: 30px 40px; text-align: center; border-top: 1px solid #e2e8f0;">
<p style="margin: 0 0 10px 0; font-size: 13px; color: #64748b; line-height: 1.5;">You are receiving this email because you requested an invitation or opted in via our website.</p>
<p style="margin: 0; font-size: 13px; color: #94a3b8;">&copy; 2026 Taxes &amp; Exits. All rights reserved.</p>
</td>
</tr>
</table>
</td></tr>
</table>
</body>
</html>`

      try {
        const res = await fetch('/api/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contactId,
            to: email,
            subject,
            emailBody: htmlBody,
            isHtml: true,
            asDraft: true
          })
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        await supabaseUpdateContact(contactId, { newsletter_status: 'asked', newsletter_asked_at: new Date().toISOString() })
        toast(`Newsletter invite saved as Gmail draft for ${name} ✓`, 'green')
      } catch(e: any) { toast('Failed: ' + e.message, 'red') }
    }

    async function supabaseUpdateContact(id: string, fields: any) {
      try {
        await fetch('/api/contacts/' + id, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fields)
        })
      } catch(e) {}
    }

    // ── Dedup scanner ────────────────────────────────────────────────
    async function scanDuplicates() {
      const ov = document.getElementById('dedup-overlay'); if (ov) ov.classList.remove('hidden')
      const body = el('dedup-body'); if (body) body.innerHTML = '<div class="empty">Scanning contacts for duplicates...</div>'

      try {
        const res = await fetch('/api/contacts/dedup')
        const data = await res.json()

        if (!data.duplicates?.length) {
          if (body) body.innerHTML = '<div class="empty" style="color:var(--green)">✓ No duplicates found! Your contacts are clean.</div>'
          return
        }

        if (body) {
          body.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
              <div style="font-size:13px;color:var(--text2)">Found <strong style="color:var(--red)">${data.total}</strong> potential duplicate pairs</div>
              <button class="btn btn-primary btn-sm" onclick="window.__phg.mergeAll()">Merge all automatically</button>
            </div>
            <div style="max-height:480px;overflow-y:auto;display:flex;flex-direction:column;gap:8px">
              ${data.duplicates.map((d: any) => `
                <div style="background:var(--bg2);border:1.5px solid var(--border);border-radius:var(--rs);padding:14px">
                  <div style="font-size:10px;color:var(--amber);font-weight:600;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px">⚠ ${d.matchReason}</div>
                  <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px">
                    <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--rxs);padding:10px">
                      <div style="font-size:10px;color:var(--green);font-weight:600;margin-bottom:4px">KEEP (older)</div>
                      <div style="font-size:13px;font-weight:600;color:var(--text)">${esc(d.contactA.name)}</div>
                      <div style="font-size:11px;color:var(--text3)">${esc(d.contactA.email || '–')}</div>
                    </div>
                    <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--rxs);padding:10px">
                      <div style="font-size:10px;color:var(--red);font-weight:600;margin-bottom:4px">MERGE IN</div>
                      <div style="font-size:13px;font-weight:600;color:var(--text)">${esc(d.contactB.name)}</div>
                      <div style="font-size:11px;color:var(--text3)">${esc(d.contactB.email || '–')}</div>
                    </div>
                  </div>
                  <div style="display:flex;gap:7px">
                    <button class="btn btn-primary btn-sm" onclick="window.__phg.mergePair('${d.suggestedPrimary}','${d.suggestedSecondary}',this)">Merge →</button>
                    <button class="btn btn-ghost btn-sm" onclick="window.__phg.skipPair(this)">Skip</button>
                  </div>
                </div>`).join('')}
            </div>`
        }
      } catch(e: any) {
        if (body) body.innerHTML = `<div class="empty" style="color:var(--red)">Error scanning: ${e.message}</div>`
      }
    }

    async function mergePair(primaryId: string, secondaryId: string, btn: HTMLElement) {
      btn.textContent = 'Merging...'
      try {
        const res = await fetch('/api/contacts/dedup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'merge', primaryId, secondaryId })
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        // Hide the pair card
        btn.closest('div[style*="background:var(--bg2)"]')?.remove()
        toast('Contacts merged ✓', 'green')
        await loadFromSupabase()
      } catch(e: any) { btn.textContent = 'Merge →'; toast('Merge failed: ' + (e as any).message, 'red') }
    }

    function skipPair(btn: HTMLElement) {
      btn.closest('div[style*="background:var(--bg2)"]')?.remove()
    }

    async function mergeAll() {
      const body = el('dedup-body')
      if (body) body.innerHTML = '<div class="empty">Merging all duplicates... this may take a moment.</div>'
      try {
        const res = await fetch('/api/contacts/dedup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'merge_all' })
        })
        const data = await res.json()
        if (body) body.innerHTML = `<div class="empty" style="color:var(--green)">✓ Merged ${data.merged} duplicate pairs successfully.</div>`
        toast(`${data.merged} duplicates merged ✓`, 'green')
        await loadFromSupabase()
      } catch(e: any) {
        if (body) body.innerHTML = `<div class="empty" style="color:var(--red)">Error: ${(e as any).message}</div>`
      }
    }

    // ── Delete all ────────────────────────────────────────────────────
    async function deleteAll() {
      if (!confirm(`Delete ALL ${CONTACTS.length} contacts? This cannot be undone.`)) return
      try {
        await fetch('/api/contacts', { method: 'DELETE', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ deleteAll: true }) })
        CONTACTS = []; persist(); renderAll()
        toast('All contacts deleted','amber')
      } catch(e) { toast('Delete failed','red') }
    }

    // ── Logout ──────────────────────────────────────────────────────
    async function logout() {
      try {
        await fetch('/api/auth/logout', { method: 'POST' })
      } catch(e) {}
      localStorage.clear()
      window.location.replace('/login')
    }

    // ── Settings sync to DB ─────────────────────────────────────────
    async function saveSettingToDB(key: string, value: string) {
      try {
        await fetch('/api/settings', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ key, value }) })
      } catch(e) { console.error('Settings save error:', e) }
    }

    async function loadSettingsFromDB() {
      try {
        const res = await fetch('/api/settings')
        if (!res.ok) return
        const { settings } = await res.json()
        if (!settings) return

        // Anthropic API key
        if (settings.anthropic_key) {
          anthropicKey = settings.anthropic_key
          const cb = el('claude-badge')
          if (cb) { cb.textContent = '✓ Configured'; cb.className = 'ibadge ibadge-ok' }
        }

        // Google Contacts connected + last sync time
        if (settings.gmail_connected === 'true') {
          const gcBadge = el('gcontacts-badge')
          if (gcBadge) { gcBadge.textContent = '✓ Auto-syncing'; gcBadge.className = 'ibadge ibadge-ok' }
          const gmailBadge = el('gmail-badge')
          const calBadge = el('cal-badge')
          if (gmailBadge) { gmailBadge.textContent = '✓ Connected'; gmailBadge.className = 'ibadge ibadge-ok' }
          if (calBadge) { calBadge.textContent = '✓ Connected'; calBadge.className = 'ibadge ibadge-ok' }
        }
        if (settings.google_last_sync) {
          const label = el('last-sync-label')
          if (label) label.textContent = 'Last sync: ' + new Date(settings.google_last_sync).toLocaleString()
        }
        if (settings.calendar_last_sync) {
          const label = el('cal-sync-label')
          if (label) label.textContent = 'Last sync: ' + new Date(settings.calendar_last_sync).toLocaleString()
        }

        // Warmth scores
        if (settings.warmth_scores) {
          try {
            WARMTH = JSON.parse(settings.warmth_scores)
            renderWarmthSliders()
            CONTACTS = CONTACTS.map(scoreContact)
            renderAll()
          } catch(e) {}
        }

      } catch(e) { console.error('Settings load error:', e) }
    }

    // ── User management ─────────────────────────────────────────────
    async function renderUsers() {
      const wrap = el('users-list'); if(!wrap) return
      try {
        const res = await fetch('/api/users')
        if (!res.ok) { wrap.innerHTML = '<div style="font-size:12px;color:var(--text3)">Admin access required to manage users.</div>'; return }
        const { users } = await res.json()
        wrap.innerHTML = users.map((u: any) => `
          <div class="int-row" style="padding:10px 0">
            <div class="cc-av" style="width:32px;height:32px;font-size:11px;background:var(--gold-dim);color:var(--gold);border-radius:50%;display:flex;align-items:center;justify-content:center;flex-shrink:0">${u.name.split(' ').map((w:string)=>w[0]).join('').slice(0,2).toUpperCase()}</div>
            <div class="int-info">
              <div class="int-name">${esc(u.name)}</div>
              <div class="int-desc">${esc(u.email)} · ${u.last_login ? 'Last login: '+new Date(u.last_login).toLocaleDateString() : 'Never logged in'}</div>
            </div>
            <span class="ibadge ${u.role==='admin'?'ibadge-ok':'ibadge-idle'}">${u.role}</span>
            <button class="btn btn-danger btn-sm" onclick="window.__phg.deleteUser('${u.id}','${esc(u.name)}')">Remove</button>
          </div>`).join('')
      } catch(e) { wrap.innerHTML = '<div style="font-size:12px;color:var(--text3)">Could not load users.</div>' }
    }

    function openAddUser() {
      const fields = ['nu-name','nu-email','nu-password']
      fields.forEach(f => { const e = el(f) as HTMLInputElement; if(e) e.value = '' })
      el('adduser-overlay')?.classList.remove('hidden')
    }

    async function saveNewUser() {
      const name = (el('nu-name') as HTMLInputElement)?.value.trim()
      const email = (el('nu-email') as HTMLInputElement)?.value.trim()
      const password = (el('nu-password') as HTMLInputElement)?.value
      const role = (el('nu-role') as HTMLSelectElement)?.value
      if (!name || !email || !password) { toast('All fields required','amber'); return }
      if (password.length < 8) { toast('Password must be at least 8 characters','amber'); return }
      try {
        const res = await fetch('/api/users', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name, email, password, role }) })
        const data = await res.json()
        if (!res.ok) { toast(data.error||'Failed to add user','red'); return }
        el('adduser-overlay')?.classList.add('hidden')
        renderUsers(); toast(`${name} added ✓`,'green')
      } catch(e) { toast('Error adding user','red') }
    }

    async function deleteUser(id: string, name: string) {
      if (!confirm(`Remove ${name}? They will lose access immediately.`)) return
      try {
        const res = await fetch('/api/users', { method:'DELETE', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ id }) })
        const data = await res.json()
        if (!res.ok) { toast(data.error||'Failed','red'); return }
        renderUsers(); toast(`${name} removed`,'amber')
      } catch(e) { toast('Error removing user','red') }
    }

    // ── Real-time polling (sync across devices every 30s) ───────────
    let lastContactCount = 0
    async function pollForUpdates() {
      try {
        const res = await fetch('/api/contacts')
        if (!res.ok) return
        const { contacts: fresh } = await res.json()
        if (fresh?.length !== lastContactCount) {
          lastContactCount = fresh.length
          const mapped = fresh.map((c: any) => ({
            id: c.id, name: c.name, company: c.company, title: c.title,
            email: c.email, phone: c.phone, linkedin: c.linkedin,
            sourceFolder: c.source_folder, lastContactDate: c.last_contact,
            lastNoteText: c.notes, estimatedNetWorth: c.estimated_net_worth,
            businessOwner: c.business_owner === 'true' ? true : c.business_owner === 'false' ? false : undefined,
            investorStatus: c.investor_status, taxComplexity: c.tax_complexity,
            industry: c.industry, location: c.location,
            topicRelevanceScore: undefined, linkedinActivityScore: 35,
            responseRate: 0.5, interactionCount: 0, meetingCount: 0,
          }))
          CONTACTS = mapped.map(scoreContact)
          persist(); renderAll()
        }
      } catch(e) {}
    }

    function toggleSidebar() {
      const sb = document.querySelector('.sidebar')
      const ov = document.querySelector('.sidebar-overlay')
      sb?.classList.toggle('open')
      ov?.classList.toggle('open')
    }
    function closeSidebar() {
      document.querySelector('.sidebar')?.classList.remove('open')
      document.querySelector('.sidebar-overlay')?.classList.remove('open')
    }
    ;(window as any).__phg = {
      nav: (n: string) => { nav(n); closeSidebar() }, openDetail, closeDetail, openAddContact, openEdit, closeAdd, saveContact,
      deleteContact, markContacted, openDraft, closeDraft, generateDraft, copyDraft,
      clearDraft, openApiKey, saveApiKey, setWarmth, setFolder, sortBy,
      handleCsv, dzOver, dzLeave, dzDrop, downloadTemplate, loadDemo,
      exportCsv, exportJson, importJson, rescore, toggleExpand, comingSoon, toast,
      toggleSidebar, closeSidebar, deleteAll, logout, openAddUser, saveNewUser, deleteUser,
      addTag, removeTag, addTask, completeTask, deleteTask, logInteraction,
      pushToGoogleContacts, pullFromGoogleContacts, manualSync,
      addToFocusList, completeFocusItem, removeFocusItem, syncCalendar,
      openSchedule, openFollowup, closeEmailModal, sendEmail,
      scanDuplicates, mergePair, skipPair, mergeAll,
      runResearch, sendNewsletterInvite,
    }
    function toggleExpand(id: string) { el('exp-'+id)?.classList.toggle('open') }

    // ── Integration status ──────────────────────────────────────────
    function updateIntegrationBadges() {
      // Badges are now set by loadSettingsFromDB — this is a no-op kept for compatibility
    }

    // Check if we just came back from an OAuth redirect
    const urlParams = new URLSearchParams(window.location.search)
    const integration = urlParams.get('integration')
    const status = urlParams.get('status')
    if (integration && status === 'connected') {
      if (integration === 'gmail') {
        saveSettingToDB('gmail_connected', 'true')
        toast('Gmail & Google Calendar connected ✓ — synced to all devices', 'green')
      }
      if (integration === 'onenote') {
        saveSettingToDB('microsoft_connected', 'true')
        toast('Microsoft connected ✓ — synced to all devices', 'green')
      }
      window.history.replaceState({}, '', '/')
    }
    const saved=localStorage.getItem('phg_contacts')
    if(saved) { try { CONTACTS=JSON.parse(saved).map(scoreContact) } catch(e){} }
    if(anthropicKey){const cb=el('claude-badge');if(cb){cb.textContent='✓ Configured';cb.className='ibadge ibadge-ok'}}
    renderAll(); updateTime(); updateIntegrationBadges(); setInterval(updateTime,30000)
    // Load fresh from Supabase — overrides localStorage with latest server data
    loadFromSupabase()
    loadSettingsFromDB()
    loadTags()
    loadAllTasks()
    setTimeout(() => { loadFocusList(); loadDailyTracker() }, 800) // wait for contacts to load first
    // Poll every 30s to sync changes from other devices
    setInterval(pollForUpdates, 30000)
    setInterval(loadSettingsFromDB, 60000)
    setInterval(loadDailyTracker, 60000)

  }, [])

  return (
    <div className="app">
      {/* Mobile sidebar overlay */}
      <div className="sidebar-overlay" onClick={()=>(window as any).__phg?.closeSidebar()} />

      {/* Mobile header */}
      <div className="mobile-header">
        <button className="hamburger" onClick={()=>(window as any).__phg?.toggleSidebar()}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><line x1="2" y1="5" x2="18" y2="5"/><line x1="2" y1="10" x2="18" y2="10"/><line x1="2" y1="15" x2="18" y2="15"/></svg>
        </button>
        <div className="mobile-wordmark">PHG · RelIntel</div>
        <button className="btn btn-sm" style={{background:'var(--gold-dim)',borderColor:'rgba(201,168,76,0.3)',color:'var(--gold)',padding:'4px 10px',fontSize:11}} onClick={()=>(window as any).__phg?.openAddContact()}>+ Add</button>
      </div>
      {/* ═══ SIDEBAR ═══════════════════════════════════════════ */}
      <aside className="sidebar">
        <div className="sb-logo">
          <div className="sb-wordmark">PHG · RelIntel</div>
          <div className="sb-sub">Relationship Intelligence</div>
          <div className="sb-health">
            <div className="sb-health-label"><span>Portfolio health</span><span className="sb-health-val" id="sb-avg">–</span></div>
            <div className="sb-health-bar"><div className="sb-health-fill" id="sb-avg-bar" style={{width:'0%'}}></div></div>
          </div>
        </div>
        <nav className="sb-nav">
          <div className="sb-sec">Intelligence</div>
          <button className="nav-item active" onClick={()=>(window as any).__phg?.nav('focus')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><polygon points="8,1.5 9.8,5.6 14.2,6 10.9,8.9 11.9,13.3 8,11 4.1,13.3 5.1,8.9 1.8,6 6.2,5.6"/></svg>
            Weekly Focus <span className="nav-badge gold" id="nb-focus">0</span>
          </button>
          <button className="nav-item" onClick={()=>(window as any).__phg?.nav('queue')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8" cy="8" r="6"/><polyline points="8,4 8,8 10.5,9.5"/></svg>
            Priority Queue <span className="nav-badge gold" id="nb-queue">0</span>
          </button>
          <button className="nav-item" onClick={()=>(window as any).__phg?.nav('contacts')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8" cy="5.5" r="3"/><path d="M1.5 14.5c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6"/></svg>
            All Contacts <span className="nav-badge gold" id="nb-all">0</span>
          </button>
          <button className="nav-item" onClick={()=>(window as any).__phg?.nav('decay')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M8 2L8 8M8 11v1"/><circle cx="8" cy="8" r="6"/></svg>
            Decay Alerts <span className="nav-badge" id="nb-decay">0</span>
          </button>
          <button className="nav-item" onClick={()=>(window as any).__phg?.nav('analytics')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><polyline points="1,12 5,7 8,10 11,4 15,7"/></svg>
            Analytics
          </button>
          <div className="sb-sec">Outreach</div>
          <button className="nav-item" onClick={()=>(window as any).__phg?.nav('drafts')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="2" width="12" height="12" rx="2"/><line x1="5" y1="6" x2="11" y2="6"/><line x1="5" y1="9" x2="8.5" y2="9"/></svg>
            AI Drafts <span className="nav-badge gold" id="nb-drafts">0</span>
          </button>
          <button className="nav-item" onClick={()=>(window as any).__phg?.nav('tasks')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="2" width="12" height="12" rx="2"/><polyline points="5,8 7,10 11,6"/></svg>
            Follow-up Tasks <span className="nav-badge gold" id="nb-tasks">0</span>
          </button>
          <button className="nav-item" onClick={()=>(window as any).__phg?.openAddContact()}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="7" cy="5.5" r="3"/><path d="M1 14c0-3.3 2.7-6 6-6"/><line x1="12" y1="9" x2="12" y2="15"/><line x1="9" y1="12" x2="15" y2="12"/></svg>
            Add Contact
          </button>
          <div className="sb-sec">Data</div>
          <button className="nav-item" onClick={()=>(window as any).__phg?.nav('import')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M8 11V2M5 8l3 3 3-3"/><path d="M2 13h12"/></svg>
            Import CSV
          </button>
          <button className="nav-item" onClick={()=>(window as any).__phg?.nav('settings')}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8" cy="8" r="2.5"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.41 1.41M11.54 11.54l1.41 1.41M3.05 12.95l1.41-1.41M11.54 4.46l1.41-1.41"/></svg>
            Settings
          </button>
        </nav>
        <div className="sb-footer">
          <div className="sb-sync"><span className="live-dot"></span><span id="sb-time">–</span></div>
          <button className="btn btn-sm" style={{width:'100%',marginTop:10,justifyContent:'center',background:'var(--gold-dim)',borderColor:'rgba(201,168,76,0.3)',color:'var(--gold)'}} onClick={()=>(window as any).__phg?.rescore()}>↻ Re-score all</button>
        </div>
      </aside>

      {/* ═══ MAIN ════════════════════════════════════════════════ */}
      <main className="main">

        {/* Weekly Focus List */}
        <div id="view-focus" className="view active">
          <div className="ph">
            <div className="ph-left"><h1>Weekly Focus</h1><div className="ph-sub" id="focus-week-range">This week</div></div>
            <div className="ph-actions">
              <span style={{fontSize:13,color:'var(--text3)',fontWeight:600}} id="focus-progress">0/0</span>
            </div>
          </div>
          <div style={{marginBottom:20}}>
            <div className="bar-thin" style={{height:6}}><div className="bar-fill" id="focus-progress-bar" style={{width:'0%',background:'var(--blue)'}}></div></div>
          </div>
          <div className="settings-block">
            <div className="settings-title">5-a-day tracker</div>
            <div className="settings-desc">Add 5 new contacts and log 5 outreach actions every day to keep your pipeline growing.</div>
            <div id="daily-tracker"></div>
          </div>
          <div style={{fontSize:13,fontWeight:700,color:'var(--text2)',textTransform:'uppercase',letterSpacing:'0.06em',margin:'20px 0 12px'}}>This week's focus contacts</div>
          <div className="contact-list" id="focus-list"><div className="empty">Loading your weekly focus list...</div></div>
        </div>

        {/* Priority Queue */}
        <div id="view-queue" className="view">
          <div className="ph">
            <div className="ph-left"><h1>Priority Queue</h1><div className="ph-sub" id="queue-date">Your intelligence brief for today</div></div>
            <div className="ph-actions">
              <button className="btn" onClick={()=>(window as any).__phg?.exportCsv()}>↓ Export</button>
              <button className="btn btn-primary" onClick={()=>(window as any).__phg?.nav('drafts')}>✦ Draft top 5</button>
            </div>
          </div>
          <div className="strip">
            <div className="scard" style={{'--c':'var(--red)'} as any}><div className="scard-label">Decay risk (90d+)</div><div className="scard-val" id="st-decay">0</div><div className="scard-sub">need re-engagement</div></div>
            <div className="scard" style={{'--c':'var(--gold)'} as any}><div className="scard-label">Reach today</div><div className="scard-val" id="st-reach">0</div><div className="scard-sub">top engagement score</div></div>
            <div className="scard" style={{'--c':'var(--green)'} as any}><div className="scard-label">Warm (≤30d)</div><div className="scard-val" id="st-warm">0</div><div className="scard-sub">active relationships</div></div>
            <div className="scard" style={{'--c':'var(--blue)'} as any}><div className="scard-label">Total contacts</div><div className="scard-val" id="st-total">0</div><div className="scard-sub">in database</div></div>
          </div>
          <div className="contact-list" id="queue-list"><div className="empty">No contacts yet — import a CSV or add contacts manually to get started.</div></div>
        </div>

        {/* All Contacts */}
        <div id="view-contacts" className="view">
          <div className="ph">
            <div className="ph-left"><h1>All Contacts</h1><div className="ph-sub">Full relationship database</div></div>
            <div className="ph-actions">
              <button className="btn" onClick={()=>(window as any).__phg?.nav('import')}>↑ Import CSV</button>
              <button className="btn" onClick={()=>(window as any).__phg?.exportCsv()}>↓ Export</button>
              <button className="btn btn-danger" onClick={()=>(window as any).__phg?.deleteAll()}>✕ Delete all</button>
              <button className="btn btn-primary" onClick={()=>(window as any).__phg?.openAddContact()}>+ Add contact</button>
            </div>
          </div>
          <div className="search-wrap">
            <svg className="search-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="7" cy="7" r="4.5"/><line x1="10.5" y1="10.5" x2="14" y2="14"/></svg>
            <input type="text" placeholder="Search name, company, folder, notes…" id="ct-search" onInput={()=>(window as any).__phg?.renderTable?.() || (window as any).__phg?.sortBy?.('engagementScore')} onChange={()=>{}} />
          </div>
          <div className="filter-row" id="folder-chips"></div>
          <div className="panel">
            <table className="ct">
              <thead><tr>
                <th onClick={()=>(window as any).__phg?.sortBy('name')}>Name ↕</th>
                <th onClick={()=>(window as any).__phg?.sortBy('engagementScore')}>Engage</th>
                <th onClick={()=>(window as any).__phg?.sortBy('clientPotentialScore')}>Client</th>
                <th onClick={()=>(window as any).__phg?.sortBy('referralScore')}>Referral</th>
                <th onClick={()=>(window as any).__phg?.sortBy('sourceFolder')}>Folder</th>
                <th onClick={()=>(window as any).__phg?.sortBy('daysSince')}>Last Contact</th>
                <th>Channel</th>
                <th>Status</th>
                <th></th>
              </tr></thead>
              <tbody id="ct-body"></tbody>
            </table>
          </div>
        </div>

        {/* Decay Alerts */}
        <div id="view-decay" className="view">
          <div className="ph">
            <div className="ph-left"><h1>Decay Alerts</h1><div className="ph-sub">Contacts going cold — sorted by urgency</div></div>
            <div className="ph-actions"><button className="btn btn-primary" onClick={()=>(window as any).__phg?.nav('drafts')}>✦ Draft re-engagement</button></div>
          </div>
          <div className="contact-list" id="decay-list"></div>
        </div>

        {/* Analytics */}
        <div id="view-analytics" className="view">
          <div className="ph"><div className="ph-left"><h1>Analytics</h1><div className="ph-sub">Relationship portfolio performance</div></div></div>
          <div className="strip">
            <div className="scard" style={{'--c':'var(--gold)'} as any}><div className="scard-label">Avg engagement</div><div className="scard-val" id="an-avg-eng">–</div></div>
            <div className="scard" style={{'--c':'var(--green)'} as any}><div className="scard-label">Avg client potential</div><div className="scard-val" id="an-avg-client">–</div></div>
            <div className="scard" style={{'--c':'var(--purple)'} as any}><div className="scard-label">Avg referral</div><div className="scard-val" id="an-avg-ref">–</div></div>
            <div className="scard" style={{'--c':'var(--blue)'} as any}><div className="scard-label">Avg relationship</div><div className="scard-val" id="an-avg-rel">–</div></div>
          </div>
          <div className="analytics-grid">
            <div className="analytics-card"><div className="analytics-title">Folder performance</div><div id="an-folder-perf"></div></div>
            <div className="analytics-card"><div className="analytics-title">Recommended channels</div><div className="channel-dist" id="an-channels"></div></div>
            <div className="analytics-card"><div className="analytics-title">Decay distribution</div><div className="decay-dist" id="an-decay-dist"></div></div>
            <div className="analytics-card"><div className="analytics-title">Top client potential</div><div id="an-top-clients"></div></div>
          </div>
          <div className="analytics-card" style={{marginTop:0}}>
            <div className="analytics-title">Decay thresholds</div>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10}}>
              {[['30d','Amber flag','var(--gold)'],['60d','Alert','var(--amber)'],['90d','Re-engage now','var(--red)'],['150d','Move to cold','var(--red)']].map(([d,l,c])=>(
                <div key={d} style={{background:'var(--bg2)',border:'1.5px solid var(--border)',borderRadius:'var(--rs)',padding:'14px 12px',textAlign:'center'}}>
                  <div style={{fontSize:22,fontWeight:700,color:c as string}}>{d}</div>
                  <div style={{fontSize:12,color:'var(--text3)',marginTop:4,fontWeight:500}}>{l}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* AI Drafts */}
        <div id="view-drafts" className="view">
          <div className="ph"><div className="ph-left"><h1>AI Drafts</h1><div className="ph-sub">Generated messages — always review before sending</div></div></div>
          <div className="contact-list" id="drafts-list"></div>
        </div>

        {/* Follow-up Tasks */}
        <div id="view-tasks" className="view">
          <div className="ph">
            <div className="ph-left"><h1>Follow-up Tasks</h1><div className="ph-sub">Attached to contacts — never miss a follow-up</div></div>
          </div>
          <div id="tasks-list"><div className="empty">No tasks yet. Open any contact and add a follow-up task.</div></div>
        </div>

        {/* Import */}
        <div id="view-import" className="view">
          <div className="ph"><div className="ph-left"><h1>Import Contacts</h1><div className="ph-sub">Upload CSV from Clay, OneNote, LinkedIn, or any source</div></div></div>
          <div className="settings-block">
            <div className="settings-title">CSV Upload</div>
            <div className="settings-desc">Download the template, fill it in, and upload. All columns except <strong style={{color:'var(--text)'}}>name</strong> are optional.</div>
            <div className="drop-zone" id="main-drop"
              onClick={()=>(document.getElementById('csv-input') as HTMLInputElement)?.click()}
              onDragOver={(e)=>(window as any).__phg?.dzOver(e,'main-drop')}
              onDragLeave={()=>(window as any).__phg?.dzLeave('main-drop')}
              onDrop={(e)=>(window as any).__phg?.dzDrop(e,'main-drop')}>
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="var(--text3)" strokeWidth="1.5"><path d="M14 4v16M9 9l5-5 5 5"/><path d="M5 22v1a1 1 0 001 1h16a1 1 0 001-1v-1"/></svg>
              <div className="drop-title">Click to upload or drag & drop your CSV</div>
              <div className="drop-sub">Supports Clay exports, OneNote tables, LinkedIn CSV</div>
              <input type="file" id="csv-input" accept=".csv" style={{display:'none'}} onChange={(e)=>(window as any).__phg?.handleCsv(e)} />
            </div>
            <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
              <button className="btn btn-primary" onClick={()=>(window as any).__phg?.downloadTemplate()}>↓ Download template</button>
              <button className="btn" onClick={()=>(window as any).__phg?.loadDemo()}>Load demo contacts</button>
              <button className="btn" onClick={()=>(window as any).__phg?.pullFromGoogleContacts()}>↓ Import from Google Contacts</button>
            </div>
          </div>
          <div className="settings-block">
            <div className="settings-title">Supported column names</div>
            <div className="col-guide">
              <span><strong style={{color:'var(--text)'}}>name</strong> / full_name</span>
              <span><strong style={{color:'var(--text)'}}>company</strong> / organization</span>
              <span><strong style={{color:'var(--text)'}}>title</strong> / role / job_title</span>
              <span><strong style={{color:'var(--text)'}}>email</strong></span>
              <span><strong style={{color:'var(--text)'}}>phone</strong> / mobile</span>
              <span><strong style={{color:'var(--text)'}}>linkedin</strong> / linkedin_url</span>
              <span><strong style={{color:'var(--text)'}}>source_folder</strong> / source</span>
              <span><strong style={{color:'var(--text)'}}>last_contact</strong> / last_contacted</span>
              <span><strong style={{color:'var(--text)'}}>notes</strong> / context / onenote</span>
              <span><strong style={{color:'var(--text)'}}>net_worth</strong> / estimated_net_worth</span>
              <span><strong style={{color:'var(--text)'}}>business_owner</strong> (yes/no)</span>
              <span><strong style={{color:'var(--text)'}}>investor_status</strong></span>
              <span><strong style={{color:'var(--text)'}}>tax_complexity</strong></span>
              <span><strong style={{color:'var(--text)'}}>industry</strong></span>
              <span><strong style={{color:'var(--text)'}}>location</strong></span>
            </div>
          </div>
        </div>

        {/* Settings */}
        <div id="view-settings" className="view">
          <div className="ph"><div className="ph-left"><h1>Settings</h1><div className="ph-sub">Scoring configuration, integrations, API keys</div></div></div>
          <div className="settings-block">
            <div className="settings-title">Source folder warmth scores</div>
            <div className="settings-desc">Higher warmth = lower outreach friction. Drives engagement score, channel selection, and message tone.</div>
            <div id="warmth-sliders"></div>
          </div>
          <div className="settings-block">
            <div className="settings-title">Integrations</div>
            <div className="settings-desc">Connect data sources to auto-sync contacts and interaction history.</div>
            <div className="int-row"><div className="int-icon" style={{background:'#EA4335',color:'#fff'}}>G</div><div className="int-info"><div className="int-name">Gmail</div><div className="int-desc">Pull last email date, response rate, direction</div></div><span className="ibadge ibadge-idle" id="gmail-badge">Not connected</span><a href="/api/auth/gmail" className="btn btn-sm">Connect</a></div>
            <div className="int-row"><div className="int-icon" style={{background:'#1a73e8',color:'#fff'}}>C</div><div className="int-info"><div className="int-name">Google Contacts</div><div className="int-desc">Auto-sync every hour · new contacts added automatically · push CRM contacts back</div><div style={{fontSize:10,color:'var(--text3)',marginTop:2}} id="last-sync-label">Last sync: checking...</div></div><span className="ibadge ibadge-idle" id="gcontacts-badge">Not connected</span><button className="btn btn-sm" onClick={()=>(window as any).__phg?.manualSync()}>Sync now</button></div>
            <div className="int-row"><div className="int-icon" style={{background:'#1a73e8',color:'#fff'}}>C</div><div className="int-info"><div className="int-name">Google Calendar</div><div className="int-desc">Auto-adds meeting attendees as contacts · cleans notes · runs daily</div><div style={{fontSize:10,color:'var(--text3)',marginTop:2}} id="cal-sync-label">Last sync: checking...</div></div><span className="ibadge ibadge-idle" id="cal-badge">Not connected</span><button className="btn btn-sm" onClick={()=>(window as any).__phg?.syncCalendar()}>Sync now</button></div>
            <div className="int-row"><div className="int-icon" style={{background:'var(--bg3)',color:'var(--gold)',border:'1px solid var(--gold-dim2)'}}>AI</div><div className="int-info"><div className="int-name">Anthropic Claude</div><div className="int-desc">AI message drafting — claude-sonnet-4-20250514</div></div><span className="ibadge" id="claude-badge">Not configured</span><button className="btn btn-sm" onClick={()=>(window as any).__phg?.openApiKey()}>Set key</button></div>
          </div>
          <div className="settings-block">
            <div className="settings-title">User Management</div>
            <div className="settings-desc">Add or remove users who can access this CRM. Admins can manage users.</div>
            <div id="users-list" style={{marginBottom:14}}></div>
            <div style={{display:'flex',gap:10}}>
              <button className="btn btn-primary btn-sm" onClick={()=>(window as any).__phg?.openAddUser()}>+ Add user</button>
            </div>
          </div>
          <div className="settings-block">
            <div className="settings-title">Data management</div>
            <div className="settings-desc">All data is saved in Supabase and synced across all devices. Export a JSON backup to keep a local copy.</div>
            <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
              <button className="btn" onClick={()=>(window as any).__phg?.exportJson()}>↓ Export JSON backup</button>
              <button className="btn" onClick={()=>(document.getElementById('json-import') as HTMLInputElement)?.click()}>↑ Import JSON backup</button>
              <input type="file" id="json-import" accept=".json" style={{display:'none'}} onChange={(e)=>(window as any).__phg?.importJson(e)} />
            </div>
          </div>
          <div className="settings-block">
            <div className="settings-title">Claude MCP Integration</div>
            <div className="settings-desc">Connect Claude directly to this CRM. Claude can read contacts, log interactions, add tasks, and more — right from any Claude conversation.</div>
            <div style={{background:'var(--bg2)',border:'1.5px solid var(--border)',borderRadius:'var(--rs)',padding:'14px 16px',marginBottom:14}}>
              <div style={{fontSize:11,color:'var(--text3)',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.06em',marginBottom:8}}>MCP Server URL</div>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                <code style={{fontSize:13,color:'var(--blue)',flex:1,background:'var(--blue-dim)',padding:'6px 10px',borderRadius:'var(--rxs)'}}>https://phgcrmv.vercel.app/api/mcp</code>
                <button className="btn btn-sm" onClick={()=>{navigator.clipboard.writeText('https://phgcrmv.vercel.app/api/mcp');(window as any).__phg?.toast('URL copied ✓','green')}}>Copy</button>
              </div>
            </div>
            <div style={{background:'var(--bg2)',border:'1.5px solid var(--border)',borderRadius:'var(--rs)',padding:'14px 16px',marginBottom:14}}>
              <div style={{fontSize:11,color:'var(--text3)',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.06em',marginBottom:8}}>Auth type</div>
              <div style={{fontSize:13,color:'var(--text2)'}}>Bearer token — use your <code style={{background:'var(--bg3)',padding:'2px 6px',borderRadius:4}}>MCP_SECRET</code> value from Vercel env vars</div>
            </div>
            <div style={{fontSize:12,color:'var(--text3)',lineHeight:1.6}}>
              <strong style={{color:'var(--text2)'}}>To connect in Claude.ai:</strong><br/>
              Settings → Integrations → Add MCP Server → paste the URL above → add your MCP_SECRET as the Bearer token.
            </div>
          </div>
          <div className="settings-block">
            <div className="settings-title">Duplicate contacts</div>
            <div className="settings-desc">Scan your contacts for duplicates and merge them. Keeps the oldest record and fills in any missing fields from the duplicate.</div>
            <button className="btn btn-primary" onClick={()=>(window as any).__phg?.scanDuplicates()}>🔍 Scan for duplicates</button>
          </div>
          <div className="settings-block" style={{borderColor:'var(--red-dim)'}}>
            <div className="settings-title" style={{color:'var(--red)'}}>Danger zone</div>
            <div className="settings-desc">These actions are irreversible.</div>
            <div style={{display:'flex',gap:10}}>
              <button className="btn btn-danger" onClick={()=>(window as any).__phg?.deleteAll()}>✕ Delete all contacts</button>
              <button className="btn btn-ghost" onClick={()=>(window as any).__phg?.logout()}>Sign out</button>
            </div>
          </div>
        </div>

      </main>

      {/* Detail Modal */}
      <div className="overlay hidden" id="detail-overlay" onClick={(e)=>{if(e.target===e.currentTarget)(window as any).__phg?.closeDetail()}}>
        <div className="modal" style={{maxWidth:680}}><div id="detail-body"></div></div>
      </div>

      {/* Draft Modal */}
      <div className="overlay hidden" id="draft-overlay" onClick={(e)=>{if(e.target===e.currentTarget)(window as any).__phg?.closeDraft()}}>
        <div className="modal" style={{maxWidth:520}}>
          <div className="modal-title" id="dm-title">AI Draft</div>
          <div className="modal-sub" id="dm-sub">Review before sending</div>
          <div className="field"><label>Channel</label>
            <select id="dm-channel">
              <option value="email">Email</option>
              <option value="text">Text message</option>
              <option value="linkedin">LinkedIn DM</option>
              <option value="call">Call script opener</option>
            </select>
          </div>
          <div className="ai-loading" id="dm-loading" style={{display:'none'}}><div className="ai-dot"></div><div className="ai-dot"></div><div className="ai-dot"></div><span>Claude is drafting…</span></div>
          <div className="draft-box" id="dm-box">
            <div className="draft-text" id="dm-text" contentEditable suppressContentEditableWarning>Select a channel and click Generate.</div>
          </div>
          <div className="review-flag" id="dm-flag" style={{display:'none'}}>⚠ REVIEW NEEDED — context older than 60 days. Verify before sending.</div>
          <div className="modal-row">
            <button className="btn btn-ghost btn-sm" onClick={()=>(window as any).__phg?.closeDraft()}>Close</button>
            <button className="btn btn-sm" onClick={()=>(window as any).__phg?.generateDraft()}>↻ Re-generate</button>
            <button className="btn btn-primary btn-sm" onClick={()=>(window as any).__phg?.copyDraft()}>Copy draft</button>
          </div>
        </div>
      </div>

      {/* Add Contact Modal */}
      <div className="overlay hidden" id="add-overlay" onClick={(e)=>{if(e.target===e.currentTarget)(window as any).__phg?.closeAdd()}}>
        <div className="modal" style={{maxWidth:580}}>
          <div className="modal-title" id="add-modal-title">Add contact</div>
          <div className="modal-sub">All fields except Name are optional. Scores calculate automatically.</div>
          <input type="hidden" id="add-id" />
          <div className="fields-2">
            <div className="field"><label>Full name *</label><input type="text" id="a-name" placeholder="e.g. Sarah Mitchell" /></div>
            <div className="field"><label>Company</label><input type="text" id="a-company" placeholder="e.g. Mitchell Capital" /></div>
            <div className="field"><label>Title / Role</label><input type="text" id="a-title" placeholder="e.g. Managing Partner" /></div>
            <div className="field"><label>Email</label><input type="email" id="a-email" placeholder="sarah@..." /></div>
            <div className="field"><label>Phone</label><input type="tel" id="a-phone" placeholder="+1 555..." /></div>
            <div className="field"><label>LinkedIn URL</label><input type="url" id="a-linkedin" placeholder="https://linkedin.com/in/..." /></div>
            <div className="field"><label>Facebook URL</label><input type="url" id="a-facebook" placeholder="https://facebook.com/..." /></div>
          </div>
          <div className="divider"></div>
          <div className="fields-2">
            <div className="field"><label>Source folder</label><select id="a-folder"><option value="">Select folder...</option><option>GoBundance</option><option>Referral</option><option>Existing Client</option><option>Mastermind</option><option>Podcast Guest</option><option>Gentle Networking</option><option>APEX Event</option><option>Real Estate Community</option><option>Investor Event</option><option>Conference</option><option>LinkedIn Cold</option><option>Twitter/X</option></select></div>
            <div className="field"><label>Last contact date</label><input type="date" id="a-lastcontact" /></div>
            <div className="field"><label>Estimated net worth</label><select id="a-networth"><option value="">Unknown</option><option value="<500k">Under $500k</option><option value="500k-1m">$500k–$1M</option><option value="1m-5m">$1M–$5M</option><option value="5m+">$5M+</option><option value="10m+">$10M+</option></select></div>
            <div className="field"><label>Tax complexity</label><select id="a-tax"><option value="">Unknown</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></div>
            <div className="field"><label>Investor status</label><select id="a-investor"><option value="">Unknown</option><option value="active">Active investor</option><option value="passive">Passive</option><option value="none">Non-investor</option></select></div>
            <div className="field"><label>Business owner</label><select id="a-bizowner"><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select></div>
            <div className="field"><label>Business size</label><select id="a-bizsize"><option value="">Unknown</option><option value="solopreneur">Solopreneur</option><option value="1-10">1–10 employees</option><option value="11-50">11–50 employees</option><option value="51-200">51–200 employees</option><option value="201-500">201–500 employees</option><option value="500+">500+ employees</option></select></div>
            <div className="field"><label>Accreditation status</label><select id="a-accreditation"><option value="">Unknown</option><option value="accredited">Accredited investor</option><option value="qualified">Qualified purchaser</option><option value="not-accredited">Not accredited</option><option value="pending">Pending verification</option></select></div>
            <div className="field"><label>Lead type</label><select id="a-leadtype"><option value="">Not set</option><option value="investor">Investor</option><option value="buyer">Buyer</option><option value="seller">Seller</option><option value="referral_partner">Referral Partner</option><option value="client">Client</option><option value="coi">COI</option></select></div>
            <div className="field"><label>Lead stage</label><select id="a-leadstage"><option value="">Not set</option><optgroup label="Investor"><option value="new_lead">New Lead</option><option value="contacted">Contacted</option><option value="qualified">Qualified</option><option value="meeting_set">Meeting Set</option><option value="proposal_sent">Proposal Sent</option><option value="active_client">Active Client</option><option value="closed_lost">Closed Lost</option></optgroup><optgroup label="Buyer"><option value="buyer_new">New Buyer</option><option value="buyer_contacted">Contacted</option><option value="buyer_qualified">Qualified</option><option value="buyer_pre_approved">Pre-Approved</option><option value="buyer_showing">Showing</option><option value="buyer_offer">Offer Made</option><option value="buyer_contract">Under Contract</option><option value="buyer_closed">Closed</option></optgroup><optgroup label="Seller"><option value="seller_new">New Seller</option><option value="seller_contacted">Contacted</option><option value="seller_qualified">Qualified</option><option value="seller_appt">Appointment Set</option><option value="seller_listed">Listed</option><option value="seller_contract">Under Contract</option><option value="seller_closed">Closed</option></optgroup></select></div>
            <div className="field"><label>Industry</label><input type="text" id="a-industry" placeholder="e.g. Real Estate" /></div>
            <div className="field"><label>Location</label><input type="text" id="a-location" placeholder="e.g. Austin TX" /></div>
          </div>
          <div className="field"><label>Notes / OneNote context</label><textarea id="a-notes" placeholder="Key context, last conversation topics, personal details…" rows={3}></textarea></div>
          <div className="modal-row">
            <button className="btn btn-ghost btn-sm" onClick={()=>(window as any).__phg?.closeAdd()}>Cancel</button>
            <button className="btn btn-primary btn-sm" onClick={()=>(window as any).__phg?.saveContact()}>Save contact</button>
          </div>
        </div>
      </div>

      {/* API Key Modal */}
      <div className="overlay hidden" id="apikey-overlay" onClick={(e)=>{if(e.target===e.currentTarget)document.getElementById('apikey-overlay')?.classList.add('hidden')}}>
        <div className="modal" style={{maxWidth:420}}>
          <div className="modal-title">Anthropic API Key</div>
          <div className="modal-sub">Used for AI draft generation. Stored in your browser only — never sent to any server.</div>
          <div className="field"><label>API Key</label><input type="password" id="api-key-input" placeholder="sk-ant-…" autoComplete="off" /></div>
          <div className="modal-row">
            <button className="btn btn-ghost btn-sm" onClick={()=>document.getElementById('apikey-overlay')?.classList.add('hidden')}>Cancel</button>
            <button className="btn btn-primary btn-sm" onClick={()=>(window as any).__phg?.saveApiKey()}>Save key</button>
          </div>
        </div>
      </div>

      {/* Add User Modal */}
      <div className="overlay hidden" id="adduser-overlay" onClick={(e)=>{if(e.target===e.currentTarget)document.getElementById('adduser-overlay')?.classList.add('hidden')}}>
        <div className="modal" style={{maxWidth:420}}>
          <div className="modal-title">Add user</div>
          <div className="modal-sub">New users can sign in to the CRM with their email and password.</div>
          <div className="field"><label>Full name</label><input type="text" id="nu-name" placeholder="e.g. Maleikha Jackson" /></div>
          <div className="field"><label>Email</label><input type="email" id="nu-email" placeholder="email@example.com" /></div>
          <div className="field"><label>Password</label><input type="password" id="nu-password" placeholder="Min 8 characters" /></div>
          <div className="field"><label>Role</label>
            <select id="nu-role"><option value="user">User</option><option value="admin">Admin</option></select>
          </div>
          <div className="modal-row">
            <button className="btn btn-ghost btn-sm" onClick={()=>document.getElementById('adduser-overlay')?.classList.add('hidden')}>Cancel</button>
            <button className="btn btn-primary btn-sm" onClick={()=>(window as any).__phg?.saveNewUser()}>Add user</button>
          </div>
        </div>
      </div>

      {/* Dedup Modal */}
      <div className="overlay hidden" id="dedup-overlay" onClick={(e)=>{if(e.target===e.currentTarget)document.getElementById('dedup-overlay')?.classList.add('hidden')}}>
        <div className="modal" style={{maxWidth:620}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
            <div className="modal-title">Duplicate contacts</div>
            <button className="btn btn-ghost btn-sm" style={{width:32,height:32,padding:0,display:'flex',alignItems:'center',justifyContent:'center'}} onClick={()=>document.getElementById('dedup-overlay')?.classList.add('hidden')}>✕</button>
          </div>
          <div id="dedup-body"><div className="empty">Scanning...</div></div>
        </div>
      </div>

      {/* Email Compose / Schedule Modal */}
      <div className="overlay hidden" id="email-overlay" onClick={(e)=>{if(e.target===e.currentTarget)(window as any).__phg?.closeEmailModal()}}>
        <div className="modal" style={{maxWidth:560}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
            <div className="modal-title" id="email-modal-title">Send email</div>
            <button className="btn btn-ghost btn-sm" style={{width:32,height:32,padding:0,display:'flex',alignItems:'center',justifyContent:'center'}} onClick={()=>(window as any).__phg?.closeEmailModal()}>✕</button>
          </div>
          <div style={{fontSize:13,color:'var(--text3)',marginBottom:14}}>To: <strong id="email-contact-name" style={{color:'var(--text)'}}></strong> · <span id="email-to" style={{color:'var(--blue)'}}></span></div>

          {/* Slot picker for scheduling */}
          <div id="email-slots" style={{marginBottom:14}}></div>

          <div className="field">
            <label>Subject</label>
            <input type="text" id="email-subject" placeholder="Email subject" />
          </div>
          <div className="field">
            <label>Message</label>
            <textarea id="email-body" rows={10} placeholder="Your message..." style={{fontFamily:'inherit',lineHeight:1.7}}></textarea>
          </div>

          <div style={{background:'var(--blue-dim)',border:'1px solid rgba(37,99,235,0.15)',borderRadius:'var(--rs)',padding:'10px 14px',marginBottom:16,fontSize:12,color:'var(--text2)'}}>
            💡 <strong>Tip:</strong> Save as draft to review in Gmail first. Send directly once you're happy with it.
          </div>

          <div className="modal-row">
            <button className="btn btn-ghost btn-sm" onClick={()=>(window as any).__phg?.closeEmailModal()}>Cancel</button>
            <button id="email-draft-btn" className="btn btn-sm" onClick={()=>(window as any).__phg?.sendEmail(true)}>💾 Save as Gmail draft</button>
            <button id="email-send-btn" className="btn btn-primary btn-sm" onClick={()=>(window as any).__phg?.sendEmail(false)}>Send now →</button>
          </div>
        </div>
      </div>

      {/* Toasts */}
      <div className="toasts" id="toasts"></div>
    </div>
  )
}
