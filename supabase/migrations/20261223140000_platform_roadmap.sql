-- El roadmap, para el panel de quien lleva la plataforma. Lo sube `npm run docs:publish`; la app solo lo lee.

create table public.platform_roadmap (
  title text primary key,
  phase text not null,
  status text not null check (status in ('waiting', 'doing', 'todo', 'idea', 'done', 'discarded')),
  detail text not null default '',
  position int not null,
  updated_at timestamptz not null default now()
);

revoke all on public.platform_roadmap from anon, authenticated;
alter table public.platform_roadmap enable row level security;
grant select on public.platform_roadmap to authenticated;
create policy "leer" on public.platform_roadmap for select to authenticated using ((select public.is_platform_admin()));
