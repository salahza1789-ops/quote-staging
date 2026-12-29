-- بُنيان — إصلاح: أكواد المكاتب بحروف صغيرة كانت بتفشل في مشاركة العرض
-- quote_office_for كانت بتقارن الكود بحساسية للحروف (code = trim(p_code))
-- فـ quote_share_create بترجع error=code لما الكود يتبعت demo2026 بدل DEMO2026.
-- الإصلاح: مقارنة موحّدة (upper + trim) — بيغطي أي مسار بيستخدم نفس الدالة.
-- آمن للتكرار.

begin;

create or replace function public.quote_office_for(p_code text)
returns public.offices language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare o public.offices;
begin
  if p_code is not null and length(trim(p_code)) > 0 then
    select * into o from public.offices
     where upper(code) = upper(trim(p_code)) and active
     limit 1;
  else
    select * into o from public.offices
     where owner = auth.uid() and active
     order by created_at desc
     limit 1;
  end if;
  return o;
end $function$;

commit;
