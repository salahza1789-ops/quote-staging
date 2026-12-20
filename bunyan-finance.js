/* بُنيان — Sprint 3 / بند ٥: شاشة المالية (دفعات، سندات قبض، مصروفات/سندات صرف، ربح لكل مشروع)
   ملف مستقل بيتحمّل بعد التطبيق — مفيش أي تعديل على index.html.
   القاعدة: قيمة العقد مش ربح. الربح = المحصّل − التكلفة الفعلية، والحساب كله من السيرفر. */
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

    function code() { try { return officeCode || ''; } catch (e) { return ''; } }
    async function rpc(name, args) {
      try { var r = await sb.rpc(name, args); return (r && r.data) ? r.data : null; } catch (e) { return null; }
    }
    function e0(v) { try { return typeof esc === 'function' ? esc(v) : String(v == null ? '' : v); } catch (e) { return String(v == null ? '' : v); } }
    function m(v) { try { return money(Number(v) || 0); } catch (e) { return String(Math.round(Number(v) || 0)); } }
    function pct(v) { return (v === null || v === undefined) ? '—' : String(v) + '%'; }
    function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    function numOf(v) { return Number(String(v == null ? '' : v).replace(/[^\d.]/g, '')) || 0; }
    /* ---------- تصدير Excel (CSV) — نفس أسلوب مكتبة البنود ---------- */
    function csvCell(v) {
      var t = String(v == null ? '' : v);
      if (/[",\r\n]/.test(t)) return '"' + t.replace(/"/g, '""') + '"';
      return t;
    }
    function toCsv(rows) {
      return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
    }
    function downloadCsv(name, rows) {
      var blob = new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }
    function stamp() {
      var d = new Date();
      return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    }

    function say(msg, bad) { try { if (typeof toast === 'function') toast(msg); } catch (e) { } var s = el('finStatus'); if (s) { s.textContent = msg; s.className = 'status' + (bad ? ' error' : ''); } }

    /* ---------- الهيكل: زرار في القائمة + شاشة ---------- */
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
        b.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h18v12H3z"/><path d="M3 11h18"/><circle cx="8" cy="15" r="1.4"/></svg><span>المالية</span>';
        nav.parentNode.insertBefore(b, nav.nextSibling);
        b.addEventListener('click', function (ev) { ev.preventDefault(); showFinance(); });
      }

      var sec = document.createElement('section');
      sec.className = 'pane';
      sec.setAttribute('data-pane', 'finance');
      sec.hidden = true;
      sec.innerHTML =
        '<section class="panel">' +
        '  <h2>المالية</h2>' +
        '  <p class="hint">قيمة العقد مش ربح. الربح هنا = اللي اتحصّل فعلاً ناقص التكلفة الفعلية (المصروفات). الدفعات المتأخرة بتظهر لوحدها.</p>' +
        '  <div id="finTotals" class="stats"></div>' +
        '  <div class="actions"><button type="button" id="finRefresh">تحديث</button><button type="button" id="finExportCsv">تصدير Excel (CSV)</button></div>' +
        '  <p class="status" id="finStatus"></p>' +
        '  <div class="quote-list" id="finProjects"></div>' +
        '</section>' +
        '<section class="panel" id="finDetail" hidden></section>';
      projPane.parentNode.insertBefore(sec, projPane.nextSibling);

      el('finRefresh').addEventListener('click', function () { loadOverview(); if (FIN.projectId) openProject(FIN.projectId); });
      el('finExportCsv').addEventListener('click', exportOverviewCsv);
      el('finProjects').addEventListener('click', function (ev) {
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
      var t = el('tbTitle'); if (t) t.textContent = 'المالية';
      window.scrollTo(0, 0);
      loadOverview();
    }

    /* ---------- نظرة عامة ---------- */
    async function loadOverview() {
      if (!code()) { say('افتح التطبيق من لينك المكتب أول.', true); return; }
      var d = await rpc('office_finance_overview', { p_code: code() });
      if (!d || !d.ok) { say(d && d.error === 'busy' ? 'الخدمة مشغولة، جرّب تاني.' : 'مقدرناش نجيب بيانات المالية.', true); return; }
      FIN.data = d;
      var t = d.totals || {};
      el('finTotals').innerHTML =
        card('قيمة التعاقدات', m(t.contracted), 'مش ربح') +
        card('المحصّل', m(t.collected), 'اللي دخل الخزنة') +
        card('التكلفة الفعلية', m(t.actual_cost), 'من سندات الصرف') +
        card('الربح', m(t.profit), 'المحصّل ناقص التكلفة الفعلية') +
        card('متأخرات', m(t.overdue_total), 'دفعات فات ميعادها');
      renderProjects(d.projects || []);
    }

    function card(label, value, note) {
      return '<div class="stat"><div class="k">' + e0(label) + '</div><div class="v">' + e0(value) + '</div><div class="n">' + e0(note) + '</div></div>';
    }

    function renderProjects(list) {
      var box = el('finProjects');
      if (!list.length) {
        box.innerHTML = '<p class="hint">مفيش مشاريع لسه. حوّل عرض مقبول لمشروع من شاشة المشاريع، وبعدها الدفعات والمصروفات هتتسجل هنا.</p>';
        return;
      }
      box.innerHTML = list.map(function (p) {
        var contracted = Number(p.contracted) || 0, collected = Number(p.collected) || 0, cost = Number(p.actual_cost) || 0;
        var profit = collected - cost, overdue = Number(p.overdue_total) || 0;
        return '<div class="quote-row">' +
          '<div><b>' + e0(p.name || 'مشروع') + '</b><div class="meta">' + e0(p.client_name || 'من غير عميل') + ' · تعاقد ' + e0(m(contracted)) + '</div></div>' +
          '<div class="meta">محصّل ' + e0(m(collected)) + ' · تكلفة ' + e0(m(cost)) + ' · ربح <b>' + e0(m(profit)) + '</b>' + (overdue > 0 ? ' · <span style="color:#b42318">متأخر ' + e0(m(overdue)) + '</span>' : '') + '</div>' +
          '<button type="button" class="primary" data-finopen="' + e0(p.id) + '">التفاصيل</button>' +
          '</div>';
      }).join('');
    }

    function exportOverviewCsv() {
      var list = (FIN.data && FIN.data.projects) || [];
      if (!list.length) { say('مفيش مشاريع تتصدّر.', true); return; }
      var rows = [['المشروع', 'العميل', 'الحالة', 'قيمة التعاقد', 'المحصّل', 'التكلفة الفعلية', 'الربح (المحصّل − التكلفة)', 'المتأخرات']];
      list.forEach(function (p) {
        var contracted = Number(p.contracted) || 0, collected = Number(p.collected) || 0;
        var cost = Number(p.actual_cost) || 0, overdue = Number(p.overdue_total) || 0;
        rows.push([p.name || '', p.client_name || '', p.status || '',
                   contracted, collected, cost, collected - cost, overdue]);
      });
      var t = (FIN.data && FIN.data.totals) || {};
      rows.push([]);
      rows.push(['الإجمالي', '', '', Number(t.contracted) || 0, Number(t.collected) || 0,
                 Number(t.actual_cost) || 0, Number(t.profit) || 0, Number(t.overdue_total) || 0]);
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
      if (!f || !f.ok) { box.innerHTML = '<h2>تفاصيل المشروع</h2><p class="status error">مقدرناش نجيب حساب المشروع.</p>'; return; }
      var pays = await rpc('office_payments_list', { p_code: code(), p_project_id: pid });
      var exps = await rpc('office_expenses_list', { p_code: code(), p_project_id: pid });
      var recs = await rpc('office_receipts_list', { p_code: code(), p_project_id: pid });
      renderDetail(f, (pays && pays.payments) || [], (exps && exps.expenses) || [], (recs && recs.receipts) || []);
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function renderDetail(f, pays, exps, recs) {
      var box = el('finDetail');
      var p = f.project || {};
      var html = '<h2>' + e0(p.name || 'مشروع') + '</h2>' +
        '<div class="actions"><button type="button" id="finExportProject">تصدير حركة المشروع (CSV)</button></div>' +
        '<p class="hint">كل رقم هنا محسوب على السيرفر من السندات الفعلية، مش من قيمة العقد.</p>' +
        '<div class="stats">' +
        card('قيمة التعاقد', m(f.contracted), 'اللي اتفق عليه') +
        card('المحصّل', m(f.collected), 'سندات القبض') +
        card('الباقي على العميل', m(f.remaining), 'تعاقد − محصّل') +
        card('التكلفة الفعلية', m(f.actual_cost), 'سندات الصرف') +
        card('التكلفة التقديرية', (f.expected_cost === null || f.expected_cost === undefined) ? '—' : m(f.expected_cost), (f.expected_cost === null || f.expected_cost === undefined) ? 'اربط المشروع بعرض' : 'من بنود العرض') +
        card('الربح', m(f.profit), 'المحصّل ناقص التكلفة الفعلية') +
        card('هامش الربح', pct(f.margin_pct), 'من المحصّل') +
        card('متأخرات', m(f.overdue_total), (f.overdue_count || 0) + ' دفعة متأخرة') +
        (f.cost_variance === null || f.cost_variance === undefined ? '' : card('الفرق عن التقديري', m(f.cost_variance), 'فعلي − تقديري')) +
        '</div>';

      /* الدفعات */
      html += '<h3 style="margin:18px 0 8px">الدفعات المستحقة</h3>' +
        '<div class="quote-list">' + (pays.length ? pays.map(function (x) {
          var rem = Number(x.remaining) || 0;
          return '<div class="quote-row">' +
            '<div><b>' + e0(x.label || 'دفعة') + '</b><div class="meta">مستحق ' + e0(x.due_date || 'بدون تاريخ') + (x.overdue ? ' · <span style="color:#b42318">متأخرة</span>' : '') + '</div></div>' +
            '<div class="meta">' + e0(m(x.amount)) + ' · اتحصّل ' + e0(m(x.paid_amount)) + ' · باقي ' + e0(m(rem)) + '</div>' +
            (rem > 0 ? '<button type="button" class="primary" data-receipt="' + e0(x.id) + '" data-rem="' + rem + '">سند قبض</button>' : '<span class="meta">خلصت</span>') +
            '</div>';
        }).join('') : '<p class="hint">مفيش دفعات مسجلة.</p>') + '</div>' +
        '<div id="finReceiptForm" hidden style="margin-top:10px">' +
        '  <label class="field">مبلغ سند القبض<input id="frAmount" inputmode="decimal" placeholder="0"></label>' +
        '  <div class="actions"><button type="button" class="primary" id="frSave">إصدار السند</button><button type="button" id="frCancel">إلغاء</button></div>' +
        '</div>' +
        '<div class="actions"><button type="button" id="finAddPay">أضف دفعة</button></div>' +
        '<div id="finPayForm" hidden style="margin-top:10px">' +
        '  <label class="field">اسم الدفعة<input id="fpLabel" placeholder="دفعة مقدمة" value="دفعة"></label>' +
        '  <label class="field">المبلغ<input id="fpAmount" inputmode="decimal" placeholder="0"></label>' +
        '  <label class="field">تاريخ الاستحقاق<input id="fpDue" type="date" value="' + today() + '"></label>' +
        '  <div class="actions"><button type="button" class="primary" id="fpSave">حفظ الدفعة</button><button type="button" id="fpCancel">إلغاء</button></div>' +
        '</div>';

      /* المصروفات */
      html += '<h3 style="margin:18px 0 8px">المصروفات (سندات الصرف)</h3>' +
        '<div class="quote-list">' + (exps.length ? exps.map(function (x) {
          return '<div class="quote-row">' +
            '<div><b>' + e0(CAT[x.category] || x.category) + '</b><div class="meta">سند ' + e0(x.voucher_no) + ' · ' + e0(x.spent_at) + (x.beneficiary ? ' · ' + e0(x.beneficiary) : '') + '</div></div>' +
            '<div class="meta">' + e0(m(x.amount)) + '</div>' +
            '<button type="button" data-exdel="' + e0(x.id) + '">امسح</button>' +
            '</div>';
        }).join('') : '<p class="hint">مفيش مصروفات مسجلة.</p>') + '</div>' +
        '<div class="actions"><button type="button" id="finAddExp">أضف مصروف</button></div>' +
        '<div id="finExpForm" hidden style="margin-top:10px">' +
        '  <label class="field">النوع<select id="feCat">' + Object.keys(CAT).map(function (k) { return '<option value="' + k + '">' + CAT[k] + '</option>'; }).join('') + '</select></label>' +
        '  <label class="field">المبلغ<input id="feAmount" inputmode="decimal" placeholder="0"></label>' +
        '  <label class="field">المستفيد<input id="feWho" placeholder="اسم المورد أو الصنايعي"></label>' +
        '  <label class="field">التاريخ<input id="feDate" type="date" value="' + today() + '"></label>' +
        '  <div class="actions"><button type="button" class="primary" id="feSave">حفظ المصروف</button><button type="button" id="feCancel">إلغاء</button></div>' +
        '</div>';

      /* سندات القبض */
      html += '<h3 style="margin:18px 0 8px">سندات القبض</h3>' +
        '<div class="quote-list">' + (recs.length ? recs.map(function (x) {
          return '<div class="quote-row"><div><b>سند قبض رقم ' + e0(x.receipt_no) + '</b><div class="meta">' + e0(x.received_at) + (x.payment_label ? ' · ' + e0(x.payment_label) : '') + (x.method ? ' · ' + e0(METHOD[x.method] || x.method) : '') + '</div></div><div class="meta">' + e0(m(x.amount)) + '</div></div>';
        }).join('') : '<p class="hint">مفيش سندات قبض لسه.</p>') + '</div>';

      box.innerHTML = html;
      el('finAddPay').addEventListener('click', function () { el('finPayForm').hidden = false; });
      el('fpCancel').addEventListener('click', function () { el('finPayForm').hidden = true; });
      el('fpSave').addEventListener('click', savePayment);
      el('finAddExp').addEventListener('click', function () { el('finExpForm').hidden = false; });
      el('feCancel').addEventListener('click', function () { el('finExpForm').hidden = true; });
      el('feSave').addEventListener('click', saveExpense);
      el('frCancel').addEventListener('click', function () { FIN.receiptFor = ''; el('finReceiptForm').hidden = true; });
      el('frSave').addEventListener('click', saveReceipt);
      el('finExportProject').addEventListener('click', function () { exportProjectCsv(f, pays, recs, exps); });
    }

    function exportProjectCsv(f, pays, recs, exps) {
      var p = (f && f.project) || {};
      var rows = [['تقرير مشروع', p.name || '']];
      rows.push(['قيمة التعاقد', Number(f.contracted) || 0]);
      rows.push(['المحصّل', Number(f.collected) || 0]);
      rows.push(['الباقي على العميل', Number(f.remaining) || 0]);
      rows.push(['التكلفة الفعلية', Number(f.actual_cost) || 0]);
      rows.push(['الربح (المحصّل − التكلفة)', Number(f.profit) || 0]);
      rows.push(['هامش الربح %', f.margin_pct == null ? '' : f.margin_pct]);
      rows.push(['المتأخرات', Number(f.overdue_total) || 0]);
      rows.push([]);
      rows.push(['النوع', 'التاريخ', 'البيان', 'المبلغ', 'ملاحظة']);
      (pays || []).forEach(function (x) {
        rows.push(['دفعة مستحقة', x.due_date || '', x.label || '', Number(x.amount) || 0,
                   'مدفوع ' + (Number(x.paid_amount) || 0) + (x.overdue ? ' — متأخرة' : '')]);
      });
      (recs || []).forEach(function (x) {
        rows.push(['سند قبض ' + (x.receipt_no || ''), x.received_at || '', x.payment_label || '', Number(x.amount) || 0, x.note || '']);
      });
      (exps || []).forEach(function (x) {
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

    /* ---------- التشغيل ---------- */
    function start() {
      if (!mount()) { setTimeout(start, 400); }
    }
    start();
  }
})();
