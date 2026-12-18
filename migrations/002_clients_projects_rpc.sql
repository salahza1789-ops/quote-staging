-- بُنيان — المرحلة ١ / ملف ٢ من ٣: الدوال
-- نفس نمط الدوال الموجودة: throttle، حارس المكتب، ورد jsonb فيه ok/error.
-- كل الدوال بتشتغل على office_id اللي راجع من الكود، مش على أي حاجة جاية من العميل.

begin;

-- ===== قائمة العملاء =====
create or replace function public.office_clients_list(p_code text)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; res jsonb;
begin
  if not public.throttle_ok('clients_list', 240, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select coalesce(jsonb_agg(x order by x->>'name'), '[]'::jsonb) into res from (
    select jsonb_build_object(
      'id', c.id, 'name', c.name, 'phone', c.phone, 'email', c.email,
      'address', c.address, 'notes', c.notes, 'version', c.version,
      'archived', (c.archived_at is not null),
      'source_quote_id', c.source_quote_id,
      'created_at', c.created_at,
      'quotes_count',    (select count(*) from public.quotes q where q.client_id = c.id),
      'projects_count',  (select count(*) from public.projects p where p.client_id = c.id),
      'quotes_total',    (select coalesce(sum(q.total), 0) from public.quotes q where q.client_id = c.id),
      'contract_total',  (select coalesce(sum(p.contract_value), 0) from public.projects p where p.client_id = c.id)
    ) as x
    from public.clients c
    where c.office_id = v
  ) s;

  return jsonb_build_object('ok', true, 'clients', res);
end $fn$;

-- ===== حفظ عميل (إضافة أو تعديل) =====
create or replace function public.office_client_save(p_code text, p_client jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; cid uuid; vname text; vver integer; r public.clients%rowtype;
begin
  if not public.throttle_ok('client_save', 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  vname := btrim(coalesce(p_client->>'name', ''));
  if vname = '' then return jsonb_build_object('ok', false, 'error', 'name'); end if;
  if length(vname) > 200 then return jsonb_build_object('ok', false, 'error', 'long'); end if;

  cid := nullif(p_client->>'id', '')::uuid;

  if cid is null then
    insert into public.clients (office_id, name, name_key, phone, email, address, notes)
    values (v, vname, public.bunyan_name_key(vname),
            nullif(btrim(coalesce(p_client->>'phone', '')), ''),
            nullif(btrim(coalesce(p_client->>'email', '')), ''),
            nullif(btrim(coalesce(p_client->>'address', '')), ''),
            nullif(btrim(coalesce(p_client->>'notes', '')), ''))
    returning * into r;
  else
    vver := coalesce((p_client->>'version')::integer, 0);
    update public.clients set
      name      = vname,
      name_key  = public.bunyan_name_key(vname),
      phone     = nullif(btrim(coalesce(p_client->>'phone', '')), ''),
      email     = nullif(btrim(coalesce(p_client->>'email', '')), ''),
      address   = nullif(btrim(coalesce(p_client->>'address', '')), ''),
      notes     = nullif(btrim(coalesce(p_client->>'notes', '')), ''),
      version   = version + 1,
      updated_at = now()
    where id = cid and office_id = v and version = vver
    returning * into r;

    if r.id is null then
      if exists (select 1 from public.clients where id = cid and office_id = v) then
        return jsonb_build_object('ok', false, 'error', 'stale');
      end if;
      return jsonb_build_object('ok', false, 'error', 'notfound');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'client', jsonb_build_object(
    'id', r.id, 'name', r.name, 'phone', r.phone, 'email', r.email,
    'address', r.address, 'notes', r.notes, 'version', r.version));
end $fn$;

-- ===== أرشفة عميل =====
create or replace function public.office_client_archive(p_code text, p_client_id uuid, p_archived boolean)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; r public.clients%rowtype;
begin
  if not public.throttle_ok('client_archive', 60, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  update public.clients
     set archived_at = case when p_archived then now() else null end,
         version = version + 1,
         updated_at = now()
   where id = p_client_id and office_id = v
  returning * into r;

  if r.id is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;
  return jsonb_build_object('ok', true, 'id', r.id, 'archived', (r.archived_at is not null), 'version', r.version);
end $fn$;

-- ===== ملف العميل =====
create or replace function public.office_client_profile(p_code text, p_client_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; c public.clients%rowtype; qs jsonb; ps jsonb;
begin
  if not public.throttle_ok('client_profile', 240, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select * into c from public.clients where id = p_client_id and office_id = v;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', q.id, 'total', q.total, 'created_at', q.created_at, 'project_id', q.project_id)
         order by q.created_at desc), '[]'::jsonb) into qs
    from public.quotes q where q.client_id = c.id and q.office_id = v;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'name', p.name, 'status', p.status,
           'contract_value', p.contract_value, 'start_date', p.start_date, 'created_at', p.created_at)
         order by p.created_at desc), '[]'::jsonb) into ps
    from public.projects p where p.client_id = c.id and p.office_id = v;

  return jsonb_build_object('ok', true,
    'client', jsonb_build_object(
      'id', c.id, 'name', c.name, 'phone', c.phone, 'email', c.email,
      'address', c.address, 'notes', c.notes, 'version', c.version,
      'archived', (c.archived_at is not null)),
    'quotes', qs,
    'projects', ps,
    'quotes_total',   coalesce((select sum(q.total) from public.quotes q where q.client_id = c.id and q.office_id = v), 0),
    'contract_total', coalesce((select sum(p.contract_value) from public.projects p where p.client_id = c.id and p.office_id = v), 0));
