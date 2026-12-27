// Metanoia · widgets pour l'appli Scriptable. Ce fichier est chargé par le petit script collé dans Scriptable et se met à jour tout seul.
(async LIEN => {
  const fm = FileManager.local(), dir = fm.joinPath(fm.libraryDirectory(), 'metanoia');
  if (!fm.fileExists(dir)) fm.createDirectory(dir, true);
  // Clair ou sombre : l'iPhone choisit, comme pour ses propres widgets.
  const duo = (clair, sombre) => Color.dynamic(new Color(clair), new Color(sombre));
  const C = { bg:duo('#ffffff', '#1c1c1e'), fg:duo('#1d1d1f', '#f5f5f7'), soft:duo('#3c3c40', '#d5d5da'), muted:duo('#6a6a70', '#a1a1a8'), red:duo('#c93224', '#ff7a6c') };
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
    // Numéro à augmenter quand le corps change : les anciennes images gardées sur le téléphone sont alors ignorées.
    const v = file.startsWith('corps/') ? '3' : '1', p = fm.joinPath(dir, (v === '1' ? '' : 'v' + v + '_') + file.replace(/\//g, '_'));
    if (fm.fileExists(p)) { const im = Image.fromData(fm.read(p)); if (im) return im; }
    const r = new Request(LIEN + '/f/' + file + (v === '1' ? '' : '?v=' + v)); r.timeoutInterval = 10; const raw = await r.load(), im = Image.fromData(raw);
    if (!im || (r.response && r.response.statusCode !== 200)) throw new Error('image');
    fm.write(p, raw); return im;
  }

  const say = (box, text, size, color, bold) => { const t = box.addText(String(text)); t.font = bold ? (bold === 2 ? Font.boldSystemFont(size) : Font.semiboldSystemFont(size)) : Font.systemFont(size); t.textColor = color || C.fg; return t; };
  const row = (box, gap) => { const s = box.addStack(); s.layoutHorizontally(); s.centerAlignContent(); s.spacing = gap || 0; return s; };
  const col = (box, gap) => { const s = box.addStack(); s.layoutVertically(); s.spacing = gap || 0; return s; };
  function frame() {
    const w = new ListWidget(); w.backgroundColor = C.bg;
    w.setPadding(16, 16, 15, 16); w.url = LIEN.split('/api/')[0]; return w;
  }
  function head(w, name, right) { const h = row(w); say(h, name, 13, C.red, 1); h.addSpacer(); if (right) say(h, right, 13, C.muted); }
  function empty(text) { const w = frame(); head(w, 'Metanoia'); w.addSpacer(); const t = say(w, text, 14, C.soft); t.minimumScaleFactor = 0.7; w.addSpacer(); return w; }

  // Ce qui reste à faire, à partir de maintenant, puis les jours suivants.
  function ahead() { const out = []; data.days.forEach(d => { if (d.date < today) return; d.items.forEach(i => { if (i.done || (i.start && at(d.date, i.end) <= now)) return; out.push({ ...i, date:d.date }); }); }); return out; }
  const span = e => e.start ? hour(e.start) + ' à ' + hour(e.end) : 'Journée';
  function line(box, e, wide) {
    const r = row(box, 10), h = r.addStack(); h.size = new Size(wide ? 56 : 50, 0); say(h, e.start ? hour(e.start) : 'Journée', e.start ? 15 : 12, C.muted).lineLimit = 1; h.addSpacer();
    const t = say(r, e.title, 15, C.fg, 1); t.lineLimit = 1; r.addSpacer(); if (e.room) { const s = say(r, e.room, 14, C.muted); s.lineLimit = 1; }
  }

  function aujourdhui(size) {
    const list = ahead(), w = frame(); if (!list.length) { head(w, dayName(today)); w.addSpacer(); say(w, 'Rien de prévu.', 20, C.fg, 2); say(w, 'Profites-en.', 13, C.muted); w.addSpacer(); return w; }
    const e = list[0], on = e.start && at(e.date, e.start) <= now;
    if (size === 'small') {
      // Compte à rebours tenu à jour par l'iPhone lui-même.
      const r = row(w, 3); if (e.start && inDays(e.date) === 0) { say(r, on ? 'Fin dans' : 'Dans', 13, C.red, 1); const d = r.addDate(on ? at(e.date, e.end) : at(e.date, e.start)); d.applyRelativeStyle(); d.font = Font.semiboldSystemFont(13); d.textColor = C.red; d.lineLimit = 1; } else say(r, dayName(e.date), 13, C.red, 1);
      w.addSpacer(6); const t = say(w, e.title, 20, C.fg, 2); t.lineLimit = 3; t.minimumScaleFactor = 0.75; w.addSpacer();
      say(w, span(e), 13, C.muted).lineLimit = 1; if (e.room) say(w, e.room, 13, C.muted).lineLimit = 1; return w;
    }
    // Autant de lignes que l'écran peut en montrer, jamais coupées.
    const short = Device.screenSize().height < 845; let left = size === 'medium' ? (short ? 112 : 124) : (short ? 288 : 320), last = '';
    for (const x of list) {
      const label = x.date !== last, need = 27 + (label ? (last ? 34 : 22) : 0); if (left < need) break; left -= need;
      if (label) { if (last) w.addSpacer(10); head(w, dayName(x.date), !last && stale && size !== 'medium' ? 'hors ligne' : ''); w.addSpacer(7); last = x.date; }
      line(w, x, size !== 'medium'); w.addSpacer(8);
    }
    w.addSpacer(); return w;
  }
  const countdown = k => { const n = inDays(k); return n <= 0 ? 'Jour J' : n + (n > 1 ? '\u00a0jours' : '\u00a0jour'); };
  function examens(size) {
    const list = data.exams.filter(e => e.date >= today); if (!list.length) return empty('Aucun examen à venir.');
    const w = frame(), e = list[0], n = inDays(e.date);
    if (size === 'small') { const t = say(w, e.title, 13, C.muted); t.lineLimit = 2; w.addSpacer(); say(w, n <= 0 ? 'Jour J' : String(n), n <= 0 ? 36 : 56, C.fg, 2); say(w, n <= 0 ? (e.start ? 'à ' + hour(e.start) : 'Confiance.') : (n > 1 ? 'jours' : 'jour') + ' avant l’examen', 13, C.muted).lineLimit = 1; return w; }
    head(w, 'Examens'); w.addSpacer(9);
    list.slice(0, size === 'medium' ? 3 : 6).forEach(x => { const r = row(w, 10), a = r.addStack(); a.size = new Size(74, 0); say(a, countdown(x.date), 17, C.fg, 2).lineLimit = 1; a.addSpacer(); const c = col(r, 1), t = say(c, x.title, 15, C.fg, 1); t.lineLimit = 1; const s = say(c, [dayName(x.date) + (x.start ? ' à ' + hour(x.start) : ''), size !== 'medium' && x.room].filter(Boolean).join(', '), 12, C.muted); s.lineLimit = 1; r.addSpacer(); if (x.score != null) { const p = r.addStack(); p.size = new Size(46, 0); p.addSpacer(); say(p, x.score + '\u00a0%', 14, C.muted).lineLimit = 1; } w.addSpacer(size === 'medium' ? 5 : 12); });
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
    if (size === 'small') { w.setPadding(9, 6, 9, 6); const r = row(w); r.addSpacer(); const i = r.addImage(im); i.applyFittingContentMode(); r.addSpacer(); w.addSpacer(3); const t = row(w); t.addSpacer(); say(t, seances, 11, m.sessions ? C.fg : C.muted, 1); t.addSpacer(); return w; }
    if (size === 'medium') {
      const r = w.addStack(); r.layoutHorizontally(); const i = r.addImage(im); i.imageSize = new Size(106, 128); i.applyFittingContentMode(); r.addSpacer(18); const b = col(r);
      say(b, seances, 24, C.fg, 2); say(b, 'cette semaine', 13, C.muted); b.addSpacer(6); m.top.slice(0, next ? 1 : 3).forEach(x => { const t = say(b, x.name + ', ' + x.times + ' fois', 13, C.soft); t.lineLimit = 1; }); b.addSpacer();
      if (next) { say(b, next.name, 15, C.fg, 1).lineLimit = 1; say(b, dayName(next.date) + ' à ' + hour(next.start), 13, C.muted).lineLimit = 1; } r.addSpacer(); return w;
    }
    const r = row(w); r.addSpacer(); const i = r.addImage(im); i.imageSize = new Size(152, 184); i.applyFittingContentMode(); r.addSpacer(); w.addSpacer(16); const d = w.addStack(); d.layoutHorizontally(); const a = col(d, 1), b = col(d, 3);
    say(a, seances, 24, C.fg, 2); say(a, 'cette semaine', 13, C.muted); if (next) { a.addSpacer(6); say(a, next.name, 15, C.fg, 1).lineLimit = 1; say(a, dayName(next.date) + ' à ' + hour(next.start), 13, C.muted).lineLimit = 1; } a.size = new Size(142, 0);
    m.top.slice(0, 4).forEach(x => { const t = say(b, x.name + ', ' + x.times + ' fois', 14, C.soft); t.lineLimit = 1; }); if (!m.top.length) say(b, 'Aucun muscle travaillé pour le moment.', 13, C.muted); d.addSpacer(); w.addSpacer(); return w;
  }
  async function image(size) {
    const w = frame(); w.setPadding(16, 16, 15, 16); w.backgroundImage = await picture(data.image.file); w.addSpacer();
    const t = say(w, data.image.text, size === 'small' ? 15 : size === 'medium' ? 18 : 24, Color.white(), 2); t.shadowColor = new Color('#000000', 0.75); t.shadowRadius = 5; t.shadowOffset = new Point(0, 1); t.minimumScaleFactor = 0.7; return w;
  }
  // Écran verrouillé : une seule information, en texte.
  function lock(kind, family) {
    const w = new ListWidget(); w.url = LIEN.split('/api/')[0]; let big = '', small = '', extra = '';
    if (kind === 'image' && family === 'accessoryCircular') kind = 'aujourdhui';
    if (kind === 'examens') { const e = data.exams.filter(x => x.date >= today)[0]; big = e ? countdown(e.date) : 'Aucun examen'; small = e ? e.title : ''; extra = e && e.score != null ? 'Prêt à ' + e.score + '\u00a0%' : ''; }
    else if (kind === 'muscu') { big = data.muscu.sessions + (data.muscu.sessions > 1 ? ' séances' : ' séance'); const n = data.muscu.next; small = n ? n.name + ', ' + dayName(n.date).toLowerCase() : 'cette semaine'; }
    else if (kind === 'image') { big = data.image.text; }
    else { const e = ahead()[0]; big = e ? (e.start ? hour(e.start) : 'Journée') : 'Rien de prévu'; small = e ? e.title : ''; extra = e ? [e.date !== today && dayName(e.date), e.room].filter(Boolean).join(', ') : ''; }
    if (family === 'accessoryInline') { w.addText([big, small].filter(Boolean).join(', ')); return w; }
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
