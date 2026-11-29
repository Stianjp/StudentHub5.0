import { createAdminSupabaseClient } from "@/lib/supabase/admin";

/** Run before account creation, uploads, email or other registration side effects. */
export async function assertStudentRegistrationOpen(eventId: string) {
  const { data, error } = await createAdminSupabaseClient()
    .from("events")
    .select("is_active,student_registration_open")
    .eq("id", eventId)
    .maybeSingle();
  if (error) throw error;
  if (!data?.is_active || data.student_registration_open === false)
    throw new Error("Student registration is not available.");
}
