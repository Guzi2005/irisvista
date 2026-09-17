create table if not exists public.garment_theme_requests (
  request_id bigint generated always as identity primary key,
  garment_name text not null,
  cover_note text,
  contact text,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

comment on table public.garment_theme_requests is
  'User requests for new garment themes under 其他服饰. Approve then insert into garment_types.';

alter table public.garment_theme_requests enable row level security;

drop policy if exists "theme requests insert" on public.garment_theme_requests;
create policy "theme requests insert"
  on public.garment_theme_requests
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "theme requests select" on public.garment_theme_requests;
create policy "theme requests select"
  on public.garment_theme_requests
  for select
  to authenticated
  using (true);
