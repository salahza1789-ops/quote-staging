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
    var logoImg = null, logoSrc = '';
    function syncLogo() {
      var src = String((brand && brand.logo) || '');
      if (src === logoSrc) return;
      logoSrc = src;
      logoImg = null;
      if (!src) return;
      try { image(src).then(function (im) { if (logoSrc === src) logoImg = im; }).catch(function () { }); } catch (e) { /* */ }
    }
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
    /* ---------- ٦) الرسم بعد التوليد: ختم/توقيع/غلاف كلاسيكي ----------
       بعض دوال المحرك محجوبة داخل نطاق تاني، فالرسم بيتم على الصفحات الجاهزة
       بعد ما drawQuote يرجّعها — نفس النتيجة ومن غير أي تدخل في index.html. */
    function painter(canvas) {
      var ctx = canvas.getContext('2d');
      ctx.save();
      ctx.setTransform(PAPER_S, 0, 0, PAPER_S, 0, 0);
      ctx.textBaseline = 'alphabetic';
      return {
        ctx: ctx,
        done: function () { try { ctx.restore(); } catch (e) { } },
        rect: function (x, y, w, h, fill, r) {
          ctx.fillStyle = fill;
          if (r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.fill(); }
          else ctx.fillRect(x, y, w, h);
        },
        line: function (x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); },
        stroke: function (x, y, w, h, color, lw) { ctx.strokeStyle = color; ctx.lineWidth = lw || 1; ctx.strokeRect(x, y, w, h); },
        text: function (str, x, y, o) {
          o = o || {};
          ctx.fillStyle = o.color || '#111a24';
          ctx.font = (o.bold ? '700 ' : '400 ') + (o.size || 13) + 'px ' + (o.family || (typeof F_SANS !== 'undefined' ? F_SANS : 'sans-serif'));
          ctx.textAlign = o.align || 'right';
          ctx.direction = o.dir || 'rtl';
          ctx.fillText(String(str == null ? '' : str), x, y);
        }
      };
    }

    function stampCircle(P, cx, cy, officeName, color) {
      syncStamp();
      if (stampImg) { try { P.ctx.drawImage(stampImg, cx - 44, cy - 44, 88, 88); return; } catch (e) { /* */ } }
      var ctx = P.ctx;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 42, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(cx, cy, 35, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      var name = String(officeName || '').trim();
      var fit = name.length > 18 ? name.slice(0, 18) + '…' : name;
      P.text(fit, cx, cy - 2, { size: 10.5, bold: true, align: 'center', color: color });
      P.text('ختم المكتب', cx, cy + 15, { size: 9.5, align: 'center', color: '#5c6a7a' });
    }

    function drawSignatures(pages, d, brandIn) {
      if (!pages || !pages.length) return;
      var page = pages[pages.length - 1];
      var P = painter(page);
      var deep = (brandIn && brandIn.color) || '#1f3a5f';
      var line = '#c3ccd8';
      var boxW = (CW - 16) / 2, h = 118;
      var y0 = PAPER_H - 84 - h - 6;
      var officeX = PAPER_W - PAD - boxW, clientX = PAD;

      P.stroke(officeX, y0, boxW, h, line, 1);
      P.text('توقيع وختم المكتب', officeX + boxW - 14, y0 + 22, { size: 11, color: '#8a97a6' });
      var signer = String((brandIn && brandIn.signature) || '').trim();
      var title = String((brandIn && brandIn.title) || '').trim();
      if (signer) P.text(signer, officeX + boxW - 14, y0 + 62, { size: 16, bold: true, color: deep });
      if (title) P.text(title, officeX + boxW - 14, y0 + 86, { size: 11, color: '#5c6a7a' });
      stampCircle(P, officeX + 48, y0 + 68, String((d && d.office) || (brandIn && brandIn.name) || ''), deep);

      P.stroke(clientX, y0, boxW, h, line, 1);
      P.text('توقيع العميل', clientX + boxW - 14, y0 + 22, { size: 11, color: '#8a97a6' });
      if (d && d.client) P.text(d.client, clientX + boxW - 14, y0 + 62, { size: 14, color: '#111a24' });
      P.text('التاريخ:  ____ / ____ / __________', clientX + boxW - 14, y0 + 92, { size: 10.5, color: '#8a97a6' });
      P.line(clientX + 14, y0 + h - 14, boxW - 28, 0.8, line);
      P.done();
    }

    function repaintClassicCover(page, d, brandIn) {
      var P = painter(page);
      var deep = (brandIn && brandIn.color) || '#1f3a5f';
      P.rect(0, 0, PAPER_W, PAPER_H, '#ffffff', 0);
      P.rect(0, 0, PAPER_W, 14, deep, 0);
      P.rect(0, PAPER_H - 14, PAPER_W, 14, deep, 0);
      P.stroke(PAD - 8, 46, CW + 16, PAPER_H - 92, deep, 1.1);
      P.stroke(PAD - 2, 52, CW + 4, PAPER_H - 104, '#dfe6ee', 0.8);

      var office = String((d && d.office) || (brandIn && brandIn.name) || '').trim() || 'مكتب تشطيبات';
      var contact = [String((brandIn && brandIn.phone) || '').trim(), String((brandIn && brandIn.email) || '').trim()].filter(Boolean).join('  ·  ');
      P.text(office, PAPER_W - PAD, 140, { size: 26, bold: true, color: deep });
      if (contact) P.text(contact, PAPER_W - PAD, 168, { size: 12, color: '#5c6a7a', dir: 'ltr', align: 'right' });
      P.line(PAD + 18, 198, CW - 36, 1, '#e4e9f0');

      P.text('عرض سعر', PAPER_W / 2, 420, { size: 50, bold: true, color: deep, align: 'center' });
      P.text('QUOTATION', PAPER_W / 2, 452, { size: 13, color: '#5c6a7a', align: 'center', dir: 'ltr' });
      P.rect(PAPER_W / 2 - 42, 470, 84, 3, deep, 2);

      var y = 540;
      if (d && d.client) {
        P.text('مقدم إلى', PAPER_W / 2, y, { size: 12, color: '#8a97a6', align: 'center' });
        P.text(String(d.client), PAPER_W / 2, y + 40, { size: 22, bold: true, color: '#111a24', align: 'center' });
        y += 78;
      }
      if (d && d.project) P.text(String(d.project), PAPER_W / 2, y, { size: 15, color: '#5c6a7a', align: 'center' });

      var rows = [];
      if (d && String(d.quoteNo || '').trim()) rows.push({ label: 'رقم العرض', value: String(d.quoteNo).trim() });
      try { var t = totals(d); if (t && t.total) rows.push({ label: 'قيمة العرض', value: total(t.total) }); } catch (e) { /* */ }
      if (rows.length) {
        var boxY = PAPER_H - 300, boxH = 130;
        P.rect(PAD + 40, boxY, CW - 80, boxH, '#f4f7fb', 6);
        var colW = (CW - 80) / rows.length;
        rows.forEach(function (row, k) {
          var cx = PAPER_W - PAD - 40 - colW * k - colW / 2;
          P.text(row.label, cx, boxY + 42, { size: 11.5, color: '#8a97a6', align: 'center' });
          P.text(row.value, cx, boxY + 82, { size: 15, bold: true, color: deep, align: 'center' });
        });
      }
      P.done();
    }

    /* ---------- ٧) النسخة الإنجليزية الكاملة ---------- */
    /* نص البرنامج (وحدات، شروط افتراضية، أرقام) بيتحوّل للإنجليزي،
       ونص المكتب (اسم البند ووصفه واسم العميل) بيفضل زي ما كتبه. */
    var EN_UNITS = {
      'متر مربع': 'm²', 'متر طولي': 'm', 'متر مكعب': 'm³',
      'عدد': 'pcs', 'بند': 'item', 'طن': 'ton', 'كجم': 'kg', 'لتر': 'L'
    };
    function enUnit(u) {
      var k = String(u || '').trim();
      return EN_UNITS[k] || k;
    }
    function latinDigits(v) {
      var s = String(v == null ? '' : v);
      var map = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '٪': '%', '،': ',', '٫': '.' };
      return s.replace(/[٠-٩٪،٫]/g, function (ch) { return map[ch] || ch; });
    }
    var EN_PROGRAM_TEXT = {
      '٤٥ يوم من تاريخ التعاقد': '45 days from the contract date',
      '٣٠٪ مقدم عند التعاقد، ٤٠٪ قبل بدء التشطيبات، ٣٠٪ عند التسليم': '30% advance on signing, 40% before finishing works start, 30% on delivery',
      '١٥ يوم من تاريخ العرض': '15 days from the quotation date',
      'الأسعار سارية خلال مدة صلاحية العرض. أي زيادة في المساحات أو البنود تُحسب بسعر العرض. التنفيذ يبدأ بعد التعاقد وسداد المقدم.': 'Prices are valid for the quotation validity period. Any increase in areas or items is priced at the quoted rates. Work starts after signing and paying the advance.'
    };
    var AR_MONTHS = {
      'يناير': 'January', 'فبراير': 'February', 'مارس': 'March', 'أبريل': 'April', 'ابريل': 'April',
      'مايو': 'May', 'يونيو': 'June', 'يوليو': 'July', 'أغسطس': 'August', 'اغسطس': 'August',
      'سبتمبر': 'September', 'أكتوبر': 'October', 'اكتوبر': 'October', 'نوفمبر': 'November', 'ديسمبر': 'December'
    };
    function enArDate(v) {
      var t = latinDigits(v);
      Object.keys(AR_MONTHS).forEach(function (k) { t = t.split(k).join(AR_MONTHS[k]); });
      return t.replace(/\s+/g, ' ').trim();
    }
    /* الصلاحية بيبنيها البرنامج: «<نص افتراضي> — صالح حتى <تاريخ>» */
    function enValidity(v) {
      var s = String(v == null ? '' : v).trim();
      if (!s) return '';
      var parts = s.split('—');
      var left = parts[0].trim();
      var right = (parts[1] || '').trim();
      var leftEn = EN_PROGRAM_TEXT[left] || enNumPhrase(left) || enText(left);
      if (!right) return leftEn;
      var datePart = right.replace(/^صالح حتى\s*/, '').trim();
      return leftEn + ' — valid until ' + enArDate(datePart);
    }

    /* صيغ برمجية فيها أرقام: «45 يوم من تاريخ العرض» وأمثالها */
    function enNumPhrase(t) {
      var s = latinDigits(String(t == null ? '' : t)).replace(/\s+/g, ' ').trim();
      var m;
      if ((m = s.match(/^(\d+)\s*يوم\s*من تاريخ العرض$/))) return m[1] + ' days from the quotation date';
      if ((m = s.match(/^(\d+)\s*يوم\s*من تاريخ التعاقد$/))) return m[1] + ' days from the contract date';
      if ((m = s.match(/^(\d+)\s*يوم\s*من تاريخ الاستلام$/))) return m[1] + ' days from the receipt date';
      if ((m = s.match(/^(\d+)\s*يوم$/))) return m[1] + ' days';
      if ((m = s.match(/^(\d+)\s*أسبوع(?:ين)?$/))) return m[1] + ' weeks';
      if ((m = s.match(/^(\d+)\s*شهر(?:ين)?$/))) return m[1] + ' months';
      if ((m = s.match(/^(\d+)\s*سنة$/))) return m[1] + ' years';
      return '';
    }
    function enText(v) {
      var s = String(v == null ? '' : v).trim();
      if (!s) return '';
      var norm = s.replace(/\s+/g, ' ');
      if (EN_PROGRAM_TEXT[norm]) return EN_PROGRAM_TEXT[norm];
      var latin = latinDigits(norm);
      if (EN_PROGRAM_TEXT[latin]) return EN_PROGRAM_TEXT[latin];
      var numPhrase = enNumPhrase(latin);
      if (numPhrase) return numPhrase;
      return latin;
    }

    function enMoney(v) {
      var n = Number(v) || 0;
      try { return 'EGP ' + new Intl.NumberFormat('en-EG', { maximumFractionDigits: 0 }).format(n); }
      catch (e) { return 'EGP ' + String(Math.round(n)); }
    }
    function enDate(d) {
      try { return new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
      catch (e) { return ''; }
    }
    function enNum(v) {
      var n = Number(v) || 0;
      try { return new Intl.NumberFormat('en-EG', { maximumFractionDigits: 2 }).format(n); } catch (e) { return String(n); }
    }

    function drawEnglish(d, brandIn) {
      var deep = (brandIn && brandIn.color) || '#1f3a5f';
      var ink = '#111a24', mid = '#5c6a7a', faint = '#8a97a6', line = '#dde3ea';
      var office = String((d && d.office) || (brandIn && brandIn.name) || '').trim() || 'Finishing Works Office';
      var contact = [String((brandIn && brandIn.phone) || '').trim(), String((brandIn && brandIn.email) || '').trim()].filter(Boolean).join('   ·   ');
      var res = totals(d);
      var pages = [], canvas = null, ctx = null, y = 0, P = null;
      var dateStr = enDate();

      function newPage(withHeader) {
        canvas = document.createElement('canvas');
        canvas.width = PAPER_W * PAPER_S;
        canvas.height = PAPER_H * PAPER_S;
        ctx = canvas.getContext('2d', { alpha: false });
        ctx.scale(PAPER_S, PAPER_S);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, PAPER_W, PAPER_H);
        pages.push(canvas);
        P = painter(canvas);
        P.ctx.setTransform(PAPER_S, 0, 0, PAPER_S, 0, 0);
        P.ctx.fillStyle = '#ffffff';
        P.ctx.fillRect(0, 0, PAPER_W, PAPER_H);
        y = withHeader ? 132 : 96;
        if (withHeader) {
          P.text(office, PAD, 62, { size: 14, bold: true, color: deep, align: 'left', dir: 'ltr' });
          var meta = [];
          if (String((d && d.quoteNo) || '').trim()) meta.push('No. ' + String(d.quoteNo).trim());
          if (dateStr) meta.push(dateStr);
          if (meta.length) P.text(meta.join('   ·   '), PAPER_W - PAD, 62, { size: 11, color: mid, align: 'right', dir: 'ltr' });
          P.line(PAD, 76, CW, 1, line);
        }
        return P;
      }

      /* ----- الغلاف ----- */
      newPage(false);
      P.rect(0, 0, PAPER_W, 300, deep, 0);
      syncLogo();
      var textX = PAD;
      if (logoImg) {
        try {
          P.ctx.save();
          P.ctx.fillStyle = 'rgba(255,255,255,.96)';
          P.ctx.beginPath();
          if (P.ctx.roundRect) P.ctx.roundRect(PAD, 64, 84, 84, 16); else P.ctx.rect(PAD, 64, 84, 84);
          P.ctx.fill();
          P.ctx.drawImage(logoImg, PAD + 10, 74, 64, 64);
          P.ctx.restore();
          textX = PAD + 100;
        } catch (e) { /* */ }
      }
      P.text(office, textX, 96, { size: 28, bold: true, color: '#ffffff', align: 'left', dir: 'ltr' });
      if (contact) P.text(contact, textX, 126, { size: 12, color: 'rgba(255,255,255,.75)', align: 'left', dir: 'ltr' });

      P.text('QUOTATION', PAD, 400, { size: 46, bold: true, color: deep, align: 'left', dir: 'ltr' });
      P.rect(PAD, 420, 84, 3, deep, 2);

      var yy = 480;
      if (String((d && d.client) || '').trim()) {
        P.text('PREPARED FOR', PAD, yy, { size: 11, color: faint, align: 'left', dir: 'ltr' });
        yy += 30;
        P.text(String(d.client).trim(), PAD, yy, { size: 22, bold: true, color: ink, align: 'left', dir: 'ltr' });
        yy += 26;
      }
      if (String((d && d.project) || '').trim()) {
        P.text(String(d.project).trim(), PAD, yy, { size: 14, color: mid, align: 'left', dir: 'ltr' });
        yy += 24;
      }
      if (String((d && d.phone) || '').trim()) {
        P.text(String(d.phone).trim(), PAD, yy, { size: 13, color: mid, align: 'left', dir: 'ltr' });
      }

      var cards = [];
      if (String((d && d.quoteNo) || '').trim()) cards.push({ label: 'QUOTE NO.', value: String(d.quoteNo).trim() });
      if (dateStr) cards.push({ label: 'DATE', value: dateStr });
      var val = enValidity(d && d.validity);
      if (val) cards.push({ label: 'VALIDITY', value: val });
      cards.push({ label: 'TOTAL', value: enMoney(res.total) });
      var cardW = (CW - 12 * (cards.length - 1)) / cards.length, cardY = PAPER_H - 330;
      cards.forEach(function (c, i) {
        var x = PAD + i * (cardW + 12);
        P.rect(x, cardY, cardW, 92, '#f4f7fb', 8);
        P.text(c.label, x + 14, cardY + 30, { size: 10, color: faint, align: 'left', dir: 'ltr' });
        P.text(c.value, x + 14, cardY + 62, { size: 15, bold: true, color: deep, align: 'left', dir: 'ltr' });
      });
      P.text('This quotation is valid until the date stated above.', PAD, PAPER_H - 120, { size: 11, color: faint, align: 'left', dir: 'ltr' });

      /* ----- صفحة البنود ----- */
      newPage(true);
      var cols = [
        { key: 'no', x: PAD, w: 34, label: '#' },
        { key: 'desc', x: PAD + 34, w: 356, label: 'DESCRIPTION' },
        { key: 'qty', x: PAD + 390, w: 54, label: 'QTY' },
        { key: 'unit', x: PAD + 444, w: 82, label: 'UNIT' },
        { key: 'price', x: PAD + 526, w: 88, label: 'UNIT PRICE' },
        { key: 'total', x: PAD + 614, w: 68, label: 'TOTAL' }
      ];
      function headRow() {
        P.rect(PAD, y, CW, 34, '#eef2f7', 6);
        cols.forEach(function (c) {
          var align = (c.key === 'desc' || c.key === 'unit') ? 'left' : (c.key === 'no' ? 'left' : 'right');
          var tx = (c.key === 'no') ? c.x + 6 : (align === 'left' ? c.x + 4 : c.x + c.w - 4);
          P.text(c.label, tx, y + 22, { size: 10, bold: true, color: deep, align: align, dir: 'ltr' });
        });
        y += 42;
      }
      P.text('SCOPE OF WORKS', PAD, y, { size: 14, bold: true, color: deep, align: 'left', dir: 'ltr' });
      y += 22;
      headRow();

      res.lines.forEach(function (lineItem, idx) {
        var desc = String(lineItem.item.desc || 'Item');
        var words = desc.split(/\s+/), rowsTxt = [], cur = '';
        for (var i = 0; i < words.length; i++) {
          var test = cur ? cur + ' ' + words[i] : words[i];
          if (P.ctx.measureText(test).width > cols[1].w - 8 && cur) { rowsTxt.push(cur); cur = words[i]; }
          else cur = test;
        }
        if (cur) rowsTxt.push(cur);
        var rowH = Math.max(34, rowsTxt.length * 15 + 16);
        if (y + rowH > PAPER_H - 110) { newPage(true); headRow(); }
        if (idx % 2 === 1) P.rect(PAD, y - 4, CW, rowH, '#f8fafc', 0);
        P.text(String(idx + 1), cols[0].x + 6, y + 20, { size: 11, color: mid, align: 'left', dir: 'ltr' });
        rowsTxt.forEach(function (t, j) {
          P.text(t, cols[1].x + 4, y + 20 + j * 15, { size: 12, color: ink, align: 'left', dir: 'ltr' });
        });
        P.text(enNum(parseNum(lineItem.item.qty)), cols[2].x + cols[2].w - 4, y + 20, { size: 12, color: ink, align: 'right', dir: 'ltr' });
        P.text(enUnit(lineItem.item.unit), cols[3].x + 4, y + 20, { size: 11, color: mid, align: 'left', dir: 'ltr' });
        P.text(enMoney(parseNum(lineItem.item.price)), cols[4].x + cols[4].w - 4, y + 20, { size: 12, color: ink, align: 'right', dir: 'ltr' });
        P.text(enMoney(lineItem.total), cols[5].x + cols[5].w - 4, y + 20, { size: 12, bold: true, color: deep, align: 'right', dir: 'ltr' });
        y += rowH;
        P.line(PAD, y - 6, CW, 0.8, line);
      });

      /* ----- الإجماليات ----- */
      y += 18;
      if (y + 150 > PAPER_H - 110) { newPage(true); }
      var tx0 = PAPER_W - PAD - 260;
      function tRow(label, value, bold) {
        P.text(label, tx0, y, { size: bold ? 13 : 12, bold: !!bold, color: bold ? deep : mid, align: 'left', dir: 'ltr' });
        P.text(value, PAPER_W - PAD, y, { size: bold ? 15 : 12, bold: !!bold, color: bold ? deep : ink, align: 'right', dir: 'ltr' });
        y += bold ? 26 : 22;
      }
      tRow('Subtotal', enMoney(res.subtotal));
      if (res.discount) tRow('Discount', '- ' + enMoney(res.discount));
      P.line(tx0, y - 8, 260, 1, line);
      y += 6;
      tRow('TOTAL', enMoney(res.total), true);

      /* ----- الشروط ----- */
      y += 10;
      var terms = [
        ['Duration', enText(d && d.duration)],
        ['Payment terms', enText(d && d.payment)],
        ['Validity', enValidity(d && d.validity)],
        ['Terms & conditions', enText(d && d.terms)]
      ].filter(function (t) { return t[1]; });
      if (terms.length) {
        if (y + 40 + terms.length * 34 > PAPER_H - 110) newPage(true);
        P.text('TERMS', PAD, y, { size: 14, bold: true, color: deep, align: 'left', dir: 'ltr' });
        y += 26;
        terms.forEach(function (t) {
          P.text(t[0], PAD, y, { size: 11, color: faint, align: 'left', dir: 'ltr' });
          var lines = String(t[1]).split(/\s+/);
          var cur2 = '', out2 = [];
          for (var i = 0; i < lines.length; i++) {
            var test = cur2 ? cur2 + ' ' + lines[i] : lines[i];
            if (P.ctx.measureText(test).width > CW - 140 && cur2) { out2.push(cur2); cur2 = lines[i]; }
            else cur2 = test;
          }
          if (cur2) out2.push(cur2);
          out2.forEach(function (ln, k) { P.text(ln, PAD + 140, y + k * 15, { size: 12, color: ink, align: 'left', dir: 'ltr' }); });
          y += Math.max(24, out2.length * 15 + 12);
        });
      }

      /* ----- التوقيعات ----- */
      var signY = PAPER_H - 84 - 118 - 10;
      if (y > signY - 10) { newPage(true); signY = 220; }
      var boxW = (CW - 16) / 2, h = 118;
      P.stroke(PAD, signY, boxW, h, line, 1);
      P.text('FOR ' + office.toUpperCase(), PAD + 14, signY + 22, { size: 10, color: faint, align: 'left', dir: 'ltr' });
      var signer = String((brandIn && brandIn.signature) || '').trim();
      var title = String((brandIn && brandIn.title) || '').trim();
      if (signer) P.text(signer, PAD + 14, signY + 62, { size: 15, bold: true, color: deep, align: 'left', dir: 'ltr' });
      if (title) P.text(title, PAD + 14, signY + 84, { size: 11, color: mid, align: 'left', dir: 'ltr' });
      stampCircle(P, PAD + boxW - 52, signY + 68, office, deep);

      var cx2 = PAD + boxW + 16;
      P.stroke(cx2, signY, boxW, h, line, 1);
      P.text('CLIENT SIGNATURE', cx2 + 14, signY + 22, { size: 10, color: faint, align: 'left', dir: 'ltr' });
      P.text('Name: ______________________', cx2 + 14, signY + 62, { size: 12, color: ink, align: 'left', dir: 'ltr' });
      P.text('Date: ____ / ____ / __________', cx2 + 14, signY + 92, { size: 11, color: faint, align: 'left', dir: 'ltr' });

      /* ----- الترقيم ----- */
      var totalPages = pages.length;
      pages.forEach(function (pg, i) {
        var Pp = painter(pg);
        Pp.ctx.setTransform(PAPER_S, 0, 0, PAPER_S, 0, 0);
        Pp.text('Page ' + (i + 1) + ' of ' + totalPages, PAPER_W / 2, PAPER_H - 46, { size: 10, color: faint, align: 'center', dir: 'ltr' });
        Pp.text(office, PAD, PAPER_H - 46, { size: 10, color: faint, align: 'left', dir: 'ltr' });
        Pp.done();
      });

      return pages;
    }

    /* ---------- ٩) مستندات مالية: سند قبض / سند صرف / تقرير ربحية — بنفس هوية العروض ---------- */
    function finNewPage(brandIn) {
      var canvas = document.createElement('canvas');
      canvas.width = PAPER_W * PAPER_S;
      canvas.height = PAPER_H * PAPER_S;
      var ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      var P = painter(canvas);
      P.ctx.setTransform(PAPER_S, 0, 0, PAPER_S, 0, 0);
      return { canvas: canvas, P: P };
    }

    function finBrand(brandIn) {
      var b = brandIn || {};
      try { if (!b.name && typeof brand !== 'undefined') b = Object.assign({}, brand, { name: b.name || brand.name || (typeof model !== 'undefined' ? model.office : '') }); } catch (e) { }
      return b;
    }

    function finHeader(P, b, lang) {
      var deep = b.color || '#1f3a5f';
      var office = String(b.name || (typeof model !== 'undefined' && model.office) || (lang === 'en' ? 'Office' : 'المكتب')).trim();
      var contact = [b.phone, b.email, b.address].filter(Boolean).join('   ·   ');
      P.rect(0, 0, PAPER_W, 12, deep, 0);
      var hasLogo = !!b.logo;
      if (hasLogo) { try { if (typeof drawLogo === 'function') drawLogo(P.ctx, b.logo, PAD, 34, 64, 64); } catch (e) { } }
      var tx = hasLogo ? PAPER_W - PAD - 84 : PAPER_W - PAD;
      P.text(office, tx, 64, { size: 20, bold: true, color: deep, align: 'right' });
      if (contact) P.text(contact, tx, 90, { size: 10, color: '#5c6a7a', align: 'right' });
      P.line(PAD, 118, CW, 1, '#dde3ea');
      return { deep: deep, office: office, contact: contact };
    }

    function finFooter(P, b, lang, office) {
      var contact = [b.phone, b.email, b.address].filter(Boolean).join('   ·   ');
      P.line(PAD, PAPER_H - 92, CW, 1, '#dde3ea');
      P.text(lang === 'en' ? 'Issued by Bunyan' : 'صدر من برنامج بُنيان', PAPER_W / 2, PAPER_H - 66, { size: 10, color: '#8a97a6', align: 'center' });
      if (contact) P.text(contact, PAPER_W / 2, PAPER_H - 48, { size: 10, color: '#5c6a7a', align: 'center', dir: 'ltr' });
    }

    function finRow(P, lang, y, label, value, deep) {
      var right = lang === 'en' ? PAD : PAPER_W - PAD;
      var align = lang === 'en' ? 'left' : 'right';
      var dir = lang === 'en' ? 'ltr' : 'rtl';
      P.text(label, right, y, { size: 11, color: '#8a97a6', align: align, dir: dir });
      P.text(String(value == null || value === '' ? '—' : value), right, y + 26, { size: 14, bold: true, color: '#111a24', align: align, dir: dir });
      P.line(PAD, y + 38, CW, 0.8, '#e6ebf1');
      return y + 62;
    }

    function finVoucher(opts) {
      var lang = opts.lang === 'en' ? 'en' : 'ar';
      var b = finBrand(opts.brand);
      var page = finNewPage(b);
      var P = page.P;
      var h = finHeader(P, b, lang);
      var d = opts.data || {};
      var isReceipt = opts.kind === 'receipt';
      var title = lang === 'en' ? (isReceipt ? 'RECEIPT VOUCHER' : 'PAYMENT VOUCHER') : (isReceipt ? 'سند قبض' : 'سند صرف');
      var sub = lang === 'en' ? (isReceipt ? 'سند قبض' : 'سند صرف') : (isReceipt ? 'RECEIPT VOUCHER' : 'PAYMENT VOUCHER');
      var color = isReceipt ? '#1a7f4b' : '#b42318';

      P.text(title, PAPER_W / 2, 186, { size: 34, bold: true, color: h.deep, align: 'center', dir: lang === 'en' ? 'ltr' : 'rtl' });
      P.text(sub, PAPER_W / 2, 214, { size: 11, color: '#8a97a6', align: 'center', dir: lang === 'en' ? 'rtl' : 'ltr' });
      P.line(PAPER_W / 2 - 60, 230, 120, 2, color);

      /* رقم المستند والتاريخ */
      P.text((lang === 'en' ? 'No. ' : 'رقم السند: ') + String(d.no || '—'), lang === 'en' ? PAD : PAPER_W - PAD, 268, { size: 12, color: '#111a24', align: lang === 'en' ? 'left' : 'right' });
      P.text((lang === 'en' ? 'Date: ' : 'التاريخ: ') + '\u202A' + String(d.date || '—') + '\u202C', lang === 'en' ? PAPER_W - PAD : PAD, 268, { size: 12, color: '#111a24', align: lang === 'en' ? 'right' : 'left', dir: 'ltr' });

      var y = 322;
      y = finRow(P, lang, y, isReceipt ? (lang === 'en' ? 'Received from' : 'استلمنا من') : (lang === 'en' ? 'Paid to' : 'صرفنا إلى'), d.person, h.deep);
      y = finRow(P, lang, y, lang === 'en' ? 'Project' : 'المشروع', d.project, h.deep);
      if (d.ref) y = finRow(P, lang, y, isReceipt ? (lang === 'en' ? 'Against installment' : 'عن الدفعة') : (lang === 'en' ? 'Expense type' : 'نوع المصروف'), d.ref, h.deep);
      y = finRow(P, lang, y, lang === 'en' ? 'Payment method' : 'طريقة الدفع', d.method || (lang === 'en' ? 'Cash' : 'كاش'), h.deep);
      if (d.note) y = finRow(P, lang, y, lang === 'en' ? 'Notes' : 'ملاحظات', d.note, h.deep);

      /* المبلغ */
      var boxY = y + 16;
      P.rect(PAD, boxY, CW, 118, isReceipt ? '#eef7f1' : '#fdf1f0', 10);
      P.stroke(PAD, boxY, CW, 118, color, 1.2);
      P.text(lang === 'en' ? 'AMOUNT' : 'المبلغ', lang === 'en' ? PAD + 20 : PAPER_W - PAD - 20, boxY + 38, { size: 11, color: '#5c6a7a', align: lang === 'en' ? 'left' : 'right', dir: lang === 'en' ? 'ltr' : 'rtl' });
      P.text(String(d.amountText || ''), lang === 'en' ? PAD + 20 : PAPER_W - PAD - 20, boxY + 86, { size: 26, bold: true, color: color, align: lang === 'en' ? 'left' : 'right', dir: lang === 'en' ? 'ltr' : 'rtl' });

      /* الختم والتوقيع */
      var signY = PAPER_H - 250;
      P.stroke(PAD, signY, (CW - 16) / 2, 104, '#dde3ea', 1);
      P.stroke(PAD + (CW - 16) / 2 + 16, signY, (CW - 16) / 2, 104, '#dde3ea', 1);
      P.text(lang === 'en' ? 'OFFICE STAMP' : 'ختم المكتب', lang === 'en' ? PAD + 14 : PAD + (CW - 16) / 2 - 14, signY + 26, { size: 10, color: '#8a97a6', align: lang === 'en' ? 'left' : 'right', dir: lang === 'en' ? 'ltr' : 'rtl' });
      try { stampCircle(P, lang === 'en' ? PAD + (CW - 16) / 4 : PAD + (CW - 16) / 4, signY + 62, h.office, h.deep); } catch (e) { }
      var x2 = PAD + (CW - 16) / 2 + 16;
      P.text(lang === 'en' ? 'SIGNATURE' : 'التوقيع', lang === 'en' ? x2 + 14 : x2 + (CW - 16) / 2 - 14, signY + 26, { size: 10, color: '#8a97a6', align: lang === 'en' ? 'left' : 'right', dir: lang === 'en' ? 'ltr' : 'rtl' });
      var signer = String(b.signature || '').trim();
      if (signer) P.text(signer, lang === 'en' ? x2 + 14 : x2 + (CW - 16) / 2 - 14, signY + 66, { size: 13, bold: true, color: '#111a24', align: lang === 'en' ? 'left' : 'right', dir: lang === 'en' ? 'ltr' : 'rtl' });
      P.text(lang === 'en' ? 'Name: ____________' : 'الاسم: ____________', lang === 'en' ? x2 + 14 : x2 + (CW - 16) / 2 - 14, signY + 92, { size: 10, color: '#8a97a6', align: lang === 'en' ? 'left' : 'right', dir: lang === 'en' ? 'ltr' : 'rtl' });

      finFooter(P, b, lang, h.office);
      P.done();
      return page.canvas;
    }

    function finReport(opts) {
      var lang = opts.lang === 'en' ? 'en' : 'ar';
      var b = finBrand(opts.brand);
      var page = finNewPage(b);
      var P = page.P;
      var h = finHeader(P, b, lang);
      var f = opts.data || {};
      var p = f.project || {};
      var money2 = lang === 'en' ? enMoney : function (v) { return (typeof money === 'function' ? money(Number(v) || 0) : String(v)); };

      P.text(lang === 'en' ? 'PROJECT PROFIT REPORT' : 'تقرير ربحية مشروع', PAPER_W / 2, 186, { size: 28, bold: true, color: h.deep, align: 'center', dir: lang === 'en' ? 'ltr' : 'rtl' });
      P.text(String(p.name || ''), PAPER_W / 2, 214, { size: 13, color: '#5c6a7a', align: 'center', dir: lang === 'en' ? 'ltr' : 'rtl' });
      P.line(PAPER_W / 2 - 60, 230, 120, 2, h.deep);

      P.text((lang === 'en' ? 'No. ' : 'رقم المستند: ') + String(opts.no || '—'), lang === 'en' ? PAD : PAPER_W - PAD, 268, { size: 12, color: '#111a24', align: lang === 'en' ? 'left' : 'right' });
      P.text((lang === 'en' ? 'Date: ' : 'التاريخ: ') + '\u202A' + String(opts.date || '—') + '\u202C', lang === 'en' ? PAPER_W - PAD : PAD, 268, { size: 12, color: '#111a24', align: lang === 'en' ? 'right' : 'left', dir: 'ltr' });

      var rows = [
        [lang === 'en' ? 'Contract value' : 'قيمة التعاقد', money2(f.contracted)],
        [lang === 'en' ? 'Collected' : 'المحصّل', money2(f.collected)],
        [lang === 'en' ? 'Remaining on client' : 'الباقي على العميل', money2(f.remaining)],
        [lang === 'en' ? 'Actual cost' : 'التكلفة الفعلية', money2(f.actual_cost)],
        [lang === 'en' ? 'Estimated cost' : 'التكلفة التقديرية', (f.expected_cost === null || f.expected_cost === undefined) ? '—' : money2(f.expected_cost)],
        [lang === 'en' ? 'Net cash (collected − cost)' : 'صافي النقد (المحصّل − التكلفة)', money2(f.profit)],
        [lang === 'en' ? 'Expected profit (contract − estimate)' : 'الربح المتوقع (التعاقد − التقديرية)',
         (function () {
           if (f.expected_cost === null || f.expected_cost === undefined) return (lang === 'en' ? 'Not calculated' : 'غير محسوب');
           var ep = (Number(f.contracted) || 0) - (Number(f.expected_cost) || 0);
           if (ep < 0) return (lang === 'en' ? 'Expected loss ' : 'متوقع خسارة ') + money2(Math.abs(ep));
           return money2(ep);
         })()],
        [lang === 'en' ? 'Cash margin %' : 'هامش النقد %', f.margin_pct == null ? '—' : (String(f.margin_pct) + '%')],
        [lang === 'en' ? 'Overdue' : 'المتأخرات', money2(f.overdue_total)]
      ];
      var y = 312;
      rows.forEach(function (r) {
        var right = lang === 'en' ? PAD : PAPER_W - PAD;
        var align = lang === 'en' ? 'left' : 'right';
        P.text(r[0], right, y, { size: 12, color: '#5c6a7a', align: align, dir: lang === 'en' ? 'ltr' : 'rtl' });
        P.text(String(r[1]), lang === 'en' ? PAPER_W - PAD : PAD, y, { size: 14, bold: true, color: '#111a24', align: lang === 'en' ? 'right' : 'left' });
        P.line(PAD, y + 14, CW, 0.8, '#e6ebf1');
        y += 46;
      });

      y += 10;
      P.text(lang === 'en' ? 'Movement' : 'الحركة', PAPER_W - PAD, y, { size: 13, bold: true, color: h.deep, align: 'right' });
      y += 28;
      P.text((lang === 'en' ? 'Installments: ' : 'دفعات مستحقة: ') + (opts.pays || 0) +
             (lang === 'en' ? '  ·  Receipts: ' : '  ·  سندات قبض: ') + (opts.recs || 0) +
             (lang === 'en' ? '  ·  Expenses: ' : '  ·  مصروفات: ') + (opts.exps || 0),
             PAPER_W - PAD, y, { size: 12, color: '#5c6a7a', align: 'right' });

      var signY = PAPER_H - 250;
      P.stroke(PAD, signY, (CW - 16) / 2, 104, '#dde3ea', 1);
      P.stroke(PAD + (CW - 16) / 2 + 16, signY, (CW - 16) / 2, 104, '#dde3ea', 1);
      try { stampCircle(P, PAD + (CW - 16) / 4, signY + 60, h.office, h.deep); } catch (e) { }
      P.text(lang === 'en' ? 'OFFICE STAMP' : 'ختم المكتب', PAPER_W - PAD, signY + 26, { size: 10, color: '#8a97a6', align: 'right' });
      P.text(lang === 'en' ? 'SIGNATURE' : 'التوقيع', PAD + (CW - 16) / 2 - 14, signY + 26, { size: 10, color: '#8a97a6', align: 'right' });

      finFooter(P, b, lang, h.office);
      P.done();
      return page.canvas;
    }

    window.BUNYAN_PDF.finance = {
      voucher: function (opts) { try { return [finVoucher(opts || {})]; } catch (e) { return null; } },
      report: function (opts) { try { return [finReport(opts || {})]; } catch (e) { return null; } }
    };

    var _drawQuote = drawQuote;
    drawQuote = async function (d, photos, dateLabel, mode, brandIn) {
      if (String((d && d.lang) || '') === 'en') {
        try { return drawEnglish(d, brandIn); } catch (e) { /* لو فشل، نكمّل بالعربي */ }
      }
      var pages = await _drawQuote.apply(this, arguments);
      try {
        var tpl = String((d && d.template) || '').trim();
        if (tpl === 'classic' && pages && pages.length) repaintClassicCover(pages[0], d, brandIn);
        drawSignatures(pages, d, brandIn);
      } catch (e) { /* الرسم التكميلي ما يفشلش العرض نفسه */ }
      return pages;
    };

    /* ---------- ٨) مفتاح لغة العرض ---------- */
    function injectLang() {
      var pdfBtn = document.getElementById('pdf');
      if (!pdfBtn || document.getElementById('langSel')) return;
      var row = pdfBtn.parentNode;
      if (!row || !row.parentNode) return;
      var wrap = document.createElement('label');
      wrap.className = 'field';
      wrap.id = 'langWrap';
      wrap.style.maxWidth = '220px';
      wrap.innerHTML = 'لغة العرض<select id="langSel"><option value="ar">عربي</option><option value="en">English</option></select>';
      row.parentNode.insertBefore(wrap, row);
      var sel = document.getElementById('langSel');
      sel.value = String((typeof model !== 'undefined' && model.lang) || 'ar') === 'en' ? 'en' : 'ar';
      sel.addEventListener('change', function () {
        try {
          model.lang = sel.value;
          if (typeof draftEdited === 'function') draftEdited();
          var st = document.getElementById('status');
          if (st) { st.className = 'status'; st.textContent = sel.value === 'en' ? 'العرض هيتصدّر بالإنجليزي (المعاينة والـPDF).' : 'العرض هيتصدّر بالعربي.'; }
        } catch (e) { /* */ }
      });
    }
    /* اسم الملف في النسخة الإنجليزية */
    var _anchorClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      try {
        var nm = String(this.download || '');
        if (nm.indexOf('عرض-سعر') === 0 && typeof model !== 'undefined' && String(model.lang || '') === 'en') {
          var bits = nm.split('.');
          var ext = bits.length > 1 ? bits.pop() : 'pdf';
          var who = bits.join('.').replace('عرض-سعر', '').replace(/^-/, '');
          this.download = 'Quotation' + (who ? '-' + who : '') + '.' + ext;
        }
      } catch (e) { /* */ }
      return _anchorClick.apply(this, arguments);
    };

    setTimeout(injectLang, 1600);
    if (app) new MutationObserver(function () { if (!app.hidden) setTimeout(injectLang, 900); }).observe(app, { attributes: true, attributeFilter: ['hidden'] });

    setTimeout(injectStampPicker, 1500);
    var app = document.getElementById('app');
    if (app) new MutationObserver(function () { if (!app.hidden) setTimeout(injectStampPicker, 800); }).observe(app, { attributes: true, attributeFilter: ['hidden'] });
  }
})();
