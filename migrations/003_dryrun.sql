-- بُنيان — معاينة ترحيل العملاء (قراءة فقط، مفيش أي تعديل)
-- بيتنفذ قبل 003، وبيقرا بس. مستقل عن أي ملف تاني (مش محتاج 001 يتنفذ قبله).

with src as (
  select q.id as quote_id,
         q.office_id,
         q.client_name,
         q.data->'model'->>'client' as model_client,
         coalesce(nullif(btrim(coalesce(q.client_name, q.data->'model'->>'client', '')), ''),
                  'عميل بدون اسم') as raw_name
    from public.quotes q
),
norm as (
  select s.*,
         regexp_replace(
           regexp_replace(lower(btrim(s.raw_name)), '^(أ\.|ا\.|م\.|د\.|مهندس)\s*', ''),
           '\s+', ' ', 'g') as name_key
    from src s
)
select
  (select count(*) from norm)                                        as quotes_total,
  (select count(*) from norm where client_name is null
      and model_client is null)                                      as quotes_without_name,
  (select count(*) from norm)                                        as clients_to_create,
  (select count(distinct (office_id, name_key)) from norm)           as distinct_names,
  (select count(*) from norm) - (select count(distinct (office_id, name_key)) from norm)
                                                                     as would_collide_on_name,
  (select coalesce(jsonb_agg(jsonb_build_object(
      'office', o.name, 'quote_id', n.quote_id, 'name', n.raw_name, 'name_key', n.name_key
    ) order by o.name, n.quote_id), '[]'::jsonb)
     from norm n join public.offices o on o.id = n.office_id)        as rows_to_create;
