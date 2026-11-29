import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, expect, it } from "vitest";
import { createSc27Database } from "../support/sc27-database.mjs";
import {
  buildOrder,
  type EventAddon,
  type OrderPackage,
} from "@/lib/event-order";

let db: PGlite;
let eventId: string;
let campaignId: string;
let packages: (OrderPackage & { package_key: string })[];
let addons: EventAddon[];
beforeAll(async () => {
  db = await createSc27Database();
  eventId = (
    await db.query<{ id: string }>(
      "select id from events where slug='student-connect-2027'",
    )
  ).rows[0].id;
  campaignId = (
    await db.query<{ id: string }>(
      "select id from event_registration_campaigns where event_id=$1",
      [eventId],
    )
  ).rows[0].id;
  packages = (
    await db.query<(typeof packages)[number]>(
      "select * from event_registration_packages where campaign_id=$1 order by sort_order",
      [campaignId],
    )
  ).rows;
  addons = (
    await db.query<EventAddon>("select * from event_addons where event_id=$1", [
      eventId,
    ])
  ).rows;
}, 30000);
afterAll(async () => {
  await db?.close();
});

async function submit(
  pkg = packages[0],
  pitch = true,
  companyId = crypto.randomUUID(),
) {
  const bundle = addons.find((a) => a.code === "pitch")!;
  const order = buildOrder(pkg, addons, pitch ? { [bundle.id]: 1 } : {});
  const result = await db.query<{ id: string }>(
    `insert into event_registration_applications(campaign_id,event_id,company_id,requested_package_id,order_snapshot,marathon_track,marathon_status,case_title,case_description,case_status) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
    [
      campaignId,
      eventId,
      companyId,
      pkg.id,
      JSON.stringify(order),
      pitch ? "it-technology" : null,
      pitch ? "pending" : "not_requested",
      pitch ? "A real engineering project" : null,
      pitch
        ? "A sufficiently detailed project description for the review team."
        : null,
      pitch ? "pending" : "not_requested",
    ],
  );
  return result.rows[0].id;
}
it("publishes a readable preview without a fake date, an open registration or public machine drafts", async () => {
  const e = (await db.query("select * from events where id=$1", [eventId]))
    .rows[0];
  expect(e.starts_at).toBeNull();
  expect(e.timing_label).toBe("Mid or late October 2027");
  expect(e.student_registration_open).toBe(false);
  await db.exec("set role anon");
  expect(
    (await db.query("select * from event_registration_campaigns")).rows,
  ).toHaveLength(1);
  expect(
    (await db.query("select * from event_registration_packages")).rows,
  ).toHaveLength(0);
  expect((await db.query("select * from event_addons")).rows).toHaveLength(0);
  expect(
    (
      await db.query(
        "select * from event_addons where code in ('popcorn','soft-serve','slush')",
      )
    ).rows,
  ).toHaveLength(0);
  await db.exec("reset role");
  await expect(submit()).rejects.toThrow(/not available/);
  await expect(
    db.query("insert into event_tickets(event_id) values($1)", [eventId]),
  ).rejects.toThrow(/not available/);
  await expect(
    db.query(
      "update event_registration_campaigns set is_published=true where id=$1",
      [campaignId],
    ),
  ).rejects.toThrow(/eksakt dato/);
});
it("opens only explicitly after time and place are set; validates quotes and reserves only approved pitches", async () => {
  await db.query(
    "update events set starts_at='2027-10-20 08:00Z',ends_at='2027-10-20 16:00Z',location='Confirmed venue' where id=$1",
    [eventId],
  );
  await db.query(
    "update event_registration_campaigns set is_published=true where id=$1",
    [campaignId],
  );
  await db.exec("set role anon");
  expect((await db.query("select * from event_registration_packages")).rows).toHaveLength(3);
  expect((await db.query("select * from event_addons where is_active")).rows.length).toBeGreaterThan(0);
  await db.exec("reset role");
  const id = await submit();
  await db.query(
    "update event_registration_applications set status='approved',approved_package_id=requested_package_id where id=$1",
    [id],
  );
  await db.query(
    "update event_registration_applications set marathon_status='approved',case_status='rejected' where id=$1",
    [id],
  );
  let order = (
    await db.query<{
      settled_order_snapshot: { totalOre: number; pendingTotalOre: number };
    }>(
      "select settled_order_snapshot from event_registration_applications where id=$1",
      [id],
    )
  ).rows[0].settled_order_snapshot;
  expect(order.totalOre).toBe(2050000);
  expect(order.pendingTotalOre).toBe(0);
  await db.query(
    "update event_registration_applications set marathon_status='rejected' where id=$1",
    [id],
  );
  order = (
    await db.query<{ settled_order_snapshot: typeof order }>(
      "select settled_order_snapshot from event_registration_applications where id=$1",
      [id],
    )
  ).rows[0].settled_order_snapshot;
  expect(order.totalOre).toBe(1850000);
  await expect(
    db.query(
      "update event_registration_applications set order_snapshot=jsonb_set(order_snapshot,'{totalOre}','1') where id=$1",
      [id],
    ),
  ).rejects.toThrow(/immutable/);
  const bad = buildOrder(packages[0], addons, {});
  bad.totalOre = 1;
  await expect(
    db.query(
      "insert into event_registration_applications(campaign_id,event_id,requested_package_id,order_snapshot) values($1,$2,$3,$4)",
      [campaignId, eventId, packages[0].id, JSON.stringify(bad)],
    ),
  ).rejects.toThrow(/Invalid order total/);
});
it("caps each track at ten, allows idempotent approval, and releases withdrawn capacity", async () => {
  const ids = [];
  for (let i = 0; i < 11; i++) ids.push(await submit(packages[1]));
  for (const id of ids.slice(0, 10))
    await db.query(
      "update event_registration_applications set status='approved',approved_package_id=requested_package_id,marathon_status='approved' where id=$1",
      [id],
    );
  await db.query(
    "update event_registration_applications set marathon_status='approved' where id=$1",
    [ids[0]],
  );
  await expect(
    db.query(
      "update event_registration_applications set status='approved',approved_package_id=requested_package_id,marathon_status='approved' where id=$1",
      [ids[10]],
    ),
  ).rejects.toThrow(/full/);
  await db.query(
    "update event_registration_applications set marathon_status='rejected' where id=$1",
    [ids[0]],
  );
  await db.query(
    "update event_registration_applications set status='approved',approved_package_id=requested_package_id,marathon_status='approved' where id=$1",
    [ids[10]],
  );
  expect(
    (
      await db.query<{ n: number }>(
        "select count(*)::int n from event_registration_applications where marathon_status='approved'",
      )
    ).rows[0].n,
  ).toBe(10);
});
it("grants Platinum only six staff and explicit, expiring publishing benefits after approval", async () => {
  const companyId = crypto.randomUUID();
  const registration = (
    await db.query<{ id: string }>(
      "insert into event_companies(company_id,event_id,package) values($1,$2,'platinum') returning id",
      [companyId, eventId],
    )
  ).rows[0].id;
  const id = await submit(packages[2], false, companyId);
  await db.query(
    "update event_registration_applications set event_company_id=$1 where id=$2",
    [registration, id],
  );
  expect(
    (
      await db.query("select * from event_companies where id=$1", [
        registration,
      ])
    ).rows[0].benefits_approved,
  ).toBe(false);
  await db.query(
    "update event_registration_applications set status='approved',approved_package_id=requested_package_id where id=$1",
    [id],
  );
  const ec = (
    await db.query("select * from event_companies where id=$1", [registration])
  ).rows[0];
  expect(ec.ordered_attendee_tickets).toBe(6);
  expect(ec.can_publish_jobs).toBe(true);
  expect(ec.can_publish_thesis).toBe(true);
  expect(ec.can_view_leads).toBe(true);
  expect(new Date(ec.publishing_until as string).toISOString()).toBe(
    "2027-12-31T23:00:00.000Z",
  );
});

it("prices the seeded package/add-on matrix and counts every catering variant as a person", () => {
  const find = (code: string) => addons.find((a) => a.code === code)!;
  const full = find("staff-full"),
    drinks = find("staff-drinks"),
    only = find("staff-only"),
    width = find("width"),
    publishing = find("publishing"),
    pitch = find("pitch");
  const first = buildOrder(packages[0], addons, {
    [full.id]: 1,
    [drinks.id]: 1,
    [only.id]: 1,
    [publishing.id]: 1,
    [pitch.id]: 1,
  });
  expect(first.totalOre).toBe(2079700);
  expect(first.pendingTotalOre).toBe(200000);
  expect(
    first.lines
      .filter((l) => l.kind === "attendee_ticket")
      .reduce((n, l) => n + l.included + l.extra, 0),
  ).toBe(5);
  const essential = buildOrder(packages[1], addons, {
    [full.id]: 1,
    [drinks.id]: 1,
    [only.id]: 1,
    [width.id]: 1,
    [pitch.id]: 1,
  });
  expect(essential.totalOre).toBe(2999700);
  expect(essential.pendingTotalOre).toBe(100000);
  expect(() => buildOrder(packages[0], addons, { [width.id]: 1 })).toThrow();
  expect(() => buildOrder(packages[1], addons, { [width.id]: 2 })).toThrow();
  expect(() => buildOrder(packages[2], addons, { [full.id]: 1 })).toThrow();
  expect(
    buildOrder(packages[2], addons, { [pitch.id]: 1 }).pendingTotalOre,
  ).toBe(0);
  expect(() =>
    buildOrder(packages[0], addons, {
      [find("pizza-5000").id]: 1,
      [find("pizza-10000").id]: 1,
    }),
  ).toThrow(/one sponsorship/);
  expect(() =>
    buildOrder(packages[0], addons, { [find("popcorn").id]: 1 }),
  ).toThrow();
});
it("preserves catalog-copy compatibility for earlier events", async () => {
  const source = (
    await db.query<{ id: string }>(
      "insert into events(name,slug,starts_at,ends_at) values('Old source','old-source',now(),now()) returning id",
    )
  ).rows[0].id;
  const target = (
    await db.query<{ id: string }>(
      "insert into events(name,slug,starts_at,ends_at) values('Old target','old-target',now(),now()) returning id",
    )
  ).rows[0].id;
  const sc = (
    await db.query<{ id: string }>(
      "insert into event_registration_campaigns(event_id,slug) values($1,'old-source') returning id",
      [source],
    )
  ).rows[0].id;
  const tc = (
    await db.query<{ id: string }>(
      "insert into event_registration_campaigns(event_id,slug) values($1,'old-target') returning id",
      [target],
    )
  ).rows[0].id;
  await db.query(
    "insert into event_registration_packages(campaign_id,package_key,public_name,mapped_package,price_ore) values($1,'standard','Standard','standard',100)",
    [sc],
  );
  await db.query("select copy_event_catalog($1,$2)", [sc, tc]);
  expect(
    (
      await db.query(
        "select * from event_registration_packages where campaign_id=$1",
        [tc],
      )
    ).rows,
  ).toHaveLength(1);
});

it("protects SC27 contacts on direct reads using this event's consent and approved company benefits", async () => {
  const owner = crypto.randomUUID();
  const company = crypto.randomUUID();
  const student = crypto.randomUUID();
  await db.query("insert into companies(id,user_id) values($1,$2)", [
    company,
    owner,
  ]);
  await db.query("insert into students(id) values($1)", [student]);
  await db.query(
    "insert into event_companies(company_id,event_id,package) values($1,$2,'platinum')",
    [company, eventId],
  );
  await db.query(
    "insert into leads(company_id,event_id,student_id) values($1,$2,$3)",
    [company, eventId, student],
  );
  await db.query(
    "insert into consents(company_id,event_id,student_id,consent) values($1,null,$2,true)",
    [company, student],
  );
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    owner,
  ]);
  const visible = async () => {
    await db.exec("set role authenticated");
    try {
      return (
        await db.query("select * from leads where company_id=$1", [company])
      ).rows;
    } finally {
      await db.exec("reset role");
    }
  };
  expect(await visible()).toHaveLength(0);
  await db.query(
    "update event_companies set benefits_approved=true,can_view_leads=true where company_id=$1",
    [company],
  );
  expect(await visible()).toHaveLength(0);
  await db.query("update consents set event_id=$1 where company_id=$2", [
    eventId,
    company,
  ]);
  expect(await visible()).toHaveLength(1);
  await db.query("update consents set consent=false where company_id=$1", [
    company,
  ]);
  expect(await visible()).toHaveLength(0);
  await db.exec("reset request.jwt.claim.sub");
});
