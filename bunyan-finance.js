/* بُنيان — Sprint 3 / بند ٥: شاشة المالية (دفعات، سندات قبض، مصروفات/سندات صرف، ربح لكل مشروع)
   ملف مستقل بيتحمّل بعد التطبيق — مفيش أي تعديل على index.html.
   القاعدة: قيمة العقد مش ربح. الربح = المحصّل − التكلفة الفعلية، والحساب كله من السيرفر.
   التصميم: كلام بسيط الأول، والمصطلح المحاسبي صغير تحته. اللون مش الإشارة الوحيدة (فيه أسهم وكلام). */
(function () {
  var tries = 0;
  function ready() {
    try {
      return typeof sb !== 'undefined' && typeof el === 'function' && typeof money === 'function'
        && !!document.querySelector('[data-pane="projects"]');
    } catch (e) { return false; }
  }
  function boot() {
    if (!ready()) { if (++tries < 400) setTimeout(boot, 100); return; }
    try { init(); } catch (e) { /* */ }
  }
  boot();

  function init() {
    if (window.BUNYAN_FIN && window.BUNYAN_FIN.ready) return;
    var FIN = { ready: true, projectId: '', data: null, receiptFor: '' };
    window.BUNYAN_FIN = FIN;

    var CAT = { materials: 'خامات', labor: 'مصنعية', equipment: 'معدات', transport: 'نقل', permits: 'تصاريح', other: 'أخرى' };
    var METHOD = { cash: 'كاش', bank: 'تحويل بنكي', wallet: 'محفظة إلكترونية', cheque: 'شيك' };
    var C = { in: '#1a7f4b', out: '#b42318', profit: '#8a6d1f', plain: '#5c6a7a' };

    function code() { try { return officeCode || ''; } catch (e) { return ''; } }
    async function rpc(name, args) {
      try { var r = await sb.rpc(name, args); return (r && r.data) ? r.data : null; } catch (e) { return null; }
    }
    function e0(v) { try { return typeof esc === 'function' ? esc(v) : String(v == null ? '' : v); } catch (e) { return String(v == null ? '' : v); } }
    function m(v) { try { return latin(money(Number(v) || 0)); } catch (e) { return latin(Math.round(Number(v) || 0)); } }
    function pct(v) { return (v === null || v === undefined) ? '—' : String(v) + '%'; }
    function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function numOf(v) { return Number(String(v == null ? '' : v).replace(/[^\d.]/g, '')) || 0; }
    function say(msg, bad) { try { if (typeof toast === 'function') toast(msg); } catch (e) { } var s = el('finStatus'); if (s) { s.textContent = msg; s.className = 'status' + (bad ? ' error' : ''); } }

    /* ---------- تصدير Excel (CSV) ---------- */
    function csvCell(v) {
      var t = String(v == null ? '' : v);
      if (/[",\r\n]/.test(t)) return '"' + t.replace(/"/g, '""') + '"';
      return t;
    }
    function toCsv(rows) { return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'; }
    function downloadCsv(name, rows) {
      var blob = new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }
    function latin(v) {
      return String(v == null ? '' : v).replace(/[٠-٩]/g, function (ch) { return String(ch.charCodeAt(0) - 0x0660); })
                                     .replace(/[۰-۹]/g, function (ch) { return String(ch.charCodeAt(0) - 0x06F0); });
    }
    function dmy(d) {
      var x = d ? new Date(d) : new Date();
      if (isNaN(x.getTime())) return '';
      var dd = String(x.getDate()).padStart(2, '0');
      var mm = String(x.getMonth() + 1).padStart(2, '0');
      return dd + '-' + mm + '-' + x.getFullYear();
    }
    function stamp() { var d = new Date(); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); }

    /* ---------- كروت الأرقام ---------- */
    /* big = الرقم الكبير، plain = سطر بسيط يشرحه، term = المصطلح المحاسبي الصغير، tone = لون + سهم */
    function bigCard(o) {
      var tone = o.tone === 'in' ? C.in : (o.tone === 'out' ? C.out : (o.tone === 'profit' ? C.profit : '#1f3a5f'));
      var arrow = o.tone === 'in' ? '↓ ' : (o.tone === 'out' ? '↑ ' : '');
      return '<div class="stat" style="border-inline-start:5px solid ' + tone + '">' +
        '<div class="k" style="font-size:13.5px">' + e0(o.title) + '</div>' +
        '<div class="v" style="font-size:30px;color:' + tone + '">' + arrow + e0(o.value) + '</div>' +
        '<div class="n" style="font-size:12.5px;line-height:1.6">' + e0(o.plain) + '</div>' +
        (o.term ? '<div class="n" style="font-size:11px;opacity:.65">' + e0(o.term) + '</div>' : '') +
        '</div>';
    }
    function smallCard(o) {
      var tone = o.tone === 'in' ? C.in : (o.tone === 'out' ? C.out : (o.tone === 'profit' ? C.profit : '#1f3a5f'));
      return '<div class="stat">' +
        '<div class="k" style="font-size:12.5px">' + e0(o.title) + '</div>' +
        '<div class="v" style="font-size:19px;color:' + tone + '">' + e0(o.value) + '</div>' +
        '<div class="n" style="font-size:12px;line-height:1.55">' + e0(o.plain) + '</div>' +
        '</div>';
    }

    /* ---------- الهيكل ---------- */
    function mount() {
      if (document.querySelector('[data-pane="finance"]')) return true;
      var projPane = document.querySelector('[data-pane="projects"]');
      if (!projPane) return false;

      var nav = document.querySelector('[data-goto="projects"]');
      if (nav && nav.parentNode && !el('navFinance')) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'navbtn';
        b.id = 'navFinance';
        b.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h18v12H3z"/><path d="M3 11h18"/><circle cx="8" cy="15" r="1.4"/></svg><span>الإدارة المالية</span>';
        nav.parentNode.insertBefore(b, nav.nextSibling);
        b.addEventListener('click', function (ev) { ev.preventDefault(); showFinance(); });
      }

      var sec = document.createElement('section');
      sec.className = 'pane';
      sec.setAttribute('data-pane', 'finance');
      sec.hidden = true;
      sec.innerHTML =
        '<section class="panel">' +
        '  <h2>الإدارة المالية</h2>' +
        '  <p class="hint">بالحساب البسيط: اللي دخل حسابك، اللي صرفته، واللي لسه هيجيلك. قيمة التعاقد لوحدها مش ربح.</p>' +
        '  <div id="finTotals"></div>' +
        '  <div class="actions"><button type="button" id="finRefresh">تحديث الأرقام</button><button type="button" id="finExportCsv">تصدير Excel (CSV)</button><button type="button" id="finExportPng">صورة PNG</button></div>' +
        '  <p class="status" id="finStatus"></p>' +
        '  <div class="quote-list" id="finProjects"></div>' +
        '</section>' +
        '<section class="panel" id="finDetail" hidden></section>';
      projPane.parentNode.insertBefore(sec, projPane.nextSibling);

      function on(id, fn) { var x = el(id); if (x) x.addEventListener('click', fn); }
      on('finRefresh', function () { loadOverview(); if (FIN.projectId) openProject(FIN.projectId); });
      on('finExportCsv', exportOverviewCsv);
      on('finExportPng', summaryPng);
      el('finProjects').addEventListener('click', function (ev) {
        var go = ev.target.closest ? ev.target.closest('[data-goto-projects]') : null;
        if (go) { var p = document.querySelector('[data-goto="projects"]'); if (p) p.click(); return; }
        var b = ev.target.closest ? ev.target.closest('[data-finopen]') : null;
        if (b) openProject(b.getAttribute('data-finopen'));
      });
      el('finDetail').addEventListener('click', onDetailClick);
      return true;
    }

    function showFinance() {
      var panes = document.querySelectorAll('.pane');
      for (var i = 0; i < panes.length; i++) panes[i].hidden = panes[i].getAttribute('data-pane') !== 'finance';
      var navs = document.querySelectorAll('.navbtn[data-goto]');
      for (var j = 0; j < navs.length; j++) navs[j].removeAttribute('aria-current');
      var mine = el('navFinance'); if (mine) mine.setAttribute('aria-current', 'page');
      var t = el('tbTitle'); if (t) t.textContent = 'الإدارة المالية';
      window.scrollTo(0, 0);
      loadOverview();
    }

    /* ---------- نظرة عامة ---------- */
    async function loadOverview() {
      if (!code()) { say('افتح التطبيق من لينك المكتب أول.', true); return; }
      var d = await rpc('office_finance_overview', { p_code: code() });
      if (!d || !d.ok) { say(d && d.error === 'busy' ? 'الخدمة مشغولة، جرّب تاني بعد لحظة.' : 'مقدرناش نجيب أرقام الفلوس دلوقتي.', true); return; }
      FIN.data = d;
      var t = d.totals || {};
      var contracted = Number(t.contracted) || 0, collected = Number(t.collected) || 0;
      var cost = Number(t.actual_cost) || 0, profit = Number(t.profit) || 0, overdue = Number(t.overdue_total) || 0;
      var left = Math.max(contracted - collected, 0);

      var netCash = collected - cost;
      var projs = (d.projects || []);
      var withEc = projs.filter(function (p) { return p.expected_cost !== null && p.expected_cost !== undefined; });
      var expProfit = withEc.length ? withEc.reduce(function (a, p) {
        return a + (Number(p.contracted) || 0) - Number(p.expected_cost);
      }, 0) : null;
      var ecPartial = withEc.length > 0 && withEc.length < projs.length;

      el('finTotals').innerHTML =
        '<div class="stats" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr))">' +
        bigCard({ title: 'لسه هتاخد', value: m(left), tone: 'plain',
                  plain: 'فلوس لسه ما وصلتش — الباقي من قيمة التعاقد.', term: 'الباقي على العميل' }) +
        bigCard({ title: 'اللي اتحصّل', value: m(collected), tone: 'in',
                  plain: 'الفلوس اللي دخلت حسابك فعلًا.', term: 'المحصّل' }) +
        bigCard({ title: 'اللي صرفته', value: m(cost), tone: 'out',
                  plain: 'فلوس خرجت منك على الشغل: خامات ومصنعية ونقل.', term: 'التكلفة الفعلية' }) +
        '</div>' +
        '<div class="stats" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-top:12px">' +
        smallCard({ title: 'صافي النقد لحد دلوقتي', value: m(netCash), tone: netCash < 0 ? 'out' : 'profit',
                    plain: 'اللي اتحصّل ناقص اللي صرفته — اللي في إيدك فعلًا.' }) +
        smallCard({ title: expProfit === null ? 'الربح المتوقع: غير محسوب' : (expProfit < 0 ? 'متوقع خسارة' : 'الربح المتوقع'),
                    value: expProfit === null ? '—' : m(Math.abs(expProfit)),
                    tone: expProfit === null ? 'plain' : (expProfit < 0 ? 'out' : 'in'),
                    plain: expProfit === null ? 'اربط المشروع بعرض أو سجّل التكلفة التقديرية.'
                          : (ecPartial ? 'قيمة التعاقد ناقص التكلفة التقديرية — محسوب على ' + withEc.length + ' من ' + projs.length + ' مشروع.' : 'قيمة التعاقد ناقص التكلفة التقديرية.') }) +
        smallCard({ title: 'متأخر عليك', value: m(overdue), tone: overdue > 0 ? 'out' : 'plain',
                    plain: overdue > 0 ? 'دفعات فات ميعادها ومحتاجة متابعة.' : 'مفيش دفعات فات ميعادها.' }) +
        smallCard({ title: 'قيمة التعاقدات', value: m(contracted), tone: 'plain',
                    plain: 'إجمالي اللي اتفقت عليه — ده مش ربح.' }) +
        '</div>';

      renderProjects(d.projects || []);
    }

    function renderProjects(list) {
      var box = el('finProjects');
      if (!list.length) {
        box.innerHTML = '<div class="panel" style="text-align:center;padding:26px 18px">' +
          '<div style="font-size:34px">📋</div>' +
          '<h3 style="margin:8px 0">لسه مفيش مشاريع</h3>' +
          '<p class="hint">أول ما تحوّل عرض سعر مقبول لمشروع، هتلاقي هنا مين دفع ومين لسه، وإيه اللي صرفته وإيه ربحك.</p>' +
          '<div class="actions" style="justify-content:center"><button type="button" class="primary" data-goto-projects="1">روح للمشاريع وابدأ</button></div>' +
          '</div>';
        return;
      }
      box.innerHTML = '<h3 style="margin:18px 0 8px">مشروع مشروع</h3>' + list.map(function (p) {
        var contracted = Number(p.contracted) || 0, collected = Number(p.collected) || 0;
        var cost = Number(p.actual_cost) || 0, overdue = Number(p.overdue_total) || 0;
        var netCash = collected - cost, left = Math.max(contracted - collected, 0);
        var ec = (p.expected_cost === null || p.expected_cost === undefined) ? null : Number(p.expected_cost);
        var expProfit = ec === null ? null : contracted - ec;
        function chip(color, label, value) {
          return '<div style="min-width:120px"><div style="font-size:12px;color:' + C.plain + '">' + label + '</div>' +
                 '<div style="font-size:17px;font-weight:800;color:' + color + '">' + value + '</div></div>';
        }
        return '<div style="border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin-bottom:10px;background:#fff">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">' +
          '  <div>' +
          '    <div style="font-weight:800;font-size:16px">' + e0(p.name || 'مشروع') + '</div>' +
          '    <div class="meta">' + e0(p.client_name || 'من غير عميل') + ' · اتفقنا على ' + e0(m(contracted)) + '</div>' +
          (overdue > 0 ? '    <div class="meta" style="color:' + C.out + ';font-weight:700">● متأخر ' + e0(m(overdue)) + ' — محتاج متابعة</div>' : '') +
          '  </div>' +
          '  <button type="button" class="primary" data-finopen="' + e0(p.id) + '">افتح التفاصيل</button>' +
          '</div>' +
          '<div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px dashed var(--line)">' +
          chip(C.in, '↓ اللي اتحصّل', m(collected)) +
          chip(C.out, '↑ اللي صرفته', m(cost)) +
          chip(netCash < 0 ? C.out : C.profit, 'صافي النقد', m(netCash)) +
          (expProfit === null
            ? chip('#8a97a6', 'الربح المتوقع: غير محسوب', '—')
            : chip(expProfit < 0 ? C.out : C.in, expProfit < 0 ? 'متوقع خسارة' : 'الربح المتوقع', m(Math.abs(expProfit)))) +
          chip('#1f3a5f', 'لسه هتاخد', m(left)) +
          '</div>' +
          '</div>';
      }).join('');
    }

    function exportOverviewCsv() {
      var list = (FIN.data && FIN.data.projects) || [];
      if (!list.length) { say('مفيش مشاريع تتصدّر.', true); return; }
      var rows = [['المشروع', 'العميل', 'الحالة', 'قيمة التعاقد', 'المحصّل', 'التكلفة الفعلية', 'صافي النقد (المحصّل − التكلفة)', 'التكلفة التقديرية', 'الربح المتوقع (التعاقد − التقديرية)', 'المتأخرات']];
      list.forEach(function (p) {
        var contracted = Number(p.contracted) || 0, collected = Number(p.collected) || 0;
        var cost = Number(p.actual_cost) || 0, overdue = Number(p.overdue_total) || 0;
        var ec = (p.expected_cost === null || p.expected_cost === undefined) ? null : Number(p.expected_cost);
        rows.push([p.name || '', p.client_name || '', p.status || '', contracted, collected, cost, collected - cost,
                   ec === null ? '' : ec, ec === null ? '' : contracted - ec, overdue]);
      });
      var t = (FIN.data && FIN.data.totals) || {};
      rows.push([]);
      rows.push(['الإجمالي', '', '', Number(t.contracted) || 0, Number(t.collected) || 0,
                 Number(t.actual_cost) || 0, Number(t.net_cash) || 0,
                 Number(t.expected_cost) || 0, Number(t.expected_profit) || 0, Number(t.overdue_total) || 0]);
      downloadCsv('مالية-المشاريع-' + stamp() + '.csv', rows);
      say('نزّلنا ملف مالية المشاريع (' + list.length + ' مشروع).');
    }

    /* ---------- تفاصيل مشروع ---------- */
    async function openProject(pid) {
      FIN.projectId = pid;
      FIN.receiptFor = '';
      var box = el('finDetail');
      box.hidden = false;
      box.innerHTML = '<h2>تفاصيل المشروع</h2><p class="status">بيحمّل…</p>';
      var f = await rpc('office_finance_project', { p_code: code(), p_project_id: pid });
      if (!f || !f.ok) { box.innerHTML = '<h2>تفاصيل المشروع</h2><p class="status error">مقدرناش نجيب حساب المشروع دلوقتي.</p>'; return; }
      var pays = await rpc('office_payments_list', { p_code: code(), p_project_id: pid });
      var exps = await rpc('office_expenses_list', { p_code: code(), p_project_id: pid });
      var recs = await rpc('office_receipts_list', { p_code: code(), p_project_id: pid });
      renderDetail(f, (pays && pays.payments) || [], (exps && exps.expenses) || [], (recs && recs.receipts) || []);
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function renderDetail(f, pays, exps, recs) {
      FIN.lastF = f; FIN.lastPays = pays; FIN.lastRecs = recs; FIN.lastExps = exps;
      var box = el('finDetail');
      var p = f.project || {};
      var profit = Number(f.profit) || 0;
      var overdue = Number(f.overdue_total) || 0;
      var hasExpected = !(f.expected_cost === null || f.expected_cost === undefined);

      var html = '<h2>' + e0(p.name || 'مشروع') + '</h2>' +
        '<div class="actions"><button type="button" id="finExportProject">تصدير حركة المشروع (CSV)</button><button type="button" id="finProfitPdf">تقرير ربحية PDF</button></div>' +
        '<p class="hint">كل رقم هنا جاي من السندات اللي اتسجلت فعلًا، مش من قيمة التعاقد.</p>' +

        '<div class="stats" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr))">' +
        bigCard({ title: 'لسه هتاخد', value: m(f.remaining), tone: 'plain',
                  plain: 'الباقي من قيمة التعاقد لسه ما دخلش حسابك.', term: 'الباقي على العميل' }) +
        bigCard({ title: 'اللي اتحصّل', value: m(f.collected), tone: 'in',
                  plain: 'الفلوس اللي دخلت حسابك فعلًا (سندات القبض).', term: 'المحصّل' }) +
        bigCard({ title: 'اللي صرفته', value: m(f.actual_cost), tone: 'out',
                  plain: 'فلوس خرجت منك على المشروع (سندات الصرف).', term: 'التكلفة الفعلية' }) +
        '</div>' +

        '<div class="stats" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-top:12px">' +
        smallCard({ title: 'صافي النقد لحد دلوقتي', value: m(profit), tone: profit < 0 ? 'out' : 'profit',
                    plain: 'اللي اتحصّل ناقص اللي صرفته — اللي في إيدك فعلًا.' }) +
        (function () {
          var ec = (f.expected_cost === null || f.expected_cost === undefined) ? null : Number(f.expected_cost);
          if (ec === null) return smallCard({ title: 'الربح المتوقع: غير محسوب', value: '—', tone: 'plain',
                                              plain: 'اربط المشروع بعرض أو سجّل التكلفة التقديرية.' });
          var ep = Number(f.contracted) - ec;
          return smallCard({ title: ep < 0 ? 'متوقع خسارة' : 'الربح المتوقع', value: m(Math.abs(ep)),
                             tone: ep < 0 ? 'out' : 'in', plain: 'قيمة التعاقد ناقص التكلفة التقديرية.' });
        })() +
        smallCard({ title: 'من كل ١٠٠ جنيه دخلت', value: pct(f.margin_pct),
                    plain: 'كام جنيه فضل معاك بعد المصروفات.' }) +
        smallCard({ title: 'متأخر عليك', value: m(overdue), tone: overdue > 0 ? 'out' : 'plain',
                    plain: overdue > 0 ? ('فيه ' + (f.overdue_count || 0) + ' دفعة فات ميعادها.') : 'مفيش دفعات فات ميعادها.' }) +
        (hasExpected
          ? smallCard({ title: 'كنت متوقع تصرف', value: m(f.expected_cost), plain: 'التكلفة التقديرية من بنود العرض.' })
          : smallCard({ title: 'كنت متوقع تصرف', value: 'غير محسوب', plain: 'اربط المشروع بعرض أو سجّل التكلفة التقديرية.' })) +
        (hasExpected
          ? smallCard({ title: 'الفرق عن توقعك', value: m(f.cost_variance), tone: Number(f.cost_variance) > 0 ? 'out' : 'in',
                        plain: Number(f.cost_variance) > 0 ? 'صرفت أكتر من اللي كنت متوقعه.' : 'صرفت أقل من اللي كنت متوقعه.' })
          : '') +
        '</div>';

      /* الدفعات */
      html += '<h3 style="margin:20px 0 8px">دفعات لسه عليها</h3>';
      if (pays.length) {
        html += '<div class="quote-list">' + pays.map(function (x) {
          var rem = Number(x.remaining) || 0;
          return '<div class="quote-row">' +
            '<div><b>' + e0(x.label || 'دفعة') + '</b><div class="meta">' + (x.due_date ? ('مستحق يوم ' + e0(x.due_date)) : 'من غير تاريخ') +
            (x.overdue ? ' · <b style="color:' + C.out + '">● متأخرة</b>' : '') + '</div></div>' +
            '<div class="meta" style="line-height:1.9">' + e0(m(x.amount)) + ' من الاتفاق · ' +
            '<span style="color:' + C.in + '">دخل منها ' + e0(m(x.paid_amount)) + '</span> · ' +
            '<b>فاضل ' + e0(m(rem)) + '</b></div>' +
            (rem > 0 ? '<button type="button" class="primary" data-receipt="' + e0(x.id) + '" data-rem="' + rem + '">سجّل قبض</button>' : '<span class="meta">اتحصّلت بالكامل</span>') +
            '</div>';
        }).join('') + '</div>';
      } else {
        html += '<div class="panel" style="padding:16px">' +
          '<p class="hint" style="margin:0 0 10px">لسه مفيش دفعات مسجلة على المشروع ده. ابدأ بأول دفعة (مقدم مثلًا) عشان تعرف تتابع الباقي.</p>' +
          '<div class="actions"><button type="button" class="primary" id="finAddPay">أضف أول دفعة</button></div></div>';
      }
      html += '<div id="finReceiptForm" hidden style="margin-top:10px">' +
        '  <label class="field">مبلغ سند القبض<input id="frAmount" inputmode="decimal" placeholder="0"></label>' +
        '  <div class="actions"><button type="button" class="primary" id="frSave">إصدار السند</button><button type="button" id="frCancel">إلغاء</button></div>' +
        '</div>';
      if (pays.length) {
        html += '<div class="actions"><button type="button" id="finAddPay">أضف دفعة</button></div>';
      }
      html += '<div id="finPayForm" hidden style="margin-top:10px">' +
        '  <label class="field">اسم الدفعة<input id="fpLabel" placeholder="دفعة مقدمة" value="دفعة"></label>' +
        '  <label class="field">المبلغ<input id="fpAmount" inputmode="decimal" placeholder="0"></label>' +
        '  <label class="field">تاريخ الاستحقاق<input id="fpDue" type="date" value="' + today() + '"></label>' +
        '  <div class="actions"><button type="button" class="primary" id="fpSave">حفظ الدفعة</button><button type="button" id="fpCancel">إلغاء</button></div>' +
        '</div>';

      /* المصروفات */
      html += '<h3 style="margin:20px 0 8px">اللي صرفته</h3>' +
        '<div class="quote-list">' + (exps.length ? exps.map(function (x) {
          return '<div class="quote-row">' +
            '<div><b>' + e0(CAT[x.category] || x.category) + '</b><div class="meta">سند ' + e0(x.voucher_no) + ' · ' + e0(x.spent_at) + (x.beneficiary ? ' · ' + e0(x.beneficiary) : '') + '</div></div>' +
            '<div class="meta" style="color:' + C.out + '">↑ ' + e0(m(x.amount)) + '</div>' +
            '<button type="button" data-expdf="' + e0(x.id) + '">PDF</button><button type="button" data-exdel="' + e0(x.id) + '">امسح</button>' +
            '</div>';
        }).join('') : '<p class="hint">لسه مفيش مصروفات مسجلة. سجّل أول مصروف عشان الربح يبقى حقيقي مش تقديري.</p>') + '</div>' +
        '<div class="actions"><button type="button" id="finAddExp">أضف مصروف</button></div>' +
        '<div id="finExpForm" hidden style="margin-top:10px">' +
        '  <label class="field">النوع<select id="feCat">' + Object.keys(CAT).map(function (k) { return '<option value="' + k + '">' + CAT[k] + '</option>'; }).join('') + '</select></label>' +
        '  <label class="field">المبلغ<input id="feAmount" inputmode="decimal" placeholder="0"></label>' +
        '  <label class="field">المستفيد<input id="feWho" placeholder="اسم المورد أو الصنايعي"></label>' +
        '  <label class="field">التاريخ<input id="feDate" type="date" value="' + today() + '"></label>' +
        '  <div class="actions"><button type="button" class="primary" id="feSave">حفظ المصروف</button><button type="button" id="feCancel">إلغاء</button></div>' +
        '</div>';

      /* سندات القبض */
      html += '<h3 style="margin:20px 0 8px">سندات القبض</h3>' +
        '<div class="quote-list">' + (recs.length ? recs.map(function (x) {
          return '<div class="quote-row"><div><b>سند قبض رقم ' + e0(x.receipt_no) + '</b><div class="meta">' + e0(x.received_at) + (x.payment_label ? ' · ' + e0(x.payment_label) : '') + (x.method ? ' · ' + e0(METHOD[x.method] || x.method) : '') + '</div></div><div class="meta" style="color:' + C.in + '">↓ ' + e0(m(x.amount)) + '</div>' +
            '<button type="button" data-recpdf="' + e0(x.id) + '">PDF</button></div>';
        }).join('') : '<p class="hint">مفيش سندات قبض لسه.</p>') + '</div>';

      box.innerHTML = html;
      wireDetail();
    }

    function wireDetail() {
      var addPay = el('finAddPay');
      if (addPay) addPay.addEventListener('click', function () { el('finPayForm').hidden = false; });
      el('fpCancel').addEventListener('click', function () { el('finPayForm').hidden = true; });
      el('fpSave').addEventListener('click', savePayment);
      el('finAddExp').addEventListener('click', function () { el('finExpForm').hidden = false; });
      el('feCancel').addEventListener('click', function () { el('finExpForm').hidden = true; });
      el('feSave').addEventListener('click', saveExpense);
      var g = function (id, fn) { var x = el(id); if (x) x.addEventListener('click', fn); };
      g('frCancel', function () { FIN.receiptFor = ''; el('finReceiptForm').hidden = true; });
      g('frSave', saveReceipt);
      g('finExportProject', function () { exportProjectCsv(FIN.lastF, FIN.lastPays, FIN.lastRecs, FIN.lastExps); });
      g('finProfitPdf', profitPdf);
    }

    function exportProjectCsv(f, pays, recs, exps) {
      f = f || {}; pays = pays || []; recs = recs || []; exps = exps || [];
      var p = f.project || {};
      var rows = [['تقرير مشروع', p.name || '']];
      rows.push(['قيمة التعاقد', Number(f.contracted) || 0]);
      rows.push(['المحصّل', Number(f.collected) || 0]);
      rows.push(['الباقي على العميل', Number(f.remaining) || 0]);
      rows.push(['التكلفة الفعلية', Number(f.actual_cost) || 0]);
      rows.push(['صافي النقد (المحصّل − التكلفة)', Number(f.profit) || 0]);
      var ecv = (f.expected_cost === null || f.expected_cost === undefined) ? null : Number(f.expected_cost);
      rows.push(['التكلفة التقديرية', ecv === null ? 'غير محسوب' : ecv]);
      rows.push(['الربح المتوقع (التعاقد − التقديرية)', ecv === null ? 'غير محسوب' : (Number(f.contracted) || 0) - ecv]);
      rows.push(['هامش الربح %', f.margin_pct == null ? '' : f.margin_pct]);
      rows.push(['المتأخرات', Number(f.overdue_total) || 0]);
      rows.push([]);
      rows.push(['النوع', 'التاريخ', 'البيان', 'المبلغ', 'ملاحظة']);
      pays.forEach(function (x) {
        rows.push(['دفعة مستحقة', x.due_date || '', x.label || '', Number(x.amount) || 0,
                   'مدفوع ' + (Number(x.paid_amount) || 0) + (x.overdue ? ' — متأخرة' : '')]);
      });
      recs.forEach(function (x) {
        rows.push(['سند قبض ' + (x.receipt_no || ''), x.received_at || '', x.payment_label || '', Number(x.amount) || 0, x.note || '']);
      });
      exps.forEach(function (x) {
        rows.push(['مصروف ' + (x.voucher_no || ''), x.spent_at || '', CAT[x.category] || x.category || '', Number(x.amount) || 0, x.beneficiary || '']);
      });
      downloadCsv('حركة-مشروع-' + String(p.name || '').replace(/[\\/:*?"<>|]/g, '') + '-' + stamp() + '.csv', rows);
      say('نزّلنا حركة المشروع في ملف CSV.');
    }

    async function savePayment() {
      var pid = FIN.projectId;
      var amount = numOf(el('fpAmount').value);
      if (!amount) { say('اكتب مبلغ الدفعة.', true); return; }
      var d = await rpc('office_payment_save', { p_code: code(), p_payment: {
        project_id: pid, label: el('fpLabel').value || 'دفعة', amount: amount, due_date: el('fpDue').value || null } });
      if (!d || !d.ok) { say('مقدرناش نحفظ الدفعة' + (d && d.error ? ' (' + d.error + ')' : '') + '.', true); return; }
      say('اتحفظت الدفعة.');
      openProject(pid); loadOverview();
    }

    async function saveExpense() {
      var pid = FIN.projectId;
      var amount = numOf(el('feAmount').value);
      if (!amount) { say('اكتب مبلغ المصروف.', true); return; }
      var d = await rpc('office_expense_save', { p_code: code(), p_expense: {
        project_id: pid, category: el('feCat').value, beneficiary: el('feWho').value || null,
        amount: amount, spent_at: el('feDate').value || null } });
      if (!d || !d.ok) { say('مقدرناش نحفظ المصروف.', true); return; }
      say('اتحفظ المصروف بسند رقم ' + (d.voucher_no || '') + '.');
      openProject(pid); loadOverview();
    }

    async function saveReceipt() {
      var pid = FIN.projectId, payId = FIN.receiptFor;
      if (!payId) return;
      var amount = numOf(el('frAmount').value);
      if (!amount) { say('اكتب مبلغ السند.', true); return; }
      var r = await rpc('office_receipt_save', { p_code: code(), p_receipt: {
        project_id: pid, payment_id: payId, amount: amount, received_at: today(), method: 'cash' } });
      if (!r || !r.ok) {
        say(r && r.error === 'over_payment' ? ('المبلغ أكبر من الباقي على الدفعة (' + m(r.remaining) + ').') : 'مقدرناش نصدر سند قبض.', true);
        return;
      }
      FIN.receiptFor = '';
      say('اتصدر سند قبض رقم ' + r.receipt_no + '.');
      openProject(pid); loadOverview();
    }

    async function onDetailClick(ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      var pid = FIN.projectId;

      var del = t.closest('[data-exdel]');
      if (del) {
        var d = await rpc('office_expense_archive', { p_code: code(), p_expense_id: del.getAttribute('data-exdel') });
        if (d && d.ok) { say('اتمسح المصروف.'); openProject(pid); loadOverview(); }
        else say('مقدرناش نمسح المصروف.', true);
        return;
      }

      var rp = t.closest('[data-recpdf]');
      if (rp) {
        var id2 = rp.getAttribute('data-recpdf');
        var rec = (FIN.lastRecs || []).filter(function (x) { return x.id === id2; })[0];
        if (rec) receiptPdf(rec);
        return;
      }

      var ep = t.closest('[data-expdf]');
      if (ep) {
        var id3 = ep.getAttribute('data-expdf');
        var ex = (FIN.lastExps || []).filter(function (x) { return x.id === id3; })[0];
        if (ex) expensePdf(ex);
        return;
      }

      var rc = t.closest('[data-receipt]');
      if (rc) {
        FIN.receiptFor = rc.getAttribute('data-receipt');
        var rem = Number(rc.getAttribute('data-rem')) || 0;
        el('finReceiptForm').hidden = false;
        el('frAmount').value = String(Math.round(rem));
        el('frAmount').focus();
        say('الباقي على الدفعة ' + m(rem) + '.');
      }
    }

    /* ---------- ملفات PDF: سند قبض، سند صرف، تقرير ربحية ---------- */
    function pdfCanvas() {
      var c = document.createElement('canvas');
      c.width = 1240; c.height = 1754;   /* A4 */
      return c;
    }
    function ar(ctx, size, weight) { ctx.font = (weight || '') + ' ' + size + 'px Tahoma, "Segoe UI", Arial, sans-serif'; }
    function officeName() { try { return (brand && brand.name) || (typeof model !== 'undefined' && model.office) || 'المكتب'; } catch (e) { return 'المكتب'; } }
    function officePhone() { try { return (brand && brand.phone) || ''; } catch (e) { return ''; } }

    function frame(ctx) {
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 1240, 1754);
      ctx.strokeStyle = '#1f3a5f'; ctx.lineWidth = 3;
      ctx.strokeRect(40, 40, 1160, 1674);
      ctx.strokeStyle = '#c8a24a'; ctx.lineWidth = 1.5;
      ctx.strokeRect(56, 56, 1128, 1642);
    }
    function row(ctx, y, label, value) {
      ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillStyle = '#5c6a7a'; ar(ctx, 26);
      ctx.fillText(label, 1140, y);
      ctx.fillStyle = '#111a24'; ar(ctx, 30, 'bold');
      ctx.fillText(String(value == null ? '—' : value), 900, y);
      ctx.strokeStyle = '#dde3ea'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(120, y + 18); ctx.lineTo(880, y + 18); ctx.stroke();
    }

    function drawVoucher(kind, data) {
      var c = pdfCanvas(), ctx = c.getContext('2d');
      frame(ctx);
      var title = kind === 'receipt' ? 'سند قبض' : 'سند صرف';
      var color = kind === 'receipt' ? '#1a7f4b' : '#b42318';

      ctx.direction = 'rtl'; ctx.textAlign = 'right';
      ctx.fillStyle = '#1f3a5f'; ar(ctx, 40, 'bold');
      ctx.fillText(officeName(), 1140, 150);
      ctx.fillStyle = '#5c6a7a'; ar(ctx, 22);
      if (officePhone()) ctx.fillText(officePhone(), 1140, 186);

      ctx.textAlign = 'center'; ctx.fillStyle = color; ar(ctx, 56, 'bold');
      ctx.fillText(title, 620, 280);
      ctx.strokeStyle = color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(430, 305); ctx.lineTo(810, 305); ctx.stroke();

      ctx.textAlign = 'left'; ctx.fillStyle = '#111a24'; ar(ctx, 24);
      ctx.fillText('رقم السند: ' + String(data.no || '—'), 100, 150);
      ctx.fillText('التاريخ: ' + String(data.date || '—'), 100, 186);

      var y = 420;
      row(ctx, y, kind === 'receipt' ? 'استلمنا من' : 'صرفنا إلى', data.person); y += 90;
      row(ctx, y, 'المشروع', data.project); y += 90;
      if (data.ref) { row(ctx, y, kind === 'receipt' ? 'عن الدفعة' : 'نوع المصروف', data.ref); y += 90; }
      row(ctx, y, 'طريقة الدفع', data.method || '—'); y += 90;
      if (data.note) { row(ctx, y, 'ملاحظات', data.note); y += 90; }

      /* صندوق المبلغ */
      ctx.fillStyle = kind === 'receipt' ? '#eef7f1' : '#fdf1f0';
      ctx.fillRect(120, y + 20, 1000, 170);
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(120, y + 20, 1000, 170);
      ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillStyle = '#5c6a7a'; ar(ctx, 26);
      ctx.fillText('المبلغ', 1100, y + 65);
      ctx.fillStyle = color; ar(ctx, 52, 'bold');
      ctx.fillText(m(data.amount), 1100, y + 140);
      y += 300;

      /* التوقيعات */
      ctx.strokeStyle = '#9aa7b5'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(140, y + 160); ctx.lineTo(520, y + 160); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(720, y + 160); ctx.lineTo(1100, y + 160); ctx.stroke();
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.fillStyle = '#5c6a7a'; ar(ctx, 24);
      ctx.fillText(kind === 'receipt' ? 'توقيع المستلم' : 'توقيع المستفيد', 330, y + 200);
      ctx.fillText('توقيع أمين الخزنة', 910, y + 200);

      ctx.textAlign = 'center'; ctx.fillStyle = '#9aa7b5'; ar(ctx, 20);
      ctx.fillText('صدر من برنامج بُنيان', 620, 1660);
      return c;
    }

    function drawProfitReport(f, pays, recs, exps) {
      var c = pdfCanvas(), ctx = c.getContext('2d');
      frame(ctx);
      var p = (f && f.project) || {};
      ctx.direction = 'rtl'; ctx.textAlign = 'right';
      ctx.fillStyle = '#1f3a5f'; ar(ctx, 40, 'bold');
      ctx.fillText(officeName(), 1140, 150);
      ctx.textAlign = 'center'; ctx.fillStyle = '#1f3a5f'; ar(ctx, 46, 'bold');
      ctx.fillText('تقرير ربحية مشروع', 620, 240);
      ctx.fillStyle = '#5c6a7a'; ar(ctx, 26);
      ctx.fillText(String(p.name || ''), 620, 285);

      var y = 380;
      row(ctx, y, 'قيمة التعاقد', m(f.contracted)); y += 80;
      row(ctx, y, 'المحصّل', m(f.collected)); y += 80;
      row(ctx, y, 'الباقي على العميل', m(f.remaining)); y += 80;
      row(ctx, y, 'التكلفة الفعلية', m(f.actual_cost)); y += 80;
      row(ctx, y, 'التكلفة التقديرية', (f.expected_cost === null || f.expected_cost === undefined) ? '—' : m(f.expected_cost)); y += 80;
      row(ctx, y, 'الربح (المحصّل − التكلفة)', m(f.profit)); y += 80;
      row(ctx, y, 'هامش الربح', pct(f.margin_pct)); y += 80;
      row(ctx, y, 'المتأخرات', m(f.overdue_total)); y += 110;

      ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillStyle = '#1f3a5f'; ar(ctx, 30, 'bold');
      ctx.fillText('الحركة', 1140, y); y += 50;
      ctx.fillStyle = '#5c6a7a'; ar(ctx, 24);
      ctx.fillText('دفعات مستحقة: ' + (pays || []).length + ' · سندات قبض: ' + (recs || []).length + ' · مصروفات: ' + (exps || []).length, 1140, y); y += 50;

      ctx.fillStyle = '#9aa7b5'; ar(ctx, 20);
      ctx.textAlign = 'center';
      ctx.fillText('الأرقام محسوبة من السندات المسجلة. قيمة التعاقد مش ربح.', 620, 1660);
      return c;
    }

    function savePdf(blob, name) {
      if (!blob) { say('مقدرناش نجهّز ملف PDF.', true); return; }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      say('نزّلنا ' + name);
    }

    function docLang() { try { return (typeof model !== 'undefined' && String(model.lang || '') === 'en') ? 'en' : 'ar'; } catch (e) { return 'ar'; } }
    function docBrand() { try { return typeof brand !== 'undefined' ? brand : {}; } catch (e) { return {}; } }
    function engineVoucher(kind, data) {
      try {
        if (window.BUNYAN_PDF && window.BUNYAN_PDF.finance) {
          var pages = window.BUNYAN_PDF.finance.voucher({ kind: kind, lang: docLang(), data: data, brand: docBrand() });
          if (pages && pages.length) return pages;
        }
      } catch (e) { /* fallback تحت */ }
      return [drawVoucher(kind, data)];
    }

    async function receiptPdf(rec) {
      var f = FIN.lastF || {}; var p = f.project || {};
      var pages = engineVoucher('receipt', {
        no: rec.receipt_no, date: dmy(rec.received_at), person: p.client_name || 'العميل',
        project: p.name || '', ref: rec.payment_label || '', method: METHOD[rec.method] || rec.method || '',
        note: rec.note || '', amount: rec.amount, amountText: m(rec.amount)
      });
      var blob = await makePdf(pages);
      savePdf(blob, 'سند-قبض-' + (rec.receipt_no || '') + '.pdf');
    }

    async function expensePdf(x) {
      var f = FIN.lastF || {}; var p = f.project || {};
      var pages = engineVoucher('expense', {
        no: x.voucher_no, date: dmy(x.spent_at), person: x.beneficiary || '—',
        project: p.name || '', ref: CAT[x.category] || x.category || '', method: 'كاش',
        note: x.note || '', amount: x.amount, amountText: m(x.amount)
      });
      var blob = await makePdf(pages);
      savePdf(blob, 'سند-صرف-' + (x.voucher_no || '') + '.pdf');
    }

    async function profitPdf() {
      var pages = null;
      try {
        if (window.BUNYAN_PDF && window.BUNYAN_PDF.finance) {
          pages = window.BUNYAN_PDF.finance.report({ lang: docLang(), data: FIN.lastF || {}, brand: docBrand(),
                                                      no: 'PR-' + stamp() + '-' + String(((FIN.lastF && FIN.lastF.project && FIN.lastF.project.id) || '0000').replace(/-/g, '').slice(0, 4)).toUpperCase(),
                                                      date: dmy(),
                                                      pays: (FIN.lastPays || []).length, recs: (FIN.lastRecs || []).length, exps: (FIN.lastExps || []).length });
        }
      } catch (e) { /* fallback */ }
      if (!pages || !pages.length) pages = [drawProfitReport(FIN.lastF || {}, FIN.lastPays, FIN.lastRecs, FIN.lastExps)];
      var blob = await makePdf(pages);
      var nm = ((FIN.lastF && FIN.lastF.project && FIN.lastF.project.name) || 'مشروع');
      savePdf(blob, 'تقرير-ربحية-' + String(nm).replace(/[\\/:*?"<>|]/g, '') + '.pdf');
    }

    /* ---------- صورة PNG للملخص (للإرسال على واتساب) ---------- */
    function drawSummaryPng() {
      var c = document.createElement('canvas');
      c.width = 1080; c.height = 1080;
      var ctx = c.getContext('2d');
      var t = (FIN.data && FIN.data.totals) || {};
      var list = (FIN.data && FIN.data.projects) || [];

      ctx.fillStyle = '#f5f7fa'; ctx.fillRect(0, 0, 1080, 1080);
      ctx.fillStyle = '#1f3a5f'; ctx.fillRect(0, 0, 1080, 190);
      ctx.direction = 'rtl'; ctx.textAlign = 'right';
      ctx.fillStyle = '#ffffff'; ar(ctx, 40, 'bold');
      ctx.fillText(officeName(), 1010, 78);
      ctx.fillStyle = '#c8a24a'; ar(ctx, 26);
      ctx.fillText('ملخص الفلوس', 1010, 122);
      ctx.fillStyle = '#c9d6e6'; ar(ctx, 22);
      ctx.fillText(dmy(), 1010, 158);

      var contracted = Number(t.contracted) || 0, collected = Number(t.collected) || 0;
      var cost = Number(t.actual_cost) || 0, profit = Number(t.profit) || 0, overdue = Number(t.overdue_total) || 0;
      var left = Math.max(contracted - collected, 0);

      function box(x, y, w, h, title, value, plain, color) {
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#dde3ea'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = color; ctx.fillRect(x + w - 8, y, 8, h);
        ctx.direction = 'rtl'; ctx.textAlign = 'right';
        ctx.fillStyle = '#5c6a7a'; ar(ctx, 24);
        ctx.fillText(latin(title), x + w - 30, y + 46);
        ctx.fillStyle = color; ar(ctx, 44, 'bold');
        ctx.fillText(latin(value), x + w - 30, y + 104);
        ctx.fillStyle = '#5c6a7a'; ar(ctx, 20);
        ctx.fillText(latin(plain), x + w - 30, y + 142);
      }

      box(60, 230, 480, 170, 'لسه هتاخد', m(left), 'الباقي من قيمة التعاقد', '#1f3a5f');
      box(540, 230, 480, 170, 'اللي اتحصّل', m(collected), 'دخل حسابك فعلًا', C.in);
      box(60, 420, 480, 170, 'اللي صرفته', m(cost), 'خرج منك على الشغل', C.out);
      box(540, 420, 480, 170, 'صافي النقد لحد دلوقتي', m(collected - cost), 'المحصّل ناقص التكلفة', collected - cost < 0 ? C.out : C.profit);

      ctx.direction = 'rtl'; ctx.textAlign = 'right';
      ctx.fillStyle = '#1f3a5f'; ar(ctx, 28, 'bold');
      var pj = ((FIN.data && FIN.data.projects) || []).filter(function (p) { return p.expected_cost !== null && p.expected_cost !== undefined; });
      var epT = pj.length ? pj.reduce(function (a, p) { return a + (Number(p.contracted) || 0) - Number(p.expected_cost); }, 0) : null;
      ctx.fillText('الربح المتوقع: ' + (epT === null ? 'غير محسوب' : (epT < 0 ? 'متوقع خسارة ' + m(Math.abs(epT)) : m(epT))), 1020, 640);
      ctx.fillStyle = '#5c6a7a'; ar(ctx, 24);
      ctx.fillText('متأخر عليك: ' + m(overdue) + '   ·   قيمة التعاقدات: ' + m(contracted), 1020, 676);

      ctx.strokeStyle = '#dde3ea'; ctx.beginPath(); ctx.moveTo(60, 700); ctx.lineTo(1020, 700); ctx.stroke();

      ctx.fillStyle = '#1f3a5f'; ar(ctx, 26, 'bold');
      ctx.fillText('المشاريع', 1020, 742);
      var y = 790;
      list.slice(0, 4).forEach(function (p) {
        var pc = Number(p.collected) || 0, pk = Number(p.actual_cost) || 0;
        ctx.fillStyle = '#111a24'; ar(ctx, 24, 'bold'); ctx.textAlign = 'right';
        ctx.fillText(latin(String(p.name || 'مشروع').slice(0, 34)), 1020, y);
        var pec = (p.expected_cost === null || p.expected_cost === undefined) ? null : Number(p.expected_cost);
        var pep = pec === null ? null : (Number(p.contracted) || 0) - pec;
        ctx.fillStyle = '#5c6a7a'; ar(ctx, 20);
        ctx.fillText(latin('اتحصّل ' + m(pc) + ' · اتصرف ' + m(pk) + ' · صافي النقد ' + m(pc - pk)), 1020, y + 30);
        ctx.fillStyle = pep === null ? '#8a97a6' : (pep < 0 ? C.out : C.in);
        ctx.fillText('الربح المتوقع: ' + (pep === null ? 'غير محسوب' : (pep < 0 ? 'متوقع خسارة ' + m(Math.abs(pep)) : m(pep))), 1020, y + 60);
        y += 92;
      });

      ctx.fillStyle = '#9aa7b5'; ar(ctx, 20); ctx.textAlign = 'center';
      ctx.fillText('برنامج بُنيان — كل تفصيلة محسوبة', 540, 1040);
      return c;
    }

    function summaryPng() {
      var c = drawSummaryPng();
      c.toBlob(function (blob) {
        if (!blob) { say('مقدرناش نجهّز الصورة.', true); return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = 'ملخص-الفلوس-' + stamp() + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        say('نزّلنا صورة الملخص.');
      }, 'image/png');
    }

    function start() { if (!mount()) setTimeout(start, 400); }
    start();
  }
})();
