import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { requireSupabaseEnv } from "@/lib/env";

/**
 * Supabase client για Server Components, Server Actions και Route Handlers.
 * Νέο client ανά request (απαίτηση του @supabase/ssr).
 */
export async function createSupabaseServerClient() {
  // Πρώτα τα cookies: έτσι η διαδρομή είναι πάντα δυναμική (ποτέ prerender στο build).
  const cookieStore = await cookies();
  const { url, anonKey } = requireSupabaseEnv();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Κλήση από Server Component: τα cookies δεν γράφονται εδώ —
          // το proxy.ts ανανεώνει το session σε κάθε request.
        }
      },
    },
  });
}
