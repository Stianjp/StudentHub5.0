import type { EventAddon } from "@/lib/event-order";
import { NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail } from "@/lib/resend";
const scope = z.object({
  companyId: z.string().uuid(),
  eventId: z.string().uuid(),
});
const inputSchema = z.discriminatedUnion("action", [
  scope.extend({
    action: z.literal("issue"),
    name: z.string().trim().min(2).max(160),
    email: z.string().email(),
  }),
  scope.extend({
    action: z.literal("request"),
    id: z.string().uuid(),
    addonId: z.string().uuid(),
    quantity: z.number().int().min(1).max(100),
    billingReference: z.string().max(300),
    expectedUnitPrice: z.number().int().min(0),
  }),
]);
async function context(request: Request, companyId: string) {
  const db = await createServerSupabaseClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return null;
  const { data: member } = await db
    .from("company_users")
    .select("company_id")
    .eq("company_id", companyId)
    .eq("user_id", user.id)
    .not("approved_at", "is", null)
    .maybeSingle();
  return member ? { db, user } : null;
}
async function prices(eventId: string, companyId: string) {
  const db = createAdminSupabaseClient();
  const { data: application } = await db
    .from("event_registration_applications")
    .select("approved_package_id")
    .eq("event_id", eventId)
    .eq("company_id", companyId)
    .eq("status", "approved")
    .maybeSingle();
  const { data: pkg } = application?.approved_package_id
    ? await db
        .from("event_registration_packages")
        .select("package_key")
        .eq("id", application.approved_package_id)
        .maybeSingle()
    : { data: null };
  const { data: addons, error } = await db
    .from("event_addons")
    .select("*")
    .eq("event_id", eventId)
    .eq("kind", "attendee_ticket")
    .eq("is_active", true);
  if (error) throw error;
  return ((addons ?? []) as EventAddon[]).flatMap((addon) => {
    const option = pkg?.package_key
      ? addon.package_options?.[pkg.package_key]
      : undefined;
    const price = addon.package_options
      ? option?.price_ore
      : addon.unit_price_ore;
    return typeof price === "number" && (!option || option.max_quantity > 0)
      ? [
          {
            id: addon.id,
            name: addon.name,
            price,
            max: Math.min(
              100,
              option?.max_quantity ?? addon.max_quantity ?? 100,
            ),
          },
        ]
      : [];
  });
}
export async function GET(request: Request) {
  const parsed = scope.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: "Ugyldig arrangement." },
      { status: 400 },
    );
  const ctx = await context(request, parsed.data.companyId);
  if (!ctx)
    return NextResponse.json(
      { error: "Godkjent bedriftstilgang kreves." },
      { status: 403 },
    );
  const { eventId, companyId } = parsed.data;
  const [
    { data: tickets, error },
    { data: requests, error: requestError },
    options,
  ] = await Promise.all([
    ctx.db
      .from("event_tickets")
      .select("*")
      .eq("event_id", eventId)
      .eq("company_id", companyId),
    ctx.db
      .from("partner_ticket_requests")
      .select("*")
      .eq("event_id", eventId)
      .eq("company_id", companyId),
    prices(eventId, companyId),
  ]);
  if (error || requestError)
    return NextResponse.json(
      { error: "Kunne ikke hente billetter." },
      { status: 500 },
    );
  return NextResponse.json(
    {
      tickets: await Promise.all(
        (tickets ?? []).map(async (t: { ticket_number: string }) => ({
          ...t,
          qr: await QRCode.toDataURL(t.ticket_number, {
            width: 280,
            margin: 4,
          }),
        })),
      ),
      requests,
      options,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(request: Request) {
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Kontroller feltene." }, { status: 400 });
  const input = parsed.data;
  const ctx = await context(request, input.companyId);
  if (!ctx)
    return NextResponse.json(
      { error: "Godkjent bedriftstilgang kreves." },
      { status: 403 },
    );
  const admin = createAdminSupabaseClient();
  if (input.action === "issue") {
    const { data: ticket, error } = await admin.rpc("issue_partner_ticket", {
      p_user_id: ctx.user.id,
      p_event_id: input.eventId,
      p_company_id: input.companyId,
      p_name: input.name,
      p_email: input.email,
    });
    if (error)
      return NextResponse.json({ error: error.message }, { status: 409 });
    const sent = await sendTransactionalEmail({
      to: input.email,
      subject: "Din Oslo Student Hub-billett",
      html: "<p>Din personlige QR-billett ligger vedlagt.</p>",
      type: "osh_partner_ticket",
      supabase: admin,
      payload: { ticketId: ticket.id },
      attachments: [
        {
          filename: "osh-billett.png",
          content: await QRCode.toBuffer(ticket.ticket_number, {
            width: 400,
            margin: 4,
          }),
          contentType: "image/png",
        },
      ],
    });
    return NextResponse.json({
      ticket,
      emailSent: sent.status === "sent" && Boolean(sent.providerMessageId),
    });
  }
  const option = (await prices(input.eventId, input.companyId)).find(
    (o) => o.id === input.addonId,
  );
  if (
    !option ||
    option.price !== input.expectedUnitPrice ||
    input.quantity > option.max
  )
    return NextResponse.json(
      {
        error:
          "Prisen eller tilgjengeligheten har endret seg. Last siden på nytt.",
      },
      { status: 409 },
    );
  const { error } = await admin
    .from("partner_ticket_requests")
    .upsert(
      {
        id: input.id,
        event_id: input.eventId,
        company_id: input.companyId,
        requested_by: ctx.user.id,
        quantity: input.quantity,
        unit_price_ore: option.price,
        addon_id: option.id,
        billing_reference: input.billingReference,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
  return NextResponse.json(
    error ? { error: "Kunne ikke sende forespørselen." } : { ok: true },
    { status: error ? 500 : 200 },
  );
}
