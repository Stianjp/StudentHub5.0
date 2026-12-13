create table public.partner_ticket_requests (
 id uuid primary key, event_id uuid not null,company_id uuid not null,requested_by uuid references auth.users(id) on delete set null,
 quantity integer not null check(quantity between 1 and 100),unit_price_ore integer not null check(unit_price_ore>=0),
 addon_id uuid not null references public.event_addons(id), billing_reference text not null default '',
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 decided_by uuid references auth.users(id) on delete set null,decided_at timestamptz,created_at timestamptz not null default now(),
 foreign key(event_id,company_id) references public.event_companies(event_id,company_id)
);
alter table public.partner_ticket_requests enable row level security;
revoke all on public.partner_ticket_requests from anon,authenticated;
grant select on public.partner_ticket_requests to authenticated;
grant all on public.partner_ticket_requests to service_role;
create policy partner_requests_read on public.partner_ticket_requests for select to authenticated using(public.is_admin(auth.uid()) or exists(select 1 from public.company_users cu where cu.company_id=partner_ticket_requests.company_id and cu.user_id=auth.uid() and cu.approved_at is not null));
create function public.decide_partner_ticket_request(p_id uuid,p_admin_id uuid,p_approve boolean) returns void language plpgsql security invoker set search_path='' as $$
declare r public.partner_ticket_requests;
begin
 if not public.is_admin(p_admin_id) then raise exception 'Administrator required'; end if;
 select * into r from public.partner_ticket_requests where id=p_id for update;
 if r.id is null then raise exception 'Request not found'; end if;
 if r.status<>'pending' then return; end if;
 if p_approve then update public.event_companies set extra_attendee_tickets=coalesce(extra_attendee_tickets,0)+r.quantity where event_id=r.event_id and company_id=r.company_id; end if;
 update public.partner_ticket_requests set status=case when p_approve then 'approved' else 'rejected' end,decided_by=p_admin_id,decided_at=now() where id=p_id;
end $$;
revoke all on function public.decide_partner_ticket_request(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.decide_partner_ticket_request(uuid,uuid,boolean) to service_role;
create function public.issue_partner_ticket(p_user_id uuid,p_event_id uuid,p_company_id uuid,p_name text,p_email text) returns public.event_tickets language plpgsql security invoker set search_path='' as $$
declare ec public.event_companies; t public.event_tickets; allowed integer; used integer;
begin
 if not exists(select 1 from public.company_users where user_id=p_user_id and company_id=p_company_id and approved_at is not null) then raise exception 'Godkjent bedriftstilgang kreves.'; end if;
 perform 1 from public.events where id=p_event_id for update;
 select * into ec from public.event_companies where event_id=p_event_id and company_id=p_company_id for update;
 if ec.id is null then raise exception 'Bedriften deltar ikke på arrangementet.'; end if;
 if ec.catalog_version=2 and (not ec.benefits_approved or ec.ordered_attendee_tickets is null) then raise exception 'Pakken må godkjennes først.'; end if;
 select * into t from public.event_tickets where event_id=p_event_id and company_id=p_company_id and lower(attendee_email)=lower(p_email) and status in ('active','checked_in') limit 1;
 if t.id is not null then return t; end if;
 allowed:=coalesce(ec.ordered_attendee_tickets,case ec.package::text when 'platinum' then 8 when 'gold' then 6 when 'silver' then 3 else 2 end)+coalesce(ec.extra_attendee_tickets,0);
 select count(*) into used from public.event_tickets where event_id=p_event_id and company_id=p_company_id and status in ('active','checked_in');
 if used>=allowed then raise exception 'Billettkvoten er brukt. Be om ekstra billetter.'; end if;
 insert into public.event_tickets(event_id,company_id,attendee_name,attendee_email,ticket_number,status) values(p_event_id,p_company_id,p_name,lower(p_email),gen_random_uuid()::text,'active') returning * into t;
 return t;
end $$;
revoke all on function public.issue_partner_ticket(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.issue_partner_ticket(uuid,uuid,uuid,text,text) to service_role;
-- Company ticket writes must use the quota-checked server service.
drop policy if exists "EventTickets: company manage own" on public.event_tickets;
create policy "EventTickets: company read own" on public.event_tickets for select to authenticated using(exists(select 1 from public.company_users cu where cu.company_id=event_tickets.company_id and cu.user_id=auth.uid() and cu.approved_at is not null));
