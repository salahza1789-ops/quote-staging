# خط الأساس — بنية قاعدة الستيجنق (bunyan-staging / suwdvlcjuifbwuwchoiv)

اتجمّع بقراءة كتالوج القاعدة نفسها من محرر SQL في لوحة Supabase بتاريخ 2026-12-18 ~21:39 القاهرة. قراءة فقط.

الغرض: مرجع ثابت للبنية اللي موجودة قبل أي ترحيل، ومقارنة أي تغيير عليه. **مش ملف تنفيذ**، لأن تنفيذ قاعدة من الصفر محتاج أجسام الدوال كاملة (تحت).

## الجداول (14) وعدد الصفوف وقت التسجيل

| الجدول | صفوف | RLS |
|---|---|---|
| office_audit | 17 | مفعّل |
| office_quota_months | 2 | مفعّل |
| office_settings | 3 | مفعّل |
| offices | 3 | مفعّل |
| plans | 3 | مفعّل |
| platform_admins | 1 | مفعّل |
| platform_config | 1 | مفعّل |
| quote_messages | 0 | مفعّل |
| quote_shares | 0 | مفعّل |
| quote_threads | 1 | مفعّل |
| quotes | 1 | مفعّل |
| rpc_throttle | 3 | مفعّل |
| subscriptions | 2 | مفعّل |
| terms_acceptances | 1 | مفعّل |

## الأعمدة (اللي اتقرأت بالكامل)

**offices:** id uuid! , owner uuid , name text! , logo_url text , color text , phone text , address text , active boolean! , created_at timestamptz! , code text , paid_until date , created_by uuid , claimed_at timestamptz , plan_id text , last_seen_at timestamptz

**quotes:** id uuid! , office_id uuid! , client_name text , total numeric , data jsonb! , created_at timestamptz! , updated_at timestamptz!

**office_settings:** office_id uuid! , data jsonb! , updated_at timestamptz! — مفاتيح data: brand, prices, savedAt

## شكل بيانات العرض

- `data`: model, pictures
- `data.model`: client, items, notes, office, quoteDate, showPrices, showQty
- `data.model.client`: نص فقط (اسم العميل) — مفيش موبايل ولا بريد محفوظ
- `data.model.office`: اسم المكتب (نص)
- `data.model.items[]`: {id, qty, cost, desc, unit, price}

## الدوال (46) — الأسماء كما هي في public

is_platform_admin, office_admin_delete, office_admin_extend, office_admin_list, office_admin_set, office_audit_list, office_audit_trg, office_claim, office_code_check, office_create, office_ensure_code, office_max_offices, office_mine, office_new_code, office_open, office_set_plan, office_settings_get, office_settings_get_by_code, office_settings_save, office_settings_save_by_code, office_state, office_subscription, office_touch, office_trial_start, office_update_by_code, office_usage, plan_save, plans_list, quote_delete_by_code, quote_inbox, quote_limit_guard, quote_msg_list, quote_msg_list_office, quote_msg_send, quote_msg_send_office, quote_msg_unread, quote_office_for, quote_save_by_code, quote_share_check, quote_share_create, quote_share_get, quote_share_reply, quote_share_revoke, quote_share_status, quote_share_status_many, throttle_ok

نمط الدوال: `SECURITY DEFINER` + `SET search_path TO 'public','pg_temp'`، وكلها بتبدأ بـ`throttle_ok` وتتحقق من كود المكتب و`active` و`paid_until`، وبترجع `jsonb_build_object('ok', ..., 'error', ...)`.

## السياسات (8)

- `offices.own_office_insert` [INSERT] with check: owner = auth.uid() AND plan_id IS NULL AND paid_until IS NULL AND code IS NULL AND created_by IS NOT DISTINCT FROM auth.uid()
- `offices.own_office_read` [SELECT] using: owner = auth.uid() AND active IS TRUE AND (paid_until IS NULL OR paid_until >= current_date)
- `offices.own_office_update` [UPDATE] using: نفس الشرط، with check: owner = auth.uid()
- `plans.plans_read` [SELECT] using: true
- `quotes.own_quotes` [ALL] using + with check: office_id IN (SELECT o.id FROM offices o WHERE o.owner = auth.uid() AND o.active IS TRUE AND (o.paid_until IS NULL OR o.paid_until >= current_date))
- `subscriptions.subs_read` [SELECT] using: office_id IN (SELECT o.id FROM offices o WHERE o.owner = auth.uid() OR o.created_by = auth.uid())
- `terms_acceptances.terms_own_insert` [INSERT] with check: user_id = auth.uid()
- `terms_acceptances.terms_own_read` [SELECT] using: user_id = auth.uid()

## اللي ناقص لبناء قاعدة من الصفر

أجسام الدوال الكاملة (46 دالة) وأعمدة الجداول اللي ماقرأتهاش بالكامل (office_audit, subscriptions, plans, platform_*, quote_*). الطريقة الصحيحة لأخذها: `pg_dump --schema-only` من القاعدة.

## بديل معتمد (قرار صاحب المنتج)

الخطة المجانية بتسمح بمشروعين وهم مستخدمين، فمفيش مشروع فاضي للاختبار. البديل المعتمد:

1. ملفات الترحيل تتنفذ على الستيجنق جوه معاملة + `ROLLBACK` الأول (كشف أخطاء الصياغة بدون تثبيت).
2. تنفيذ حقيقي، ومقارنة بصمة العرض وخط الأساس.
3. تنفيذ تاني لنفس الملفات (اختبار التكرار).
4. هذا الملف مرجع البنية، ولازم يتحول لـ`pg_dump --schema-only` في أول فرصة تتاح فيها قاعدة فاضية أو صلاحية اتصال مباشر.
