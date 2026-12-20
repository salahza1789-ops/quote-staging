/* إعدادات البيئة — الملف الوحيد اللي فيه المفاتيح.
   ده ملف الستيجنق: ممنوع أي مفتاح أو ref إنتاج هنا. */
window.BUNYAN_CONFIG = { url: 'https://suwdvlcjuifbwuwchoiv.supabase.co', key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN1d2R2bGNqdWlmYnd1d2Nob2l2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc2MTYxOTIsImV4cCI6MjExMzE5MjE5Mn0.FsdUdjPhiZn1LR1oZBWHP9kt2i1Fb6soOvbwzMvLBm4', env: 'staging' };

/* بصمة النسخة: بتتغيّر مع أي تعديل في ملفات الوحدات.
   الـservice worker بقى بيجيب ملفات الكود من الشبكة الأول (no-store)،
   فالبصمة دي مجرد تأكيد إضافي — بتمنع كاش المتصفح في أول زيارة كمان. */
window.BUNYAN_BUILD = '20261220-1926';

/* تحميل الوحدات المستقلة — كل وحدة في ملف لوحدها عشان index.html يفضل زي ما هو */
(function () {
    var build = window.BUNYAN_BUILD || '1';
    ['bunyan-items.js', 'bunyan-pdf.js', 'bunyan-finance.js', 'bunyan-takeoff.js'].forEach(function (name) {
        var s = document.createElement('script');
        s.src = name + '?v=' + build;
        s.async = true;
        document.head.appendChild(s);
    });
})();
