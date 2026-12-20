-- بُنيان — Sprint 3 / بند ٥: المالية (دفعات، سندات قبض، مصروفات/سندات صرف، ربح لكل مشروع)
-- إضافي بالكامل: مفيش حذف ولا تعديل تدميري لأي عمود أو صف موجود.
-- قابل للتكرار: كل جملة آمنة لو اتنفذت أكتر من مرة.
-- القاعدة الحاكمة: قيمة العقد مش ربح. الربح = المحصّل ناقص التكلفة الفعلية.

begin;

-- ===== ١) عدّاد أرقام السندات لكل مكتب =====
create table if not exists public.office_counters (
  office_id uuid not null references public.offices(id) on delete cascade,
  kind      text not null,
  next_no   integer not null default 1,
  primary key (office_id, kind)
);

create or replace function public.bunyan_next_no(p_office uuid, p_kind text)
returns integer language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare n integer;
begin
  insert into public.office_counters(office_id, kind, next_no)
       values (p_office, p_kind, 2)
  on conflict (office_id, kind) do update set next_no = public.office_counters.next_no + 1
  returning next_no - 1 into n;
  return coalesce(n, 1);
end $fn$;

-- ===== ٢) الدفعات (الأقساط المستحقة على العميل) =====
create table if not exists public.project_payments (
  id          uuid primary key default gen_random_uuid(),
  office_id   uuid not null references public.offices(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  client_id   uuid references public.clients(id) on delete set null,
  label       text not null default 'دفعة',
  amount      numeric(14,2) not null default 0 check (amount >= 0),
  due_date    date,
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  paid_at     timestamptz,
  method      text,
  note        text,
  version     integer not null default 1,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists project_payments_office_idx  on public.project_payments(office_id);
create index if not exists project_payments_project_idx on public.project_payments(office_id, project_id);
create index if not exists project_payments_due_idx     on public.project_payments(office_id, due_date);

-- ===== ٣) سندات القبض =====
create table if not exists public.payment_receipts (
  id          uuid primary key default gen_random_uuid(),
  office_id   uuid not null references public.offices(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  payment_id  uuid references public.project_payments(id) on delete set null,
  receipt_no  integer not null,
  amount      numeric(14,2) not null check (amount > 0),
  received_at date not null default current_date,
  method      text,
  note        text,
  archived_at timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists payment_receipts_office_idx  on public.payment_receipts(office_id);
create index if not exists payment_receipts_project_idx on public.payment_receipts(office_id, project_id);
create index if not exists payment_receipts_payment_idx on public.payment_receipts(payment_id);

-- ===== ٤) المصروفات / سندات الصرف =====
create table if not exists public.project_expenses (
  id          uuid primary key default gen_random_uuid(),
  office_id   uuid not null references public.offices(id) on delete cascade,
  project_id  uuid not null references public.projects(id) on delete cascade,
  voucher_no  integer not null,
  category    text not null default 'other'
              check (category in ('materials','labor','equipment','transport','permits','other')),
  beneficiary text,
  amount      numeric(14,2) not null check (amount > 0),
  spent_at    date not null default current_date,
  note        text,
  version     integer not null default 1,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists project_expenses_office_idx  on public.project_expenses(office_id);
create index if not exists project_expenses_project_idx on public.project_expenses(office_id, project_id);
create index if not exists project_expenses_cat_idx     on public.project_expenses(office_id, category);

-- ===== ٥) RLS =====
alter table public.office_counters    enable row level security;
alter table public.project_payments   enable row level security;
alter table public.payment_receipts   enable row level security;
alter table public.project_expenses   enable row level security;

drop policy if exists own_office_counters on public.office_counters;
create policy own_office_counters on public.office_counters for all
  using (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)))
  with check (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)));

drop policy if exists own_project_payments on public.project_payments;
create policy own_project_payments on public.project_payments for all
  using (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)))
  with check (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)));

drop policy if exists own_payment_receipts on public.payment_receipts;
create policy own_payment_receipts on public.payment_receipts for all
  using (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)))
  with check (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)));

drop policy if exists own_project_expenses on public.project_expenses;
create policy own_project_expenses on public.project_expenses for all
  using (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)))
  with check (office_id in (select o.id from public.offices o
                        where o.owner = auth.uid() and o.active is true
                          and (o.paid_until is null or o.paid_until >= current_date)));

