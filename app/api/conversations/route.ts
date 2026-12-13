import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { z } from "zod";
import { conversationSchema } from "@/lib/conversations";
import { createServerSupabaseClient } from "@/lib/supabase/server";
const scopeSchema = z.object({
  companyId: z.string().uuid(),
  eventId: z.string().uuid(),
});
export async function GET(request: Request) {
  const scope = scopeSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!scope.success)
    return NextResponse.json(
      { error: "Ugyldig arrangement eller bedrift." },
      { status: 400 },
    );
  const db = await createServerSupabaseClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Logg inn på nytt." }, { status: 401 });
  const { data: member, error: memberError } = await db
    .from("company_users")
    .select("company_id")
    .eq("company_id", scope.data.companyId)
    .eq("user_id", user.id)
    .not("approved_at", "is", null)
    .maybeSingle();
  if (memberError || !member)
    return NextResponse.json(
      { error: "Ingen godkjent bedriftstilgang." },
      { status: 403 },
    );
  const [metrics, interests] = await Promise.all([
    db.rpc("stand_conversation_metrics", {
      p_company_id: scope.data.companyId,
      p_event_id: scope.data.eventId,
    }),
    createAdminSupabaseClient()
      .from("event_student_interests")
      .select("student_id", { count: "exact", head: true })
      .eq("event_id", scope.data.eventId)
      .eq("company_id", scope.data.companyId),
  ]);
  if (metrics.error || interests.error)
    return NextResponse.json(
      { error: "Kunne ikke hente tellingen." },
      { status: 500 },
    );
  return NextResponse.json(
    {
      total: metrics.data?.total ?? 0,
      relevant: metrics.data?.relevant ?? 0,
      interested: interests.count ?? 0,
      spoken: metrics.data?.spoken ?? 0,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(request: Request) {
  const parsed = conversationSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: "Ugyldig registrering." },
      { status: 400 },
    );
  const db = await createServerSupabaseClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user)
    return NextResponse.json(
      { error: "Logg inn på nytt. Registreringen er beholdt på enheten." },
      { status: 401 },
    );
  const item = parsed.data;
  const { error } = await db.rpc("save_stand_conversation", {
    p_id: item.id,
    p_event_id: item.eventId,
    p_company_id: item.companyId,
    p_occurred_at: item.occurredAt,
    p_spoken: item.spoken ?? true,
    p_relevant: item.relevant,
    p_removed: item.removed,
    p_revision: item.revision,
  });
  if (error)
    return NextResponse.json(
      {
        error: "Kunne ikke lagre. Kontroller bedriftstilgangen og prøv igjen.",
      },
      { status: error.code === "42501" ? 403 : 500 },
    );
  return NextResponse.json({ ok: true });
}
