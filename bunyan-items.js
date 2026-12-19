/* بُنيان — مكتبة البنود على السيرفر (Sprint 2 / بند ٩)
   ملف مستقل بيتحمّل بعد التطبيق. بيحوّل مكتبة البنود من تخزين محلي
   لجدول items على السيرفر، وبيضيف: وصف البند، المورد، آخر تحديث للسعر،
   وتاريخ تغيّر الأسعار. مفيش أي تعديل على index.html. */
(function () {
  var tries = 0;
  function ready() {
    try {
      return typeof el === 'function' && typeof renderPrices === 'function'
        && typeof prices !== 'undefined' && typeof sb !== 'undefined'
        && typeof parseNum === 'function' && !!document.getElementById('prices');
    } catch (e) { return false; }
  }
  function boot() {
    if (!ready()) { if (++tries < 400) setTimeout(boot, 100); return; }
    try { init(); } catch (e) { /* */ }
  }
  boot();

  function init() {
    if (window.BUNYAN_LIB && window.BUNYAN_LIB.ready) return;
    var LIB = { ready: true, loaded: false, loading: false };
    window.BUNYAN_LIB = LIB;

    function officeId() { return (officeRow && officeRow.id) ? officeRow.id : ''; }
    async function rpc(name, args) {
      try { var r = await sb.rpc(name, args); return (r && r.data) ? r.data : null; } catch (e) { return null; }
    }
    function status(msg) { var s = el('pricesStatus'); if (s) s.textContent = msg; }
    function n(v) { try { return typeof num === 'function' ? num(v) : String(v); } catch (e) { return String(v); } }
    function e0(v) { try { return typeof esc === 'function' ? esc(v) : String(v == null ? '' : v); } catch (e) { return String(v == null ? '' : v); } }

    function meta(p) {
      if (!p) return '';
      var bits = [];
      if (p.updatedAt) {
        try { bits.push('آخر تحديث للسعر: ' + new Date(p.updatedAt).toLocaleDateString('ar-EG')); }
        catch (e) { bits.push('آخر تحديث للسعر: ' + p.updatedAt); }
      }
      if (p.hist) bits.push('اتغيّر ' + n(p.hist) + ' مرة');
      if (p.name && !p.server && !p.sid) bits.push('لسه بيتحفظ على السيرفر…');
      return bits.join(' · ');
    }

    function mapRow(it) {
      return {
        id: it.id, name: it.name || '', cat: it.category || 'أخرى', unit: it.unit || (typeof UNITS !== 'undefined' ? UNITS[0] : 'متر مربع'),
        cost: (it.cost === null || it.cost === undefined) ? '' : String(it.cost),
        price: (it.price === null || it.price === undefined) ? '' : String(it.price),
        desc: it.description || '', supplier: it.supplier || '',
        updatedAt: it.price_updated_at || '', version: it.version || 1,
        hist: it.history_count || 0, server: true
      };
    }

    async function load() {
      if (LIB.loading || !officeId()) return false;
      LIB.loading = true;
      var items = null;
      if (codeMode) {
        var d = await rpc('office_items_list', { p_code: officeCode });
        if (d && d.ok) items = d.items || [];
      } else {
        var r = await sb.from('items').select('*').eq('office_id', officeId()).is('archived_at', null).order('category');
        if (!r.error) {
          items = (r.data || []).map(function (x) {
            return { id: x.id, name: x.name, description: x.description, category: x.category, unit: x.unit,
                     cost: x.cost_price, price: x.sale_price, supplier: x.supplier,
                     price_updated_at: x.price_updated_at, version: x.version, history_count: 0 };
          });
        }
      }
      LIB.loading = false;
      if (items === null) return false;

      if (!items.length) {
        var seed = (prices || []).filter(function (p) { return String(p.name || '').trim(); });
        if (seed.length) {
          var rows = seed.map(function (p) {
            return { name: String(p.name || '').trim(), description: String(p.desc || ''), category: p.cat || 'أخرى',
                     unit: p.unit || 'متر مربع', cost: String(parseNum(p.cost) || 0), price: String(parseNum(p.price) || 0),
                     supplier: String(p.supplier || '') };
          });
          if (codeMode) {
            var imp = await rpc('office_items_import', { p_code: officeCode, p_rows: rows });
            if (imp && imp.ok) status('رفعنا ' + n((imp.added || 0) + (imp.updated || 0)) + ' بند من جهازك لمكتبة المكتب على السيرفر.');
          } else {
            await sb.from('items').insert(rows.map(function (x) {
              return { office_id: officeId(), name: x.name, name_key: x.name.toLowerCase(),
                       description: x.description || null, category: x.category, unit: x.unit,
                       cost_price: Number(x.cost) || 0, sale_price: Number(x.price) || 0, supplier: x.supplier || null };
            }));
          }
          LIB.loaded = true;
          return load();
        }
        LIB.loaded = true;
        return true;
      }

      prices = items.map(mapRow);
      try { dbSet(keyFor('prices'), { items: prices, savedAt: Date.now() }); } catch (e) { /* */ }
      LIB.loaded = true;
      renderPrices();
      return true;
    }

    var timers = {};
    function saveSoon(p) {
      if (!p || !officeId()) return;
      var key = p.id || p.sid || '';
      if (!key) return;
      clearTimeout(timers[key]);
      timers[key] = setTimeout(function () { saveItem(p); }, 1200);
    }

    async function saveItem(p) {
      if (!p || !officeId()) return null;
      var name = String(p.name || '').trim();
      if (!name) return null;
      var body = {
        id: p.sid || (p.server ? p.id : ''),
        name: name,
        description: String(p.desc || ''),
        category: p.cat || 'أخرى',
        unit: p.unit || 'متر مربع',
        cost: String(parseNum(p.cost) || 0),
        price: String(parseNum(p.price) || 0),
        supplier: String(p.supplier || ''),
        version: p.version || null
      };
      var out = null;
      if (codeMode) {
        out = await rpc('office_item_save', { p_code: officeCode, p_item: body });
      } else {
        var row = { office_id: officeId(), name: body.name, name_key: body.name.toLowerCase(),
                    description: body.description || null, category: body.category, unit: body.unit,
                    cost_price: Number(body.cost) || 0, sale_price: Number(body.price) || 0,
                    supplier: body.supplier || null, updated_at: new Date().toISOString() };
        if (body.id) {
          var up = await sb.from('items').update(row).eq('id', body.id).eq('office_id', officeId()).select('id,version,price_updated_at').maybeSingle();
          out = up.error ? null : { ok: true, id: (up.data || {}).id, version: (up.data || {}).version, price_updated_at: (up.data || {}).price_updated_at };
        } else {
          var ins = await sb.from('items').insert(row).select('id,version,price_updated_at').maybeSingle();
          out = ins.error ? null : { ok: true, id: (ins.data || {}).id, version: (ins.data || {}).version, price_updated_at: (ins.data || {}).price_updated_at };
        }
      }
      if (out && out.ok) {
        if (out.id) p.sid = out.id;
        if (out.version) p.version = out.version;
        if (out.price_updated_at) p.updatedAt = out.price_updated_at;
        p.server = true;
        status('البند اتحفظ على السيرفر.');
        var rowEl = document.querySelector('.price-row[data-id="' + String(p.id) + '"] [data-price-meta]');
        if (rowEl) rowEl.textContent = meta(p);
      } else if (out && out.error === 'conflict') {
        status('البند اتعدّل من جهاز تاني — اعمل تحديث للصفحة.');
      } else if (out) {
        status('مش قادر أحفظ البند على السيرفر. الحفظ على الجهاز شغال.');
      }
      return out;
    }

    async function archive(p) {
      if (!p || !officeId()) return;
      var sid = p.sid || (p.server ? p.id : '');
      if (!sid) return;
      if (codeMode) {
        var d = await rpc('office_item_archive', { p_code: officeCode, p_id: sid });
        if (!d || !d.ok) status('اتمسح من الجهاز، ومش قادر أمسحه من السيرفر.');
        return;
      }
      var r = await sb.from('items').update({ archived_at: new Date().toISOString() }).eq('id', sid).eq('office_id', officeId());
      if (r.error) status('اتمسح من الجهاز، ومش قادر أمسحه من السيرفر.');
    }

    async function toggleHist(row, box) {
      if (!row || !box) return;
      if (!box.hidden) { box.hidden = true; box.innerHTML = ''; return; }
      var p = (prices || []).filter(function (x) { return x.id === row.dataset.id; })[0];
      if (!p) return;
      var sid = p.sid || (p.server ? p.id : '');
      box.hidden = false;
      if (!sid) { box.innerHTML = '<p class="small">البند لسه مش محفوظ على السيرفر، فمفيش تاريخ لسه.</p>'; return; }
      box.innerHTML = '<p class="small">بجيب التاريخ…</p>';
      var list = [];
      if (codeMode) {
        var d = await rpc('office_item_history', { p_code: officeCode, p_id: sid });
        if (d && d.ok) list = d.history || [];
      } else {
        var r = await sb.from('item_price_history').select('*').eq('item_id', sid).eq('office_id', officeId()).order('changed_at', { ascending: false }).limit(20);
        if (!r.error) list = (r.data || []).map(function (h) { return { old_cost: h.old_cost, new_cost: h.new_cost, old_sale: h.old_sale, new_sale: h.new_sale, changed_at: h.changed_at }; });
      }
      if (!list.length) { box.innerHTML = '<p class="small">مفيش تغييرات سعر مسجلة للبند ده.</p>'; return; }
      box.innerHTML = '<table class="hist-table"><thead><tr><th>التاريخ</th><th>التكلفة</th><th>سعر البيع</th></tr></thead><tbody>' + list.map(function (h) {
        var d0 = ''; try { d0 = new Date(h.changed_at).toLocaleString('ar-EG'); } catch (e) { d0 = h.changed_at; }
        return '<tr><td>' + e0(d0) + '</td><td>' + e0(n(h.old_cost) + ' ← ' + n(h.new_cost)) + '</td><td>' + e0(n(h.old_sale) + ' ← ' + n(h.new_sale)) + '</td></tr>';
      }).join('') + '</tbody></table>';
    }

    /* ---- حقن الحقول الزيادة في كل صف بعد الرسم ---- */
    function decorate() {
      var box = el('prices');
      if (!box) return;
      Array.prototype.forEach.call(box.querySelectorAll('.price-row'), function (row) {
        if (row.querySelector('[data-pkey="desc"]')) return;
        var p = (prices || []).filter(function (x) { return x.id === row.dataset.id; })[0];
        if (!p) return;
        var nameInput = row.querySelector('[data-pkey="name"]');
        var nameLabel = nameInput ? nameInput.closest('label') : null;
        if (nameLabel) {
          var dl = document.createElement('label');
          dl.className = 'field';
          dl.appendChild(document.createTextNode('وصف البند (اختياري)'));
          var di = document.createElement('input');
          di.setAttribute('data-pkey', 'desc');
          di.value = p.desc || '';
          di.placeholder = 'التفاصيل اللي تظهر في العرض';
          dl.appendChild(di);
          var sl = document.createElement('label');
          sl.className = 'field';
          sl.appendChild(document.createTextNode('المورد (اختياري)'));
          var si = document.createElement('input');
          si.setAttribute('data-pkey', 'supplier');
          si.value = p.supplier || '';
          si.placeholder = 'اسم المورد أو المحل';
          sl.appendChild(si);
          if (nameLabel.parentNode) {
            nameLabel.parentNode.insertBefore(dl, nameLabel.nextSibling);
            nameLabel.parentNode.insertBefore(sl, dl.nextSibling);
          }
        }
        var calc = row.querySelector('[data-price-calc]');
        if (calc) {
          var m = document.createElement('p');
          m.className = 'small';
          m.setAttribute('data-price-meta', '');
          m.textContent = meta(p);
          calc.parentNode.insertBefore(m, calc.nextSibling);
          var acts = row.querySelector('.actions');
          if (acts && !acts.querySelector('[data-price-hist]')) {
            var hb = document.createElement('button');
            hb.type = 'button';
            hb.setAttribute('data-price-hist', '');
            hb.textContent = 'تاريخ الأسعار';
            acts.appendChild(hb);
          }
          var hbox = document.createElement('div');
          hbox.className = 'price-hist';
          hbox.setAttribute('data-price-histbox', '');
          hbox.hidden = true;
          row.appendChild(hbox);
        }
      });
    }

    var _render = renderPrices;
    renderPrices = function () {
      var out = _render.apply(this, arguments);
      try { decorate(); } catch (e) { /* */ }
      return out;
    };

    /* ---- الحفظ على السيرفر مع أي تعديل ---- */
    el('prices').addEventListener('input', function (e) {
      var f = e.target;
      var k = (f && f.dataset) ? f.dataset.pkey : '';
      if (k !== 'desc' && k !== 'supplier' && k !== 'name' && k !== 'cost' && k !== 'price') return;
      var row = f.closest('.price-row');
      if (!row) return;
      var p = (prices || []).filter(function (x) { return x.id === row.dataset.id; })[0];
      if (p) saveSoon(p);
    });

    /* ---- المسح (قبل ما الصف يختفي) + تاريخ الأسعار ---- */
    el('prices').addEventListener('click', function (e) {
      var del = e.target.closest ? e.target.closest('[data-price-del]') : null;
      if (del) {
        var row = del.closest('.price-row');
        var p = (prices || []).filter(function (x) { return x.id === (row && row.dataset.id); })[0];
        if (p) setTimeout(function () { archive(p); }, 0);
        return;
      }
      var hist = e.target.closest ? e.target.closest('[data-price-hist]') : null;
      if (hist) {
        var r2 = hist.closest('.price-row');
        if (r2) toggleHist(r2, r2.querySelector('[data-price-histbox]'));
      }
    }, true);

    /* ---- أول تحميل ---- */
    var app = el('app');
    if (app) {
      new MutationObserver(function () {
        if (!app.hidden) setTimeout(function () { if (!LIB.loaded) load(); }, 2200);
      }).observe(app, { attributes: true, attributeFilter: ['hidden'] });
      if (!app.hidden) setTimeout(function () { if (!LIB.loaded) load(); }, 2200);
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-goto="prices"]'), function (b) {
      b.addEventListener('click', function () {
        setTimeout(function () { if (!LIB.loaded) load(); }, 300);
      }, true);
    });
    if (document.querySelector('[data-pane="prices"]') && !document.querySelector('[data-pane="prices"]').hidden) {
      setTimeout(function () { if (!LIB.loaded) load(); }, 400);
    }
  }
})();

