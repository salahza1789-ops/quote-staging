-- 004: صلاحيات الجداول الجديدة (clients / projects / client_link_dismissals) لمستخدمي المكتب
-- السبب: 001 أنشأ الجداول والسياسات بس من غير GRANT، فـ authenticated كان بياخد "permission denied for table clients".
-- ملاحظة: دوال office_*_by_code شغالة أصلاً لأنها SECURITY DEFINER، بس الوضع بالجلسة (RLS) محتاج الصلاحيات دي.

grant select, insert, update on public.clients to authenticated;
grant select, insert, update on public.projects to authenticated;
grant select, insert on public.client_link_dismissals to authenticated;

-- تحقق
select has_table_privilege('authenticated','public.clients','SELECT') as clients_sel,
       has_table_privilege('authenticated','public.projects','INSERT') as projects_ins,
       has_table_privilege('authenticated','public.client_link_dismissals','INSERT') as dismiss_ins;
