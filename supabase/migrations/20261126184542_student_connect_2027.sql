begin;
alter table public.events alter column starts_at drop not null;
alter table public.events alter column ends_at drop not null;
alter table public.events add column timing_label text, add column student_registration_open boolean not null default true;
alter table public.events add constraint sc27_dates_together check (slug <> 'student-connect-2027' or (starts_at is null and ends_at is null) or (starts_at is not null and ends_at is not null and ends_at > starts_at));
alter table public.event_registration_campaigns add column preview_published boolean not null default false, add column stand_selection_enabled boolean not null default true;
alter table public.event_addons add column code text, add column package_options jsonb, add column max_quantity integer not null default 10000 check (max_quantity between 0 and 10000), add column exclusive_group text, add column capacity integer check(capacity >= 0);
drop index public.event_addons_one_ticket_kind;
create unique index event_addons_code_key on public.event_addons(event_id,code) where code is not null;
alter table public.event_registration_applications
 add column marathon_track text, add column marathon_status text not null default 'not_requested' check(marathon_status in ('not_requested','pending','approved','rejected')),
 add column case_title text, add column case_description text, add column case_status text not null default 'not_requested' check(case_status in ('not_requested','pending','approved','rejected')),
 add column settled_order_snapshot jsonb;
alter table public.event_companies add column catalog_version integer not null default 1, add column benefits_approved boolean not null default false, add column registration_package_name text, add column publishing_until timestamptz;
create table public.event_pitch_tracks (
 event_id uuid not null references public.events(id) on delete cascade,
 track_key text not null check(track_key in ('it-technology','construction-energy','mechanical-electrical-chemistry')),
 capacity integer not null default 10 check(capacity >= 0), primary key(event_id,track_key)
);
alter table public.event_pitch_tracks enable row level security;
revoke all on public.event_pitch_tracks from anon,authenticated;
grant select on public.event_pitch_tracks to authenticated;
grant all on public.event_pitch_tracks to service_role;
create policy "Admins read pitch capacity" on public.event_pitch_tracks for select to authenticated using(public.is_admin(auth.uid()));
create index sc27_pitch_capacity on public.event_registration_applications(event_id,marathon_track) where status='approved' and marathon_status='approved';
create unique index sc27_one_active_org on public.event_registration_applications(campaign_id,org_number) where status in ('pending','approved') and order_snapshot->>'version'='2';
create unique index sc27_one_approved_company on public.event_registration_applications(event_id,company_id) where status='approved' and order_snapshot->>'version'='2';

alter policy "EventRegistrationCampaigns: public read published" on public.event_registration_campaigns
 using ((preview_published or (is_published and (opens_at is null or opens_at <= now()) and (closes_at is null or closes_at >= now()))) and exists(select 1 from public.events e where e.id=event_id and e.is_active));

-- Independent preview publication; preserve the existing registration switch and dates.
create function public.set_event_preview(event_uuid uuid,campaign_uuid uuid,preview boolean) returns void language plpgsql security invoker set search_path=public as $$
begin
 update public.event_registration_campaigns set preview_published=preview where id=campaign_uuid and event_id=event_uuid;
 if not found then raise exception 'Invalid campaign'; end if;
 if preview then update public.events set is_active=true where id=event_uuid; end if;
