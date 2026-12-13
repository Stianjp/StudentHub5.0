import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
export async function DELETE(request: Request) {
  const input = await request.json().catch(() => null);
  if (input?.confirmation !== "DELETE")
    return NextResponse.json(
      { error: "Bekreft sletting med DELETE." },
      { status: 400 },
    );
  const db = await createServerSupabaseClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Logg inn på nytt." }, { status: 401 });
  const admin = createAdminSupabaseClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError)
    return NextResponse.json(
      { error: "Kunne ikke kontrollere kontoen." },
      { status: 500 },
    );
  if (profile?.role === "admin")
    return NextResponse.json(
      { error: "Administratorkontoer må håndteres av OSH." },
      { status: 403 },
    );
  const { data: student, error: studentError } = await admin
    .from("students")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (studentError)
    return NextResponse.json(
      { error: "Kunne ikke kontrollere profilen." },
      { status: 500 },
    );
  try {
    const token =
      (await db.auth.getSession()).data.session?.access_token;
    if (!token) throw new Error("Missing session");
    const revoked = await admin.auth.admin.signOut(token, "global");
    if (revoked.error) throw revoked.error;
    if (student) {
      const removed = await admin
        .from("event_tickets")
        .delete()
        .eq("student_id", student.id);
      if (removed.error) throw removed.error;
      const deleted = await admin
        .from("students")
        .delete()
        .eq("id", student.id);
      if (deleted.error) throw deleted.error;
    }
    if (user.email) {
      const removed = await admin
        .from("event_tickets")
        .delete()
        .eq("attendee_email", user.email);
      if (removed.error) throw removed.error;
      const logs = await admin
        .from("email_logs")
        .delete()
        .eq("to_email", user.email);
      if (logs.error) throw logs.error;
    }
    const deleted = await admin.auth.admin.deleteUser(user.id);
    if (deleted.error) throw deleted.error;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      {
        error:
          "Slettingen kunne ikke fullføres. Kontakt stian@oslostudenthub.no for hjelp.",
      },
      { status: 500 },
    );
  }
}
