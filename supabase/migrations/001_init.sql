-- =============================================================================
-- MapToSite Studio — 001_init.sql
-- Βασικό σχήμα: workspaces, μέλη, leads, demos, events, αιτήματα αλλαγών,
-- outreach logs, συνδρομές πελατών. Multi-tenant μέσω workspace_id + RLS.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Κοινές συναρτήσεις
-- -----------------------------------------------------------------------------

-- Ενημερώνει αυτόματα το updated_at σε κάθε UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- =============================================================================
-- WORKSPACES
-- =============================================================================

create table public.workspaces (
  id                      uuid primary key default gen_random_uuid(),
  name                    text not null check (char_length(name) between 2 and 120),
  slug                    text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  owner_id                uuid not null references auth.users (id) on delete restrict,
  -- Προεπιλογές εμπορικής πολιτικής του workspace
  default_monthly_price   numeric(10, 2) not null default 29.00 check (default_monthly_price >= 0),
  default_setup_fee       numeric(10, 2) not null default 0.00  check (default_setup_fee >= 0),
  followup_days           smallint       not null default 3     check (followup_days between 1 and 60),
  public_base_url         text,
  sender_display_name     text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create trigger trg_workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

create table public.workspace_members (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  user_id       uuid not null references auth.users (id) on delete cascade,
  role          text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create index idx_workspace_members_user on public.workspace_members (user_id);

create trigger trg_workspace_members_updated_at
  before update on public.workspace_members
  for each row execute function public.set_updated_at();

-- Helpers για RLS. SECURITY DEFINER ώστε να μην προκαλείται αναδρομή RLS
-- στο workspace_members όταν οι policies των άλλων πινάκων το ελέγχουν.
create or replace function public.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.has_workspace_role(p_workspace_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = auth.uid()
      and m.role = any (p_roles)
  );
$$;

revoke all on function public.is_workspace_member(uuid) from public;
revoke all on function public.has_workspace_role(uuid, text[]) from public;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

-- Ο δημιουργός ενός workspace γίνεται αυτόματα owner-μέλος.
create or replace function public.handle_new_workspace()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.workspace_members (workspace_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (workspace_id, user_id) do update set role = 'owner';
  return new;
end;
$$;

create trigger trg_workspaces_add_owner
  after insert on public.workspaces
  for each row execute function public.handle_new_workspace();

-- =============================================================================
-- LEADS
-- =============================================================================

create table public.leads (
  id                    uuid primary key default gen_random_uuid(),
  workspace_id          uuid not null references public.workspaces (id) on delete cascade,

  -- Προέλευση
  provider              text not null default 'manual'
                        check (provider in ('mock', 'places_api', 'outscraper', 'manual')),
  external_place_id     text,
  dedupe_key            text not null check (char_length(dedupe_key) between 3 and 300),
  search_keyword        text,
  source_fetched_at     timestamptz,

  -- Στοιχεία επιχείρησης
  name                  text not null check (char_length(name) between 1 and 200),
  category              text,
  sector_key            text not null default 'generic',
  preset_key            text not null default 'local_services'
                        check (preset_key in ('automotive_technical', 'health_wellness', 'hospitality_food', 'local_services')),
  city                  text,
  area                  text,
  address               text,
  postal_code           text,
  lat                   double precision check (lat is null or lat between -90 and 90),
  lng                   double precision check (lng is null or lng between -180 and 180),
  phone                 text,
  phone_e164            text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  phone_is_mobile       boolean not null default false,
  email                 text,
  google_maps_url       text,

  -- Website
  website_url           text,
  website_status        text not null default 'none'
                        check (website_status in ('none', 'social_only', 'has_website')),
  social_links          jsonb not null default '[]'::jsonb check (jsonb_typeof(social_links) = 'array'),

  -- Φήμη & περιεχόμενο
  rating                numeric(2, 1) check (rating is null or rating between 0 and 5),
  review_count          integer not null default 0 check (review_count >= 0),
  reviews               jsonb not null default '[]'::jsonb check (jsonb_typeof(reviews) = 'array'),
  photos                jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array'),
  opening_hours         jsonb,
  business_status       text,

  -- Βαθμολόγηση
  quality_score         smallint not null default 0 check (quality_score between 0 and 100),
  score_breakdown       jsonb not null default '{}'::jsonb,

  -- CRM
  stage                 text not null default 'new_lead'
                        check (stage in ('new_lead', 'demo_ready', 'contacted', 'viewed_demo', 'negotiating', 'won', 'lost')),
  stage_changed_at      timestamptz not null default now(),
  estimated_deal_value  numeric(10, 2) check (estimated_deal_value is null or estimated_deal_value >= 0),
  lost_reason           text,
  notes                 text,
  tags                  text[] not null default '{}',
  do_not_contact        boolean not null default false,
  last_contacted_at     timestamptz,
  next_followup_at      timestamptz,

  raw                   jsonb,
  created_by            uuid references auth.users (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),

  unique (workspace_id, dedupe_key),
  -- Επιτρέπει composite FKs που εγγυώνται ότι τα παιδιά ανήκουν στο ίδιο workspace
  unique (id, workspace_id)
);

create unique index uq_leads_workspace_place
  on public.leads (workspace_id, external_place_id)
  where external_place_id is not null;

create index idx_leads_ws_stage      on public.leads (workspace_id, stage);
create index idx_leads_ws_score      on public.leads (workspace_id, quality_score desc);
create index idx_leads_ws_website    on public.leads (workspace_id, website_status);
create index idx_leads_ws_preset     on public.leads (workspace_id, preset_key);
create index idx_leads_ws_followup   on public.leads (workspace_id, next_followup_at)
  where next_followup_at is not null and stage not in ('won', 'lost');
create index idx_leads_ws_created    on public.leads (workspace_id, created_at desc);

create trigger trg_leads_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- Καταγραφή χρόνου αλλαγής σταδίου.
create or replace function public.leads_track_stage()
returns trigger
language plpgsql
as $$
begin
  if new.stage is distinct from old.stage then
    new.stage_changed_at := now();
    if new.stage in ('won', 'lost') then
      new.next_followup_at := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_leads_track_stage
  before update of stage on public.leads
  for each row execute function public.leads_track_stage();

-- =============================================================================
-- DEMOS
-- =============================================================================

create table public.demos (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null,
  lead_id          uuid not null,
  slug             text not null unique
                   check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 4 and 90),
  preset_key       text not null
                   check (preset_key in ('automotive_technical', 'health_wellness', 'hospitality_food', 'local_services')),
  content          jsonb not null check (jsonb_typeof(content) = 'object'),
  content_version  integer not null default 1 check (content_version >= 1),
  generator        text not null default 'mock' check (generator in ('mock', 'llm', 'manual')),
  ai_model         text,
  is_published     boolean not null default false,
  published_at     timestamptz,
  views_count      integer not null default 0 check (views_count >= 0),
  last_viewed_at   timestamptz,
  cta_clicks_count integer not null default 0 check (cta_clicks_count >= 0),
  created_by       uuid references auth.users (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  -- Ένα ενεργό demo ανά lead (οι εκδόσεις κρατιούνται μέσω content_version)
  unique (lead_id),
  unique (id, workspace_id),
  foreign key (lead_id, workspace_id) references public.leads (id, workspace_id) on delete cascade,
  foreign key (workspace_id) references public.workspaces (id) on delete cascade
);

create index idx_demos_ws         on public.demos (workspace_id, updated_at desc);
create index idx_demos_published  on public.demos (slug) where is_published;

create trigger trg_demos_updated_at
  before update on public.demos
  for each row execute function public.set_updated_at();

-- Σφραγίδα δημοσίευσης + αυτόματη μετάβαση lead σε demo_ready.
create or replace function public.demos_on_publish()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not coalesce(old.is_published, false)) then
    new.published_at := coalesce(new.published_at, now());
  end if;
  if not new.is_published then
    new.published_at := null;
  end if;
  return new;
end;
$$;

create trigger trg_demos_on_publish
  before insert or update of is_published on public.demos
  for each row execute function public.demos_on_publish();

create or replace function public.demos_advance_lead()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_published then
    update public.leads
       set stage = 'demo_ready'
     where id = new.lead_id
       and workspace_id = new.workspace_id
       and stage = 'new_lead';
  end if;
  return new;
end;
$$;

create trigger trg_demos_advance_lead
  after insert or update of is_published on public.demos
  for each row execute function public.demos_advance_lead();

-- =============================================================================
-- DEMO EVENTS (event log προβολών / κλικ)
-- =============================================================================

create table public.demo_events (
  id            bigint generated always as identity primary key,
  workspace_id  uuid not null,
  demo_id       uuid not null,
  event_type    text not null check (event_type in (
                  'view', 'cta_call', 'cta_whatsapp', 'cta_directions', 'cta_email', 'change_request_open'
                )),
  visitor_hash  text check (visitor_hash is null or char_length(visitor_hash) <= 128),
  referrer      text check (referrer is null or char_length(referrer) <= 500),
  user_agent    text check (user_agent is null or char_length(user_agent) <= 500),
  created_at    timestamptz not null default now(),
  foreign key (demo_id, workspace_id) references public.demos (id, workspace_id) on delete cascade
);

create index idx_demo_events_demo on public.demo_events (demo_id, created_at desc);
create index idx_demo_events_ws   on public.demo_events (workspace_id, created_at desc);

-- =============================================================================
-- DEMO CHANGE REQUESTS (φόρμα «Ζήτησε αλλαγές ή ανέβασμα»)
-- =============================================================================

create table public.demo_change_requests (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null,
  demo_id          uuid not null,
  lead_id          uuid not null,
  request_type     text not null default 'changes'
                   check (request_type in ('changes', 'go_live', 'question', 'not_interested')),
  requester_name   text check (requester_name is null or char_length(requester_name) <= 120),
  requester_phone  text check (requester_phone is null or char_length(requester_phone) <= 40),
  requester_email  text check (requester_email is null or char_length(requester_email) <= 200),
  message          text not null check (char_length(message) between 1 and 4000),
  status           text not null default 'new'
                   check (status in ('new', 'in_progress', 'resolved', 'dismissed')),
  internal_note    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (demo_id, workspace_id) references public.demos (id, workspace_id) on delete cascade,
  foreign key (lead_id, workspace_id) references public.leads (id, workspace_id) on delete cascade
);

create index idx_change_requests_ws on public.demo_change_requests (workspace_id, status, created_at desc);
create index idx_change_requests_demo on public.demo_change_requests (demo_id);

create trigger trg_change_requests_updated_at
  before update on public.demo_change_requests
  for each row execute function public.set_updated_at();

-- =============================================================================
-- OUTREACH LOGS
-- =============================================================================

create table public.outreach_logs (
  id                uuid primary key default gen_random_uuid(),
  workspace_id      uuid not null,
  lead_id           uuid not null,
  demo_id           uuid,
  channel           text not null check (channel in ('whatsapp', 'viber', 'email', 'phone', 'in_person', 'other')),
  template_key      text,
  subject           text,
  message_body      text check (message_body is null or char_length(message_body) <= 8000),
  outcome           text not null default 'sent'
                    check (outcome in ('sent', 'no_answer', 'replied', 'interested', 'not_interested', 'callback')),
  next_followup_at  timestamptz,
  sent_by           uuid references auth.users (id) on delete set null,
  sent_at           timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  foreign key (lead_id, workspace_id) references public.leads (id, workspace_id) on delete cascade,
  foreign key (demo_id, workspace_id) references public.demos (id, workspace_id) on delete set null (demo_id)
);

create index idx_outreach_lead on public.outreach_logs (lead_id, sent_at desc);
create index idx_outreach_ws   on public.outreach_logs (workspace_id, sent_at desc);

-- Κάθε επαφή ενημερώνει το lead: last_contacted_at, follow-up, στάδιο.
create or replace function public.outreach_update_lead()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.leads l
     set last_contacted_at = greatest(coalesce(l.last_contacted_at, new.sent_at), new.sent_at),
         next_followup_at  = case
                               when l.stage in ('won', 'lost') then null
                               when new.outcome = 'not_interested' then null
                               else new.next_followup_at
                             end,
         stage = case
                   when new.outcome = 'not_interested' then 'lost'
                   when new.outcome = 'interested' and l.stage in ('new_lead', 'demo_ready', 'contacted', 'viewed_demo') then 'negotiating'
                   when l.stage in ('new_lead', 'demo_ready') then 'contacted'
                   else l.stage
                 end,
         lost_reason = case
                         when new.outcome = 'not_interested' and l.lost_reason is null then 'Δεν ενδιαφέρεται (outreach)'
                         else l.lost_reason
                       end
   where l.id = new.lead_id
     and l.workspace_id = new.workspace_id;
  return new;
end;
$$;

create trigger trg_outreach_update_lead
  after insert on public.outreach_logs
  for each row execute function public.outreach_update_lead();

-- =============================================================================
-- CLIENT SUBSCRIPTIONS
-- =============================================================================

create table public.client_subscriptions (
  id                  uuid primary key default gen_random_uuid(),
  workspace_id        uuid not null,
  lead_id             uuid not null,
  demo_id             uuid,
  monthly_price       numeric(10, 2) not null default 29.00 check (monthly_price >= 0),
  setup_fee           numeric(10, 2) not null default 0.00  check (setup_fee >= 0),
  currency            text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  billing_cycle       text not null default 'monthly' check (billing_cycle in ('monthly', 'quarterly', 'yearly')),
  status              text not null default 'pending_launch'
                      check (status in ('pending_launch', 'active', 'paused', 'cancelled')),
  domain_name         text check (domain_name is null or domain_name ~* '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$'),
  dns_configured      boolean not null default false,
  ssl_active          boolean not null default false,
  handover_checklist  jsonb not null default '{}'::jsonb check (jsonb_typeof(handover_checklist) = 'object'),
  launched_at         timestamptz,
  next_billing_at     date,
  paused_at           timestamptz,
  cancelled_at        timestamptz,
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  unique (lead_id),
  foreign key (lead_id, workspace_id) references public.leads (id, workspace_id) on delete cascade,
  foreign key (demo_id, workspace_id) references public.demos (id, workspace_id) on delete set null (demo_id),
  check (status <> 'active' or launched_at is not null)
);

create index idx_subscriptions_ws_status on public.client_subscriptions (workspace_id, status);

create trigger trg_subscriptions_updated_at
  before update on public.client_subscriptions
  for each row execute function public.set_updated_at();

-- Σφραγίδες χρόνου κατάστασης συνδρομής.
create or replace function public.subscriptions_track_status()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'active' and new.launched_at is null then
    new.launched_at := now();
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.paused_at    := case when new.status = 'paused' then now() else null end;
    new.cancelled_at := case when new.status = 'cancelled' then now() else null end;
  end if;
  return new;
end;
$$;

create trigger trg_subscriptions_track_status
  before insert or update of status on public.client_subscriptions
  for each row execute function public.subscriptions_track_status();

-- Lead -> won: δημιουργία ή επανενεργοποίηση συνδρομής σε pending_launch.
create or replace function public.leads_on_won()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_price numeric(10, 2);
  v_setup numeric(10, 2);
  v_demo  uuid;
begin
  if new.stage = 'won' and (tg_op = 'INSERT' or old.stage is distinct from 'won') then
    select w.default_monthly_price, w.default_setup_fee
      into v_price, v_setup
      from public.workspaces w
     where w.id = new.workspace_id;

    select d.id into v_demo from public.demos d where d.lead_id = new.id;

    insert into public.client_subscriptions (workspace_id, lead_id, demo_id, monthly_price, setup_fee)
    values (new.workspace_id, new.id, v_demo, coalesce(v_price, 29.00), coalesce(v_setup, 0))
    on conflict (lead_id) do update
      set status = case
                     when public.client_subscriptions.status = 'cancelled' then 'pending_launch'
                     else public.client_subscriptions.status
                   end,
          demo_id = coalesce(public.client_subscriptions.demo_id, excluded.demo_id);
  end if;
  return new;
end;
$$;

create trigger trg_leads_on_won
  after insert or update of stage on public.leads
  for each row execute function public.leads_on_won();

-- =============================================================================
-- VIEWS (security_invoker: σέβονται το RLS του καλούντος)
-- =============================================================================

-- Το monthly_price είναι πάντα «τιμή ανά μήνα». Το billing_cycle ορίζει μόνο
-- κάθε πότε τιμολογείται. Άρα MRR = άθροισμα monthly_price των active.
create view public.workspace_revenue_overview
with (security_invoker = true) as
select
  s.workspace_id,
  count(*) filter (where s.status = 'active')                            as active_clients,
  count(*) filter (where s.status = 'pending_launch')                    as pending_launch_clients,
  count(*) filter (where s.status = 'paused')                            as paused_clients,
  coalesce(sum(s.monthly_price) filter (where s.status = 'active'), 0)   as mrr,
  coalesce(sum(s.monthly_price) filter (where s.status = 'active'), 0) * 12 as arr,
  coalesce(sum(s.monthly_price) filter (where s.status = 'pending_launch'), 0) as pipeline_mrr,
  coalesce(sum(s.setup_fee) filter (where s.status <> 'cancelled'), 0)  as setup_fees_total
from public.client_subscriptions s
group by s.workspace_id;

create view public.workspace_pipeline_overview
with (security_invoker = true) as
select
  l.workspace_id,
  l.stage,
  count(*)                                    as leads_count,
  coalesce(sum(l.estimated_deal_value), 0)    as estimated_value,
  round(avg(l.quality_score)::numeric, 1)     as avg_score
from public.leads l
group by l.workspace_id, l.stage;

-- =============================================================================
-- PUBLIC RPCs για /d/[slug] (ανώνυμοι επισκέπτες)
-- Οι πίνακες ΔΕΝ εκτίθενται στον anon ρόλο· μόνο αυτές οι συναρτήσεις.
-- =============================================================================

create or replace function public.get_public_demo(p_slug text)
returns table (
  demo_id     uuid,
  slug        text,
  preset_key  text,
  content     jsonb,
  updated_at  timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select d.id, d.slug, d.preset_key, d.content, d.updated_at
  from public.demos d
  where d.slug = p_slug
    and d.is_published
  limit 1;
$$;

-- Καταγράφει event. Σε 'view': views_count++, last_viewed_at και
-- μετάβαση lead contacted/demo_ready -> viewed_demo.
-- Απλό anti-spam: ίδιο visitor_hash + ίδιο event μέσα σε 30' αγνοείται.
create or replace function public.record_demo_event(
  p_slug          text,
  p_event_type    text default 'view',
  p_visitor_hash  text default null,
  p_referrer      text default null,
  p_user_agent    text default null
)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_demo public.demos%rowtype;
begin
  if p_event_type not in ('view', 'cta_call', 'cta_whatsapp', 'cta_directions', 'cta_email', 'change_request_open') then
    raise exception 'invalid event type' using errcode = '22023';
  end if;

  select * into v_demo from public.demos where slug = p_slug and is_published;
  if not found then
    return false;
  end if;

  if p_visitor_hash is not null and exists (
    select 1 from public.demo_events e
     where e.demo_id = v_demo.id
       and e.event_type = p_event_type
       and e.visitor_hash = p_visitor_hash
       and e.created_at > now() - interval '30 minutes'
  ) then
    return false;
  end if;

  insert into public.demo_events (workspace_id, demo_id, event_type, visitor_hash, referrer, user_agent)
  values (v_demo.workspace_id, v_demo.id, p_event_type,
          left(p_visitor_hash, 128), left(p_referrer, 500), left(p_user_agent, 500));

  if p_event_type = 'view' then
    update public.demos
       set views_count = views_count + 1,
           last_viewed_at = now()
     where id = v_demo.id;

    update public.leads
       set stage = 'viewed_demo'
     where id = v_demo.lead_id
       and workspace_id = v_demo.workspace_id
       and stage in ('demo_ready', 'contacted');
  elsif left(p_event_type, 4) = 'cta_' then
    update public.demos
       set cta_clicks_count = cta_clicks_count + 1
     where id = v_demo.id;
  end if;

  return true;
end;
$$;

create or replace function public.submit_demo_change_request(
  p_slug             text,
  p_message          text,
  p_request_type     text default 'changes',
  p_requester_name   text default null,
  p_requester_phone  text default null,
  p_requester_email  text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_demo public.demos%rowtype;
  v_id   uuid;
  v_recent integer;
begin
  if p_message is null or char_length(btrim(p_message)) = 0 then
    raise exception 'message required' using errcode = '22023';
  end if;
  if p_request_type not in ('changes', 'go_live', 'question', 'not_interested') then
    raise exception 'invalid request type' using errcode = '22023';
  end if;

  select * into v_demo from public.demos where slug = p_slug and is_published;
  if not found then
    raise exception 'demo not found' using errcode = 'P0002';
  end if;

  -- Όριο: έως 5 αιτήματα ανά demo ανά ώρα
  select count(*) into v_recent
    from public.demo_change_requests r
   where r.demo_id = v_demo.id
     and r.created_at > now() - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'rate limited' using errcode = 'P0001';
  end if;

  insert into public.demo_change_requests (
    workspace_id, demo_id, lead_id, request_type,
    requester_name, requester_phone, requester_email, message
  ) values (
    v_demo.workspace_id, v_demo.id, v_demo.lead_id, p_request_type,
    left(btrim(p_requester_name), 120), left(btrim(p_requester_phone), 40),
    left(btrim(p_requester_email), 200), left(btrim(p_message), 4000)
  )
  returning id into v_id;

  -- Ενδιαφέρον από τον ιδιοκτήτη => διαπραγμάτευση
  if p_request_type in ('go_live', 'changes') then
    update public.leads
       set stage = 'negotiating'
     where id = v_demo.lead_id
       and workspace_id = v_demo.workspace_id
       and stage in ('new_lead', 'demo_ready', 'contacted', 'viewed_demo');
  end if;

  return v_id;
end;
$$;

revoke all on function public.get_public_demo(text) from public;
revoke all on function public.record_demo_event(text, text, text, text, text) from public;
revoke all on function public.submit_demo_change_request(text, text, text, text, text, text) from public;
grant execute on function public.get_public_demo(text) to anon, authenticated;
grant execute on function public.record_demo_event(text, text, text, text, text) to anon, authenticated;
grant execute on function public.submit_demo_change_request(text, text, text, text, text, text) to anon, authenticated;

-- Οι trigger functions δεν πρέπει να καλούνται απευθείας μέσω PostgREST.
revoke all on function public.handle_new_workspace() from public, anon, authenticated;
revoke all on function public.demos_on_publish() from public, anon, authenticated;
revoke all on function public.demos_advance_lead() from public, anon, authenticated;
revoke all on function public.outreach_update_lead() from public, anon, authenticated;
revoke all on function public.leads_on_won() from public, anon, authenticated;

-- =============================================================================
-- ROW LEVEL SECURITY
-- =============================================================================

alter table public.workspaces            enable row level security;
alter table public.workspace_members     enable row level security;
alter table public.leads                 enable row level security;
alter table public.demos                 enable row level security;
alter table public.demo_events           enable row level security;
alter table public.demo_change_requests  enable row level security;
alter table public.outreach_logs         enable row level security;
alter table public.client_subscriptions  enable row level security;

-- Ο anon ρόλος δεν έχει άμεση πρόσβαση σε κανέναν πίνακα.
revoke all on all tables in schema public from anon;

-- ---- workspaces ----
create policy workspaces_select on public.workspaces
  for select to authenticated
  -- owner_id: ώστε το INSERT ... RETURNING να βλέπει τη νέα γραμμή πριν
  -- ολοκληρωθεί το trigger που προσθέτει το μέλος.
  using (owner_id = auth.uid() or public.is_workspace_member(id));

create policy workspaces_insert on public.workspaces
  for insert to authenticated
  with check (owner_id = auth.uid());

create policy workspaces_update on public.workspaces
  for update to authenticated
  using (public.has_workspace_role(id, array['owner', 'admin']))
  with check (public.has_workspace_role(id, array['owner', 'admin']));

create policy workspaces_delete on public.workspaces
  for delete to authenticated
  using (owner_id = auth.uid());

-- ---- workspace_members ----
create policy members_select on public.workspace_members
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy members_insert on public.workspace_members
  for insert to authenticated
  with check (
    public.has_workspace_role(workspace_id, array['owner', 'admin'])
    and role <> 'owner'
  );

create policy members_update on public.workspace_members
  for update to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']))
  with check (
    public.has_workspace_role(workspace_id, array['owner', 'admin'])
    and role <> 'owner'
  );

create policy members_delete on public.workspace_members
  for delete to authenticated
  using (
    (public.has_workspace_role(workspace_id, array['owner', 'admin']) and role <> 'owner')
    or (user_id = auth.uid() and role <> 'owner')   -- αποχώρηση μέλους
  );

-- ---- Πίνακες δεδομένων: πλήρης πρόσβαση για μέλη του workspace ----
create policy leads_all on public.leads
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy demos_all on public.demos
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

-- Τα events γράφονται μόνο μέσω record_demo_event().
create policy demo_events_select on public.demo_events
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy change_requests_select on public.demo_change_requests
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

create policy change_requests_update on public.demo_change_requests
  for update to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy change_requests_delete on public.demo_change_requests
  for delete to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

create policy outreach_all on public.outreach_logs
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));

create policy subscriptions_all on public.client_subscriptions
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id));
