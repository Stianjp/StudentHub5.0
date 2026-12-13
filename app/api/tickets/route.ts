import { NextResponse } from "next/server";
import { z } from "zod";
import type { TableRow } from "@/lib/types/database";
import QRCode from "qrcode";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail } from "@/lib/resend";
const requestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reserve"),
    eventId: z.string().uuid(),
    companyIds: z.array(z.string().uuid()).min(1).max(200),
  }),
  z.object({ action: z.literal("cancel"), ticketId: z.string().uuid() }),
  z.object({ action: z.literal("email"), ticketId: z.string().uuid() }),
]);
export async function GET() {
  const db = await createServerSupabaseClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user)
    return NextResponse.json(
      { error: "Logg inn for å se billettene dine." },
      { status: 401 },
    );
  const { data: student } = await db
    .from("students")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!student) return NextResponse.json({ tickets: [] });
  const { data, error } = await db
    .from("event_tickets")
    .select("*, event:events(name,starts_at,location)")
    .eq("student_id", student.id)
    .order("created_at", { ascending: false });
  if (error)
    return NextResponse.json(
      { error: "Kunne ikke hente billetter." },
      { status: 500 },
    );
  const tickets = await Promise.all(
    (
      (data ?? []) as Array<
        TableRow<"event_tickets"> & {
          event: {
            name: string;
            starts_at: string | null;
            location: string | null;
          } | null;
        }
      >
    ).map(async (ticket) => ({
      ...ticket,
      qr: await QRCode.toDataURL(ticket.ticket_number, {
        width: 280,
        margin: 4,
      }),
    })),
  );
  return NextResponse.json(
    { tickets },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function POST(request: Request) {
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return NextResponse.json(
      { error: "Kontroller billettvalgene." },
      { status: 400 },
    );
  const db = await createServerSupabaseClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user)
    return NextResponse.json({ error: "Logg inn på nytt." }, { status: 401 });
  const admin = createAdminSupabaseClient();
  const action = input.data;
  if (action.action === "cancel") {
    const { error } = await admin.rpc("cancel_personal_ticket", {
      p_user_id: user.id,
      p_ticket_id: action.ticketId,
    });
    return NextResponse.json(
      error
        ? {
            error:
              "Billetten kan ikke avbestilles. Den kan allerede være brukt.",
          }
        : { ok: true },
      { status: error ? 409 : 200 },
    );
  }
  if (action.action === "reserve") {
    const { data, error } = await admin.rpc("reserve_personal_ticket", {
      p_user_id: user.id,
      p_event_id: action.eventId,
      p_company_ids: action.companyIds,
    });
    if (error)
      return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ ticket: data });
  }
  const { data: student } = await db
    .from("students")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!student)
    return NextResponse.json({ error: "Fant ikke profilen." }, { status: 404 });
  const { data: ticket } = await db
    .from("event_tickets")
    .select("*")
    .eq("id", action.ticketId)
    .eq("student_id", student.id)
    .eq("status", "active")
    .maybeSingle();
  if (!ticket || !user.email)
    return NextResponse.json(
      { error: "Fant ikke en aktiv billett." },
      { status: 404 },
    );
  try {
    const png = await QRCode.toBuffer(ticket.ticket_number, {
      width: 400,
      margin: 4,
    });
    const sent = await sendTransactionalEmail({
      to: user.email,
      subject: "Din billett fra Oslo Student Hub",
      html: '<p>Billetten din er klar. QR-koden ligger vedlagt.</p><p><a href="https://student.oslostudenthub.no/student/events">Se mine billetter</a></p>',
      type: "osh_ticket",
      payload: { ticketId: ticket.id },
      attachments: [
        { filename: "osh-billett.png", content: png, contentType: "image/png" },
      ],
      supabase: admin,
    });
    if (sent.status !== "sent" || !sent.providerMessageId)
      throw new Error("Email not sent");
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      {
        error:
          "Billetten er lagret, men e-posten kunne ikke sendes. Prøv igjen.",
      },
      { status: 503 },
    );
  }
}
