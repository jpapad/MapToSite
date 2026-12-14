-- =============================================================================
-- Αναίρεση του 005_ai_assistant.sql
-- Επαναφέρει τη βάση όπως ήταν πριν. ΠΡΟΣΟΧΗ: σβήνει τις συνομιλίες του βοηθού.
-- Τρέξ' το στον SQL Editor του Supabase μόνο αν θέλεις να αφαιρέσεις εντελώς τη λειτουργία.
-- =============================================================================

drop function if exists public.log_demo_assistant_message(text, uuid, text, text, text);
drop function if exists public.get_demo_assistant(text, uuid);
drop table if exists public.demo_assistant_messages;

alter table public.workspaces
  drop column if exists assistant_enabled,
  drop column if exists assistant_notes,
  drop column if exists reply_assistant_enabled;
