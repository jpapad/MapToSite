# MapToSite Studio

Εργαλείο για web studios: βρίσκει τοπικές επιχειρήσεις στο Google Maps χωρίς website, φτιάχνει εξατομικευμένο demo site από τα στοιχεία και τις κριτικές τους, και οργανώνει outreach, pipeline και συνδρομές (MRR).

**Stack:** Next.js 16 (App Router) · TypeScript strict · Tailwind v4 · Supabase (Postgres + RLS + Auth) · Zod 4 · Anthropic SDK (προαιρετικά).

## Γρήγορη εκκίνηση

```bash
npm install
cp .env.example .env.local   # συμπλήρωσε Supabase URL + anon key
npm run dev
```

1. Στο Supabase SQL editor τρέξε με τη σειρά:
   - `supabase/migrations/001_init.sql`
   - `supabase/migrations/002_photo_refs.sql`
2. Στο Supabase Auth → URL Configuration πρόσθεσε `http://localhost:3000/auth/confirm` στα Redirect URLs.
3. Άνοιξε `http://localhost:3000` → εγγραφή → δημιουργία workspace → Lead Hunter.

Χωρίς κλειδιά, ο Lead Hunter και ο generator τρέχουν σε **mock mode**: ντετερμινιστικά δεδομένα με ψεύτικα τηλέφωνα `690 000 0xxx`. Στο production τα mock providers δεν ενεργοποιούνται ποτέ σιωπηλά· αν λείπει κλειδί, η εφαρμογή βγάζει σφάλμα.

## Μεταβλητές περιβάλλοντος

| Μεταβλητή | Περιγραφή |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Υποχρεωτικά. Χωρίς αυτά κάθε σελίδα ανακατευθύνει στο `/setup`. |
| `NEXT_PUBLIC_APP_URL` | Base URL για τα links των demos. Το workspace μπορεί να το αλλάξει στις Ρυθμίσεις. |
| `VISITOR_HASH_SALT` | Salt για το ανώνυμο ημερήσιο hash επισκεπτών (μέτρηση μοναδικών προβολών). |
| `LEAD_PROVIDER` | `mock` \| `places_api` \| `outscraper` |
| `GOOGLE_PLACES_API_KEY` | Places API (New). Μένει μόνο στον server· οι φωτογραφίες σερβίρονται μέσω `/api/photos`. |
| `OUTSCRAPER_API_KEY` | Εναλλακτικός provider. |
| `AI_PROVIDER` | `mock` (κανόνες) \| `anthropic` (LLM copy πάνω από το rule-based draft) |
| `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_EFFORT` | Προεπιλογή `claude-opus-5-5`, effort `low`, με server-side fallbacks σε refusal. |

## Modules

| Διαδρομή | Τι κάνει |
|---|---|
| `/` | Επισκόπηση: MRR/ARR, leads ανά στάδιο, follow-ups, αιτήματα, δραστηριότητα demos |
| `/hunter` | Αναζήτηση επιχειρήσεων (κατηγορία + πόλη), φίλτρα, scoring, μαζική αποθήκευση με dedupe |
| `/demos`, `/demos/[leadId]` | Demo Studio: δημιουργία (rule-based ή AI), επεξεργασία ανά ενότητα, live preview, δημοσίευση |
| `/d/[slug]` | Δημόσιο demo (noindex), tracking προβολών και CTA, φόρμα «Ζήτησε αλλαγές» |
| `/pipeline` | Kanban CRM, outreach drawer (WhatsApp/Viber/Email/Τηλέφωνο), ιστορικό, follow-ups +3 εργάσιμες |
| `/clients` | Συνδρομές, checklist παράδοσης, domain/DNS/SSL, MRR |
| `/settings` | Προεπιλογές workspace και μέλη |

### Βασικοί κανόνες σχεδιασμού

- **Multi-tenant:** κάθε πίνακας έχει `workspace_id` με RLS. Τα composite FKs εμποδίζουν αναφορές μεταξύ workspaces. Ο ρόλος `anon` έχει πρόσβαση μόνο σε 4 RPCs.
- **Το LLM δεν γράφει ποτέ HTML.** Παράγει μόνο copy, που επικυρώνεται με Zod και συγχωνεύεται στο `DemoContentJSON`. Το demo το αποδίδουν σταθερά templates ανά preset.
- **Αυτόματες μεταβάσεις σταδίων (triggers):**
  - δημοσίευση → `demo_ready`
  - outreach → `contacted`
  - προβολή → `viewed_demo`
  - αίτημα ή «ενδιαφέρεται» → `negotiating`
  - `won` → συνδρομή `pending_launch`
- **Opt-out:** «Δεν ενδιαφέρεται» ή `do_not_contact` μπλοκάρει κάθε νέο μήνυμα.

## Εντολές

```bash
npm run dev
npm run build
npx next typegen && npx tsc --noEmit   # μετά από νέα routes
npm run lint
```
