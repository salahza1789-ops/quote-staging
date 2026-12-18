-- بُنيان — المرحلة ١ / ملف ١ من ٣: البنية
-- إضافي بالكامل: مفيش حذف ولا تعديل تدميري لأي عمود أو صف موجود.
-- قابل للتكرار: كل جملة آمنة لو اتنفذت أكتر من مرة.
-- الحماية: كل وصول من التطبيق بيمر بكود المكتب + RLS على الجداول.
-- ملاحظة: التطبيق بينادي الدوال بمفتاح anon (زي كل الدوال الموجودة)، فالسر هو كود المكتب.

begin;

-- ===== ١) تطبيع الاسم (للعرض والاقتراح فقط، مش للدمج التلقائي) =====
create or replace function public.bunyan_name_key(p text)
returns text language sql immutable as $fn$
  select regexp_replace(
           regexp_replace(lower(btrim(coalesce(p, ''))), '^(أ\.|ا\.|م\.|د\.|مهندس)\s*', ''),
           '\s+', ' ', 'g');
$fn$;

-- ===== ٢) حارس المكتب (نفس نمط الدوال الموجودة) =====
create or replace function public.bunyan_office_guard(p_code text)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare o public.offices%rowtype;
begin
  select * into o from public.offices
   where upper(code) = upper(btrim(coalesce(p_code, ''))) limit 1;
  if o.id is null then return jsonb_build_object('ok', false, 'error', 'code'); end if;
  if o.active is not true then return jsonb_build_object('ok', false, 'error', 'off'); end if;
  if o.paid_until is not null and o.paid_until < current_date then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  return jsonb_build_object('ok', true, 'office_id', o.id, 'office_name', o.name);
end $fn$;

-- الحارس مش متاح لأي دور من برّه: الدوال التانية بتناديها بصلاحية الـowner.
-- من غير السطر ده، أي حد معاه المفتاح العلني يقدر يناديها ويجرّب أكواد من غير throttle.
do $do$
begin
  execute 'revoke all on function public.bunyan_office_guard(text) from public';
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.bunyan_office_guard(text) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on function public.bunyan_office_guard(text) from authenticated';
  end if;
end $do$;

-- ===== ٣) جدول العملاء =====
create table if not exists public.clients (
  id              uuid primary key default gen_random_uuid(),
  office_id       uuid not null references public.offices(id) on delete cascade,
  name            text not null,
  name_key        text not null,
  phone           text,
  phone4          text generated always as (right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 4)) stored,
  email           text,
  address         text,
  notes           text,
  source_quote_id uuid references public.quotes(id) on delete set null,
  version         integer not null default 1,
  archived_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists clients_office_idx       on public.clients(office_id);
create index if not exists clients_office_name_idx  on public.clients(office_id, name_key);
create index if not exists clients_office_phone4_idx on public.clients(office_id, phone4);
-- عميل واحد لكل عرض مصدر (يخلي الترحيل والتحويل قابلين للتكرار بدون تكرار عملاء)
create unique index if not exists clients_source_quote_uniq
  on public.clients(office_id, source_quote_id) where source_quote_id is not null;

-- ===== ٤) جدول المشاريع =====
create table if not exists public.projects (
  id             uuid primary key default gen_random_uuid(),
  office_id      uuid not null references public.offices(id) on delete cascade,
  client_id      uuid references public.clients(id) on delete set null,
  quote_id       uuid references public.quotes(id) on delete set null,
  name           text not null,
  status         text not null default 'contracted'
                 check (status in ('contracted','active','paused','delivered','cancelled')),
  contract_value numeric(14,2) not null default 0,
  start_date     date,
  target_end     date,
  address        text,
  notes          text,
  version        integer not null default 1,
  archived_at    timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists projects_office_idx on public.projects(office_id);
create index if not exists projects_client_idx on public.projects(client_id);
-- عرض واحد = مشروع واحد بالكتير (يمنع التكرار لو الزرار اتضغط مرتين)
create unique index if not exists projects_quote_uniq on public.projects(quote_id) where quote_id is not null;

alter table public.quotes add column if not exists client_id  uuid references public.clients(id) on delete set null;
alter table public.quotes add column if not exists project_id uuid references public.projects(id) on delete set null;
create index if not exists quotes_client_idx  on public.quotes(client_id);
create index if not exists quotes_project_idx on public.quotes(project_id);

-- ===== ٥) سجل «مش نفس العميل» (عشان مانسألش تاني) =====
create table if not exists public.client_link_dismissals (
  office_id  uuid not null references public.offices(id) on delete cascade,
  client_a   uuid not null references public.clients(id) on delete cascade,
  client_b   uuid not null references public.clients(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (client_a, client_b),
  check (client_a < client_b)
);
create index if not exists client_link_dismissals_office_idx on public.client_link_dismissals(office_id);

-- ===== ٦) RLS بنفس نمط own_quotes =====
alter table public.clients                 enable row level security;
alter table public.projects                enable row level security;
alter table public.client_link_dismissals  enable row level security;

drop policy if exists own_clients on public.clients;
create policy own_clients on public.clients for all
  using (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)))
  with check (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)));

drop policy if exists own_projects on public.projects;
create policy own_projects on public.projects for all
  using (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)))
  with check (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)));

drop policy if exists own_client_dismissals on public.client_link_dismissals;
create policy own_client_dismissals on public.client_link_dismissals for all
  using (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)))
  with check (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)));

commit;
