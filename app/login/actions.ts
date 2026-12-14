"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { safeNextPath } from "@/lib/actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getRequestOrigin } from "@/lib/urls";

export interface AuthFormState {
  error?: string;
  message?: string;
}

const CredentialsSchema = z.object({
  email: z.email("Μη έγκυρο email"),
  password: z.string().min(8, "Ο κωδικός πρέπει να έχει τουλάχιστον 8 χαρακτήρες"),
});

export async function signInAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = CredentialsSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      error:
        error.code === "email_not_confirmed"
          ? "Επιβεβαίωσε πρώτα το email σου από τον σύνδεσμο που σου στείλαμε."
          : "Λάθος email ή κωδικός.",
    };
  }
  redirect(safeNextPath(formData.get("next")));
}

export async function signUpAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = CredentialsSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const supabase = await createSupabaseServerClient();
  const origin = await getRequestOrigin();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: { emailRedirectTo: `${origin}/auth/confirm?next=/onboarding` },
  });
  if (error) {
    return { error: error.code === "user_already_exists" ? "Υπάρχει ήδη λογαριασμός με αυτό το email." : error.message };
  }
  if (data.session) redirect("/onboarding");
  return { message: "Σου στείλαμε email επιβεβαίωσης. Άνοιξε τον σύνδεσμο για να ολοκληρωθεί η εγγραφή." };
}

export async function magicLinkAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = z.email("Μη έγκυρο email").safeParse(formData.get("email"));
  if (!email.success) return { error: email.error.issues[0]?.message };

  const supabase = await createSupabaseServerClient();
  const origin = await getRequestOrigin();
  const next = safeNextPath(formData.get("next"));
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}`, shouldCreateUser: true },
  });
  if (error) return { error: "Δεν ήταν δυνατή η αποστολή. Δοκίμασε ξανά σε λίγο." };
  return { message: "Σου στείλαμε σύνδεσμο σύνδεσης στο email σου." };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
