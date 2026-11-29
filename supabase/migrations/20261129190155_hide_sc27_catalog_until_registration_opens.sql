begin;

-- Keep the internal catalogue intact, but do not expose it through the public
-- Data API while Student Connect 2027 is only an interest-list preview.
create policy "SC27 packages are private until registration opens"
on public.event_registration_packages as restrictive for select to anon, authenticated
using (
  public.is_admin(auth.uid()) or exists (
    select 1 from public.event_registration_campaigns c
    where c.id = campaign_id and (
      c.slug <> 'student-connect-2027' or (
        c.is_published
        and (c.opens_at is null or c.opens_at <= now())
        and (c.closes_at is null or c.closes_at >= now())
      )
    )
  )
);

create policy "SC27 addons are private until registration opens"
on public.event_addons as restrictive for select to anon, authenticated
using (
  public.is_admin(auth.uid()) or exists (
    select 1 from public.events e where e.id = event_id and (
      e.slug is distinct from 'student-connect-2027' or exists (
        select 1 from public.event_registration_campaigns c
        where c.event_id = e.id and c.slug = 'student-connect-2027'
          and c.is_published
          and (c.opens_at is null or c.opens_at <= now())
          and (c.closes_at is null or c.closes_at >= now())
      )
    )
  )
);

update public.event_registration_campaigns
set public_description = 'Meet students and companies, discover career opportunities and explore real projects at Student Connect 2027.'
where slug = 'student-connect-2027';

commit;
