-- بُنيان — المرحلة ١ / ملف ٣ من ٣: ترحيل العملاء من العروض القديمة
-- قاعدة صاحب المنتج: مفيش دمج تلقائي. كل عرض قديم بيولّد عميل مستقل أول مرة،
-- ومحدش بيتدمج غير لما المكتب يقول «أيوه نفس العميل» من شاشة الاقتراحات.
-- الملف قابل للتكرار: العميل الواحد مربوط بعرضه المصدر بفهرس فريد.

begin;

insert into public.clients (office_id, name, name_key, source_quote_id)
select
  q.office_id,
  coalesce(nullif(btrim(coalesce(q.client_name, q.data->'model'->>'client', '')), ''), 'عميل بدون اسم'),
  public.bunyan_name_key(coalesce(nullif(btrim(coalesce(q.client_name, q.data->'model'->>'client', '')), ''), 'عميل بدون اسم')),
  q.id
from public.quotes q
where q.client_id is null
on conflict (office_id, source_quote_id) where source_quote_id is not null do nothing;

update public.quotes q
   set client_id = c.id
  from public.clients c
 where c.source_quote_id = q.id
   and c.office_id = q.office_id
   and q.client_id is null;

commit;
