-- =============================================================================
-- MapToSite Studio — 003_competitors.sql
-- Στιγμιότυπο ανταγωνισμού ανά lead: πόσες κοντινές επιχειρήσεις του ίδιου
-- κλάδου έχουν ήδη website (επιχείρημα πώλησης στο outreach).
-- =============================================================================

alter table public.leads
  add column if not exists competitor_snapshot jsonb
  check (competitor_snapshot is null or jsonb_typeof(competitor_snapshot) = 'object');
