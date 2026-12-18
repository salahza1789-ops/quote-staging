#!/bin/sh
# فحص قبل أي رفع لريبو الستيجنق. بيرجع 1 (فشل) لو لقى أي أثر لمفاتيح أو مشروع الإنتاج،
# أو لو المفاتيح موجودة في أي ملف غير config.js.
set -u
PROD_REF="ygagcpnzqnvopssahyal"
STG_REF="suwdvlcjuifbwuwchoiv"
fail=0

# ١) ممنوع أي ذكر لمشروع الإنتاج
hits=$(grep -rl "$PROD_REF" . --exclude-dir=.git --exclude=check-keys.sh 2>/dev/null)
if [ -n "$hits" ]; then
  echo "فشل: مشروع الإنتاج مذكور في:"; echo "$hits"; fail=1
fi

# ٢) config.js لازم يكون موجود وبيئة الستيجنق
if [ ! -f config.js ]; then
  echo "فشل: config.js مش موجود"; fail=1
elif ! grep -q "env: 'staging'" config.js; then
  echo "فشل: config.js مش معرّف كـstaging"; fail=1
elif ! grep -q "$STG_REF" config.js; then
  echo "فشل: config.js مش بيشاور على مشروع الستيجنق"; fail=1
fi

# ٣) المفاتيح ممنوع تكون في أي ملف تاني
leak=$(grep -rl "supabase\.co" . --exclude-dir=.git --exclude=config.js --exclude=check-keys.sh --exclude=*.md --exclude='supabase*.js' 2>/dev/null)
if [ -n "$leak" ]; then
  echo "فشل: عنوان مشروع مكتوب بره config.js في:"; echo "$leak"; fail=1
fi

# ٤) مكتبة Supabase موجودة باسمها الصح
if [ ! -f supabase.js ]; then
  echo "فشل: supabase.js مش موجود (الأبلكيشن مش هيشتغل)"; fail=1
fi

if [ "$fail" -eq 0 ]; then echo "سليم: مفيش أي أثر للإنتاج، والمفاتيح في config.js بس"; fi
exit "$fail"