grant select on public.project_payments  to authenticated;
grant select on public.payment_receipts  to authenticated;
grant select on public.project_expenses  to authenticated;

-- ===== ٦) الدفعات: قائمة + حفظ + أرشفة =====
create or replace function public.office_payments_list(p_code text, p_project_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; res jsonb;
begin
  if not public.throttle_ok('payments_list', 240, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  if not exists (select 1 from public.projects p where p.id = p_project_id and p.office_id = v) then
    return jsonb_build_object('ok', false, 'error', 'project');
  end if;

  select coalesce(jsonb_agg(x order by (x->>'due_date') nulls last, (x->>'created_at')), '[]'::jsonb) into res from (
    select jsonb_build_object(
      'id', pp.id, 'project_id', pp.project_id, 'label', pp.label,
      'amount', pp.amount, 'due_date', pp.due_date,
      'paid_amount', pp.paid_amount, 'paid_at', pp.paid_at,
      'method', pp.method, 'note', pp.note, 'version', pp.version,
      'remaining', greatest(pp.amount - pp.paid_amount, 0),
      'overdue', (pp.due_date is not null and pp.due_date < current_date
                  and pp.paid_amount < pp.amount and pp.archived_at is null),
      'receipts_count', (select count(*) from public.payment_receipts r
                          where r.payment_id = pp.id and r.archived_at is null)
    ) as x
    from public.project_payments pp
    where pp.office_id = v and pp.project_id = p_project_id and pp.archived_at is null
  ) s;

  return jsonb_build_object('ok', true, 'payments', res);
end $fn$;

create or replace function public.office_payment_save(p_code text, p_payment jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; pid uuid; r public.project_payments%rowtype; amt numeric;
begin
  if not public.throttle_ok('payment_save', 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  amt := coalesce(nullif(p_payment->>'amount', '')::numeric, 0);
  if amt <= 0 then return jsonb_build_object('ok', false, 'error', 'amount'); end if;

  if coalesce(p_payment->>'id', '') = '' then
    if not exists (select 1 from public.projects p
                    where p.id = (p_payment->>'project_id')::uuid and p.office_id = v) then
      return jsonb_build_object('ok', false, 'error', 'project');
    end if;
    insert into public.project_payments(office_id, project_id, client_id, label, amount, due_date, method, note)
    values (v,
            (p_payment->>'project_id')::uuid,
            nullif(p_payment->>'client_id', '')::uuid,
            coalesce(nullif(btrim(p_payment->>'label'), ''), 'دفعة'),
            amt,
            nullif(p_payment->>'due_date', '')::date,
            nullif(btrim(p_payment->>'method'), ''),
            nullif(btrim(p_payment->>'note'), ''))
    returning id into pid;
    return jsonb_build_object('ok', true, 'id', pid, 'created', true);
  end if;

  select * into r from public.project_payments
   where id = (p_payment->>'id')::uuid and office_id = v and archived_at is null;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  if r.paid_amount > amt then
    return jsonb_build_object('ok', false, 'error', 'below_paid', 'paid_amount', r.paid_amount);
  end if;

  update public.project_payments set
    label    = coalesce(nullif(btrim(p_payment->>'label'), ''), label),
    amount   = amt,
    due_date = nullif(p_payment->>'due_date', '')::date,
    method   = nullif(btrim(p_payment->>'method'), ''),
    note     = nullif(btrim(p_payment->>'note'), ''),
    version  = version + 1,
    updated_at = now()
  where id = r.id;

  return jsonb_build_object('ok', true, 'id', r.id, 'version', r.version + 1);
end $fn$;

create or replace function public.office_payment_archive(p_code text, p_payment_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; paid numeric;
begin
  if not public.throttle_ok('payment_archive', 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select paid_amount into paid from public.project_payments
   where id = p_payment_id and office_id = v and archived_at is null;
  if paid is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  if paid > 0 then return jsonb_build_object('ok', false, 'error', 'has_receipts'); end if;

  update public.project_payments set archived_at = now(), version = version + 1
   where id = p_payment_id and office_id = v;
  return jsonb_build_object('ok', true, 'id', p_payment_id);
end $fn$;

-- ===== ٧) سند قبض: إصدار + قائمة =====
create or replace function public.office_receipt_save(p_code text, p_receipt jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; r public.payment_receipts%rowtype;
        pp public.project_payments%rowtype; amt numeric; no_ integer; newpaid numeric;
begin
  if not public.throttle_ok('receipt_save', 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  amt := coalesce(nullif(p_receipt->>'amount', '')::numeric, 0);
  if amt <= 0 then return jsonb_build_object('ok', false, 'error', 'amount'); end if;

  if not exists (select 1 from public.projects p
                  where p.id = (p_receipt->>'project_id')::uuid and p.office_id = v) then
    return jsonb_build_object('ok', false, 'error', 'project');
  end if;

  if coalesce(p_receipt->>'payment_id', '') <> '' then
    select * into pp from public.project_payments
     where id = (p_receipt->>'payment_id')::uuid and office_id = v and archived_at is null;
    if pp.id is null then return jsonb_build_object('ok', false, 'error', 'payment'); end if;
    if pp.paid_amount + amt > pp.amount + 0.009 then
      return jsonb_build_object('ok', false, 'error', 'over_payment',
                                'remaining', greatest(pp.amount - pp.paid_amount, 0));
    end if;
  end if;

  no_ := public.bunyan_next_no(v, 'receipt');

  insert into public.payment_receipts(office_id, project_id, payment_id, receipt_no, amount, received_at, method, note)
  values (v, (p_receipt->>'project_id')::uuid,
          nullif(p_receipt->>'payment_id', '')::uuid,
          no_, amt,
          coalesce(nullif(p_receipt->>'received_at', '')::date, current_date),
          nullif(btrim(p_receipt->>'method'), ''),
          nullif(btrim(p_receipt->>'note'), ''))
  returning * into r;

  if pp.id is not null then
    newpaid := pp.paid_amount + amt;
    update public.project_payments set
      paid_amount = newpaid,
      paid_at = case when newpaid >= amount - 0.009 then coalesce(paid_at, now()) else paid_at end,
      updated_at = now()
    where id = pp.id;
  end if;

  return jsonb_build_object('ok', true, 'id', r.id, 'receipt_no', r.receipt_no, 'amount', r.amount);
end $fn$;

create or replace function public.office_receipts_list(p_code text, p_project_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; res jsonb;
begin
  if not public.throttle_ok('receipts_list', 240, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select coalesce(jsonb_agg(x order by (x->>'created_at') desc), '[]'::jsonb) into res from (
    select jsonb_build_object(
      'id', rr.id, 'project_id', rr.project_id, 'payment_id', rr.payment_id,
      'receipt_no', rr.receipt_no, 'amount', rr.amount, 'received_at', rr.received_at,
      'method', rr.method, 'note', rr.note, 'created_at', rr.created_at,
      'payment_label', (select pp.label from public.project_payments pp where pp.id = rr.payment_id)
    ) as x
    from public.payment_receipts rr
    where rr.office_id = v and rr.project_id = p_project_id and rr.archived_at is null
  ) s;

  return jsonb_build_object('ok', true, 'receipts', res);
end $fn$;

-- ===== ٨) المصروفات: قائمة + حفظ + أرشفة =====
create or replace function public.office_expenses_list(p_code text, p_project_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; res jsonb;
begin
  if not public.throttle_ok('expenses_list', 240, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select coalesce(jsonb_agg(x order by (x->>'spent_at') desc), '[]'::jsonb) into res from (
    select jsonb_build_object(
      'id', e.id, 'project_id', e.project_id, 'voucher_no', e.voucher_no,
      'category', e.category, 'beneficiary', e.beneficiary, 'amount', e.amount,
      'spent_at', e.spent_at, 'note', e.note, 'version', e.version, 'created_at', e.created_at
    ) as x
    from public.project_expenses e
    where e.office_id = v and e.project_id = p_project_id and e.archived_at is null
  ) s;

  return jsonb_build_object('ok', true, 'expenses', res);
end $fn$;

create or replace function public.office_expense_save(p_code text, p_expense jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; eid uuid; e public.project_expenses%rowtype; amt numeric; cat text; no_ integer;
begin
  if not public.throttle_ok('expense_save', 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  amt := coalesce(nullif(p_expense->>'amount', '')::numeric, 0);
  if amt <= 0 then return jsonb_build_object('ok', false, 'error', 'amount'); end if;
  cat := coalesce(nullif(btrim(p_expense->>'category'), ''), 'other');
  if cat not in ('materials','labor','equipment','transport','permits','other') then cat := 'other'; end if;

  if coalesce(p_expense->>'id', '') = '' then
    if not exists (select 1 from public.projects p
                    where p.id = (p_expense->>'project_id')::uuid and p.office_id = v) then
      return jsonb_build_object('ok', false, 'error', 'project');
    end if;
    no_ := public.bunyan_next_no(v, 'voucher');
    insert into public.project_expenses(office_id, project_id, voucher_no, category, beneficiary, amount, spent_at, note)
    values (v, (p_expense->>'project_id')::uuid, no_, cat,
            nullif(btrim(p_expense->>'beneficiary'), ''), amt,
            coalesce(nullif(p_expense->>'spent_at', '')::date, current_date),
            nullif(btrim(p_expense->>'note'), ''))
    returning id into eid;
    return jsonb_build_object('ok', true, 'id', eid, 'voucher_no', no_, 'created', true);
  end if;

  select * into e from public.project_expenses
   where id = (p_expense->>'id')::uuid and office_id = v and archived_at is null;
  if e.id is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;

  update public.project_expenses set
    category    = cat,
    beneficiary = nullif(btrim(p_expense->>'beneficiary'), ''),
    amount      = amt,
    spent_at    = coalesce(nullif(p_expense->>'spent_at', '')::date, spent_at),
    note        = nullif(btrim(p_expense->>'note'), ''),
    version     = version + 1,
    updated_at  = now()
  where id = e.id;

  return jsonb_build_object('ok', true, 'id', e.id, 'voucher_no', e.voucher_no, 'version', e.version + 1);
end $fn$;

create or replace function public.office_expense_archive(p_code text, p_expense_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid;
begin
  if not public.throttle_ok('expense_archive', 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  update public.project_expenses set archived_at = now(), version = version + 1
   where id = p_expense_id and office_id = v and archived_at is null;
  if not found then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  return jsonb_build_object('ok', true, 'id', p_expense_id);
end $fn$;

-- ===== ٩) ملخص مالي لمشروع (المصدر الوحيد للحساب) =====
create or replace function public.office_finance_project(p_code text, p_project_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; p public.projects%rowtype;
        contracted numeric; collected numeric; expenses numeric; expected_cost numeric;
        due_total numeric; overdue_total numeric; overdue_count integer; cats jsonb;
begin
  if not public.throttle_ok('finance_project', 240, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select * into p from public.projects
   where id = p_project_id and office_id = v and archived_at is null;
  if p.id is null then return jsonb_build_object('ok', false, 'error', 'project'); end if;

  contracted := coalesce(p.contract_value, 0);

  select coalesce(sum(r.amount), 0) into collected
    from public.payment_receipts r
   where r.office_id = v and r.project_id = p.id and r.archived_at is null;

  select coalesce(sum(e.amount), 0) into expenses
    from public.project_expenses e
   where e.office_id = v and e.project_id = p.id and e.archived_at is null;

  select coalesce(jsonb_agg(jsonb_build_object('category', c.category, 'total', c.total) order by c.total desc), '[]'::jsonb)
    into cats
    from (select e.category, sum(e.amount) as total
            from public.project_expenses e
           where e.office_id = v and e.project_id = p.id and e.archived_at is null
           group by e.category) c;

  -- التكلفة التقديرية: من بنود العرض المرتبط (تكلفة × كمية) لو موجود
  expected_cost := null;
  if p.quote_id is not null then
    begin
      select coalesce(sum(
               coalesce(nullif(i->>'cost', '')::numeric, 0) *
               coalesce(nullif(i->>'qty',  '')::numeric, 0)), 0)
        into expected_cost
        from public.quotes q,
             jsonb_array_elements(case when jsonb_typeof(q.data->'items') = 'array'
                                       then q.data->'items' else '[]'::jsonb end) i
       where q.id = p.quote_id and q.office_id = v;
    exception when others then
      expected_cost := null;
    end;
  end if;

  select coalesce(sum(greatest(pp.amount - pp.paid_amount, 0)), 0),
         coalesce(sum(case when pp.due_date < current_date then greatest(pp.amount - pp.paid_amount, 0) else 0 end), 0),
         coalesce(count(*) filter (where pp.due_date < current_date and pp.paid_amount < pp.amount), 0)
    into due_total, overdue_total, overdue_count
    from public.project_payments pp
   where pp.office_id = v and pp.project_id = p.id and pp.archived_at is null;

  return jsonb_build_object(
    'ok', true,
    'project', jsonb_build_object('id', p.id, 'name', p.name, 'status', p.status,
                                  'client_id', p.client_id, 'quote_id', p.quote_id,
                                  'contract_value', contracted, 'start_date', p.start_date,
                                  'target_end', p.target_end),
    'contracted', contracted,
    'collected', collected,
    'remaining', greatest(contracted - collected, 0),
    'due_total', due_total,
    'overdue_total', overdue_total,
    'overdue_count', overdue_count,
    'actual_cost', expenses,
    'expected_cost', expected_cost,
    'profit', collected - expenses,                    -- الربح = المحصّل − التكلفة الفعلية
    'expected_profit', case when expected_cost is null then null else contracted - expected_cost end,
    'cost_variance', case when expected_cost is null then null else expenses - expected_cost end,
    'collection_pct', case when contracted > 0 then round((collected / contracted) * 100, 1) else 0 end,
    'margin_pct', case when collected > 0 then round(((collected - expenses) / collected) * 100, 1) else 0 end,
    'expense_categories', cats
  );
end $fn$;

-- ===== ١٠) نظرة عامة على مالية المكتب =====
create or replace function public.office_finance_overview(p_code text)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; res jsonb; tot jsonb;
begin
  if not public.throttle_ok('finance_overview', 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select coalesce(jsonb_agg(x order by (x->>'name')), '[]'::jsonb) into res from (
    select jsonb_build_object(
      'id', p.id, 'name', p.name, 'status', p.status,
      'client_name', (select c.name from public.clients c where c.id = p.client_id),
      'contracted', coalesce(p.contract_value, 0),
      'collected', (select coalesce(sum(r.amount), 0) from public.payment_receipts r
                     where r.project_id = p.id and r.archived_at is null),
      'actual_cost', (select coalesce(sum(e.amount), 0) from public.project_expenses e
                       where e.project_id = p.id and e.archived_at is null),
      'overdue_total', (select coalesce(sum(greatest(pp.amount - pp.paid_amount, 0)), 0)
                          from public.project_payments pp
                         where pp.project_id = p.id and pp.archived_at is null
                           and pp.due_date is not null and pp.due_date < current_date
                           and pp.paid_amount < pp.amount)
    ) as x
    from public.projects p
    where p.office_id = v and p.archived_at is null
      and p.status <> 'cancelled'
  ) s;

  select jsonb_build_object(
    'projects', count(*),
    'contracted', coalesce(sum((x->>'contracted')::numeric), 0),
    'collected', coalesce(sum((x->>'collected')::numeric), 0),
    'actual_cost', coalesce(sum((x->>'actual_cost')::numeric), 0),
    'profit', coalesce(sum((x->>'collected')::numeric), 0) - coalesce(sum((x->>'actual_cost')::numeric), 0),
    'overdue_total', coalesce(sum((x->>'overdue_total')::numeric), 0)
  ) into tot
  from jsonb_array_elements(res) x;

  return jsonb_build_object('ok', true, 'totals', tot, 'projects', res);
end $fn$;

-- ===== ١١) الصلاحيات =====
do $do$
declare f text;
begin
  foreach f in array array[
    'public.office_payments_list(text,uuid)',
    'public.office_payment_save(text,jsonb)',
    'public.office_payment_archive(text,uuid)',
    'public.office_receipt_save(text,jsonb)',
    'public.office_receipts_list(text,uuid)',
    'public.office_expenses_list(text,uuid)',
    'public.office_expense_save(text,jsonb)',
    'public.office_expense_archive(text,uuid)',
    'public.office_finance_project(text,uuid)',
    'public.office_finance_overview(text)'
  ]
  loop
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('grant execute on function %s to anon', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
  execute 'revoke all on function public.bunyan_next_no(uuid,text) from public';
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.bunyan_next_no(uuid,text) from anon';
  end if;
end $do$;

commit;
