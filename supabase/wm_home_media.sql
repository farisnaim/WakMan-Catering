begin;
create table if not exists public.wm_home_media (
 id int primary key check (id=1),
 revision int not null default 0,
 hero text check (hero ~ '^hero-[a-f0-9-]{36}[.](jpg|png|webp)$'),
 poster text check (poster ~ '^poster-[a-f0-9-]{36}[.](jpg|png|webp)$'),
 video text check (video ~ '^video-[a-f0-9-]{36}[.]mp4$')
);
insert into public.wm_home_media(id) values(1) on conflict do nothing;
alter table public.wm_home_media enable row level security;
revoke all on public.wm_home_media from anon,authenticated;
grant select on public.wm_home_media to anon,authenticated;
grant update(hero,poster,video,revision) on public.wm_home_media to authenticated;
drop policy if exists home_read on public.wm_home_media;
create policy home_read on public.wm_home_media for select to anon,authenticated using(true);
drop policy if exists home_edit on public.wm_home_media;
create policy home_edit on public.wm_home_media for update to authenticated using(public.wm_admin()) with check(public.wm_admin());

insert into storage.buckets(id,name,public) values('wm-home','wm-home',true) on conflict do nothing;
do $$
begin
 if exists(select from information_schema.columns where table_schema='storage' and table_name='buckets' and column_name='allowed_mime_types') then
  update storage.buckets set file_size_limit=52428800,allowed_mime_types=array['image/jpeg','image/png','image/webp','video/mp4'] where id='wm-home';
 end if;
end $$;
drop policy if exists home_owner on storage.objects;
create policy home_owner on storage.objects for all to authenticated
 using(bucket_id='wm-home' and public.wm_admin())
 with check(bucket_id='wm-home' and public.wm_admin());
drop policy if exists home_limit on storage.objects;
create policy home_limit on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id<>'wm-home' or public.wm_admin())
 with check(bucket_id<>'wm-home' or public.wm_admin());
notify pgrst,'reload schema';
commit;
