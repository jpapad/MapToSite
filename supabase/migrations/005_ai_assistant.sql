-- =============================================================================
-- MapToSite Studio — 005_ai_assistant.sql
-- 1) Βοηθός AI μέσα στα δημόσια demos (απαντά στον ιδιοκτήτη για τιμές/διαδικασία).
-- 2) Ρυθμίσεις για τον βοηθό απαντήσεων στο Pipeline.
-- Αναίρεση: supabase/rollback/005_ai_assistant_down.sql
-- =============================================================================

alter table public.workspaces
  add column if not exists assistant_enabled boolean not null default false,
  add column if not exists assistant_notes text
    check (assistant_notes is null or char_length(assistant_notes) <= 4000),
  add column if not exists reply_assistant_enabled boolean not null default true;

-- Συνομιλίες στο demo: μόνο ανάγνωση από μέλη workspace· εγγραφή μόνο μέσω RPC.
create table if not exists public.demo_assistant_messages (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  demo_id       uuid not null references public.demos (id) on delete cascade,
  lead_id       uuid not null references public.leads (id) on delete cascade,
  session_id    uuid not null,
  question      text not null check (char_length(question) between 1 and 1000),
  answer        text not null check (char_length(answer) between 1 and 2000),
  intent        text not null default 'other'
                check (intent in ('pricing', 'features', 'changes', 'process', 'wants_call', 'not_interested', 'other')),
  created_at    timestamptz not null default now()
);

create index if not exists idx_dam_lead    on public.demo_assistant_messages (lead_id, created_at desc);
create index if not exists idx_dam_ws      on public.demo_assistant_messages (workspace_id, created_at desc);
create index if not exists idx_dam_session on public.demo_assistant_messages (session_id, created_at desc);
create index if not exists idx_dam_demo    on public.demo_assistant_messages (demo_id, created_at desc);

alter table public.demo_assistant_messages enable row level security;

drop policy if exists dam_select on public.demo_assistant_messages;
create policy dam_select on public.demo_assistant_messages
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists dam_delete on public.demo_assistant_messages;
create policy dam_delete on public.demo_assistant_messages
  for delete to authenticated
  using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

-- Όρια χρήσης (προστασία κόστους AI): ανά συνεδρία και ανά demo.
-- Επιστρέφει το πλαίσιο του βοηθού μόνο για δημοσιευμένο demo με ενεργό βοηθό.
create or replace function public.get_demo_assistant(p_slug text, p_session uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_demo public.demos%rowtype;
  v_ws   public.workspaces%rowtype;
  v_session_count int := 0;
  v_demo_count int := 0;
begin
  select * into v_demo from public.demos where slug = p_slug and is_published;
  if not found then
    return null;
  end if;
  select * into v_ws from public.workspaces where id = v_demo.workspace_id;
  if not v_ws.assistant_enabled then
    return null;
  end if;

  if p_session is not null then
    select count(*) into v_session_count
      from public.demo_assistant_messages
     where session_id = p_session and created_at > now() - interval '1 hour';
  end if;
  select count(*) into v_demo_count
    from public.demo_assistant_messages
   where demo_id = v_demo.id and created_at > now() - interval '24 hours';

  return jsonb_build_object(
    'business_name', v_demo.content -> 'meta' ->> 'businessName',
    'category',      v_demo.content -> 'meta' ->> 'category',
    'city',          v_demo.content -> 'meta' ->> 'city',
    'monthly_price', v_ws.default_monthly_price,
    'setup_fee',     v_ws.default_setup_fee,
    'sender_name',   v_ws.sender_display_name,
    'notes',         v_ws.assistant_notes,
    'allowed',       v_session_count < 20 and v_demo_count < 150
  );
end;
$$;

-- Καταγραφή ερώτησης/απάντησης. Ζεστά intents φέρνουν το follow-up του lead στο «σήμερα».
create or replace function public.log_demo_assistant_message(
  p_slug     text,
  p_session  uuid,
  p_question text,
  p_answer   text,
  p_intent   text default 'other'
)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_demo public.demos%rowtype;
  v_intent text := coalesce(p_intent, 'other');
begin
  if v_intent not in ('pricing', 'features', 'changes', 'process', 'wants_call', 'not_interested', 'other') then
    v_intent := 'other';
  end if;

  select d.* into v_demo
    from public.demos d
    join public.workspaces w on w.id = d.workspace_id
   where d.slug = p_slug and d.is_published and w.assistant_enabled;
  if not found then
    return false;
  end if;

  if (select count(*) from public.demo_assistant_messages
       where demo_id = v_demo.id and created_at > now() - interval '24 hours') >= 150
     or (select count(*) from public.demo_assistant_messages
       where session_id = p_session and created_at > now() - interval '1 hour') >= 20 then
    return false;
  end if;

  insert into public.demo_assistant_messages (workspace_id, demo_id, lead_id, session_id, question, answer, intent)
  values (v_demo.workspace_id, v_demo.id, v_demo.lead_id, p_session,
          left(coalesce(nullif(trim(p_question), ''), '…'), 1000),
          left(coalesce(nullif(trim(p_answer), ''), '…'), 2000),
          v_intent);

  if v_intent in ('pricing', 'wants_call', 'process') then
    update public.leads
       set next_followup_at = now()
     where id = v_demo.lead_id
       and workspace_id = v_demo.workspace_id
       and stage not in ('won', 'lost')
       and (next_followup_at is null or next_followup_at > now());
  end if;

  return true;
end;
$$;

revoke all on function public.get_demo_assistant(text, uuid) from public;
revoke all on function public.log_demo_assistant_message(text, uuid, text, text, text) from public;
grant execute on function public.get_demo_assistant(text, uuid) to anon, authenticated;
grant execute on function public.log_demo_assistant_message(text, uuid, text, text, text) to anon, authenticated;
