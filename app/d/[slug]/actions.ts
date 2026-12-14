"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ChangeRequestInputSchema } from "@/types/domain";

export interface ChangeRequestState {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
}

export async function submitChangeRequestAction(
  _prev: ChangeRequestState,
  formData: FormData,
): Promise<ChangeRequestState> {
  // Honeypot: τα bots συμπληρώνουν το κρυφό πεδίο — απαντάμε «επιτυχία» χωρίς αποθήκευση.
  if (String(formData.get("website") ?? "").length > 0) {
    return {
      status: "success",
      message: "Ευχαριστούμε! Λάβαμε το μήνυμά σας.",
    };
  }

  const parsed = ChangeRequestInputSchema.safeParse({
    slug: formData.get("slug"),
    requestType: formData.get("requestType") || "changes",
    name: formData.get("name") || undefined,
    phone: formData.get("phone") || undefined,
    email: formData.get("email") || undefined,
    message: formData.get("message"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues)
      fieldErrors[issue.path.join(".")] ??= issue.message;
    return {
      status: "error",
      message: "Έλεγξε τα στοιχεία της φόρμας.",
      fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("submit_demo_change_request", {
    p_slug: parsed.data.slug,
    p_message: parsed.data.message,
    p_request_type: parsed.data.requestType,
    p_requester_name: parsed.data.name ?? null,
    p_requester_phone: parsed.data.phone ?? null,
    p_requester_email: parsed.data.email || null,
  });

  if (error) {
    if (error.code === "P0001") {
      return {
        status: "error",
        message:
          "Έχουν σταλεί πολλά μηνύματα πρόσφατα. Δοκιμάστε ξανά σε λίγο ή καλέστε μας.",
      };
    }
    console.error("[demo] change request failed", error);
    return {
      status: "error",
      message: "Δεν ήταν δυνατή η αποστολή. Δοκιμάστε ξανά.",
    };
  }

  return {
    status: "success",
    message:
      "Ευχαριστούμε! Λάβαμε το μήνυμά σας και θα επικοινωνήσουμε σύντομα.",
  };
}
