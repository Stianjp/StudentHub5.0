alter table public.events alter column student_registration_open set default false;
create table public.event_student_interests (
 event_id uuid not null, company_id uuid not null, student_id uuid not null references public.students(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(event_id,company_id,student_id),
 foreign key(event_id,company_id) references public.event_companies(event_id,company_id) on delete cascade
);
alter table public.event_student_interests enable row level security;
revoke all on public.event_student_interests from anon,authenticated;
grant select on public.event_student_interests to authenticated;
grant all on public.event_student_interests to service_role;
create policy interests_self on public.event_student_interests for select to authenticated using (
 public.is_admin(auth.uid()) or exists(select 1 from public.students s where s.id=student_id and s.user_id=auth.uid())
);
-- Invoker functions below are callable only by the trusted server after authentication.
create function public.reserve_personal_ticket(p_user_id uuid,p_event_id uuid,p_company_ids uuid[]) returns public.event_tickets
language plpgsql security invoker set search_path='' as $$
declare e public.events; s public.students; t public.event_tickets; used integer;
begin
 select * into s from public.students where user_id=p_user_id;
 if s.id is null or nullif(trim(s.full_name),'') is null then raise exception 'Fullfør profilen din før du henter billett.'; end if;
 select * into e from public.events where id=p_event_id for update;
 if e.id is null or not e.is_active then raise exception 'Arrangementet er ikke tilgjengelig.'; end if;
 if coalesce(cardinality(p_company_ids),0)=0 or exists(select 1 from unnest(p_company_ids) c where c is null or not exists(select 1 from public.event_companies ec where ec.event_id=p_event_id and ec.company_id=c)) then raise exception 'Velg minst én deltakende bedrift.'; end if;
 select * into t from public.event_tickets where event_id=p_event_id and student_id=s.id for update;
 if t.id is null or t.status='cancelled' then
  if not e.student_registration_open then raise exception 'Påmeldingen er ikke åpen.'; end if;
  select count(*) into used from public.event_tickets where event_id=p_event_id and status in ('active','checked_in');
  if e.ticket_limit is not null and used>=e.ticket_limit then raise exception 'Arrangementet er fullt.'; end if;
  if t.id is null then
   insert into public.event_tickets(event_id,student_id,attendee_name,attendee_email,attendee_phone,ticket_number,status)
   values(p_event_id,s.id,s.full_name,s.email,s.phone,gen_random_uuid()::text,'active') returning * into t;
  else
   update public.event_tickets set status='active',ticket_number=gen_random_uuid()::text,checked_in_at=null,updated_at=now() where id=t.id returning * into t;
  end if;
 end if;
 if t.status not in ('active','checked_in') then raise exception 'Billetten er ikke tilgjengelig.'; end if;
 delete from public.event_student_interests where event_id=p_event_id and student_id=s.id;
 insert into public.event_student_interests(event_id,company_id,student_id) select p_event_id,c,s.id from (select distinct unnest(p_company_ids) c) selected;
 return t;
end $$;
revoke all on function public.reserve_personal_ticket(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.reserve_personal_ticket(uuid,uuid,uuid[]) to service_role;
create function public.cancel_personal_ticket(p_user_id uuid,p_ticket_id uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 update public.event_tickets t set status='cancelled',updated_at=now() where t.id=p_ticket_id and t.status='active' and t.checked_in_at is null and exists(select 1 from public.students s where s.id=t.student_id and s.user_id=p_user_id);
 if not found then raise exception 'Billetten kan ikke avbestilles. Den kan allerede være brukt.'; end if;
 delete from public.event_student_interests i using public.event_tickets t where t.id=p_ticket_id and i.event_id=t.event_id and i.student_id=t.student_id;
end $$;
revoke all on function public.cancel_personal_ticket(uuid,uuid) from public,anon,authenticated;
grant execute on function public.cancel_personal_ticket(uuid,uuid) to service_role;

-- All issuance paths share the same capacity lock, including administrator tools.
create function public.guard_osh_ticket_capacity() returns trigger language plpgsql security invoker set search_path='' as $$
declare e public.events; used integer;
begin
 if tg_op='UPDATE' and (new.status not in ('active','checked_in') or old.status in ('active','checked_in')) then return new; end if;
 if new.status not in ('active','checked_in') then return new; end if;
 select * into e from public.events where id=new.event_id for update;
 if new.student_id is not null and not e.student_registration_open then raise exception 'Påmeldingen er ikke åpen.'; end if;
 select count(*) into used from public.event_tickets where event_id=new.event_id and status in ('active','checked_in') and id<>new.id;
 if e.ticket_limit is not null and used>=e.ticket_limit then raise exception 'Arrangementet er fullt.'; end if;
 if tg_op='INSERT' then new.ticket_number=gen_random_uuid()::text; end if;
 return new;
end $$;
revoke all on function public.guard_osh_ticket_capacity() from public,anon,authenticated;
create trigger aaa_osh_ticket_capacity before insert or update of status on public.event_tickets for each row execute function public.guard_osh_ticket_capacity();
