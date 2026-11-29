"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function savePitchReview(form: FormData) {
  await requireRole("admin");
  const id = z.string().uuid().parse(form.get("applicationId"));
  const db = createAdminSupabaseClient();
  const { data: application, error } = await db
    .from("event_registration_applications")
    .select("id,event_id,campaign_id,marathon_track,case_title")
    .eq("id", id)
    .single();
  if (error) throw error;
  const returnTo = `/admin/events/${application.event_id}/registration/${application.campaign_id}/applications/${id}`;
  let message: string | null = null;
  try {
    const status = z.enum(["pending", "approved", "rejected"]);
    const { error: updateError } = await db
      .from("event_registration_applications")
      .update({
        marathon_status: application.marathon_track
          ? status.parse(form.get("marathonStatus"))
          : "not_requested",
        case_status: application.case_title
          ? status.parse(form.get("caseStatus"))
          : "not_requested",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id")
      .single();
    if (updateError) throw updateError;
  } catch (error) {
    message =
      error && typeof error === "object" && "message" in error
        ? String(error.message)
        : "Kunne ikke lagre pitchvurderingen.";
  }
  revalidatePath(returnTo);
  revalidatePath(
    `/admin/events/${application.event_id}/registration/${application.campaign_id}`,
  );
  redirect(
    `${returnTo}?${message ? `error=${encodeURIComponent(message)}` : "saved=1"}`,
  );
}