/* ===== الجزء الثاني: استيراد/تصدير Excel (CSV) + قوالب جاهزة ===== */
(function () {
  var tries = 0;
  function ready() { return !!(window.BUNYAN_LIB && window.BUNYAN_LIB.ready) && typeof prices !== 'undefined' && !!document.getElementById('prices'); }
  function boot() { if (!ready()) { if (++tries < 300) setTimeout(boot, 120); return; } init2(); }
  boot();

  function init2() {
    var lib = window.BUNYAN_LIB;
    if (lib.tools) return;
    lib.tools = true;

    var HEAD = ['الاسم', 'الوصف', 'التصنيف', 'الوحدة', 'سعر التكلفة', 'سعر البيع', 'المورد'];

    function csvCell(v) {
      var s = String(v == null ? '' : v);
      if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
      return s;
    }
    function toCsv(rows) {
      return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
    }
    function parseCsv(text) {
      var rows = [], row = [], cur = '', q = false, i = 0;
      text = String(text || '').replace(/^\uFEFF/, '');
      while (i < text.length) {
        var ch = text[i];
        if (q) {
          if (ch === '"') {
            if (text[i + 1] === '"') { cur += '"'; i += 2; continue; }
            q = false; i++; continue;
          }
          cur += ch; i++; continue;
        }
        if (ch === '"') { q = true; i++; continue; }
        if (ch === ',') { row.push(cur); cur = ''; i++; continue; }
        if (ch === '\r') { i++; continue; }
        if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; i++; continue; }
        cur += ch; i++;
      }
      if (cur.length || row.length) { row.push(cur); rows.push(row); }
      return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
    }

    function status(msg) { var s = document.getElementById('pricesStatus'); if (s) s.textContent = msg; }

    function download(name, text, mime) {
      var blob = new Blob(['\uFEFF' + text], { type: (mime || 'text/csv') + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    }

    function exportCsv() {
      var rows = [HEAD];
      (prices || []).forEach(function (p) {
        rows.push([p.name || '', p.desc || '', p.cat || '', p.unit || '', p.cost || '', p.price || '', p.supplier || '']);
      });
      var stamp = new Date().toISOString().slice(0, 10);
      download('بنود-المكتب-' + stamp + '.csv', toCsv(rows));
      status('نزّلنا ' + (rows.length - 1) + ' بند في ملف CSV. بيفتح في إكسل بالعربي على طول.');
    }

    async function importRows(list) {
      var clean = list.filter(function (r) { return String(r.name || '').trim(); });
      if (!clean.length) { status('الملف مفيهوش أي بند باسم. تأكد إن أول عمود فيه اسم البند.'); return; }
      status('بنرفع ' + clean.length + ' بند…');
      var out = null;
      try {
        if (codeMode) {
          var r = await sb.rpc('office_items_import', { p_code: officeCode, p_rows: clean });
          out = r && r.data;
        } else if (officeRow && officeRow.id) {
          var rows = clean.map(function (x) {
            return { office_id: officeRow.id, name: String(x.name).trim(), name_key: String(x.name).trim().toLowerCase(),
                     description: x.description || null, category: x.category || 'أخرى', unit: x.unit || 'متر مربع',
                     cost_price: Number(parseNum(x.cost)) || 0, sale_price: Number(parseNum(x.price)) || 0,
                     supplier: x.supplier || null };
          });
          var ins = await sb.from('items').insert(rows);
          out = ins.error ? { ok: false, error: ins.error.message } : { ok: true, added: rows.length, updated: 0 };
        }
      } catch (e) { out = null; }
      if (out && out.ok) {
        status('تم: اتضاف ' + (out.added || 0) + ' بند، واتحدّث ' + (out.updated || 0) + ' بند.');
        lib.loaded = false;
        var again = document.querySelector('[data-goto="prices"]');
        if (again) again.click();
        setTimeout(function () { if (window.BUNYAN_LIB) window.BUNYAN_LIB.loaded = false; }, 100);
      } else {
        status('مش قادر أرفع الملف للسيرفر. جرّب تاني.');
      }
    }

    function onFile(e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        var rows = parseCsv(String(fr.result || ''));
        if (!rows.length) { status('الملف فاضي.'); return; }
        var head = rows[0].map(function (h) { return String(h).trim(); });
        var hasHead = head.indexOf('الاسم') >= 0 || head.join(',').toLowerCase().indexOf('name') >= 0;
        var body = hasHead ? rows.slice(1) : rows;
        var idx = {
          name: hasHead ? Math.max(head.indexOf('الاسم'), head.findIndex ? head.findIndex(function (h) { return /name/i.test(h); }) : -1) : 0,
          desc: hasHead ? head.indexOf('الوصف') : 1,
          cat: hasHead ? head.indexOf('التصنيف') : 2,
          unit: hasHead ? head.indexOf('الوحدة') : 3,
          cost: hasHead ? head.indexOf('سعر التكلفة') : 4,
          price: hasHead ? head.indexOf('سعر البيع') : 5,
          supplier: hasHead ? head.indexOf('المورد') : 6
        };
        function pick(r, k) { return idx[k] >= 0 ? r[idx[k]] : ''; }
        importRows(body.map(function (r) {
          return { name: pick(r, 'name'), description: pick(r, 'desc'), category: pick(r, 'cat'), unit: pick(r, 'unit'),
                   cost: pick(r, 'cost'), price: pick(r, 'price'), supplier: pick(r, 'supplier') };
        }));
      };
      fr.readAsText(f, 'utf-8');
      e.target.value = '';
    }

    var TEMPLATES = {
      'سكني': [
        ['محارة داخلية', 'محارة', 'متر مربع'], ['محارة خارجية', 'محارة', 'متر مربع'],
        ['دهان بلاستيك', 'دهانات', 'متر مربع'], ['دهان زيتي', 'دهانات', 'متر مربع'],
        ['سيراميك أرضيات', 'أرضيات', 'متر مربع'], ['سيراميك حوائط', 'حوائط', 'متر مربع'],
        ['جبس بورد', 'جبس', 'متر مربع'], ['باب خشب', 'أبواب', 'عدد'],
        ['تأسيس كهرباء', 'كهرباء', 'بند'], ['تأسيس سباكة', 'سباكة', 'بند'], ['وزرة رخام', 'وزرة', 'متر طولي']
      ],
      'تجاري': [
        ['أرضية جرانيت', 'أرضيات', 'متر مربع'], ['واجهة زجاج', 'أخرى', 'متر مربع'],
        ['دهان مطفي', 'دهانات', 'متر مربع'], ['أسقف جبس', 'جبس', 'متر مربع'],
        ['تأسيس كهرباء تجاري', 'كهرباء', 'بند'], ['تأسيس تكييف', 'أخرى', 'بند'],
        ['أبواب ألوميتال', 'أبواب', 'عدد'], ['لوحة كهرباء', 'كهرباء', 'عدد'], ['تشطيب حمامات', 'سباكة', 'بند']
      ],
      'إداري': [
        ['أرضية فينيل', 'أرضيات', 'متر مربع'], ['قواطيع جبس', 'جبس', 'متر مربع'],
        ['دهان إداري', 'دهانات', 'متر مربع'], ['شبكة كهرباء', 'كهرباء', 'بند'],
        ['شبكة بيانات', 'أخرى', 'بند'], ['أبواب حريق', 'أبواب', 'عدد'], ['مكتبة حائط', 'نجارة', 'متر طولي']
      ]
    };

    function applyTemplate(name) {
      var t = TEMPLATES[name];
      if (!t) return;
      var rows = t.map(function (x) { return { name: x[0], category: x[1], unit: x[2], cost: '0', price: '0', description: '', supplier: '' }; });
      importRows(rows);
    }

    /* ---- شريط الأدوات ---- */
    var box = document.getElementById('prices');
    var panel = box ? box.closest('.panel') : null;
    if (!panel) return;
    if (panel.querySelector('#itemsTools')) return;
    var bar = document.createElement('div');
    bar.id = 'itemsTools';
    bar.className = 'actions';
    bar.style.flexWrap = 'wrap';
    bar.innerHTML =
      '<button type="button" id="itemsExport">تصدير Excel (CSV)</button>' +
      '<button type="button" id="itemsImportBtn">استيراد من Excel</button>' +
      '<span class="small" style="align-self:center">قوالب جاهزة:</span>' +
      '<button type="button" data-tpl="سكني">سكني</button>' +
      '<button type="button" data-tpl="تجاري">تجاري</button>' +
      '<button type="button" data-tpl="إداري">إداري</button>';
    var file = document.createElement('input');
    file.type = 'file';
    file.accept = '.csv,text/csv';
    file.id = 'itemsImportFile';
    file.style.display = 'none';
    panel.insertBefore(bar, box);
    panel.appendChild(file);

    document.getElementById('itemsExport').addEventListener('click', exportCsv);
    document.getElementById('itemsImportBtn').addEventListener('click', function () { file.click(); });
    file.addEventListener('change', onFile);
    bar.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-tpl]') : null;
      if (b) applyTemplate(b.getAttribute('data-tpl'));
    });
  }
})();