end $$;
revoke all on function public.set_event_preview(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_event_preview(uuid,uuid,boolean) to service_role;

create function public.guard_sc27_campaign() returns trigger language plpgsql security invoker set search_path=public as $$
declare e public.events;
begin
 if new.slug='student-connect-2027' then
  new.stand_selection_enabled=false; new.floorplan_image_path=null;
  if new.is_published then
   select * into e from public.events where id=new.event_id;
   if e.starts_at is null or e.ends_at is null or nullif(trim(e.location),'') is null then raise exception 'Sett eksakt dato, klokkeslett og sted før påmelding åpnes.'; end if;
  end if;
 end if;
 return new;
end $$;
revoke all on function public.guard_sc27_campaign() from public,anon,authenticated;
create trigger guard_sc27_campaign before insert or update on public.event_registration_campaigns for each row execute function public.guard_sc27_campaign();

create function public.guard_event_ticket_open() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 perform 1 from public.events e where e.id=new.event_id and e.is_active and (
  e.student_registration_open or (new.student_id is null and new.company_id is not null and exists(
   select 1 from public.event_companies ec where ec.event_id=e.id and ec.company_id=new.company_id and ec.catalog_version=2 and ec.benefits_approved
  ))
 ) for share;
 if not found then raise exception 'Student registration is not available.'; end if;
 return new;
end $$;
revoke all on function public.guard_event_ticket_open() from public,anon,authenticated;
create trigger guard_event_ticket_open before insert on public.event_tickets for each row execute function public.guard_event_ticket_open();

create function public.guard_sc27_application() returns trigger language plpgsql security invoker set search_path=public as $$
declare c public.event_registration_campaigns; p public.event_registration_packages; cap integer; used integer; pitch_cost bigint; settled jsonb; line jsonb; lines jsonb := '[]'; total bigint; pending bigint;
begin
 select * into c from public.event_registration_campaigns where id=new.campaign_id;
 if c.slug <> 'student-connect-2027' then return new; end if;
 if new.requested_stand_id is not null or new.approved_stand_id is not null then raise exception 'Stand selection is not available.'; end if;
 if new.order_snapshot->>'version' is distinct from '2' then raise exception 'Choose a valid 2027 order.'; end if;
 if new.marathon_track is not null and not exists(select 1 from public.event_pitch_tracks where event_id=new.event_id and track_key=new.marathon_track) then raise exception 'Choose a valid career marathon track.'; end if;
 if (new.marathon_track is null) <> (new.marathon_status='not_requested') then raise exception 'Invalid marathon status.'; end if;
 if (new.case_title is null) <> (new.case_status='not_requested') then raise exception 'Invalid case status.'; end if;
 if new.case_status <> 'not_requested' and (length(trim(coalesce(new.case_title,''))) not between 3 and 160 or length(trim(coalesce(new.case_description,''))) not between 30 and 5000) then raise exception 'A case application requires a title and project description.'; end if;
 if tg_op='INSERT' then
  if new.status <> 'pending' or new.marathon_status not in ('pending','not_requested') or new.case_status not in ('pending','not_requested') or new.settled_order_snapshot is not null then raise exception 'Invalid initial application status.'; end if;
  if coalesce((select (value->>'extra')::int from jsonb_array_elements(new.order_snapshot->'lines') where value->>'code'='pitch'),0) <> (case when new.marathon_track is not null or new.case_title is not null then 1 else 0 end) then raise exception 'Choose the matching pitch add-on.'; end if;
  return new;
 end if;
 if new.order_snapshot is distinct from old.order_snapshot or new.requested_package_id is distinct from old.requested_package_id or new.campaign_id is distinct from old.campaign_id or new.event_id is distinct from old.event_id then raise exception 'Submitted orders are immutable.'; end if;
 if new.approved_package_id is not null and new.approved_package_id is distinct from new.requested_package_id then raise exception 'A package change requires a new application with a confirmed quote.'; end if;
 if new.status <> 'approved' then
  if new.marathon_status='approved' or new.case_status='approved' then
   if new.status='rejected' then
    if new.marathon_status='approved' then new.marathon_status='rejected'; end if;
    if new.case_status='approved' then new.case_status='rejected'; end if;
   else raise exception 'Approve the company application before approving pitches.'; end if;
  end if;
 end if;
 -- Lock both old and new tracks in deterministic order, also on withdrawal.
 perform 1 from public.event_pitch_tracks where event_id=new.event_id and track_key in (old.marathon_track,new.marathon_track) order by track_key for update;
 if new.status='approved' and new.marathon_status='approved' then
  select capacity into cap from public.event_pitch_tracks where event_id=new.event_id and track_key=new.marathon_track;
  select count(*) into used from public.event_registration_applications where event_id=new.event_id and marathon_track=new.marathon_track and status='approved' and marathon_status='approved' and id<>new.id;
  if used >= cap then raise exception 'This career marathon track is full.'; end if;
 end if;
 settled := new.order_snapshot; total := (settled->>'packagePriceOre')::bigint; pending := 0;
 for line in select value from jsonb_array_elements(settled->'lines') loop
  if line->>'code'='pitch' then
   if new.marathon_status='approved' or new.case_status='approved' then line := line || '{"conditional":false}'::jsonb;
   elsif new.marathon_status='pending' or new.case_status='pending' then pending := (line->>'extra')::int*(line->>'unitPriceOre')::bigint;
   else line := line || '{"extra":0,"conditional":false}'::jsonb; end if;
  end if;
  if not coalesce((line->>'conditional')::boolean,false) then total := total+(line->>'extra')::int*(line->>'unitPriceOre')::bigint; end if;
  lines := lines || jsonb_build_array(line);
 end loop;
 new.settled_order_snapshot := settled || jsonb_build_object('lines',lines,'totalOre',total,'pendingTotalOre',pending);
 return new;
end $$;
revoke all on function public.guard_sc27_application() from public,anon,authenticated;
create trigger guard_sc27_application before insert or update on public.event_registration_applications for each row execute function public.guard_sc27_application();

create function public.sync_sc27_benefits() returns trigger language plpgsql security invoker set search_path=public as $$
declare p public.event_registration_packages; publishing boolean;
begin
 if new.order_snapshot->>'version' <> '2' or new.event_company_id is null then return new; end if;
 select * into p from public.event_registration_packages where id=coalesce(new.approved_package_id,new.requested_package_id);
 publishing := new.status='approved' and (p.package_key in ('essential','platinum') or exists(select 1 from jsonb_array_elements(new.order_snapshot->'lines') l where l->>'code'='publishing' and (l->>'extra')::int>0));
 update public.event_companies set catalog_version=2, benefits_approved=(new.status='approved'), registration_package_name=p.public_name,
 can_publish_jobs=publishing,can_publish_thesis=publishing,publishing_until=case when publishing then '2027-12-31 23:00:00+00'::timestamptz else null end,
 can_view_leads=(new.status='approved' and p.package_key='platinum'),can_view_roi=false,
 ordered_attendee_tickets=case when new.status='approved' then (select coalesce(sum((l->>'included')::int+(l->>'extra')::int),0) from jsonb_array_elements(new.order_snapshot->'lines') l where l->>'kind'='attendee_ticket') else 0 end
 where id=new.event_company_id and event_id=new.event_id;
 return new;
end $$;
revoke all on function public.sync_sc27_benefits() from public,anon,authenticated;
create trigger zz_sync_sc27_benefits after update on public.event_registration_applications for each row execute function public.sync_sc27_benefits();

create function public.protect_sc27_benefits() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if current_user not in ('postgres','service_role') and not public.is_admin(auth.uid()) and
 (new.catalog_version is distinct from old.catalog_version or new.benefits_approved is distinct from old.benefits_approved or new.publishing_until is distinct from old.publishing_until or new.can_publish_jobs is distinct from old.can_publish_jobs or new.can_publish_thesis is distinct from old.can_publish_thesis or new.can_view_leads is distinct from old.can_view_leads or new.can_view_roi is distinct from old.can_view_roi or (old.catalog_version=2 and new.extra_attendee_tickets is distinct from old.extra_attendee_tickets) or new.registration_package_name is distinct from old.registration_package_name) then raise exception 'Only administrators can change benefits.'; end if;
 return new;
end $$;
revoke all on function public.protect_sc27_benefits() from public,anon,authenticated;
create trigger protect_sc27_benefits before update on public.event_companies for each row execute function public.protect_sc27_benefits();

create or replace function public.guard_new_event_application() returns trigger language plpgsql security invoker set search_path=public as $$
declare c public.event_registration_campaigns; e public.events; p public.event_registration_packages; a public.event_addons; line jsonb; option jsonb; expected_price bigint; expected_max integer; total bigint; pending bigint; seen uuid[] := array[]::uuid[];
begin
 if new.requested_stand_id is not null then raise exception 'Public stand selection is no longer available.'; end if;
 select * into c from public.event_registration_campaigns where id=new.campaign_id for share;
 select * into e from public.events where id=c.event_id for share;
 if not found or not e.is_active or not c.is_published or c.event_id<>new.event_id
 or c.opens_at > now() or c.closes_at < now() then raise exception 'This registration is not available.'; end if;
 select * into p from public.event_registration_packages where id=new.requested_package_id for share;
 if not found or not p.is_active or p.campaign_id<>c.id then raise exception 'This package is not available.'; end if;
 if new.order_snapshot is null or p.price_ore is null
 or (new.order_snapshot->>'packagePriceOre')::bigint is distinct from p.price_ore
 or new.order_snapshot->>'packageName' is distinct from p.public_name then raise exception 'Prices changed. Review the updated order before submitting.'; end if;
 if new.order_snapshot->>'version'='2' then
  if new.order_snapshot->>'packageId' is distinct from p.id::text or jsonb_typeof(new.order_snapshot->'lines') is distinct from 'array' then raise exception 'Invalid order.'; end if;
  total := p.price_ore; pending := 0;
  for line in select value from jsonb_array_elements(new.order_snapshot->'lines') loop
   select * into a from public.event_addons where id=(line->>'id')::uuid and event_id=e.id for share;
   if not found or a.id=any(seen) then raise exception 'Invalid add-on.'; end if;
   seen := array_append(seen,a.id);
   option := case when a.package_options is not null and a.package_options <> '{}' then a.package_options->p.package_key else jsonb_build_object('price_ore',a.unit_price_ore,'max_quantity',a.max_quantity) end;
   expected_price := (option->>'price_ore')::bigint; expected_max := coalesce((option->>'max_quantity')::int,0);
   if (line->>'extra') is null or (line->>'extra') !~ '^\d+$' or (line->>'extra')::int not between 0 and expected_max
    or ((line->>'extra')::int>0 and (not a.is_active or expected_price is null))
    or (line->>'unitPriceOre')::bigint is distinct from coalesce(expected_price,0)
    or (line->>'included')::int is distinct from coalesce((p.included_quantities->>a.id::text)::int,0)
    or line->>'name' is distinct from a.name or line->>'unit' is distinct from a.unit or line->>'kind' is distinct from a.kind or line->>'code' is distinct from a.code
    or (line->>'conditional')::boolean is distinct from coalesce(a.code='pitch',false) then raise exception 'Prices changed. Review the updated order before submitting.'; end if;
   if a.code='pitch' then pending := pending+(line->>'extra')::int*coalesce(expected_price,0);
   else total := total+(line->>'extra')::int*coalesce(expected_price,0); end if;
  end loop;
  if exists(select 1 from jsonb_each_text(p.included_quantities) q where q.value::int>0 and not q.key::uuid=any(seen)) then raise exception 'Invalid included items.'; end if;
  if exists(select item.exclusive_group from jsonb_array_elements(new.order_snapshot->'lines') l join public.event_addons item on item.id=(l->>'id')::uuid where item.exclusive_group is not null group by item.exclusive_group having sum((l->>'extra')::int)>1) then raise exception 'Choose only one sponsorship level.'; end if;
  if (new.order_snapshot->>'totalOre')::bigint is distinct from total or (new.order_snapshot->>'pendingTotalOre')::bigint is distinct from pending then raise exception 'Invalid order total.'; end if;
  return new;
 end if;
 for line in select value from jsonb_array_elements(new.order_snapshot->'lines') loop
 select * into a from public.event_addons where id=(line->>'id')::uuid and event_id=e.id for share;
 if not found or (not a.is_active and (line->>'extra')::int > 0)
 or coalesce(a.unit_price_ore,0) is distinct from (line->>'unitPriceOre')::bigint
 or a.name is distinct from line->>'name' or a.unit is distinct from line->>'unit'
 or coalesce((p.included_quantities->>a.id::text)::int,0) <> (line->>'included')::int then
 raise exception 'Prices changed. Review the updated order before submitting.'; end if;
 end loop;
 return new;
end $$;

create or replace function public.set_event_publication(event_uuid uuid, campaign_uuid uuid, website boolean, registration boolean, opening timestamptz, closing timestamptz, unpublish boolean)
returns void language plpgsql security invoker set search_path=public as $$
begin
 perform 1 from public.events where id=event_uuid for update;
 if not found then raise exception 'Event not found'; end if;
 if unpublish then
   update public.events set is_active=false,website_published=false where id=event_uuid;
   update public.event_registration_campaigns set is_published=false,preview_published=false where event_id=event_uuid;
   return;
 end if;
 if campaign_uuid is not null and not exists(select 1 from public.event_registration_campaigns where id=campaign_uuid and event_id=event_uuid) then raise exception 'Invalid campaign'; end if;
 if registration then
  if campaign_uuid is null or not exists(select 1 from public.event_registration_packages where campaign_id=campaign_uuid and is_active and price_ore is not null)
  or exists(select 1 from public.event_registration_packages where campaign_id=campaign_uuid and is_active and price_ore is null)
  then raise exception 'Sett opp aktive pakker med pris i Pakker og tillegg før påmelding åpnes.'; end if;
 end if;
 if opening is not null and closing is not null and opening>=closing then raise exception 'Lukking må være etter åpning.'; end if;
 update public.events set is_active=(website or registration or exists(
 select 1 from public.event_registration_campaigns where event_id=event_uuid and ((id is distinct from campaign_uuid and is_published) or preview_published)
 )), website_published=website where id=event_uuid;
 if campaign_uuid is not null then
 update public.event_registration_campaigns set is_published=registration,opens_at=opening,closes_at=closing where id=campaign_uuid;
 end if;
end $$;

-- Seed only the new event; never copy 2026 floor plans, capacity or entitlements.
do $$
declare eid uuid; cid uuid; pid uuid; staff uuid; tbl uuid; standing uuid;
begin
 insert into public.events(name,slug,description,starts_at,ends_at,location,timing_label,is_active,website_published,student_registration_open,registration_form_url)
 values('Student Connect 2027','student-connect-2027','Meet the next generation of engineers, technologists and innovators. Discover our new career marathon and project case pitches.',null,null,null,'Mid or late October 2027',true,true,false,'https://eventregister.oslostudenthub.no/student-connect-2027')
 on conflict(slug) do update set timing_label=excluded.timing_label returning id into eid;
 insert into public.event_registration_campaigns(event_id,slug,public_title,public_description,is_published,preview_published,stand_selection_enabled,email_group_prefix)
 values(eid,'student-connect-2027','Student Connect 2027','Meet students, share your work and build lasting connections. Explore our packages while registration is being prepared.',false,true,false,'SC27')
 on conflict(slug) do update set preview_published=true returning id into cid;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'staff-full','Staff with hot lunch, coffee, tea and water','person','attendee_ticket',100000,'{"first-timer": {"price_ore": 100000, "max_quantity": 10000}, "essential": {"price_ore": 89900, "max_quantity": 10000}, "platinum": {"price_ore": null, "max_quantity": 0}}'::jsonb,10000,null,null,true,0) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'staff-drinks','Staff with coffee, tea and water (no lunch)','person','attendee_ticket',54900,'{"first-timer": {"price_ore": 54900, "max_quantity": 10000}, "essential": {"price_ore": 49900, "max_quantity": 10000}, "platinum": {"price_ore": null, "max_quantity": 0}}'::jsonb,10000,null,null,true,1) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'staff-only','Staff admission only (no food or drinks)','person','attendee_ticket',14900,'{"first-timer": {"price_ore": 14900, "max_quantity": 10000}, "essential": {"price_ore": 9900, "max_quantity": 10000}, "platinum": {"price_ore": null, "max_quantity": 0}}'::jsonb,10000,null,null,true,2) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'width','One extra metre of stand width','metre','item',100000,'{"first-timer": {"price_ore": null, "max_quantity": 0}, "essential": {"price_ore": 100000, "max_quantity": 1}, "platinum": {"price_ore": null, "max_quantity": 0}}'::jsonb,1,null,null,true,3) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'publishing','Job ads and bachelor/master projects through 2027','access','item',59900,'{"first-timer": {"price_ore": 59900, "max_quantity": 1}, "essential": {"price_ore": null, "max_quantity": 0}, "platinum": {"price_ore": null, "max_quantity": 0}}'::jsonb,1,null,null,true,4) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'pitch','Career marathon and/or case pitch','bundle','item',200000,'{"first-timer": {"price_ore": 200000, "max_quantity": 1}, "essential": {"price_ore": 100000, "max_quantity": 1}, "platinum": {"price_ore": 0, "max_quantity": 1}}'::jsonb,1,null,null,true,5) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'pizza-5000','Pizza sponsorship — NOK 5,000','sponsorship','item',500000,null,1,'pizza',null,true,6) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'pizza-10000','Pizza sponsorship — NOK 10,000','sponsorship','item',1000000,null,1,'pizza',null,true,7) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'pizza-15000','Pizza sponsorship — NOK 15,000','sponsorship','item',1500000,null,1,'pizza',null,true,8) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'table','Regular table (110 cm wide)','table','item',null,null,0,null,null,false,9) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'standing-table','Standing table','table','item',null,null,0,null,null,false,10) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'popcorn','Popcorn machine sponsorship (draft)','machine','item',null,null,1,null,1,false,11) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'soft-serve','Soft-serve machine sponsorship (draft)','machine','item',null,null,1,null,1,false,12) on conflict(event_id,code) where code is not null do nothing;
 insert into public.event_addons(event_id,code,name,unit,kind,unit_price_ore,package_options,max_quantity,exclusive_group,capacity,is_active,sort_order) values(eid,'slush','Slush machine sponsorship (draft)','machine','item',null,null,1,null,1,false,13) on conflict(event_id,code) where code is not null do nothing;
 select id into staff from public.event_addons where event_id=eid and code='staff-full';
 select id into tbl from public.event_addons where event_id=eid and code='table';
 select id into standing from public.event_addons where event_id=eid and code='standing-table';
 insert into public.event_registration_packages(campaign_id,package_key,public_name,description,mapped_package,price_ore,included_quantities,is_active,sort_order) values(cid,'first-timer','First timer','A welcoming introduction to your company.
Stand: 2 m wide × 1 m deep — mainly suitable for a simple rollup.
Two staff included, with hot lunch, coffee, tea and water.
Presence: website logo and an Instagram image featuring your logo.
Job ads and bachelor/master projects through 2027: optional access for NOK 599.','standard',1850000,jsonb_build_object(staff::text,2),true,0) on conflict(campaign_id,package_key) do nothing;
 insert into public.event_registration_packages(campaign_id,package_key,public_name,description,mapped_package,price_ore,included_quantities,is_active,sort_order) values(cid,'essential','Essential Pack','Our bestseller for companies focused on active recruitment.
Stand: 3 m wide × 2 m deep.
Two staff included, with hot lunch, coffee, tea and water.
Presence: website logo and an Instagram image featuring your logo.
Job ads and bachelor/master projects included through 31 December 2027.','silver',2750000,jsonb_build_object(staff::text,2),true,1) on conflict(campaign_id,package_key) do nothing;
 insert into public.event_registration_packages(campaign_id,package_key,public_name,description,mapped_package,price_ore,included_quantities,is_active,sort_order) values(cid,'platinum','Platinum','Maximum visibility for companies positioning themselves as industry leaders.
Stand: 6 m wide × 3 m deep — our largest footprint.
Six staff included, with hot lunch, coffee, tea and water.
Four regular tables (110 cm wide) and one standing table.
Spotlight: website logo and an Instagram image featuring your logo.
Job ads and bachelor/master projects included through 31 December 2027.
Email list of students who expressed interest in your company and consented to contact.
Career marathon at no extra cost, subject to capacity and approval. Case pitch is free if your project qualifies and OSH approves it.','platinum',5500000,jsonb_build_object(staff::text,6) || jsonb_build_object(tbl::text,4,standing::text,1),true,2) on conflict(campaign_id,package_key) do nothing;
 insert into public.event_pitch_tracks(event_id,track_key) select eid,unnest(array['it-technology','construction-energy','mechanical-electrical-chemistry']) on conflict do nothing;
end $$;
alter policy "EventRegistrationPackages: public read published" on public.event_registration_packages using (is_active and exists(select 1 from public.event_registration_campaigns c where c.id=campaign_id and (c.preview_published or (c.is_published and (c.opens_at is null or c.opens_at<=now()) and (c.closes_at is null or c.closes_at>=now())))));

create function public.set_event_publication_preview(event_uuid uuid,campaign_uuid uuid,website boolean,registration boolean,opening timestamptz,closing timestamptz,unpublish boolean,preview boolean)
returns void language plpgsql security invoker set search_path=public as $$
begin
 if not unpublish and campaign_uuid is not null then perform public.set_event_preview(event_uuid,campaign_uuid,preview); end if;
 perform public.set_event_publication(event_uuid,campaign_uuid,website,registration,opening,closing,unpublish);
end $$;
revoke all on function public.set_event_publication_preview(uuid,uuid,boolean,boolean,timestamptz,timestamptz,boolean,boolean) from public,anon,authenticated;
grant execute on function public.set_event_publication_preview(uuid,uuid,boolean,boolean,timestamptz,timestamptz,boolean,boolean) to service_role;

-- Self-service company sign-up must go through the priced application, even after opening.
create function public.guard_sc27_company_signup() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if exists(select 1 from public.events where id=new.event_id and slug='student-connect-2027') then
  if tg_op='INSERT' then new.catalog_version=2; new.benefits_approved=false; end if;
  if current_user not in ('postgres','service_role') and not public.is_admin(auth.uid()) then
   if tg_op='INSERT' or new.event_id is distinct from old.event_id or new.package is distinct from old.package then raise exception 'Use the Student Connect 2027 registration page.'; end if;
  end if;
 end if;
 return new;
end $$;
revoke all on function public.guard_sc27_company_signup() from public,anon,authenticated;
create trigger guard_sc27_company_signup before insert or update on public.event_companies for each row execute function public.guard_sc27_company_signup();
create or replace function public.copy_event_catalog(source_campaign uuid, target_campaign uuid) returns void language plpgsql security invoker set search_path=public as $$
declare source_event uuid; target_event uuid; a public.event_addons; p public.event_registration_packages; new_id uuid; mapping jsonb := '{}'; counts jsonb; item record;
begin
 if exists(select 1 from public.event_registration_campaigns where id=source_campaign and slug='student-connect-2027') then raise exception '2027-katalogen har egne pitchregler og kan ikke kopieres til andre eventer.'; end if;
 select event_id into source_event from public.event_registration_campaigns where id=source_campaign;
 select event_id into target_event from public.event_registration_campaigns where id=target_campaign for update;
 if source_event is null or target_event is null or source_event=target_event then raise exception 'Velg to ulike events.'; end if;
 if exists(select 1 from public.event_registration_packages existing_package join public.event_registration_campaigns existing_campaign on existing_campaign.id=existing_package.campaign_id where existing_campaign.event_id=target_event)
 or exists(select 1 from public.event_registration_applications where event_id=target_event) then raise exception 'Kopiering krever et event uten pakker og søknader.'; end if;
 delete from public.event_addons where event_id=target_event;
 for a in select * from public.event_addons where event_id=source_event loop
 new_id := gen_random_uuid(); mapping := mapping || jsonb_build_object(a.id::text,new_id::text);
 insert into public.event_addons(id,event_id,name,description,unit,unit_price_ore,is_active,sort_order,kind) values(new_id,target_event,a.name,a.description,a.unit,a.unit_price_ore,a.is_active,a.sort_order,a.kind);
 end loop;
 for p in select * from public.event_registration_packages where campaign_id=source_campaign loop
 counts := '{}';
 for item in select * from jsonb_each(p.included_quantities) loop
 if mapping ? item.key then counts := counts || jsonb_build_object(mapping->>item.key,item.value); end if;
 end loop;
 insert into public.event_registration_packages(campaign_id,package_key,public_name,description,mapped_package,internal_capacity,is_active,sort_order,price_ore,included_quantities)
 values(target_campaign,p.package_key,p.public_name,p.description,p.mapped_package,p.internal_capacity,p.is_active,p.sort_order,p.price_ore,counts);
 end loop;
end $$;

create function public.guard_opportunity_publishing() returns trigger language plpgsql security invoker set search_path=public as $$
begin
 -- Drafts and unpublishing remain available. Existing ads keep their own deadlines.
 if not new.is_published then return new; end if;
 if tg_op='UPDATE' and old.is_published and new.company_id=old.company_id and new.opportunity_type=old.opportunity_type then return new; end if;
 if not exists(select 1 from public.event_companies ec where ec.company_id=new.company_id and (
  (ec.catalog_version=1 and (ec.package in ('gold','platinum') or (new.opportunity_type='job' and ec.can_publish_jobs) or (new.opportunity_type='thesis' and ec.can_publish_thesis))) or
  (ec.catalog_version=2 and ec.benefits_approved and ec.publishing_until>now() and ((new.opportunity_type='job' and ec.can_publish_jobs) or (new.opportunity_type='thesis' and ec.can_publish_thesis)))
 )) then raise exception 'Publishing access is not available or has expired.'; end if;
 return new;
end $$;
revoke all on function public.guard_opportunity_publishing() from public,anon,authenticated;
create trigger guard_opportunity_publishing before insert or update on public.company_opportunities for each row execute function public.guard_opportunity_publishing();
-- Apply the same SC27 contact rules to direct authenticated database reads.
-- Definer access prevents recursive RLS through students and consents. Ownership
-- and approval are checked explicitly; this function returns only a boolean.
create function public.can_read_sc27_contact(event_uuid uuid,company_uuid uuid,student_uuid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select
 not exists(select 1 from public.events e where e.id=event_uuid and e.slug='student-connect-2027')
 or public.is_admin(auth.uid())
 or exists(select 1 from public.students s where s.id=student_uuid and s.user_id=auth.uid())
 or (
  (exists(select 1 from public.companies c where c.id=company_uuid and c.user_id=auth.uid())
   or exists(select 1 from public.company_users cu where cu.company_id=company_uuid and cu.user_id=auth.uid() and cu.approved_at is not null))
  and exists(select 1 from public.event_companies ec where ec.company_id=company_uuid and ec.event_id=event_uuid and ec.catalog_version=2 and ec.benefits_approved and ec.can_view_leads)
  and exists(select 1 from public.consents co where co.company_id=company_uuid and co.student_id=student_uuid and co.event_id=event_uuid and co.consent)
 );
$$;
revoke all on function public.can_read_sc27_contact(uuid,uuid,uuid) from public,anon;
grant execute on function public.can_read_sc27_contact(uuid,uuid,uuid) to authenticated,service_role;
create policy "SC27 contacts require approved access and event consent" on public.leads
 as restrictive for select to authenticated
 using(public.can_read_sc27_contact(event_id,company_id,student_id));
create policy "SC27 consents require approved access" on public.consents
 as restrictive for select to authenticated
 using(public.can_read_sc27_contact(event_id,company_id,student_id));
commit;