end $fn$;

-- ===== قائمة المشاريع =====
create or replace function public.office_projects_list(p_code text)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; res jsonb;
begin
  if not public.throttle_ok('projects_list', 240, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) into res from (
    select jsonb_build_object(
      'id', p.id, 'name', p.name, 'status', p.status,
      'contract_value', p.contract_value, 'start_date', p.start_date, 'target_end', p.target_end,
      'address', p.address, 'notes', p.notes, 'version', p.version,
      'created_at', p.created_at,
      'client_id', p.client_id,
      'client_name', (select c.name from public.clients c where c.id = p.client_id),
      'quote_id', p.quote_id
    ) as x
    from public.projects p
    where p.office_id = v and p.archived_at is null
  ) s;

  return jsonb_build_object('ok', true, 'projects', res);
end $fn$;

-- ===== حفظ مشروع (إضافة أو تعديل، بما فيها تغيير الحالة) =====
create or replace function public.office_project_save(p_code text, p_project jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; pid uuid; vname text; vstatus text; vver integer; r public.projects%rowtype;
begin
  if not public.throttle_ok('project_save', 120, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  vname := btrim(coalesce(p_project->>'name', ''));
  if vname = '' then return jsonb_build_object('ok', false, 'error', 'name'); end if;

  vstatus := coalesce(nullif(btrim(coalesce(p_project->>'status', '')), ''), 'contracted');
  if vstatus not in ('contracted','active','paused','delivered','cancelled') then
    return jsonb_build_object('ok', false, 'error', 'status');
  end if;

  pid := nullif(p_project->>'id', '')::uuid;

  if pid is null then
    insert into public.projects (office_id, client_id, quote_id, name, status, contract_value,
                                 start_date, target_end, address, notes)
    values (v,
            nullif(p_project->>'client_id', '')::uuid,
            nullif(p_project->>'quote_id', '')::uuid,
            vname, vstatus,
            coalesce((p_project->>'contract_value')::numeric, 0),
            nullif(p_project->>'start_date', '')::date,
            nullif(p_project->>'target_end', '')::date,
            nullif(btrim(coalesce(p_project->>'address', '')), ''),
            nullif(btrim(coalesce(p_project->>'notes', '')), ''))
    returning * into r;
  else
    vver := coalesce((p_project->>'version')::integer, 0);
    update public.projects set
      client_id      = coalesce(nullif(p_project->>'client_id', '')::uuid, client_id),
      name           = vname,
      status         = vstatus,
      contract_value = coalesce((p_project->>'contract_value')::numeric, contract_value),
      start_date     = nullif(p_project->>'start_date', '')::date,
      target_end     = nullif(p_project->>'target_end', '')::date,
      address        = nullif(btrim(coalesce(p_project->>'address', '')), ''),
      notes          = nullif(btrim(coalesce(p_project->>'notes', '')), ''),
      version        = version + 1,
      updated_at     = now()
    where id = pid and office_id = v and version = vver
    returning * into r;

    if r.id is null then
      if exists (select 1 from public.projects where id = pid and office_id = v) then
        return jsonb_build_object('ok', false, 'error', 'stale');
      end if;
      return jsonb_build_object('ok', false, 'error', 'notfound');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'project', jsonb_build_object(
    'id', r.id, 'name', r.name, 'status', r.status, 'contract_value', r.contract_value,
    'client_id', r.client_id, 'quote_id', r.quote_id, 'version', r.version));
end $fn$;

-- ===== تحويل عرض لمشروع (آمن لو اتكرر) =====
create or replace function public.office_quote_to_project(p_code text, p_quote_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; q public.quotes%rowtype; p public.projects%rowtype;
        cid uuid; cname text; pname text;
begin
  if not public.throttle_ok('quote_to_project', 60, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select * into q from public.quotes where id = p_quote_id and office_id = v;
  if q.id is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;

  if q.project_id is not null then
    select * into p from public.projects where id = q.project_id and office_id = v;
    if p.id is not null then
      return jsonb_build_object('ok', true, 'created', false, 'project_id', p.id,
                                'client_id', p.client_id, 'contract_value', p.contract_value);
    end if;
  end if;

  cid := q.client_id;
  if cid is null then
    cname := nullif(btrim(coalesce(q.client_name, q.data->'model'->>'client', '')), '');
    if cname is null then cname := 'عميل بدون اسم'; end if;
    insert into public.clients (office_id, name, name_key, source_quote_id)
    values (v, cname, public.bunyan_name_key(cname), q.id)
    on conflict (office_id, source_quote_id) where source_quote_id is not null do nothing
    returning id into cid;
    if cid is null then
      select id into cid from public.clients where office_id = v and source_quote_id = q.id;
    end if;
  end if;

  pname := coalesce(nullif(btrim(coalesce(q.data->'model'->>'projectName', '')), ''),
                    nullif(btrim(coalesce(q.client_name, '')), ''),
                    'مشروع');

  insert into public.projects (office_id, client_id, quote_id, name, status, contract_value, address)
  values (v, cid, q.id, pname, 'contracted', coalesce(q.total, 0),
          nullif(btrim(coalesce(q.data->'model'->>'projectAddress', '')), ''))
  on conflict (quote_id) where quote_id is not null do nothing
  returning * into p;

  if p.id is null then
    select * into p from public.projects where quote_id = q.id and office_id = v;
    if p.id is null then return jsonb_build_object('ok', false, 'error', 'conflict'); end if;
    return jsonb_build_object('ok', true, 'created', false, 'project_id', p.id,
                              'client_id', p.client_id, 'contract_value', p.contract_value);
  end if;

  update public.quotes set client_id = cid, project_id = p.id, updated_at = now() where id = q.id;

  return jsonb_build_object('ok', true, 'created', true, 'project_id', p.id,
                            'client_id', cid, 'contract_value', p.contract_value);
end $fn$;

-- ===== اقتراحات «ده نفس العميل؟» (اقتراح فقط، مفيش دمج) =====
create or replace function public.office_client_merge_suggestions(p_code text, p_client_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; c public.clients%rowtype; res jsonb;
begin
  if not public.throttle_ok('client_suggest', 240, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  select * into c from public.clients where id = p_client_id and office_id = v;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', o.id, 'name', o.name, 'phone', o.phone,
           'reason', case when o.name_key = c.name_key then 'name' else 'phone' end,
           'same_name', (o.name_key = c.name_key),
           'same_phone4', (c.phone4 <> '' and o.phone4 = c.phone4))
         order by o.created_at), '[]'::jsonb) into res
    from public.clients o
   where o.office_id = v
     and o.id <> c.id
     and o.archived_at is null
     and ( o.name_key = c.name_key
           or (c.phone4 <> '' and o.phone4 = c.phone4) )
     and not exists (
       select 1 from public.client_link_dismissals d
        where d.office_id = v
          and d.client_a = least(o.id, c.id)
          and d.client_b = greatest(o.id, c.id));

  return jsonb_build_object('ok', true, 'suggestions', res);
end $fn$;

-- ===== «مش نفس العميل» =====
create or replace function public.office_client_suggestion_dismiss(p_code text, p_a uuid, p_b uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid;
begin
  if not public.throttle_ok('client_dismiss', 60, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  if p_a = p_b then return jsonb_build_object('ok', false, 'error', 'same'); end if;
  if not exists (select 1 from public.clients where id = p_a and office_id = v)
     or not exists (select 1 from public.clients where id = p_b and office_id = v) then
    return jsonb_build_object('ok', false, 'error', 'notfound');
  end if;

  insert into public.client_link_dismissals (office_id, client_a, client_b)
  values (v, least(p_a, p_b), greatest(p_a, p_b))
  on conflict (client_a, client_b) do nothing;

  return jsonb_build_object('ok', true);
end $fn$;

-- ===== دمج عميلين (بعد ما المكتب يأكد إنهم نفس العميل) =====
create or replace function public.office_client_merge(p_code text, p_keep uuid, p_merge uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $fn$
declare g jsonb; v uuid; k public.clients%rowtype; m public.clients%rowtype;
begin
  if not public.throttle_ok('client_merge', 30, 60) then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  g := public.bunyan_office_guard(p_code);
  if not (g->>'ok')::boolean then return g; end if;
  v := (g->>'office_id')::uuid;

  if p_keep = p_merge then return jsonb_build_object('ok', false, 'error', 'same'); end if;

  select * into k from public.clients where id = p_keep and office_id = v;
  select * into m from public.clients where id = p_merge and office_id = v;
  if k.id is null or m.id is null then return jsonb_build_object('ok', false, 'error', 'notfound'); end if;

  update public.quotes   set client_id = k.id where client_id = m.id and office_id = v;
  update public.projects set client_id = k.id where client_id = m.id and office_id = v;

  update public.clients set
    phone   = coalesce(phone,   m.phone),
    email   = coalesce(email,   m.email),
    address = coalesce(address, m.address),
    notes   = coalesce(notes,   m.notes),
    version = version + 1,
    updated_at = now()
  where id = k.id;

  update public.clients set archived_at = now(), version = version + 1, updated_at = now()
  where id = m.id;

  delete from public.client_link_dismissals
   where office_id = v and (client_a = m.id or client_b = m.id);

  return jsonb_build_object('ok', true, 'kept', k.id, 'merged', m.id);
end $fn$;

commit;
