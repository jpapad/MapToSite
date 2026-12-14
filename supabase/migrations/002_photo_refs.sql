-- =============================================================================
-- MapToSite Studio — 002_photo_refs.sql
-- Επιτρέπει στο /api/photos να σερβίρει φωτογραφίες Places σε ανώνυμους
-- επισκέπτες ΜΟΝΟ όταν χρησιμοποιούνται σε δημοσιευμένο demo.
-- =============================================================================

create or replace function public.is_published_photo_ref(p_ref text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_ref ~ '^places/[A-Za-z0-9_-]+/photos/[A-Za-z0-9_-]+$'
     and exists (
       select 1
         from public.demos d
        where d.is_published
          and (
            position(p_ref in d.content::text) > 0
            or position(replace(p_ref, '/', '%2F') in d.content::text) > 0
          )
     );
$$;

revoke all on function public.is_published_photo_ref(text) from public;
grant execute on function public.is_published_photo_ref(text) to anon, authenticated;
