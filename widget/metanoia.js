// Metanoia · widgets pour l'appli Scriptable. Ce fichier est chargé par le petit script collé dans Scriptable et se met à jour tout seul.
(async LIEN => {
  const fm = FileManager.local(), dir = fm.joinPath(fm.libraryDirectory(), 'metanoia');
  if (!fm.fileExists(dir)) fm.createDirectory(dir, true);
  const C = { bg:new Color('#17181d'), bg2:new Color('#24262e'), fg:new Color('#f4f4f6'), soft:new Color('#c3c5cd'), muted:new Color('#8d909b'), coral:new Color('#ff7566'), line:new Color('#3a3c46') };
  const KIND = { cours:'#5b9bff', td:'#5b9bff', examen:'#ff7566', expose:'#ffb35c', revision:'#b18cff', activite:'#8a929c', muscu:'#ff7566', autre:'#8a929c' };
  const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const pad = n => String(n).padStart(2, '0'), key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), now = new Date(), today = key(now);
  const at = (k, t) => { const [y, m, d] = k.split('-').map(Number), [h, n] = (t || '0:0').split(':').map(Number); return new Date(y, m - 1, d, h, n); };
  const inDays = k => Math.round((at(k) - at(today)) / 864e5), hour = t => t.replace(/^0/, '').replace(':00', '\u00a0h').replace(':', '\u00a0h\u00a0');
  const dayName = k => { const n = inDays(k), d = at(k); return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()]; };

  // Données : en ligne si possible, sinon la dernière copie gardée sur le téléphone.
  const cache = fm.joinPath(dir, 'data.json'); let data = null, stale = false, gone = false;
  try { const r = new Request(LIEN + '/data?d=' + today); r.timeoutInterval = 10; const t = await r.loadString(); gone = !!r.response && r.response.statusCode === 404; const x = JSON.parse(t); if (!x || x.v !== 1) throw new Error('réponse'); data = x; fm.writeString(cache, JSON.stringify(x)); }
  catch (e) { stale = true; if (gone) { if (fm.fileExists(cache)) fm.remove(cache); } else try { data = JSON.parse(fm.readString(cache)); } catch (e2) {} }
  async function picture(file) {
    const p = fm.joinPath(dir, file.replace(/\//g, '_'));
    if (fm.fileExists(p)) { const im = Image.fromData(fm.read(p)); if (im) return im; }
    const r = new Request(LIEN + '/f/' + file); r.timeoutInterval = 10; const raw = await r.load(), im = Image.fromData(raw);
    if (!im || (r.response && r.response.statusCode !== 200)) throw new Error('image');
    fm.write(p, raw); return im;
  }

  const say = (box, text, size, color, bold) => { const t = box.addText(String(text)); t.font = bold ? (bold === 2 ? Font.boldSystemFont(size) : Font.semiboldSystemFont(size)) : Font.systemFont(size); t.textColor = color || C.fg; return t; };
  const row = (box, gap) => { const s = box.addStack(); s.layoutHorizontally(); s.centerAlignContent(); s.spacing = gap || 0; return s; };
  const col = (box, gap) => { const s = box.addStack(); s.layoutVertically(); s.spacing = gap || 0; return s; };
  function frame() {
    const w = new ListWidget(), g = new LinearGradient(); g.colors = [C.bg2, C.bg]; g.locations = [0, 1]; w.backgroundGradient = g; w.backgroundColor = C.bg;
    w.setPadding(15, 16, 14, 16); w.url = LIEN.split('/api/')[0]; return w;
  }
  function head(w, name, right) { const h = row(w); say(h, name, 12, C.coral, 1); h.addSpacer(); if (right) say(h, right, 12, C.muted); }
  function empty(text) { const w = frame(); head(w, 'Metanoia'); w.addSpacer(); const t = say(w, text, 14, C.soft); t.minimumScaleFactor = 0.7; w.addSpacer(); return w; }

  // Ce qui reste à faire, à partir de maintenant, puis les jours suivants.
  function ahead() { const out = []; data.days.forEach(d => { if (d.date < today) return; d.items.forEach(i => { if (i.done || (i.start && at(d.date, i.end) <= now)) return; out.push({ ...i, date:d.date }); }); }); return out; }
  function line(box, e, wide) {
    const r = row(box, 8), bar = r.addStack(); bar.size = new Size(3, 26); bar.cornerRadius = 2; bar.backgroundColor = new Color(KIND[e.kind] || KIND.autre);
    const c = col(r, 1), t = say(c, e.title, 13, C.fg, 1); t.lineLimit = 1; const s = say(c, [e.start ? hour(e.start) + ' – ' + hour(e.end) : 'Journée', wide && e.room].filter(Boolean).join(' · '), 11, C.muted); s.lineLimit = 1; r.addSpacer();
  }

  function aujourdhui(size) {
    const list = ahead(), w = frame(); if (!list.length) { head(w, 'Metanoia', dayName(today)); w.addSpacer(); say(w, 'Rien de prévu.', 16, C.fg, 1); say(w, 'Profites-en.', 13, C.muted); w.addSpacer(); return w; }
    const e = list[0], on = e.start && at(e.date, e.start) <= now;
    const lead = box => {
      say(box, on ? 'En cours' : dayName(e.date), 12, C.coral, 1); box.addSpacer(6);
      say(box, e.start ? hour(e.start) : 'Journée', 27, C.fg, 2); const t = say(box, e.title, 14, C.fg, 1); t.lineLimit = 2; t.minimumScaleFactor = 0.85;
      if (e.room) { const r = say(box, e.room, 12, C.soft); r.lineLimit = 1; } box.addSpacer();
      // Compte à rebours tenu à jour par l'iPhone lui-même.
      if (e.start && inDays(e.date) === 0) { const r = row(box, 4); say(r, on ? 'Fin dans' : 'Dans', 11, C.muted); const d = r.addDate(on ? at(e.date, e.end) : at(e.date, e.start)); d.applyRelativeStyle(); d.font = Font.systemFont(11); d.textColor = C.muted; d.lineLimit = 1; } else say(box, 'Fin à ' + hour(e.end || '0:00'), 11, C.muted);
    };
    if (size === 'small') { lead(w); return w; }
    if (size === 'medium') { const r = w.addStack(); r.layoutHorizontally(); const a = col(r); a.size = new Size(128, 0); lead(a); r.addSpacer(14); const b = col(r, 7); const rest = list.slice(1, 5); let last = e.date, room = 122; if (!rest.length) say(b, 'Rien après.', 13, C.muted);
      // On s'arrête avant de dépasser la hauteur du widget, même sur un petit iPhone.
      for (const x of rest) { const label = x.date !== last, need = 37 + (label ? 21 : 0); if (room < need - 7) break; room -= need; if (label) { say(b, dayName(x.date), 11, C.coral, 1); last = x.date; } line(b, x); } b.addSpacer(); return w; }
    head(w, 'Metanoia', stale ? 'hors ligne' : ''); w.addSpacer(10); let last = '', left = Device.screenSize().height < 845 ? 266 : 303;
    for (const x of list) { const need = 36 + (x.date === last ? 0 : last ? 28 : 22); if (left < need) break; left -= need; if (x.date !== last) { if (last) w.addSpacer(6); say(w, dayName(x.date), 13, C.soft, 1); w.addSpacer(6); last = x.date; } line(w, x, true); w.addSpacer(6); } w.addSpacer(); return w;
  }
  const countdown = k => { const n = inDays(k); return n <= 0 ? 'Jour J' : 'J-' + n; };
  function examens(size) {
    const list = data.exams.filter(e => e.date >= today); if (!list.length) return empty('Aucun examen à venir.');
    const w = frame(), e = list[0];
    if (size === 'small') { say(w, 'Prochain examen', 12, C.coral, 1); w.addSpacer(); say(w, countdown(e.date), 38, C.fg, 2); const t = say(w, e.title, 14, C.fg, 1); t.lineLimit = 2; t.minimumScaleFactor = 0.85; w.addSpacer(); say(w, e.score == null ? dayName(e.date) + (e.start ? ', ' + hour(e.start) : '') : 'Préparation ' + e.score + '\u00a0%', 11, C.muted); return w; }
    head(w, 'Examens'); w.addSpacer(9);
    list.slice(0, size === 'medium' ? 3 : 6).forEach(x => { const r = row(w, 10), a = r.addStack(); a.size = new Size(58, 0); say(a, countdown(x.date), 18, inDays(x.date) <= 7 ? C.coral : C.fg, 2); a.addSpacer(); const c = col(r, 1), t = say(c, x.title, 14, C.fg, 1); t.lineLimit = 1; const s = say(c, [dayName(x.date) + (x.start ? ' à ' + hour(x.start) : ''), size !== 'medium' && x.room].filter(Boolean).join(' · '), 11, C.muted); s.lineLimit = 1; r.addSpacer(); if (x.score != null) { const p = r.addStack(); p.size = new Size(46, 0); p.addSpacer(); say(p, x.score + '\u00a0%', 14, C.soft, 1).lineLimit = 1; } w.addSpacer(size === 'medium' ? 6 : 11); });
    w.addSpacer(); return w;
  }
  // Le corps est assemblé sur le téléphone : une image de base, plus un calque par muscle travaillé.
  async function body() {
    const base = await picture('corps/base.png'), d = new DrawContext(), box = new Rect(0, 0, base.size.width, base.size.height); d.size = base.size; d.opaque = false; d.respectScreenScale = false; d.drawImageInRect(base, box);
    for (const [z, n] of Object.entries(data.muscu.zones)) try { d.drawImageInRect(await picture('corps/' + z + '-' + n + '.png'), box); } catch (e) {}
    return d.getImage();
  }
  async function muscu(size) {
    const m = data.muscu, w = frame(), im = await body(), next = m.next && m.next.date >= today ? m.next : null, seances = m.sessions + (m.sessions > 1 ? ' séances' : ' séance');
    if (size === 'small') { w.setPadding(9, 6, 9, 6); const r = row(w); r.addSpacer(); const i = r.addImage(im); i.applyFittingContentMode(); r.addSpacer(); w.addSpacer(3); const t = row(w); t.addSpacer(); say(t, seances, 11, m.sessions ? C.coral : C.muted, 1); t.addSpacer(); return w; }
    const info = box => {
      say(box, 'Cette semaine', 12, C.coral, 1); say(box, seances, 22, C.fg, 2); box.addSpacer(7);
      m.top.slice(0, 3).forEach(x => { const t = say(box, x.name + ' · ' + x.times + ' fois', 12, C.soft); t.lineLimit = 1; }); if (!m.top.length) say(box, 'Aucun muscle travaillé pour le moment.', 12, C.muted);
      box.addSpacer(); if (next) { const t = say(box, next.name, 13, C.fg, 1); t.lineLimit = 1; const s = say(box, dayName(next.date) + ' à ' + hour(next.start), 11, C.muted); s.lineLimit = 1; }
    };
    if (size === 'medium') { const r = w.addStack(); r.layoutHorizontally(); const i = r.addImage(im); i.imageSize = new Size(108, 130); i.applyFittingContentMode(); r.addSpacer(16); info(col(r)); r.addSpacer(); return w; }
    const r = row(w); r.addSpacer(); const i = r.addImage(im); i.imageSize = new Size(152, 184); i.applyFittingContentMode(); r.addSpacer(); w.addSpacer(); const d = w.addStack(); d.layoutHorizontally(); const a = col(d, 1), b = col(d, 3);
    say(a, 'Cette semaine', 12, C.coral, 1); say(a, seances, 22, C.fg, 2); if (next) { const t = say(a, next.name + ', ' + dayName(next.date).toLowerCase() + ' à ' + hour(next.start), 11, C.muted); t.lineLimit = 2; } a.size = new Size(142, 0);
    m.top.slice(0, 4).forEach(x => { const t = say(b, x.name + ' · ' + x.times + ' fois', 12, C.soft); t.lineLimit = 1; }); if (!m.top.length) say(b, 'Aucun muscle travaillé pour le moment.', 12, C.muted); d.addSpacer(); return w;
  }
  async function image(size) {
    const w = frame(); w.setPadding(16, 16, 15, 16); w.backgroundImage = await picture(data.image.file); w.addSpacer();
    const t = say(w, data.image.text, size === 'small' ? 14 : size === 'medium' ? 18 : 24, Color.white(), 2); t.shadowColor = new Color('#000000', 0.75); t.shadowRadius = 5; t.shadowOffset = new Point(0, 1); t.minimumScaleFactor = 0.7; return w;
  }
  // Écran verrouillé : une seule information, en texte.
  function lock(kind, family) {
    const w = new ListWidget(); w.url = LIEN.split('/api/')[0]; let big = '', small = '', extra = '';
    if (kind === 'image' && family === 'accessoryCircular') kind = 'aujourdhui';
    if (kind === 'examens') { const e = data.exams.filter(x => x.date >= today)[0]; big = e ? countdown(e.date) : 'Aucun examen'; small = e ? e.title : ''; extra = e && e.score != null ? 'Préparation ' + e.score + ' %' : ''; }
    else if (kind === 'muscu') { big = data.muscu.sessions + (data.muscu.sessions > 1 ? ' séances' : ' séance'); const n = data.muscu.next; small = n ? n.name + ', ' + dayName(n.date).toLowerCase() : 'cette semaine'; }
    else if (kind === 'image') { big = data.image.text; }
    else { const e = ahead()[0]; big = e ? (e.start ? hour(e.start) : 'Journée') : 'Rien de prévu'; small = e ? e.title : ''; extra = e ? [e.date !== today && dayName(e.date), e.room].filter(Boolean).join(' · ') : ''; }
    if (family === 'accessoryInline') { w.addText([big, small].filter(Boolean).join(' · ')); return w; }
    if (family === 'accessoryCircular') { w.addAccessoryWidgetBackground = true; const a = w.addText(kind === 'muscu' ? String(data.muscu.sessions) : big); a.font = Font.boldSystemFont(15); a.centerAlignText(); a.minimumScaleFactor = 0.5; a.lineLimit = 1; if (kind === 'muscu') { const b = w.addText('séances'); b.font = Font.systemFont(9); b.centerAlignText(); } return w; }
    const a = w.addText(big); a.font = Font.boldSystemFont(kind === 'image' ? 13 : 16); a.lineLimit = kind === 'image' ? 3 : 1; a.minimumScaleFactor = 0.8; if (small) { const b = w.addText(small); b.font = Font.systemFont(13); b.lineLimit = 1; } if (extra) { const c = w.addText(extra); c.font = Font.systemFont(12); c.lineLimit = 1; } return w;
  }

  const NAMES = { aujourdhui:'Aujourd’hui', examens:'Examens', muscu:'Muscu', image:'Image du jour' };
  const kindOf = p => { const t = String(p || '').toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''); return /^exam/.test(t) ? 'examens' : /^(musc|sport|corps)/.test(t) ? 'muscu' : /^(imag|phras|motiv|photo)/.test(t) ? 'image' : 'aujourdhui'; };
  async function make(kind, family) {
    if (!data) return empty(gone ? 'Ce lien a été désactivé. Crée-en un nouveau dans Metanoia, Réglages.' : 'Connexion impossible. Le widget réessaiera tout seul.');
    try { return /^accessory/.test(family) ? lock(kind, family) : await ({ aujourdhui, examens, muscu, image })[kind](family === 'extraLarge' ? 'large' : family); }
    catch (e) { return empty('Ce widget n’a pas pu s’afficher. Il réessaiera tout seul.'); }
  }
  let widget;
  if (config.runsInWidget || config.runsInAccessoryWidget) widget = await make(kindOf(args.widgetParameter), config.widgetFamily || 'small');
  else {
    // Ouvert dans Scriptable : un aperçu de chaque widget.
    const a = new Alert(); a.title = 'Widgets Metanoia'; a.message = data ? 'Choisis un aperçu. Pour l’installer, ajoute un widget Scriptable à l’écran d’accueil et écris ce mot dans « Parameter ».' : 'Connexion impossible.'; const keys = Object.keys(NAMES);
    keys.forEach(k => a.addAction(NAMES[k] + ' (' + k + ')')); a.addCancelAction('Fermer'); const i = await a.presentSheet();
    if (i >= 0) { widget = await make(keys[i], 'medium'); await widget.presentMedium(); }
  }
  if (widget) {
    // Prochain rafraîchissement : vingt minutes, ou dès que l'événement en cours change.
    let when = new Date(now.getTime() + 20 * 6e4); if (data) { const e = ahead()[0]; if (e && e.start) [at(e.date, e.start), at(e.date, e.end)].forEach(t => { if (t > now && t < when) when = new Date(t.getTime() + 3e4); }); }
    widget.refreshAfterDate = when; Script.setWidget(widget);
  }
  Script.complete();
})
