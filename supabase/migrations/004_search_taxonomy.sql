-- 004: Κατηγορία Google & τοποθεσία αναζήτησης ανά lead
-- (φίλτρα / ομαδοποίηση στο pipeline: «Κομμωτήρια · Λάρισα»).

alter table public.leads
  add column if not exists place_type text
    check (place_type is null or place_type ~ '^[a-z0-9_]{2,60}$'),
  add column if not exists search_location text
    check (search_location is null or char_length(search_location) <= 160);

create index if not exists idx_leads_ws_place_type on public.leads (workspace_id, place_type);
create index if not exists idx_leads_ws_city       on public.leads (workspace_id, city);
create index if not exists idx_leads_ws_search_loc on public.leads (workspace_id, search_location);

-- Παλιά leads από Places: ο κύριος τύπος υπάρχει ήδη στο raw.types
update public.leads
   set place_type = raw -> 'types' ->> 0
 where place_type is null
   and provider = 'places_api'
   and jsonb_typeof(raw -> 'types') = 'array'
   and (raw -> 'types' ->> 0) ~ '^[a-z0-9_]{2,60}$';
