import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
export async function createSc27Database() {
  const db = new PGlite();
  await db.exec(`
 create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function public.is_admin(uuid) returns boolean language sql as $$select false$$;
 create table events(id uuid primary key default gen_random_uuid(),name text,slug text unique,description text,starts_at timestamptz not null,ends_at timestamptz not null,location text,registration_form_url text,is_active boolean default true);
 create table event_registration_campaigns(id uuid primary key default gen_random_uuid(),event_id uuid references events(id),slug text unique,public_title text,public_description text,floorplan_image_path text,email_group_prefix text,is_published boolean default false,opens_at timestamptz,closes_at timestamptz);
 create table event_registration_packages(id uuid primary key default gen_random_uuid(),campaign_id uuid references event_registration_campaigns(id),package_key text,public_name text,description text,mapped_package text,internal_capacity integer,is_active boolean default true,sort_order int default 0,unique(campaign_id,package_key));
 create table event_companies(id uuid primary key default gen_random_uuid(),company_id uuid,event_id uuid,package text,can_publish_jobs boolean,can_publish_thesis boolean,can_view_leads boolean,can_view_roi boolean,extra_attendee_tickets integer default 0);
 create table event_registration_applications(id uuid primary key default gen_random_uuid(),company_id uuid,org_number text,event_company_id uuid,campaign_id uuid,event_id uuid,requested_package_id uuid,approved_package_id uuid,requested_stand_id uuid,approved_stand_id uuid,status text default 'pending',candidate_fields text[] default '{}',candidate_fields_other text,approved_at timestamptz);
 create table event_tickets(id uuid primary key default gen_random_uuid(),event_id uuid,company_id uuid,student_id uuid);
 create table company_opportunities(id uuid primary key default gen_random_uuid(),company_id uuid,opportunity_type text,is_published boolean);
 create table students(id uuid primary key default gen_random_uuid(),user_id uuid);
 create table companies(id uuid primary key default gen_random_uuid(),user_id uuid);
 create table leads(id uuid primary key default gen_random_uuid(),company_id uuid,student_id uuid,event_id uuid);
 create table consents(id uuid primary key default gen_random_uuid(),company_id uuid,student_id uuid,event_id uuid,consent boolean);
 alter table leads enable row level security;
 alter table consents enable row level security;
 create policy "Test base lead access" on leads for select to authenticated using(true);
 create policy "Test base consent access" on consents for select to authenticated using(true);
 grant select on leads,consents to authenticated;
 create table company_users(company_id uuid,user_id uuid,approved_at timestamptz);
 alter table event_registration_campaigns enable row level security;
 alter table event_registration_packages enable row level security;
 create policy "EventRegistrationCampaigns: public read published" on event_registration_campaigns for select using (true);
 create policy "EventRegistrationPackages: public read published" on event_registration_packages for select using (true);
 create policy "EventCompanies: select by member" on event_companies for select using (true);
 create policy "EventCompanies: update by member" on event_companies for update using (true);
 grant select on events,event_registration_campaigns,event_registration_packages to anon;
 `);
  await db.exec(
    readFileSync(
      "supabase/migrations/20261020171349_event_catalog_and_placement.sql",
      "utf8",
    ),
  );
  const migration = readFileSync(
    "supabase/migrations/20261126184542_student_connect_2027.sql",
    "utf8",
  );
  await db.exec(migration);
  await db.exec(readFileSync("supabase/migrations/20261129190155_hide_sc27_catalog_until_registration_opens.sql", "utf8"));
  return db;
}
