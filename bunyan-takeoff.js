/* بُنيان — Sprint 3 / بند ٨: الحصر المحفوظ على السيرفر
   كل بند بيخزّن مدخلاته (أبعاد، عدد، فتحات، هالك) والسيرفر بيحسب الكمية،
   والشاشة بتوري خطوات الحساب سطر بسطر قبل الرقم النهائي.
   ملف مستقل — مفيش أي تعديل على index.html. */
(function () {
  var tries = 0;
  function ready() {
    try { return typeof sb !== 'undefined' && typeof el === 'function' && !!document.querySelector('[data-pane="takeoff"]'); }
    catch (e) { return false; }
  }
  function boot() { if (!ready()) { if (++tries < 400) setTimeout(boot, 100); return; } try { init(); } catch (e) { } }
  boot();

  function init() {
    if (window.BUNYAN_TK && window.BUNYAN_TK.ready) return;
    var TK = { ready: true, sheets: [], sheet: null, rows: [] };
    window.BUNYAN_TK = TK;

    var UNITS = ['m2', 'm', 'm3', 'عدد', 'بند'];
    var KINDS = { area: 'مساحة (طول × عرض)', volume: 'حجم (طول × عرض × ارتفاع)', length: 'طول (طول × عدد)', count: 'عدد' };

    function code() { try { return officeCode || ''; } catch (e) { return ''; } }
    async function rpc(name, args) { try { var r = await sb.rpc(name, args); return (r && r.data) ? r.data : null; } catch (e) { return null; } }
    function esc0(v) { try { return typeof esc === 'function' ? esc(v) : String(v == null ? '' : v); } catch (e) { return String(v == null ? '' : v); } }
    function n2(v) { var x = Number(v); if (!isFinite(x)) return 0; return Math.round(x * 1000) / 1000; }
    function fmt(v) { return String(n2(v)).replace(/\.0+$/, ''); }
    function fv(v) { return (v === '' || v === null || v === undefined) ? '' : fmt(v); }
    function numOf(v) { var x = Number(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return isFinite(x) ? x : 0; }

    /* نفس معادلة السيرفر بالحرف — للعرض الفوري وخطوات الحساب */
    function calcRow(r) {
      var steps = [], base = 0, deduct = 0, openings = r.openings || [];
      var pieces = r.pieces === '' || r.pieces == null ? 1 : numOf(r.pieces);
      if (r.formula_kind === 'count') {
        base = pieces;
        steps.push('عدد = ' + fmt(pieces));
      } else if (r.formula_kind === 'length') {
        base = numOf(r.length) * pieces;
        steps.push(fmt(numOf(r.length)) + ' × ' + fmt(pieces) + ' = ' + fmt(base) + ' م');
      } else if (r.formula_kind === 'volume') {
        base = numOf(r.length) * numOf(r.width) * numOf(r.height) * pieces;
        steps.push(fmt(numOf(r.length)) + ' × ' + fmt(numOf(r.width)) + ' × ' + fmt(numOf(r.height)) + ' × ' + fmt(pieces) + ' = ' + fmt(base) + ' م³');
      } else {
        base = numOf(r.length) * numOf(r.width) * pieces;
        steps.push(fmt(numOf(r.length)) + ' × ' + fmt(numOf(r.width)) + (pieces !== 1 ? ' × ' + fmt(pieces) : '') + ' = ' + fmt(base) + ' م²');
        openings.forEach(function (o) {
          deduct += numOf(o.width) * numOf(o.height) * (o.count === '' || o.count == null ? 1 : numOf(o.count));
        });
        if (deduct > 0) {
          steps.push('− فتحات ' + fmt(deduct) + ' = ' + fmt(Math.max(base - deduct, 0)) + ' م²');
          base = Math.max(base - deduct, 0);
        }
      }
      var waste = numOf(r.waste_pct);
      var qty = waste ? base * (1 + waste / 100) : base;
      if (waste) steps.push('+ هالك ' + fmt(waste) + '% = ' + fmt(qty));
      return { qty: n2(qty), steps: steps.join('  ·  ') };
    }

    function openingText(list) {
      return (list || []).map(function (o) { return fmt(o.width) + 'x' + fmt(o.height) + 'x' + fmt(o.count || 1); }).join(', ');
    }
    function parseOpenings(text) {
      return String(text || '').split(',').map(function (p) {
        var m = p.trim().split(/[x×*]/i).map(function (x) { return numOf(x); });
        if (!m.length || !m[0]) return null;
        return { width: m[0] || 0, height: m[1] || 0, count: m[2] || 1 };
      }).filter(Boolean);
    }

    /* ---------- الهيكل ---------- */
    function mount() {
      var pane = document.querySelector('[data-pane="takeoff"]');
      if (!pane || el('tkServer')) return;
      var box = document.createElement('section');
      box.className = 'panel';
      box.id = 'tkServer';
      box.innerHTML =
        '<h2>حصر محفوظ على السيرفر</h2>' +
        '<p class="hint">كل بند بيتحفظ بأبعاده وفتحاته وهالكه، والسيرفر بيحسب الكمية. خطوات الحساب ظاهرة تحت كل بند، والكمية النهائية هي اللي بتتحول لعرض.</p>' +
        '<div class="actions"><button type="button" id="tkNew">حصر جديد</button><button type="button" id="tkRefresh">تحديث</button></div>' +
        '<p class="status" id="tkStatus"></p>' +
        '<div class="quote-list" id="tkSheets"></div>' +
        '<div id="tkEditor" hidden></div>';
      pane.insertBefore(box, pane.firstChild);

      el('tkNew').addEventListener('click', function () { newSheet(); });
      el('tkRefresh').addEventListener('click', function () { loadSheets(); });
      el('tkSheets').addEventListener('click', function (ev) {
        var b = ev.target.closest ? ev.target.closest('[data-tkopen]') : null;
        if (b) { openSheet(b.getAttribute('data-tkopen')); return; }
        var d = ev.target.closest ? ev.target.closest('[data-tkdel]') : null;
        if (d) { archiveSheet(d.getAttribute('data-tkdel')); }
      });
      el('tkEditor').addEventListener('click', onEditorClick);
      el('tkEditor').addEventListener('input', onEditorInput);
      el('tkEditor').addEventListener('change', onEditorInput);
    }

    function say(msg, bad) {
      try { if (typeof toast === 'function') toast(msg); } catch (e) { }
      var s = el('tkStatus'); if (s) { s.textContent = msg; s.className = 'status' + (bad ? ' error' : ''); }
    }

    /* ---------- القائمة ---------- */
    async function loadSheets(retry) {
      var n = retry || 0;
      if (!code()) {
        if (n < 60) setTimeout(function () { loadSheets(n + 1); }, 250);
        return;
      }
      var d = await rpc('office_takeoff_sheets_list', { p_code: code() });
      if (!d || !d.ok) {
        /* التطبيق لسه بيجهّز كود المكتب — نستنى ونحاول تاني بدل ما نعلن فشل */
        if (n < 40) { setTimeout(function () { loadSheets(n + 1); }, 400); return; }
        say('مقدرناش نجيب الحصر من السيرفر.', true); return;
      }
      TK.sheets = d.sheets || [];
      renderSheets();
    }
    function renderSheets() {
      var box = el('tkSheets'); if (!box) return;
      if (!TK.sheets.length) { box.innerHTML = '<p class="hint">مفيش حصر محفوظ لسه. اضغط «حصر جديد».</p>'; return; }
      box.innerHTML = TK.sheets.map(function (s) {
        return '<div class="quote-card"><div class="quote-card-top"><strong>' + esc0(s.name) + '</strong>' +
          '<span class="badge">' + fmt(s.rows_count) + ' بند</span></div>' +
          '<p class="hint">' + (s.project_name ? 'المشروع: ' + esc0(s.project_name) : 'مش مربوط بمشروع') +
          ' · إجمالي الكميات: ' + fmt(s.total_qty) + '</p>' +
          '<div class="actions"><button type="button" data-tkopen="' + s.id + '">افتح</button>' +
          '<button type="button" data-tkdel="' + s.id + '">أرشفة</button></div></div>';
      }).join('');
    }

    function newSheet() {
      TK.sheet = { id: '', name: '', project_id: '', notes: '' };
      TK.rows = [blankRow()];
      renderEditor();
    }

    function blankRow() {
      return { id: '', description: '', unit: 'm2', formula_kind: 'area', length: '', width: '', height: '', pieces: 1, openings: [], waste_pct: 0, manual_qty: '', note: '' };
    }

    async function openSheet(id) {
      var d = await rpc('office_takeoff_get', { p_code: code(), p_sheet_id: id });
      if (!d || !d.ok) { say('مش لاقي الحصر ده.', true); return; }
      TK.sheet = d.sheet; TK.rows = (d.rows || []).map(function (r) {
        return { id: r.id, description: r.description, unit: r.unit, formula_kind: r.formula_kind,
                 length: r.length == null ? '' : r.length, width: r.width == null ? '' : r.width,
                 height: r.height == null ? '' : r.height, pieces: r.pieces, openings: r.openings || [],
                 waste_pct: r.waste_pct, manual_qty: r.manual_qty == null ? '' : r.manual_qty, note: r.note || '' };
      });
      if (!TK.rows.length) TK.rows = [blankRow()];
      renderEditor();
    }

    async function archiveSheet(id) {
      if (!confirm('أرشفة الحصر ده؟')) return;
      var d = await rpc('office_takeoff_archive', { p_code: code(), p_sheet_id: id });
      if (!d || !d.ok) { say('مقدرناش نأرشف.', true); return; }
      say('اتأرشف.'); loadSheets();
    }

    /* ---------- المحرر ---------- */
    function renderEditor() {
      var box = el('tkEditor'); if (!box) return;
      box.hidden = false;
      var total = TK.rows.reduce(function (a, r) { return a + calcRow(r).qty; }, 0);
      var html =
        '<section class="panel" style="margin-top:14px">' +
        '<div class="grid tight">' +
        '<label class="field">اسم الحصر<input id="tkName" value="' + esc0(TK.sheet.name || '') + '"></label>' +
        '<label class="field">ملاحظات<input id="tkNotes" value="' + esc0(TK.sheet.notes || '') + '"></label>' +
        '</div>' +
        '<div id="tkRows"></div>' +
        '<div class="actions"><button type="button" id="tkAddRow">أضف بند</button>' +
        '<button type="button" class="primary" id="tkSave">حفظ على السيرفر</button>' +
        '<button type="button" id="tkCsv">تصدير CSV</button>' +
        '<button type="button" id="tkImport">استيراد CSV</button>' +
        '<button type="button" id="tkToQuote">حوّل لبنود عرض</button>' +
        '<input type="file" id="tkFile" accept=".csv,text/csv" hidden></div>' +
        '<p class="hint">إجمالي الكميات: <strong id="tkTotal">' + fmt(total) + '</strong></p>' +
        '</section>';
      box.innerHTML = html;
      renderRows();
      el('tkFile').addEventListener('change', importCsv);
    }

    function renderRows() {
      var box = el('tkRows'); if (!box) return;
      box.innerHTML = TK.rows.map(function (r, i) {
        var c = calcRow(r);
        return '<div class="line" data-row="' + i + '">' +
          '<div class="line-top"><span>بند ' + (i + 1) + '</span>' +
          '<button type="button" data-tkrm="' + i + '" aria-label="احذف البند">حذف</button></div>' +
          '<div class="grid tight">' +
          '<label class="field">الوصف<input data-f="description" value="' + esc0(r.description) + '"></label>' +
          '<label class="field">الوحدة<select data-f="unit">' + UNITS.map(function (u) { return '<option value="' + u + '"' + (r.unit === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></label>' +
          '<label class="field">طريقة الحساب<select data-f="formula_kind">' + Object.keys(KINDS).map(function (k) { return '<option value="' + k + '"' + (r.formula_kind === k ? ' selected' : '') + '>' + KINDS[k] + '</option>'; }).join('') + '</select></label>' +
          '<label class="field">الطول<input data-f="length" inputmode="decimal" value="' + fv(r.length) + '"></label>' +
          '<label class="field">العرض<input data-f="width" inputmode="decimal" value="' + fv(r.width) + '"></label>' +
          '<label class="field">الارتفاع<input data-f="height" inputmode="decimal" value="' + fv(r.height) + '"></label>' +
          '<label class="field">العدد<input data-f="pieces" inputmode="numeric" value="' + fmt(r.pieces) + '"></label>' +
          '<label class="field">الفتحات (عرض×ارتفاع×عدد، بفاصلة)<input data-f="openings" value="' + esc0(openingText(r.openings)) + '" placeholder="1.2x1.5x2, 0.9x2.1x1"></label>' +
          '<label class="field">هالك %<input data-f="waste_pct" inputmode="decimal" value="' + fmt(r.waste_pct) + '"></label>' +
          '</div>' +
          '<p class="hint">خطوات الحساب: ' + esc0(c.steps || '—') + '</p>' +
          '<p><strong>الكمية: ' + fmt(c.qty) + ' ' + esc0(r.unit) + '</strong></p>' +
          '</div>';
      }).join('');
    }

    function onEditorInput(ev) {
      var line = ev.target.closest ? ev.target.closest('[data-row]') : null;
      var f = ev.target.getAttribute ? ev.target.getAttribute('data-f') : null;
      if (!line || !f) return;
      var i = Number(line.getAttribute('data-row'));
      var r = TK.rows[i]; if (!r) return;
      if (f === 'openings') r.openings = parseOpenings(ev.target.value);
      else if (f === 'pieces') r.pieces = ev.target.value;
      else r[f] = ev.target.value;
      // تحديث الأرقام بدون ما نفقد المؤشر: نحدّث الخلاصة وخطوات الحساب بس
      var c = calcRow(r);
      var steps = line.querySelector('.hint');
      if (steps) steps.textContent = 'خطوات الحساب: ' + (c.steps || '—');
      var qtyEl = line.querySelector('strong');
      if (qtyEl) qtyEl.textContent = 'الكمية: ' + fmt(c.qty) + ' ' + (r.unit || '');
      var tot = TK.rows.reduce(function (a, x) { return a + calcRow(x).qty; }, 0);
      var t = el('tkTotal'); if (t) t.textContent = fmt(tot);
    }

    function onEditorClick(ev) {
      var rm = ev.target.closest ? ev.target.closest('[data-tkrm]') : null;
      if (rm) {
        var i = Number(rm.getAttribute('data-tkrm'));
        TK.rows.splice(i, 1);
        if (!TK.rows.length) TK.rows = [blankRow()];
        renderRows(); return;
      }
      var id = ev.target.id;
      if (id === 'tkAddRow') { TK.rows.push(blankRow()); renderRows(); return; }
      if (id === 'tkSave') { saveSheet(); return; }
      if (id === 'tkCsv') { exportCsv(); return; }
      if (id === 'tkImport') { el('tkFile').click(); return; }
      if (id === 'tkToQuote') { convertToQuote(); return; }
    }

    function payload() {
      return {
        id: TK.sheet.id || '',
        name: el('tkName').value || 'حصر جديد',
        notes: el('tkNotes').value || '',
        project_id: TK.sheet.project_id || '',
        rows: TK.rows.map(function (r, i) {
          return { id: r.id || '', position: i, description: r.description || 'بند', unit: r.unit || 'm2',
                   formula_kind: r.formula_kind || 'area', length: r.length, width: r.width, height: r.height,
                   pieces: r.pieces, openings: r.openings || [], waste_pct: r.waste_pct, manual_qty: r.manual_qty, note: r.note || '' };
        })
      };
    }

    async function saveSheet() {
      var d = await rpc('office_takeoff_save', { p_code: code(), p_payload: payload() });
      if (!d || !d.ok) { say('مقدرناش نحفظ. جرّب تاني.', true); return; }
      TK.sheet.id = d.id;
      (d.rows || []).forEach(function (row, i) {
        if (TK.rows[i]) { TK.rows[i].id = row.id; TK.rows[i].computed_qty = row.computed_qty; }
      });
      say('اتحفظ على السيرفر. إجمالي الكميات ' + fmt(d.total_qty) + '.');
      loadSheets();
    }

    /* ---------- CSV ---------- */
    function csvCell(v) { var t = String(v == null ? '' : v); return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }
    function exportCsv() {
      var rows = [['الوصف', 'الوحدة', 'طريقة الحساب', 'الطول', 'العرض', 'الارتفاع', 'العدد', 'الفتحات', 'هالك %', 'الكمية المحسوبة', 'خطوات الحساب']];
      TK.rows.forEach(function (r) {
        var c = calcRow(r);
        rows.push([r.description, r.unit, KINDS[r.formula_kind] || r.formula_kind, r.length, r.width, r.height,
                   r.pieces, openingText(r.openings), r.waste_pct, fmt(c.qty), c.steps]);
      });
      var csv = '\uFEFF' + rows.map(function (x) { return x.map(csvCell).join(','); }).join('\r\n') + '\r\n';
      var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'حصر-' + (TK.sheet.name || 'جديد').replace(/[\\/:*?"<>|]/g, '') + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      say('نزّلنا ملف الحصر.');
    }

    function splitCsvLine(line) {
      var out = [], cur = '', q = false;
      for (var i = 0; i < line.length; i++) {
        var ch = line[i];
        if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
        else if (ch === '"') q = true;
        else if (ch === ',') { out.push(cur); cur = ''; }
        else cur += ch;
      }
      out.push(cur);
      return out;
    }

    function importCsv(ev) {
      var file = ev.target.files && ev.target.files[0]; if (!file) return;
      var fr = new FileReader();
      fr.onload = function () {
        var text = String(fr.result || '').replace(/^\uFEFF/, '');
        var lines = text.split(/\r?\n/).filter(function (l) { return l.trim(); });
        if (!lines.length) { say('الملف فاضي.', true); return; }
        var head = splitCsvLine(lines[0]).map(function (h) { return h.trim(); });
        var idx = {};
        head.forEach(function (h, i) { idx[h] = i; });
        var kindOf = {};
        Object.keys(KINDS).forEach(function (k) { kindOf[KINDS[k]] = k; });
        var added = 0;
        lines.slice(1).forEach(function (line) {
          var c = splitCsvLine(line);
          var desc = (c[idx['الوصف']] || '').trim();
          if (!desc) return;
          var r = blankRow();
          r.description = desc;
          r.unit = (c[idx['الوحدة']] || 'm2').trim() || 'm2';
          var kt = (c[idx['طريقة الحساب']] || '').trim();
          r.formula_kind = kindOf[kt] || (KINDS[kt] ? kt : 'area');
          r.length = (c[idx['الطول']] || '').trim();
          r.width = (c[idx['العرض']] || '').trim();
          r.height = (c[idx['الارتفاع']] || '').trim();
          r.pieces = (c[idx['العدد']] || '1').trim() || 1;
          r.openings = parseOpenings(c[idx['الفتحات']] || '');
          r.waste_pct = (c[idx['هالك %']] || '0').trim() || 0;
          TK.rows.push(r); added++;
        });
        TK.rows = TK.rows.filter(function (r) { return r.description; });
        if (!TK.rows.length) TK.rows = [blankRow()];
        renderRows();
        say('اتقرأ ' + added + ' بند من الملف. راجعهم واضغط حفظ.');
      };
      fr.readAsText(file, 'utf-8');
      ev.target.value = '';
    }

    /* ---------- تحويل الحصر لبنود عرض (بيمشي على مسار التطبيق نفسه) ---------- */
    function unitForApp(u) {
      var map = { 'm2': 'متر مربع', 'm': 'متر طولي', 'm3': 'متر مربع', 'عدد': 'عدد', 'بند': 'بند' };
      return map[u] || 'متر مربع';
    }
    function setKey(line, key, val) {
      var f = line.querySelector('[data-key="' + key + '"]');
      if (!f) return;
      f.value = val;
      f.dispatchEvent(new Event('input', { bubbles: true }));
      f.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function convertToQuote() {
      var rows = TK.rows.filter(function (r) { return String(r.description || '').trim(); });
      if (!rows.length) { say('مفيش بنود في الحصر تحوّلها.', true); return; }
      var nav = document.querySelector('.navbtn[data-goto="builder"]');
      if (!nav) { say('مش لاقي شاشة العرض.', true); return; }
      nav.click();
      setTimeout(function () {
        var add = document.getElementById('add');
        if (!add) { say('مش لاقي زر إضافة بند في العرض.', true); return; }
        var added = 0;
        rows.forEach(function (r) {
          add.click();
          var lines = document.querySelectorAll('#items .line');
          var line = lines[lines.length - 1];
          if (!line) return;
          var c = calcRow(r);
          var desc = String(r.description || 'بند').trim();
          if (r.unit === 'm3') desc += ' (م³)';
          setKey(line, 'desc', desc);
          setKey(line, 'unit', unitForApp(r.unit));
          setKey(line, 'qty', fmt(c.qty));
          added++;
        });
        say('اتضاف ' + added + ' بند في العرض. اكتب السعر والتكلفة هناك.');
      }, 400);
    }

    /* ---------- قص الهوامش الرمادية من صور التصدير ---------- */
    (function cropExports() {
      var orig = HTMLCanvasElement.prototype.toBlob;
      if (!orig || orig.__bunyanCrop) return;
      function colIsBg(data, w, h, x, bg) {
        for (var y = 0; y < Math.min(h, 6000); y += 6) {
          var i = (y * w + x) * 4;
          if (!i) break;
          if (Math.abs(data[i] - bg[0]) > 10 || Math.abs(data[i + 1] - bg[1]) > 10 || Math.abs(data[i + 2] - bg[2]) > 10) return false;
        }
        return true;
      }
      function crop(c) {
        var w = c.width, h = c.height;
        if (w < 300 || h < 300) return null;
        var ctx = c.getContext('2d');
        var data;
        try { data = ctx.getImageData(0, 0, w, h).data; } catch (e) { return null; }
        var bg = [data[0], data[1], data[2]];
        var left = 0, right = w - 1;
        while (left < w - 1 && colIsBg(data, w, h, left, bg)) left++;
        while (right > left && colIsBg(data, w, h, right, bg)) right--;
        if (left <= 1 && right >= w - 2) return null;
        var nw = right - left + 1;
        if (nw < 200) return null;
        var out = document.createElement('canvas');
        out.width = nw; out.height = h;
        out.getContext('2d').drawImage(c, left, 0, nw, h, 0, 0, nw, h);
        return out;
      }
      var wrapped = function (cb, type, q) {
        try {
          if (type === 'image/png' && this.height > 1200 && this.width >= 300) {
            var out = crop(this);
            if (out) return orig.call(out, cb, type, q);
          }
        } catch (e) { }
        return orig.call(this, cb, type, q);
      };
      wrapped.__bunyanCrop = true;
      HTMLCanvasElement.prototype.toBlob = wrapped;
    })();

    mount();
    TK.refresh = loadSheets;
    loadSheets();
    /* أول ما المستخدم يفتح شاشة الحصر، نحدّث القائمة من السيرفر */
    (function watchNav() {
      var nav = document.querySelector('.navbtn[data-goto="takeoff"]');
      if (nav) nav.addEventListener('click', function () { setTimeout(function () { loadSheets(); }, 300); });
      else setTimeout(watchNav, 400);
    })();
  }
})();
