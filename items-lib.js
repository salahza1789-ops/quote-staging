/* بُنيان — مكتبة البنود على السيرفر (Sprint 2 / بند ٩)
   ملف مستقل بيتحمّل بعد التطبيق. بيحوّل مكتبة البنود من تخزين محلي
   لجدول items على السيرفر، وبيضيف: وصف البند، المورد، آخر تحديث للسعر،
   وتاريخ تغيّر الأسعار. مفيش أي تعديل على index.html. */
(function () {
  var tries = 0;
  function ready() {
    try {
      return typeof el === 'function' && typeof renderPrices === 'function' && typeof showTab === 'function'
        && typeof prices !== 'undefined' && typeof sb !== 'undefined'
        && typeof parseNum === 'function' && document.getElementById('prices');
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
    var _st = showTab;
    showTab = function (key) {
      var out = _st.apply(this, arguments);
      try { if (key === 'prices' && !LIB.loaded) setTimeout(load, 250); } catch (e) { /* */ }
      return out;
    };
    if (document.querySelector('[data-pane="prices"]') && !document.querySelector('[data-pane="prices"]').hidden) {
      setTimeout(function () { if (!LIB.loaded) load(); }, 400);
    }
  }
})();
