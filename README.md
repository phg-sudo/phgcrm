# PHG Relationship Intelligence CRM

**AI-powered relationship intelligence for Paul H. Graham / EG Capital Holdings**

A full-stack Next.js CRM that scores, prioritizes, and drafts personalized outreach for your entire contact network — using 4 AI scoring models, source folder warmth, and Claude-powered message generation.

---

## Quick start (local development)

```bash
# 1 — Install dependencies
npm install

# 2 — Copy and fill in environment variables
cp .env.example .env.local
# Edit .env.local — add ANTHROPIC_API_KEY at minimum

# 3 — Set up the database
npm run db:push        # Creates SQLite database from schema
npm run db:generate    # Generates Prisma client

# 4 — Seed demo contacts
npm run db:seed

# 5 — Start development server
npm run dev
# Open http://localhost:3000
```

---

## Database

**Development:** SQLite (automatic — no setup needed)
- File lives at `./dev.db` in the project root
- Inspect with `npm run db:studio` (opens Prisma Studio UI)

**Production:** PostgreSQL
- Change `DATABASE_URL` in `.env.local` to your Postgres connection string
- Change `provider = "sqlite"` to `provider = "postgresql"` in `prisma/schema.prisma`
- Run `npm run db:migrate` instead of `db:push`

### Database commands
```bash
npm run db:push       # Push schema to database (no migration file)
npm run db:migrate    # Create a migration file and push
npm run db:generate   # Regenerate Prisma client after schema changes
npm run db:studio     # Open visual database browser
npm run db:seed       # Seed demo contacts and settings
```

---

## Deploy to Railway (recommended)

1. Push this repo to GitHub
2. Go to **railway.app** → New Project → Deploy from GitHub
3. Add a **PostgreSQL** service in Railway
4. Set environment variables in Railway dashboard
5. Change DATABASE_URL in env to the Railway Postgres URL
6. Update `prisma/schema.prisma` → `provider = "postgresql"`
7. Build command: `npm run db:push && npm run build`
8. Start command: `npm start`

---

## Connect integrations

### Clay webhook
1. In Clay → Settings → Webhooks → Add endpoint
2. URL: `https://your-domain.com/api/webhooks/clay`
3. Add header: `x-clay-webhook-secret: YOUR_CLAY_WEBHOOK_SECRET`
4. Set same secret in `.env.local` as `CLAY_WEBHOOK_SECRET`

### GoHighLevel webhook
1. In GHL → Settings → Webhooks → New
2. URL: `https://your-domain.com/api/webhooks/ghl`
3. Trigger: Contact appointment booked
4. Set `GHL_WEBHOOK_SECRET` in env

### Anthropic Claude (AI drafts)
1. Get API key at console.anthropic.com
2. Set `ANTHROPIC_API_KEY` in `.env.local`
3. Drafts auto-generate when you click "Draft" on any contact

### Gmail (Phase 2)
- OAuth flow at `/api/integrations/gmail/connect`
- Requires `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`

### OneNote (Phase 2)
- OAuth flow at `/api/integrations/onenote/connect`
- Requires `MICROSOFT_CLIENT_ID` + `MICROSOFT_CLIENT_SECRET`

---

## File structure

```
phg-crm/
├── prisma/
│   ├── schema.prisma          ← Full database schema (SQL)
│   └── seed.ts                ← Demo contacts seeder
├── src/
│   ├── app/
│   │   ├── page.tsx           ← Main CRM dashboard (all views)
│   │   ├── layout.tsx         ← Root layout
│   │   ├── globals.css        ← IGTJ design system
│   │   └── api/
│   │       ├── contacts/      ← GET, POST, PUT, DELETE, PATCH contacts
│   │       ├── drafts/        ← POST: AI draft generation
│   │       ├── score/         ← POST: Re-score all contacts
│   │       ├── integrations/  ← GET/POST integration status
│   │       └── webhooks/
│   │           ├── clay/      ← POST: Clay webhook receiver
│   │           └── ghl/       ← POST: GHL webhook receiver
│   ├── lib/
│   │   ├── db/prisma.ts       ← Prisma singleton
│   │   ├── scoring/engine.ts  ← 4 AI scoring models + channel recommender
│   │   └── ai/drafts.ts       ← Claude draft generation
│   └── types/index.ts         ← TypeScript types + constants
├── .env.example               ← All required env vars documented
├── next.config.js
├── tailwind.config.ts
└── tsconfig.json
```

---

## The 4 scoring models

| Score | What it measures | Key inputs |
|-------|-----------------|------------|
| Engagement | Likelihood they respond now | Recency decay + folder warmth + sentiment + topic fit + LinkedIn |
| Relationship | Depth of the relationship | Interaction frequency + response rate + meetings + trust |
| Client Potential | Likelihood to become a client | Net worth + tax complexity + topic fit + business owner + investor |
| Referral Probability | Likelihood to send referrals | Folder warmth + relationship depth + response rate + LinkedIn |

---

## Channel recommender logic

| Condition | Channel |
|-----------|---------|
| Warmth ≥75 + last contact ≤30d | Text — personal check-in |
| Last channel was text + they replied | Text — continue thread |
| Warmth ≥60 + last contact ≤60d | Email — tax or business angle |
| Topic relevance ≥70 + ≤90d | Email — tax strategy hook |
| Relationship score ≥70 + ≤120d | Email — reconnect + podcast invite |
| 90–150 days since contact | Email — re-engagement, value first |
| 150d+ + warmth ≥50 | LinkedIn — comment on their post first |
| Default | Wait — monitor for re-entry signal |

---

## API endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/contacts` | List contacts (search, filter, paginate) |
| POST | `/api/contacts` | Create contact + auto-score |
| GET | `/api/contacts/[id]` | Get single contact with full history |
| PUT | `/api/contacts/[id]` | Update contact + re-score |
| DELETE | `/api/contacts/[id]` | Delete contact |
| PATCH | `/api/contacts/[id]` | Mark contacted today |
| POST | `/api/drafts` | Generate AI draft message |
| POST | `/api/score` | Re-score all contacts |
| GET | `/api/integrations` | Get integration status + settings |
| POST | `/api/integrations` | Update settings / integration status |
| POST | `/api/webhooks/clay` | Receive Clay contact data |
| POST | `/api/webhooks/ghl` | Receive GHL booking events |

---

*Built for Paul H. Graham | EG Capital Holdings LLC | Investor's Guide to Joy*
