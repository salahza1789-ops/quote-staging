/* بُنيان — Sprint 2 / بند ٤: قوالب تصميم العروض وتصدير PDF
   وحدة مستقلة بتزوّد محرك العرض الموجود (index.html متلمسش):
   ١) قالب رابع «كلاسيكي» بغلافه الخاص.
   ٢) ختم المكتب + مساحة توقيع العميل في آخر صفحة.
   ٣) رفع صورة الختم من إعدادات المكتب (بتتحفظ مع الهوية على السيرفر).
   الصفحات والترقيم ومنع قص الصفوف موجودة أصلاً في المحرك، والوحدة دي بتكملها. */
(function () {
  var tries = 0;
  function ready() {
    try {
      return typeof styleFor === 'function' && typeof coverModern === 'function'
        && typeof signatureBlock === 'function' && typeof QUOTE_TEMPLATES !== 'undefined'
        && typeof PAPER_W !== 'undefined' && typeof brand !== 'undefined';
    } catch (e) { return false; }
  }
  function boot() { if (!ready()) { if (++tries < 400) setTimeout(boot, 100); return; } try { init(); } catch (e) { /* */ } }
  boot();

  function init() {
    if (window.BUNYAN_PDF && window.BUNYAN_PDF.ready) return;
    window.BUNYAN_PDF = { ready: true };

    /* ---------- ١) القالب الرابع ---------- */
    if (!QUOTE_TEMPLATES.some(function (t) { return t.key === 'classic'; })) {
      QUOTE_TEMPLATES.push({ key: 'classic', name: 'Classic', tag: 'كلاسيكي', desc: 'ورق أبيض، إطار مزدوج، وخطوط واضحة' });
    }

    var _styleFor = styleFor;
    styleFor = function (key, brandIn) {
      var s = _styleFor.apply(this, arguments);
      if (s.tpl === 'classic') {
        s.paper = '#ffffff';
        s.line = '#c3ccd8';
        s.card = '#f1f4f8';
        s.accentSoft = 'rgba(31,58,95,.06)';
      }
      return s;
    };

    /* ---------- ٢) غلاف القالب الكلاسيكي ---------- */
    function coverClassic(doc, ctx, info) {
      var S = doc.style;
      doc.rect(0, 0, PAPER_W, PAPER_H, '#ffffff', 0);
      doc.rect(0, 0, PAPER_W, 14, S.deep, 0);
      doc.rect(0, PAPER_H - 14, PAPER_W, 14, S.deep, 0);
      doc.stroke(PAD - 8, 46, CW + 16, PAPER_H - 92, S.deep, 1.1);
      doc.stroke(PAD - 2, 52, CW + 4, PAPER_H - 104, S.line, 0.8);

      var y = 118;
      if (info.logo) {
        drawLogo(ctx, info.logo, PAPER_W - PAD - 96, y - 10, 84, 84);
        doc.text(info.office, PAPER_W - PAD - 116, y + 30, { size: 24, bold: true, color: S.deep });
        if (info.contact) doc.text(info.contact, PAPER_W - PAD - 116, y + 58, { size: 12, color: S.mid, dir: 'ltr' });
      } else {
        doc.text(info.office, PAPER_W - PAD, y + 26, { size: 27, bold: true, color: S.deep });
        if (info.contact) doc.text(info.contact, PAPER_W - PAD, y + 56, { size: 12, color: S.mid, dir: 'ltr' });
      }
      doc.rect(PAD + 18, y + 84, CW - 36, 1, S.line, 0);

      y = 372;
      doc.text('عرض سعر', PAPER_W / 2, y, { size: 50, bold: true, color: S.deep, align: 'center' });
      doc.text('QUOTATION', PAPER_W / 2, y + 34, { size: 13, color: S.mid, align: 'center', dir: 'ltr' });
      doc.rect(PAPER_W / 2 - 42, y + 50, 84, 3, S.deep, 2);

      y += 108;
      if (info.client) {
        doc.text('مقدم إلى', PAPER_W / 2, y, { size: 12, color: S.faint, align: 'center' });
        y += 26;
        var cl = doc.wrap(info.client, 560, 22, true);
        for (var i = 0; i < cl.length; i++) { doc.text(cl[i], PAPER_W / 2, y + 16, { size: 22, bold: true, color: S.ink, align: 'center' }); y += 30; }
      }
      if (info.project) {
        y += 6;
        var pj = doc.wrap(info.project, 580, 15);
        for (var j = 0; j < pj.length; j++) { doc.text(pj[j], PAPER_W / 2, y + 14, { size: 15, color: S.mid, align: 'center' }); y += 24; }
      }

      var rows = info.rows.filter(function (r) { return r.value; });
      if (rows.length) {
        var boxY = PAPER_H - 300, boxH = 150;
        doc.rect(PAD + 40, boxY, CW - 80, boxH, S.card, 6);
        var colW = (CW - 80) / rows.length;
        rows.forEach(function (row, k) {
          var x = PAPER_W - PAD - 40 - colW * k - colW / 2;
          doc.text(row.label, x, boxY + 34, { size: 11.5, color: S.faint, align: 'center' });
          doc.textFit(row.value, x, boxY + 76, { size: 15, bold: true, color: S.deep, align: 'center', maxW: colW - 20 });
          if (k < rows.length - 1) doc.rect(x - colW / 2, boxY + 20, 0.8, boxH - 40, S.line, 0);
        });
      }
      doc.text(info.footer, PAPER_W / 2, PAPER_H - 74, { size: 11.5, color: S.mid, align: 'center' });
    }

    var _coverModern = coverModern;
    coverModern = function (doc, ctx, info) {
      if (info && info.style && info.style.tpl === 'classic') return coverClassic(doc, ctx, info);
      return _coverModern.apply(this, arguments);
    };

    /* ---------- ٣) الختم ---------- */
    var stampImg = null, stampSrc = '';
    function syncStamp() {
      var src = String((brand && brand.stamp) || '');
      if (src === stampSrc) return;
      stampSrc = src;
      stampImg = null;
      if (!src) return;
      try { image(src).then(function (im) { if (stampSrc === src) stampImg = im; }).catch(function () { }); } catch (e) { /* */ }
    }

    function drawStamp(doc, ctx, cx, cy, officeName) {
      syncStamp();
      var S = doc.style;
      if (stampImg) {
        try { ctx.save(); ctx.drawImage(stampImg, cx - 44, cy - 44, 88, 88); ctx.restore(); return; } catch (e) { /* */ }
      }
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = S.deep;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 42, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(cx, cy, 35, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      var name = String(officeName || '').trim();
      var fit = name.length > 18 ? name.slice(0, 18) + '…' : name;
      doc.text(fit, cx, cy - 4, { size: 10.5, bold: true, color: S.deep, align: 'center' });
      doc.text('ختم المكتب', cx, cy + 14, { size: 9.5, color: S.mid, align: 'center' });
      doc.text('★', cx, cy + 30, { size: 9, color: S.deep, align: 'center' });
    }

    /* ---------- ٤) توقيع المكتب + توقيع العميل ---------- */
    signatureBlock = function (doc, info) {
      var S = doc.style;
      var signer = String(info.brand.signature || '').trim();
      var title = String(info.brand.title || '').trim();
      doc.ensure(168);
      doc.y += 10;
      var gap = 16;
      var boxW = (CW - gap) / 2;
      var h = 118;
      var y0 = doc.y;
      var officeX = PAPER_W - PAD - boxW;
      var clientX = PAD;

      function frame(x, label) {
        if (S.tpl === 'luxury') { doc.rect(x, y0, boxW, h, S.card, 4); doc.rect(x, y0, boxW, 2, S.gold, 0); }
        else if (S.tpl === 'architectural') { doc.stroke(x, y0, boxW, h, S.deep, 1); }
        else if (S.tpl === 'classic') { doc.stroke(x, y0, boxW, h, S.line, 1); }
        else { doc.rect(x, y0, boxW, h, S.accentSoft, 12); }
        doc.text(label, x + boxW - 14, y0 + 22, { size: 11, color: S.faint });
      }

      frame(officeX, 'توقيع وختم المكتب');
      if (signer) doc.text(signer, officeX + boxW - 14, y0 + 62, { size: 16, bold: true, color: S.deep });
      if (title) doc.text(title, officeX + boxW - 14, y0 + 86, { size: 11, color: S.mid });
      drawStamp(doc, doc.ctx, officeX + 46, y0 + 66, info.office);

      frame(clientX, 'توقيع العميل');
      if (info.client) doc.text(info.client, clientX + boxW - 14, y0 + 62, { size: 14, color: S.ink });
      doc.text('التاريخ:  ____ / ____ / __________', clientX + boxW - 14, y0 + 92, { size: 10.5, color: S.faint });
      doc.rect(clientX + 14, y0 + h - 16, boxW - 28, 0.8, S.line, 0);

      doc.y = y0 + h + 10;
    };

    /* ---------- ٥) رفع صورة الختم من الإعدادات ---------- */
    function injectStampPicker() {
      var panel = document.getElementById('brandSignature');
      var host = panel ? panel.closest('.panel') || panel.parentNode : null;
      if (!host || document.getElementById('stampPick')) return;
      var wrap = document.createElement('div');
      wrap.className = 'actions';
      wrap.style.marginTop = '8px';
      wrap.innerHTML = '<button type="button" id="stampPick">ارفع صورة ختم المكتب</button>' +
                       '<button type="button" id="stampClear">امسح الختم</button>';
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.id = 'stampInput';
      input.style.display = 'none';
      host.appendChild(wrap);
      host.appendChild(input);

      document.getElementById('stampPick').addEventListener('click', function () { input.click(); });
      document.getElementById('stampClear').addEventListener('click', function () {
        brand.stamp = '';
        try { saveBrandSoon(); } catch (e) { /* */ }
        var st = document.getElementById('brandStatus');
        if (st) st.textContent = 'امسح الختم.';
      });
      input.addEventListener('change', async function () {
        var f = input.files && input.files[0];
        if (!f) return;
        try {
          var data = await compressLogo(f);
          brand.stamp = data;
          try { saveBrandSoon(); } catch (e) { /* */ }
          var st = document.getElementById('brandStatus');
          if (st) st.textContent = 'الختم اتسجل، هيظهر في آخر صفحة من العرض.';
        } catch (e) {
          var st2 = document.getElementById('brandStatus');
          if (st2) st2.textContent = 'مش قادر أفتح الصورة دي. جرّب صورة تانية.';
        }
        input.value = '';
      });
    }
    setTimeout(injectStampPicker, 1500);
    var app = document.getElementById('app');
    if (app) new MutationObserver(function () { if (!app.hidden) setTimeout(injectStampPicker, 800); }).observe(app, { attributes: true, attributeFilter: ['hidden'] });
  }
})();
