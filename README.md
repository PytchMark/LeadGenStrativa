# Strativa Solutions LeadGen Assessment

Production-ready, mobile-first assessment funnel with merchant + admin portals. Runs as a static frontend served by an Express API on Cloud Run.

## Features

- Multi-step, card-based assessment funnel (`/storefront`)
- Merchant portal for assigned leads (`/merchant`)
- Admin portal for lead + merchant management (`/admin`)
- Supabase-backed data storage and event tracking
- Secure headers with strict CSP (no inline scripts)

## Local Setup

```bash
npm install
npm run dev
```

Open:

- `http://localhost:8080/storefront`
- `http://localhost:8080/merchant`
- `http://localhost:8080/admin`

## Required Environment Variables

```
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
ADMIN_USERNAME=
ADMIN_PASSWORD=
SESSION_SECRET=
NODE_ENV=production
PORT=8080
```

## Cloud Run Deploy (Example)

1. Build and push container image.
2. Set required env vars on Cloud Run service.
3. Deploy:

```bash
gcloud run deploy strativa-leadgen \
  --image gcr.io/<project-id>/strativa-leadgen \
  --platform managed \
  --region <region> \
  --allow-unauthenticated \
  --set-env-vars SUPABASE_URL=...,SUPABASE_SERVICE_ROLE_KEY=...,ADMIN_USERNAME=...,ADMIN_PASSWORD=...,SESSION_SECRET=...
```

## Supabase SQL Schema

```sql
-- Enable extensions
create extension if not exists "pgcrypto";

-- Profiles table (merchants)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  display_name text,
  email text unique not null,
  password_hash text not null
);

-- Leads table
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  merchant_id uuid references public.profiles(id),
  full_name text,
  email text,
  phone_whatsapp text,
  project_type text,
  land_access text,
  property_status text,
  build_readiness text,
  previous_estimates text,
  financing_methods text[],
  nht_status text,
  parish text,
  vision text,
  readiness_level text,
  cost_risk text,
  financing_opportunity text,
  potential_add_ons text[],
  source text default 'storefront',
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_term text,
  utm_content text,
  page_url text,
  referrer text,
  user_agent text,
  ip_address text
);

-- Lead events table
create table if not exists public.lead_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  lead_id uuid references public.leads(id) on delete cascade,
  event_type text not null,
  metadata jsonb default '{}'::jsonb
);

-- Indexes for search + pagination
create index if not exists leads_created_at_idx on public.leads (created_at desc, id desc);
create index if not exists leads_search_idx on public.leads (full_name, email, phone_whatsapp);
create index if not exists lead_events_lead_id_idx on public.lead_events (lead_id, created_at desc);
create index if not exists profiles_created_at_idx on public.profiles (created_at desc, id desc);

-- RLS
alter table public.profiles enable row level security;
alter table public.leads enable row level security;
alter table public.lead_events enable row level security;

-- Service role should bypass RLS (Supabase service key). Keep a basic policy for any future auth.
create policy "Profiles read for authenticated" on public.profiles
  for select using (auth.role() = 'authenticated');

create policy "Leads read for merchant" on public.leads
  for select using (auth.uid() = merchant_id);

create policy "Lead events read for merchant" on public.lead_events
  for select using (lead_id in (select id from public.leads where merchant_id = auth.uid()));
```

### Merchant Passwords

Store merchant passwords as bcrypt hashes in `profiles.password_hash` (bcryptjs compatible). Example:

```sql
-- Replace with a real bcrypt hash.
insert into public.profiles (display_name, email, password_hash)
values ('Strativa Merchant', 'merchant@example.com', '$2a$10$examplehashhere');
```

## API Endpoints

- `POST /api/leads` → create lead (returns `lead_id`)
- `PATCH /api/leads/:id` → update assessment answers + snapshot
- `POST /api/leads/:id/events` → record `lapsula_click`
- `POST /api/admin/login`
- `POST /api/merchant/login`
- `GET /api/admin/leads?search=&cursor=&limit=`
- `GET /api/merchant/leads?cursor=&limit=`
- `GET /api/admin/merchants?search=&cursor=&limit=`

All responses are JSON:

```json
{ "ok": true, "data": {} }
{ "ok": false, "error": { "message": "", "code": "" } }
```

## Test Checklist

- [ ] Verify storefront step flow and progress bar
- [ ] Submit lead and confirm Supabase record
- [ ] Admin login and lead search
- [ ] Merchant login and scoped leads
- [ ] Confirm CSP blocks inline scripts (no console errors)

## TODO

- Add optional admin UI for assigning leads to merchants if needed.
