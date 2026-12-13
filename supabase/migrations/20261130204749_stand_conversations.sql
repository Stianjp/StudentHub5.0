-- Conversations are deliberately separate from legacy registration-based stand_visits.
create table public.stand_conversations (
 id uuid primary key,
 event_id uuid not null,
 company_id uuid not null,
 recorded_by uuid references auth.users(id) on delete set null,
 occurred_at timestamptz not null,
 spoken boolean not null default true,
 relevant boolean not null default false check (not relevant or spoken),
 removed boolean not null default false,
 revision integer not null default 1 check (revision > 0),
 created_at timestamptz not null default now(),
 foreign key (event_id, company_id) references public.event_companies(event_id, company_id) on delete cascade
);
create index on public.stand_conversations(company_id,event_id) where not removed;
alter table public.stand_conversations enable row level security;
grant select, insert, update on public.stand_conversations to authenticated;
create policy conversations_read on public.stand_conversations for select to authenticated using (
 public.is_admin(auth.uid()) or exists(select 1 from public.company_users cu where cu.company_id=stand_conversations.company_id and cu.user_id=auth.uid() and cu.approved_at is not null)
);
create policy conversations_insert on public.stand_conversations for insert to authenticated with check (
 recorded_by=auth.uid() and exists(select 1 from public.company_users cu where cu.company_id=stand_conversations.company_id and cu.user_id=auth.uid() and cu.approved_at is not null)
);
create policy conversations_update on public.stand_conversations for update to authenticated using (
 recorded_by=auth.uid() and exists(select 1 from public.company_users cu where cu.company_id=stand_conversations.company_id and cu.user_id=auth.uid() and cu.approved_at is not null)
) with check (
 recorded_by=auth.uid() and exists(select 1 from public.company_users cu where cu.company_id=stand_conversations.company_id and cu.user_id=auth.uid() and cu.approved_at is not null)
);
create function public.save_stand_conversation(p_id uuid,p_event_id uuid,p_company_id uuid,p_occurred_at timestamptz,p_relevant boolean,p_removed boolean,p_revision integer,p_spoken boolean default true)
returns void language sql security invoker set search_path='' as $$
 insert into public.stand_conversations(id,event_id,company_id,recorded_by,occurred_at,relevant,removed,revision,spoken)
 values(p_id,p_event_id,p_company_id,auth.uid(),p_occurred_at,p_relevant,p_removed,p_revision,p_spoken)
 on conflict(id) do update set spoken=excluded.spoken,relevant=excluded.relevant,removed=excluded.removed,revision=excluded.revision
 where stand_conversations.recorded_by=auth.uid() and stand_conversations.company_id=excluded.company_id
 and stand_conversations.event_id=excluded.event_id and stand_conversations.revision<excluded.revision;
$$;
revoke all on function public.save_stand_conversation(uuid,uuid,uuid,timestamptz,boolean,boolean,integer,boolean) from public;
grant execute on function public.save_stand_conversation(uuid,uuid,uuid,timestamptz,boolean,boolean,integer,boolean) to authenticated;
-- Clients may only correct the classification, deletion flag and revision of their own rows.
revoke update on public.stand_conversations from authenticated;
grant update(spoken,relevant,removed,revision) on public.stand_conversations to authenticated;
grant all on public.stand_conversations to service_role;
create function public.stand_conversation_metrics(p_company_id uuid,p_event_id uuid) returns jsonb language sql security invoker set search_path='' as $$
 select jsonb_build_object('total',count(*),'spoken',count(*) filter(where spoken),'relevant',count(*) filter(where relevant)) from public.stand_conversations where company_id=p_company_id and event_id=p_event_id and not removed;
$$;
revoke all on function public.stand_conversation_metrics(uuid,uuid) from public;
grant execute on function public.stand_conversation_metrics(uuid,uuid) to authenticated;
