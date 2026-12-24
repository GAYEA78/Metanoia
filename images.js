// Collection de Metanoia : 150 images dessinées par le code (rien à télécharger), chacune avec sa phrase.
// Phrases écrites pour l'appli. Ajouter une phrase à la fin d'un thème change les images suivantes : préférer remplacer.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MetaImages = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var W = 900, H = 1200;
  var THEMES = [
    { key: 'commencer', name: 'Commencer', scenes: ['aube', 'route', 'porte', 'pousse', 'fenetre'], pals: [0, 1, 7, 5, 10], text: [
      'Commence petit, mais commence aujourd’hui.', 'Dix minutes suffisent pour démarrer.', 'La première page est la plus lourde. Tourne-la.', 'Ouvre le cours. Le reste suivra.', 'Le bon moment, c’est le prochain quart d’heure.',
      'Un pas maintenant vaut mieux que cent demain.', 'Pas besoin d’envie pour commencer. Elle arrive en route.', 'Chaque matin remet le compteur à zéro.', 'Pose ton téléphone. Prends ton stylo.', 'Ce que tu commences ce matin t’allège ce soir.',
      'Une ligne écrite bat une page rêvée.', 'Le plus dur, c’est de s’asseoir. C’est fait ?', 'Aujourd’hui compte autant que le jour de l’examen.', 'Commence avec ce que tu sais déjà.', 'Ton année change dès cette séance.'] },
    { key: 'discipline', name: 'Discipline', scenes: ['sommet', 'escalier', 'cadran', 'route', 'vagues'], pals: [2, 8, 3, 9, 4], text: [
      'La discipline prend le relais quand l’envie s’en va.', 'Fais-le même sans en avoir envie. Surtout sans.', 'À fond ou à moitié ? Choisis à fond.', 'Fini les choses à moitié.', 'Tiens parole envers toi.',
      'Une heure honnête vaut trois heures distraites.', 'La régularité gagne contre le talent pressé.', 'Le planning décide. Toi, tu avances.', 'Un petit effort, chaque jour, sans négocier.', 'Les grandes années sont faites de mardis ordinaires.',
      'Sois fidèle au rendez-vous que tu t’es donné.', 'Moins d’excuses, plus de pages.', 'Ce que tu répètes finit par te ressembler.', 'Cent pour cent, même sur les petites choses.', 'La rigueur d’aujourd’hui fait la liberté de demain.'] },
    { key: 'concentration', name: 'Concentration', scenes: ['lampe', 'phare', 'lune', 'cercles', 'lac'], pals: [6, 3, 11, 9, 2], text: [
      'Une seule chose à la fois.', 'Le silence est un outil. Sers-t’en.', 'Ferme les onglets, ouvre le chapitre.', 'Ton attention est précieuse. Choisis où elle va.', 'Quarante-cinq minutes entières, puis respire.',
      'Ici, maintenant, cette page.', 'Le bruit attendra.', 'Lis lentement ce qui compte.', 'Un esprit clair commence par un bureau clair.', 'Reviens à la phrase. Encore.',
      'Rien d’urgent ne se cache dans tes notifications.', 'Comprends d’abord. Tu retiendras ensuite.', 'La profondeur se gagne minute par minute.', 'Garde le cap, même à petite vitesse.', 'Ton esprit s’échappe ? Ramène-le, sans te gronder.'] },
    { key: 'politique', name: 'Droit et politique', scenes: ['temple', 'balance', 'livres', 'hemicycle', 'ville'], pals: [8, 6, 1, 4, 7], text: [
      'Connais les règles avant de les discuter.', 'Un bon plan, c’est déjà la moitié du devoir.', 'Définis, distingue, démontre.', 'Derrière chaque institution, une question de pouvoir.', 'Le doute est le début d’un bon argument.',
      'Une idée claire vaut dix citations.', 'Lis le texte avant le commentaire.', 'Argumenter, c’est aussi savoir écouter.', 'La nuance n’est pas une hésitation.', 'Chaque notion apprise éclaire l’actualité.',
      'Problématise. Le reste s’ordonne.', 'Comprendre la cité pour y prendre ta place.', 'Les mots justes font les raisonnements solides.', 'Une thèse, des preuves, une conclusion.', 'Qui maîtrise les concepts maîtrise la copie.'] },
    { key: 'psychologie', name: 'Psychologie', scenes: ['esprit', 'reseau', 'labyrinthe', 'cercles', 'esprit'], pals: [11, 9, 5, 4, 7], text: [
      'Ton cerveau apprend aussi quand tu te trompes.', 'Se tester, c’est déjà mémoriser.', 'Espace tes rappels, renforce ta mémoire.', 'Oublier fait partie d’apprendre. Reviens-y.', 'La curiosité est un excellent carburant.',
      'Observe avant d’interpréter.', 'Comprendre l’humain commence par la patience.', 'Une habitude se construit un jour à la fois.', 'Parle-toi comme à quelqu’un que tu aimes bien.', 'Le stress dit que ça compte. Respire et avance.',
      'Relie les idées : la mémoire s’y accroche.', 'Dormir, c’est laisser le cours s’installer.', 'Explique-le simplement : tu verras ce qui manque.', 'L’erreur est une donnée, pas un verdict.', 'Ton attention façonne ce que tu deviens.'] },
    { key: 'examens', name: 'Examens', scenes: ['cadran', 'lampe', 'pont', 'livres', 'aube'], pals: [6, 0, 8, 2, 10], text: [
      'Un sujet à la fois. Une question à la fois.', 'Respire. Lis. Relis. Réponds.', 'Tu as travaillé pour ce moment.', 'La copie blanche ne résiste pas à un bon plan.', 'Arrive avec du calme et deux stylos.',
      'Ce que tu sais est déjà là. Laisse-le venir.', 'Chaque sujet blanc enlève un peu de peur.', 'Vise la clarté. Les points suivront.', 'Compte aussi les chapitres déjà faits.', 'Dernière ligne droite : rien de nouveau, tout en mieux.',
      'Une question difficile ? Passe, puis reviens.', 'La veille, ton meilleur outil s’appelle sommeil.', 'Garde dix minutes pour te relire.', 'L’examen passe. Ce que tu as appris reste.', 'Fais de ton mieux, puis tourne la page.'] },
    { key: 'perseverance', name: 'Persévérance', scenes: ['voilier', 'sommet', 'desert', 'escalier', 'etoiles'], pals: [3, 1, 6, 11, 4], text: [
      'La mer se calme. Garde la barre.', 'La pente est raide parce que tu montes.', 'Ralentis si tu veux, mais continue.', 'Encore une page. Puis encore une.', 'Par des chemins ardus, jusqu’aux étoiles.',
      'Un mauvais jour ne fait pas une mauvaise année.', 'Aucun effort sérieux n’est perdu.', 'Reprends exactement où tu en étais.', 'Recommencer, c’est encore avancer.', 'Les progrès sont silencieux avant d’être visibles.',
      'Tiens bon jusqu’au prochain petit cap.', 'Ce chapitre t’a résisté ? Reviens demain.', 'Goutte après goutte, la pierre cède.', 'Compare-toi à hier, à personne d’autre.', 'Ce qui pèse aujourd’hui te portera demain.'] },
    { key: 'repos', name: 'Repos', scenes: ['lac', 'foret', 'lune', 'vagues', 'fenetre'], pals: [5, 2, 11, 10, 9], text: [
      'Le repos fait partie du programme.', 'Marche un peu. Les idées marchent avec toi.', 'Dors. Demain se prépare maintenant.', 'Respire profondément. Rien ne presse.', 'Ferme le livre. C’est assez pour aujourd’hui.',
      'Une vraie pause vaut mieux qu’une heure à moitié.', 'Prends l’air, il est gratuit.', 'Ce soir, la réussite, c’est de se reposer.', 'Lever le pied, c’est préparer la suite.', 'Appelle quelqu’un que tu aimes.',
      'Tu vaux plus que tes notes.', 'Bois de l’eau, étire-toi, reprends.', 'Un esprit reposé lit deux fois mieux.', 'Laisse le silence faire son travail.', 'Savoure ce moment. Le travail t’attendra.'] },
    { key: 'muscu', name: 'Musculation', scenes: ['barre', 'piste', 'halteres', 'barre', 'sommet'], pals: [0, 6, 4, 8, 7], text: [
      'Charge la barre, allège l’esprit.', 'Pousse, respire, recommence.', 'Une répétition propre vaut mieux que trois bâclées.', 'Le corps suit, la tête décide.', 'Ton seul adversaire, c’est la version d’hier.',
      'La technique d’abord, le poids ensuite.', 'Un corps en mouvement, un esprit plus clair.', 'La force se construit aussi entre les séances.', 'Échauffe-toi. Le reste sera plus facile.', 'Même séance, meilleure version.',
      'Pose la barre avec fierté.', 'On regrette rarement une séance faite.', 'Constance à la salle, constance au bureau.', 'Récupère avec le même sérieux que tu t’entraînes.', 'Chaque série compte. La prochaine aussi.'] },
    { key: 'reussite', name: 'Réussite', scenes: ['drapeau', 'etoiles', 'ballons', 'ville', 'aube'], pals: [1, 11, 10, 9, 0], text: [
      'Le sommet se mérite marche après marche.', 'Jusqu’aux étoiles, une séance après l’autre.', 'Rêve grand, planifie précis.', 'Tu construis quelque chose qui dure.', 'Regarde le chemin déjà parcouru.',
      'Vise haut. Avance droit.', 'Célèbre aussi les petites victoires.', 'La confiance vient du travail fait.', 'Deux formations, une seule détermination.', 'Fais de cette année une fierté.',
      'Tu es plus près que tu ne le crois.', 'Un jour, ce sera ton histoire.', 'Ce diplôme se gagne aujourd’hui.', 'Ton avenir prend des notes. Donne-lui de la matière.', 'À la fin, tu pourras dire : j’ai tout donné.'] }
  ];
  // ciel haut, ciel milieu, ciel bas, astre, plan lointain, plan moyen, premier plan, accent
  var PALS = [
    ['#2b1b3d', '#a13d55', '#ff9a62', '#ffe3ae', '#8a3f55', '#4d2541', '#1d1226', '#ff7065'],
    ['#1c2541', '#5b5f97', '#ffb88a', '#fff0cf', '#5d5a88', '#34355c', '#151831', '#ffc15e'],
    ['#0f2a33', '#2f6f73', '#c9e4c5', '#f7f7dc', '#4d8a86', '#235257', '#0b1f26', '#f3b562'],
    ['#0b132b', '#1c3d5a', '#6fa3b8', '#f1f7ee', '#36607a', '#1b3a52', '#081220', '#ffd166'],
    ['#24103a', '#6a2c70', '#f08a5d', '#ffe6c7', '#743a72', '#45204f', '#180a26', '#f9ed69'],
    ['#17322b', '#4b8063', '#e9e3b4', '#fffbe3', '#6c9c79', '#33614c', '#10241f', '#ee964b'],
    ['#191312', '#5e2b1e', '#d9793d', '#ffdf9e', '#7c4128', '#42231a', '#120c0b', '#ffb347'],
    ['#2d2a4a', '#8c5e8b', '#f7c6b0', '#fff4e6', '#8e6a92', '#554270', '#1e1a33', '#ff8c78'],
    ['#14161c', '#3b4252', '#b9c0cc', '#ffffff', '#667085', '#373e4d', '#0e1015', '#ff5a4f'],
    ['#101a3a', '#3d4fa0', '#b3c0f5', '#ffffff', '#5a6cbd', '#2c3a7d', '#0b1129', '#ffd6a5'],
    ['#3a506b', '#8fb8d0', '#ffe5c4', '#fffaf0', '#8fa9bd', '#54718b', '#22364a', '#ef6f6c'],
    ['#07091a', '#1b1f4b', '#4a4e8f', '#f3f0ff', '#3a3f7c', '#1f2351', '#05060f', '#b8a4ff']
  ];
  var LIST = [];
  THEMES.forEach(function (t, a) { t.text.forEach(function (x, b) { LIST.push({ id: 'm' + String(a * 15 + b + 1).padStart(3, '0'), theme: t.key, text: x, scene: t.scenes[b % 5], pal: t.pals[(b + Math.floor(b / 5)) % 5], seed: a * 97 + b * 13 + 7 }); }); });
  var BY = {}; LIST.forEach(function (x) { BY[x.id] = x; });

  // ---------- dessin ----------
  function rng(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function n(x) { return Math.round(x * 10) / 10; }
  function path(d, fill, more) { return '<path d="' + d + '" fill="' + fill + '"' + (more ? ' ' + more : '') + '/>'; }
  function line(d, col, w, more) { return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (more ? ' ' + more : '') + '/>'; }
  function disc(x, y, r, fill, more) { return '<circle cx="' + n(x) + '" cy="' + n(y) + '" r="' + n(r) + '" fill="' + fill + '"' + (more ? ' ' + more : '') + '/>'; }
  function box(x, y, w, h, fill, more) { return '<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" fill="' + fill + '"' + (more ? ' ' + more : '') + '/>'; }
  function halo(x, y, r, col, o) { return disc(x, y, r, 'url(#h)', 'opacity="' + (o || 0.8) + '"'); }
  // Ligne de crête : déplacement du point milieu.
  function crest(r, y0, y1, amp, steps) {
    var p = [y0, y1];
    for (var s = 0; s < steps; s++) { var q = []; for (var i = 0; i < p.length - 1; i++) q.push(p[i], (p[i] + p[i + 1]) / 2 + (r() - 0.5) * amp); q.push(p[p.length - 1]); p = q; amp *= 0.55; }
    return p;
  }
  function land(p, fill, more) { var k = W / (p.length - 1); return path('M0 ' + H + p.map(function (y, i) { return 'L' + n(i * k) + ' ' + n(y); }).join('') + 'L' + W + ' ' + H + 'Z', fill, more); }
  function hill(r, y, amp, fill, more) {
    var a = y + (r() - 0.5) * amp, b = y + (r() - 0.5) * amp, c = y + (r() - 0.5) * amp, d = y + (r() - 0.5) * amp;
    return path('M0 ' + n(a) + 'C200 ' + n(a - amp * 0.7) + ' 300 ' + n(b + amp * 0.6) + ' 450 ' + n(b) + 'S750 ' + n(c - amp * 0.6) + ' ' + W + ' ' + n(d) + 'V' + H + 'H0Z', fill, more);
  }
  function stars(r, count, yMax, col) { var s = ''; for (var i = 0; i < count; i++) s += disc(r() * W, r() * yMax, 0.8 + r() * r() * 3, col, 'opacity="' + n(0.35 + r() * 0.65) + '"'); return s; }
  function firs(r, base, count, h, fill) {
    var d = '';
    for (var i = 0; i < count; i++) {
      var x = (i + r() * 0.9) * W / count, k = h * (0.55 + r() * 0.65), w = k * 0.2, y = base(x);
      d += 'M' + n(x) + ' ' + n(y - k) + 'L' + n(x + w * 0.55) + ' ' + n(y - k * 0.6) + 'L' + n(x + w * 0.3) + ' ' + n(y - k * 0.6) + 'L' + n(x + w * 0.85) + ' ' + n(y - k * 0.28) + 'L' + n(x + w * 0.45) + ' ' + n(y - k * 0.28) + 'L' + n(x + w * 1.1) + ' ' + n(y + 8) + 'H' + n(x - w * 1.1) + 'L' + n(x - w * 0.45) + ' ' + n(y - k * 0.28) + 'L' + n(x - w * 0.85) + ' ' + n(y - k * 0.28) + 'L' + n(x - w * 0.3) + ' ' + n(y - k * 0.6) + 'L' + n(x - w * 0.55) + ' ' + n(y - k * 0.6) + 'Z';
    }
    return path(d, fill);
  }
  function birds(r, x, y, col) { var s = ''; for (var i = 0; i < 5; i++) { var a = x + r() * 220, b = y + r() * 110, k = 9 + r() * 9; s += 'M' + n(a - k) + ' ' + n(b - k * 0.4) + 'Q' + n(a - k * 0.4) + ' ' + n(b - k * 0.7) + ' ' + n(a) + ' ' + n(b) + 'Q' + n(a + k * 0.4) + ' ' + n(b - k * 0.7) + ' ' + n(a + k) + ' ' + n(b - k * 0.4); } return line(s, col, 3); }
  function glints(r, y0, y1, cx, col) { var s = ''; for (var i = 0; i < 26; i++) { var t = i / 26, y = y0 + (y1 - y0) * t, w = (18 + r() * 90) * (0.5 + t), x = cx + (r() - 0.5) * (60 + 200 * t); s += 'M' + n(x - w / 2) + ' ' + n(y) + 'h' + n(w); } return line(s, col, 5, 'opacity=".5"'); }
  function sun(x, y, r) { return halo(x, y, r * 3.4) + disc(x, y, r, 'url(#s)'); }

  var SCENES = {
    aube: function (r, p) {
      var x = 250 + r() * 400, y = 470 + r() * 90;
      return sun(x, y, 92 + r() * 40) + birds(r, r() < 0.5 ? 90 : 560, 210 + r() * 90, p[6]) + hill(r, 610, 110, p[4], 'opacity=".75"') + hill(r, 710, 110, p[5], 'opacity=".9"') + hill(r, 830, 90, p[5]) + firs(r, function () { return 985; }, 17, 170, p[6]) + hill(r, 985, 50, p[6]);
    },
    sommet: function (r, p) {
      var x = 330 + r() * 260, s = sun(r() < 0.5 ? 200 : 710, 300 + r() * 90, 62);
      s += land(crest(r, 640, 600, 240, 6), p[4], 'opacity=".7"');
      var y = 330 + r() * 60, L = crest(r, 900, y, 150, 5), R = crest(r, y, 880, 150, 5), pts = [], i;
      for (i = 0; i < L.length; i++) pts.push([x * i / (L.length - 1), L[i]]);
      for (i = 1; i < R.length; i++) pts.push([x + (W - x) * i / (R.length - 1), R[i]]);
      s += path('M0 ' + H + pts.map(function (q) { return 'L' + n(q[0]) + ' ' + n(q[1]); }).join('') + 'L' + W + ' ' + H + 'Z', p[5]);
      s += path('M' + n(x) + ' ' + n(y) + 'L' + n(x + 58) + ' ' + n(y + 104) + 'L' + n(x + 26) + ' ' + n(y + 88) + 'L' + n(x + 8) + ' ' + n(y + 150) + 'L' + n(x - 18) + ' ' + n(y + 92) + 'L' + n(x - 50) + ' ' + n(y + 118) + 'Z', p[3], 'opacity=".92"');
      s += path('M' + n(x) + ' ' + n(y) + 'L' + W + ' 900V' + H + 'H' + n(x - 60) + 'L' + n(x + 40) + ' 760L' + n(x - 20) + ' 560Z', p[6], 'opacity=".28"');
      return s + hill(r, 930, 70, p[6]) + firs(r, function () { return 960; }, 15, 130, p[6]);
    },
    route: function (r, p) {
      var x = 380 + r() * 150, h = 560;
      return sun(x + 40, h - 40, 84) + hill(r, h + 6, 90, p[4], 'opacity=".8"') + path('M0 ' + (h + 20) + 'H' + W + 'V' + H + 'H0Z', p[5]) + hill(r, h + 130, 40, p[6], 'opacity=".35"') +
        path('M' + n(x) + ' ' + (h + 20) + 'C' + n(x + 120) + ' 680 ' + n(x - 210) + ' 760 ' + n(x - 60) + ' 900S' + n(x + 80) + ' 1090 ' + n(x - 150) + ' 1200H' + n(x + 420) + 'C' + n(x + 380) + ' 1060 ' + n(x + 230) + ' 980 ' + n(x + 110) + ' 880S' + n(x + 170) + ' 680 ' + n(x + 14) + ' ' + (h + 20) + 'Z', p[6]) +
        line('M' + n(x + 8) + ' ' + (h + 40) + 'C' + n(x + 130) + ' 690 ' + n(x - 70) + ' 770 ' + n(x + 26) + ' 890S' + n(x + 220) + ' 1080 ' + n(x + 130) + ' 1200', p[7], 7, 'stroke-dasharray="6 34" opacity=".9"') + birds(r, 90, 190, p[6]);
    },
    porte: function (r, p) {
      var x = 300 + r() * 60, w = 280, y = 330;
      return box(0, 0, W, H, p[6]) + path('M0 860H' + W + 'V' + H + 'H0Z', p[5], 'opacity=".6"') + halo(x + w / 2, 640, 560) + path('M' + x + ' 870V' + (y + 140) + 'a140 140 0 0 1 ' + w + ' 0V870Z', 'url(#k)') + disc(x + w / 2 + 20, 700, 58, 'url(#s)') +
        '<clipPath id="d"><path d="M' + x + ' 870V' + (y + 140) + 'a140 140 0 0 1 ' + w + ' 0V870Z"/></clipPath><g clip-path="url(#d)">' + hill(r, 760, 60, p[4]) + hill(r, 820, 40, p[5]) + '</g>' +
        path('M' + x + ' 870L' + (x - 190) + ' ' + H + 'H' + (x + w + 190) + 'L' + (x + w) + ' 870Z', p[3], 'opacity=".28"') + line('M' + x + ' 870V' + (y + 140) + 'a140 140 0 0 1 ' + w + ' 0V870', p[7], 9);
    },
    pousse: function (r, p) {
      var x = 420 + r() * 70, t = 500 + r() * 60;
      return sun(x, 480, 190) + hill(r, 850, 60, p[5]) + hill(r, 930, 40, p[6]) + line('M' + x + ' 930C' + (x - 26) + ' 800 ' + (x + 30) + ' 700 ' + x + ' ' + n(t), p[6], 14) +
        path('M' + x + ' ' + n(t + 90) + 'C' + (x - 60) + ' ' + n(t - 50) + ' ' + (x - 190) + ' ' + n(t - 40) + ' ' + (x - 230) + ' ' + n(t - 60) + 'C' + (x - 210) + ' ' + n(t + 60) + ' ' + (x - 100) + ' ' + n(t + 110) + ' ' + x + ' ' + n(t + 90) + 'Z', p[6]) +
        path('M' + x + ' ' + n(t + 30) + 'C' + (x + 40) + ' ' + n(t - 120) + ' ' + (x + 150) + ' ' + n(t - 140) + ' ' + (x + 215) + ' ' + n(t - 170) + 'C' + (x + 215) + ' ' + n(t - 20) + ' ' + (x + 110) + ' ' + n(t + 50) + ' ' + x + ' ' + n(t + 30) + 'Z', p[7]);
    },
    fenetre: function (r, p) {
      var rain = '', i; for (i = 0; i < 46; i++) rain += 'M' + n(170 + r() * 560) + ' ' + n(200 + r() * 500) + 'l-10 34';
      return box(0, 0, W, H, p[6]) + '<clipPath id="f"><rect x="150" y="150" width="600" height="640" rx="10"/></clipPath><g clip-path="url(#f)">' + box(150, 150, 600, 640, 'url(#k)') + sun(300 + r() * 300, 360, 64) + hill(r, 600, 80, p[4]) + hill(r, 690, 60, p[5]) + (r() < 0.5 ? line(rain, p[3], 3, 'opacity=".45"') : birds(r, 260, 230, p[6])) + '</g>' +
        line('M150 160a10 10 0 0 1 10-10H740a10 10 0 0 1 10 10V790H150ZM450 150V790M150 450H750', p[5], 20) + box(90, 790, 720, 34, p[5]) + path('M560 790v-66h92v66q0 26-26 26h-40q-26 0-26-26ZM652 740q44 0 44 26t-44 26v-14q26 0 26-12t-26-12Z', p[7]) + line('M588 700q-14-22 0-42t0-42M622 700q-14-22 0-42t0-42', p[3], 5, 'opacity=".6"') + box(210, 764, 190, 26, p[4]) + box(228, 740, 160, 24, p[3], 'opacity=".85"');
    },
    escalier: function (r, p) {
      var s = sun(690, 330, 90), k = 9, i; s += hill(r, 700, 120, p[4], 'opacity=".55"');
      for (i = 0; i < k; i++) { var x = i * 82, y = 1060 - i * 70; s += box(x, y, W - x, H - y, i % 2 ? p[5] : p[6], 'opacity="' + n(i % 2 ? 0.95 : 0.9) + '"') + box(x, y, W - x, 7, p[3], 'opacity="' + n(0.18 + i * 0.07) + '"'); }
      return s + figure(642, 500, 1.05, p[6]);
    },
    cadran: function (r, p) {
      var x = 450, y = 480, s = halo(x, y, 520) + disc(x, y, 270, p[6]) + '<circle cx="450" cy="480" r="270" fill="none" stroke="' + p[7] + '" stroke-width="10"/>', i;
      for (i = 0; i < 60; i++) { var a = i * Math.PI / 30, b = i % 5 ? 236 : 214; s += line('M' + n(x + Math.sin(a) * b) + ' ' + n(y - Math.cos(a) * b) + 'L' + n(x + Math.sin(a) * 248) + ' ' + n(y - Math.cos(a) * 248), p[3], i % 5 ? 3 : 8, 'opacity="' + (i % 5 ? 0.45 : 0.95) + '"'); }
      var h = r() * 6.28, m = Math.floor(r() * 12) * 0.5236; s += line('M' + x + ' ' + y + 'L' + n(x + Math.sin(h) * 120) + ' ' + n(y - Math.cos(h) * 120), p[3], 16) + line('M' + x + ' ' + y + 'L' + n(x + Math.sin(m) * 185) + ' ' + n(y - Math.cos(m) * 185), p[3], 9) + disc(x, y, 16, p[7]);
      return s + hill(r, 940, 70, p[5]) + hill(r, 1010, 50, p[6]);
    },
    vagues: function (r, p) {
      var s = sun(300 + r() * 300, 400, 100), i, cols = [p[4], p[4], p[5], p[5], p[6]];
      for (i = 0; i < 5; i++) { var y = 570 + i * 112, d = 'M-100 ' + y, a = r() * 90; for (var k = 0; k < 6; k++) d += 'q' + n(50) + ' ' + n(-62 + i * 4) + ' 100 0t100 0'; s += '<g transform="translate(' + n(-a) + ' 0)">' + path(d + 'V1300H-100Z', cols[i], 'opacity="' + n(0.62 + i * 0.09) + '"') + line(d, p[3], 4, 'opacity=".32"') + '</g>'; }
      return s;
    },
    lampe: function (r, p) {
      var f = r() < 0.5 ? 0 : 1, g = box(0, 0, W, H, p[6]) + path('M330 360L70 880H690L450 330Z', p[3], 'opacity=".20"') + halo(380, 780, 430) + box(0, 870, W, 330, p[5]) + box(0, 870, W, 8, p[4]);
      g += line('M690 868L735 600L520 380', p[4], 16) + disc(735, 600, 15, p[7]) + box(600, 852, 180, 22, p[4], 'rx="11"') + path('M548 392L470 268Q396 262 330 360L450 440Q520 430 548 392Z', p[7]) + disc(400, 398, 30, p[3]);
      g += path('M180 868Q270 820 360 862Q450 820 540 868L560 884H160Z', p[3]) + line('M360 862V884M206 862Q280 834 338 858M386 858Q444 834 514 862', p[5], 3, 'opacity=".5"');
      for (var i = 0; i < 4; i++) g += box(76 - i * 3, 846 - i * 24, 92 - r() * 22, 22, [p[4], p[7], p[3], p[4]][i], 'opacity=".85"');
      return f ? '<g transform="translate(900 0) scale(-1 1)">' + g + '</g>' : g;
    },
    phare: function (r, p) {
      var x = 560 + r() * 90, s = stars(r, 60, 560, p[3]) + path('M' + n(x) + ' 340L-40 180V470Z', p[3], 'opacity=".34"') + path('M' + n(x) + ' 340L940 250V430Z', p[3], 'opacity=".22"') + halo(x, 340, 210);
      s += box(0, 780, W, 420, p[5]) + glints(r, 800, 1120, x, p[3]);
      s += path('M' + n(x - 190) + ' 860Q' + n(x - 60) + ' 730 ' + n(x + 60) + ' 760T' + W + ' 830V1010H' + n(x - 260) + 'Z', p[6]) + path('M' + n(x - 34) + ' 390H' + n(x + 34) + 'L' + n(x + 56) + ' 780H' + n(x - 56) + 'Z', p[3]);
      s += path('M' + n(x - 40) + ' 490H' + n(x + 40) + 'L' + n(x + 45) + ' 580H' + n(x - 45) + 'ZM' + n(x - 50) + ' 670H' + n(x + 50) + 'L' + n(x + 55) + ' 760H' + n(x - 55) + 'Z', p[7]) + box(x - 46, 378, 92, 14, p[6]) + box(x - 26, 312, 52, 66, p[3]) + path('M' + n(x - 38) + ' 314L' + n(x) + ' 268L' + n(x + 38) + ' 314Z', p[7]);
      return s;
    },
    lune: function (r, p) {
      var x = 260 + r() * 380, y = 330 + r() * 60, R = 120;
      return stars(r, 110, 760, p[3]) + halo(x, y, 380) + disc(x, y, R, p[3]) + disc(x - 34, y - 22, 20, p[2], 'opacity=".35"') + disc(x + 36, y + 30, 30, p[2], 'opacity=".28"') + disc(x + 24, y - 54, 12, p[2], 'opacity=".35"') + hill(r, 760, 130, p[4], 'opacity=".7"') + hill(r, 860, 100, p[5]) + firs(r, function () { return 1010; }, 14, 210, p[6]) + hill(r, 1010, 40, p[6]);
    },
    cercles: function (r, p) {
      var x = 450 + (r() - 0.5) * 160, y = 470, s = halo(x, y, 640), i;
      for (i = 9; i > 0; i--) s += disc(x, y, i * 56 + r() * 10, i % 2 ? p[5] : p[4], 'opacity="' + n(0.22 + (9 - i) * 0.05) + '"') + '<circle cx="' + n(x) + '" cy="' + y + '" r="' + n(i * 56) + '" fill="none" stroke="' + p[3] + '" stroke-width="2.5" opacity="' + n(0.65 - i * 0.055) + '"/>';
      return s + disc(x, y, 30, p[7]);
    },
    lac: function (r, p) {
      var x = 270 + r() * 360, c = crest(r, 590, 570, 230, 6), k = W / (c.length - 1), m = 700;
      var up = land(c, p[4], 'opacity=".85"'), flip = path('M0 ' + m + c.map(function (y, i) { return 'L' + n(i * k) + ' ' + n(m + (m - y) * 0.8); }).join('') + 'L' + W + ' ' + m + 'Z', p[4], 'opacity=".5"');
      return sun(x, 380, 74) + up + box(0, m, W, H - m, p[2], 'opacity=".55"') + box(0, m, W, H - m, p[5], 'opacity=".42"') + flip + glints(r, m + 20, 1050, x, p[3]) + firs(r, function () { return m + 4; }, 26, 80, p[5]) + path('M0 1010Q230 960 420 1060T' + W + ' 1090V' + H + 'H0Z', p[6]) + firs(r, function (q) { return q < 330 ? 1040 : 1400; }, 14, 300, p[6]);
    },
    foret: function (r, p) {
      var s = sun(300 + r() * 300, 380, 86), i;
      [[620, 24, 190, p[4], 0.6], [760, 19, 270, p[4], 1], [900, 15, 360, p[5], 1]].forEach(function (q) { s += '<g opacity="' + q[4] + '">' + firs(r, function () { return q[0]; }, q[1], q[2], q[3]) + box(0, q[0], W, 160, q[3]) + '</g>' + box(0, q[0] - 30, W, 110, p[2], 'opacity=".14"'); });
      return s + path('M400 1200C430 1080 520 1040 470 960C520 1040 560 1080 640 1200Z', p[3], 'opacity=".35"') + firs(r, function (x) { return x > 300 && x < 640 ? 1500 : 1130; }, 11, 520, p[6]);
    },
    temple: function (r, p) {
      var s = sun(450, 400 + r() * 60, 150), i, c = p[3], n0 = 6;
      s += hill(r, 830, 50, p[5]) + path('M130 480L450 300L770 480Z', c) + path('M210 462L450 330L690 462Z', p[4]) + disc(450, 412, 26, p[7]) + box(120, 482, 660, 40, c);
      for (i = 0; i < n0; i++) { var x = 152 + i * 110.5; s += box(x - 8, 522, 62, 16, c) + box(x, 538, 46, 270, c) + line('M' + n(x + 14) + ' 546V800M' + n(x + 30) + ' 546V800', p[4], 4, 'opacity=".55"') + box(x - 8, 808, 62, 16, c); }
      for (i = 0; i < 4; i++) s += box(110 - i * 26, 824 + i * 28, 680 + i * 52, 28, i % 2 ? p[4] : c, 'opacity="' + n(0.95 - i * 0.08) + '"');
      return s + path('M0 936H' + W + 'V' + H + 'H0Z', p[6]) + figure(300 + r() * 280, 936, 0.9, p[6]);
    },
    balance: function (r, p) {
      var t = (r() - 0.5) * 26, s = halo(450, 470, 560) + hill(r, 980, 60, p[6]);
      var pan = function (x, y) { return line('M' + x + ' ' + n(y) + 'L' + (x - 96) + ' ' + n(y + 210) + 'M' + x + ' ' + n(y) + 'L' + (x + 96) + ' ' + n(y + 210), p[3], 5, 'opacity=".85"') + path('M' + (x - 116) + ' ' + n(y + 210) + 'H' + (x + 116) + 'Q' + (x + 90) + ' ' + n(y + 282) + ' ' + x + ' ' + n(y + 282) + 'T' + (x - 116) + ' ' + n(y + 210) + 'Z', p[7]); };
      return s + box(438, 330, 24, 590, p[3]) + path('M330 960Q340 906 450 906T570 960Z', p[3]) + box(300, 956, 300, 24, p[3]) + line('M190 ' + n(376 + t) + 'Q450 310 710 ' + n(376 - t), p[3], 16) + disc(450, 326, 26, p[7]) + pan(190, 376 + t) + pan(710, 376 - t);
    },
    livres: function (r, p) {
      var s = halo(450, 420, 560), i, y, row, cols = [p[4], p[7], p[3], p[5], p[2], p[4]];
      for (row = 0; row < 4; row++) { y = 330 + row * 240; s += box(60, y, 780, 16, p[6]); var x = 74; while (x < 800) { var w = 24 + r() * 36, h = 130 + r() * 72; if (x + w > 828) break; if (r() < 0.07) { x += 50; continue; } var c = cols[Math.floor(r() * 6)]; s += box(x, y - h, w, h, c) + box(x, y - h + 22, w, 7, p[6], 'opacity=".45"') + box(x, y - 36, w, 5, p[6], 'opacity=".35"'); x += w + 3; } }
      return s + box(38, 90, 22, 1110, p[6]) + box(840, 90, 22, 1110, p[6]) + box(38, 80, 824, 20, p[6]);
    },
    hemicycle: function (r, p) {
      var s = halo(450, 860, 640), i, k; 
      for (i = 0; i < 7; i++) { var R = 190 + i * 62, c = 9 + i * 3; for (k = 0; k <= c; k++) { var a = Math.PI * (k / c); s += disc(450 - Math.cos(a) * R, 860 - Math.sin(a) * R, 17, r() < 0.12 ? p[7] : r() < 0.5 ? p[3] : p[2], 'opacity="' + n(0.6 + r() * 0.4) + '"'); } }
      return s + path('M370 880V800H530V880Z', p[3]) + box(350, 786, 200, 18, p[7]) + box(0, 880, W, 320, p[6]) + figure(450, 792, 0.75, p[6]);
    },
    ville: function (r, p) {
      var s = sun(260 + r() * 380, 430, 110), l, i;
      for (l = 0; l < 3; l++) { var x = -20; while (x < W) { var w = 54 + r() * 72, h = 190 + r() * 300 - l * 70, y = 900 + l * 60 - h, col = [p[4], p[5], p[6]][l]; s += box(x, y, w, 1200 - y, col); if (l) for (i = 0; i < 9; i++) s += box(x + 10 + Math.floor(r() * (w - 24) / 16) * 16, y + 16 + Math.floor(r() * 11) * 22, 7, 11, p[3], 'opacity="' + n(0.35 + r() * 0.6) + '"'); x += w + r() * 12; } }
      return s;
    },
    esprit: function (r, p) {
      var f = r() < 0.5, s = halo(470, 460, 520), i;
      s += path('M330 1200V1010C230 1000 226 940 236 880L180 850Q168 838 180 818L236 716C222 470 330 270 540 270C740 270 830 420 820 580C812 720 720 780 716 900V1200Z', p[6]);
      s += '<clipPath id="e"><circle cx="545" cy="500" r="190"/></clipPath><g clip-path="url(#e)">' + box(340, 300, 420, 420, 'url(#k)') + sun(545, 470, 46) + (r() < 0.5 ? hill(r, 560, 60, p[4]) + hill(r, 620, 50, p[5]) : land(crest(r, 600, 590, 190, 5).map(function (y) { return y; }), p[4]) + hill(r, 640, 30, p[5])) + '</g><circle cx="545" cy="500" r="190" fill="none" stroke="' + p[7] + '" stroke-width="8"/>';
      return f ? '<g transform="translate(900 0) scale(-1 1)">' + s + '</g>' : s;
    },
    reseau: function (r, p) {
      var pts = [], s = halo(450, 480, 600), i, k, d = '';
      for (i = 0; i < 40; i++) { var a = r() * 6.283, q = Math.sqrt(r()) * 380; pts.push([450 + Math.cos(a) * q, 490 + Math.sin(a) * q * 0.95]); }
      for (i = 0; i < 40; i++) for (k = i + 1; k < 40; k++) if (Math.hypot(pts[i][0] - pts[k][0], pts[i][1] - pts[k][1]) < 128) d += 'M' + n(pts[i][0]) + ' ' + n(pts[i][1]) + 'L' + n(pts[k][0]) + ' ' + n(pts[k][1]);
      s += line(d, p[3], 3, 'opacity=".5"'); pts.forEach(function (q, i) { s += i % 7 ? disc(q[0], q[1], 6 + r() * 9, p[3]) : halo(q[0], q[1], 60) + disc(q[0], q[1], 19, p[7]); });
      return s;
    },
    labyrinthe: function (r, p) {
      var s = halo(450, 480, 600), i; 
      for (i = 1; i <= 8; i++) { var R = 40 + i * 42, a = r() * 6.283, g = Math.min(1.1, 60 / R); s += line('M' + n(450 + Math.cos(a) * R) + ' ' + n(480 + Math.sin(a) * R) + 'A' + R + ' ' + R + ' 0 1 1 ' + n(450 + Math.cos(a - g) * R) + ' ' + n(480 + Math.sin(a - g) * R), i % 3 ? p[3] : p[4], 13); if (i < 8) { var b = a + 0.5 + r() * 4; s += line('M' + n(450 + Math.cos(b) * R) + ' ' + n(480 + Math.sin(b) * R) + 'L' + n(450 + Math.cos(b) * (R + 42)) + ' ' + n(480 + Math.sin(b) * (R + 42)), p[3], 13); } }
      return s + disc(450, 480, 24, p[7]);
    },
    pont: function (r, p) {
      var s = sun(450 + (r() - 0.5) * 260, 430, 105) + hill(r, 650, 100, p[4], 'opacity=".7"') + box(0, 790, W, 410, p[5]) + glints(r, 810, 1130, 450, p[3]), d = '', i;
      for (i = 0; i <= 18; i++) { var x = i * 50, t = x < 230 ? (230 - x) / 230 : x > 670 ? (x - 670) / 230 : 0, y = x < 230 ? 400 + (1 - Math.pow(1 - t, 2)) * 270 : x > 670 ? 400 + (1 - Math.pow(1 - t, 2)) * 270 : 400 + (1 - Math.pow((x - 450) / 220, 2)) * 240; d += 'M' + x + ' ' + n(y) + 'V690'; }
      return s + line(d, p[6], 4) + line('M0 670Q150 660 230 400Q450 880 670 400Q750 660 900 670', p[6], 10) + box(0, 686, W, 26, p[6]) + path('M214 380H246L254 860H206ZM654 380H686L694 860H646Z', p[6]) + box(206, 500, 48, 14, p[6]) + box(646, 500, 48, 14, p[6]) + figure(330 + r() * 240, 688, 0.55, p[6]);
    },
    voilier: function (r, p) {
      var x = 420 + r() * 90, s = sun(r() < 0.5 ? 220 : 690, 380, 96) + box(0, 730, W, 470, p[5]) + glints(r, 750, 1150, 450, p[3]);
      s += path('M' + n(x) + ' 330V700H' + n(x - 190) + 'Q' + n(x - 60) + ' 560 ' + n(x) + ' 330Z', p[3]) + path('M' + n(x + 18) + ' 370Q' + n(x + 160) + ' 540 ' + n(x + 170) + ' 700H' + n(x + 18) + 'Z', p[7]) + line('M' + n(x + 8) + ' 310V720', p[6], 9) + path('M' + n(x - 210) + ' 722H' + n(x + 210) + 'Q' + n(x + 170) + ' 800 ' + n(x + 100) + ' 800H' + n(x - 120) + 'Q' + n(x - 190) + ' 790 ' + n(x - 210) + ' 722Z', p[6]);
      for (var i = 0; i < 3; i++) { var y = 800 + i * 110, d = 'M-100 ' + y; for (var k = 0; k < 6; k++) d += 'q50 -34 100 0t100 0'; s += '<g transform="translate(' + n(-r() * 90) + ' 0)">' + path(d + 'V1300H-100Z', i > 1 ? p[6] : p[5], 'opacity=".8"') + line(d, p[3], 3, 'opacity=".25"') + '</g>'; }
      return s;
    },
    desert: function (r, p) {
      var s = sun(280 + r() * 340, 390, 120), i, y;
      for (i = 0; i < 4; i++) { y = 600 + i * 120; var x = 200 + r() * 500; s += path('M0 ' + n(y + 60) + 'Q' + n(x * 0.5) + ' ' + n(y + 70) + ' ' + n(x) + ' ' + n(y - 40) + 'Q' + n(x + 180) + ' ' + n(y + 60) + ' ' + W + ' ' + n(y + 20) + 'V' + H + 'H0Z', [p[4], p[4], p[5], p[6]][i], 'opacity="' + n(0.7 + i * 0.1) + '"') + path('M' + n(x) + ' ' + n(y - 40) + 'Q' + n(x + 180) + ' ' + n(y + 60) + ' ' + W + ' ' + n(y + 20) + 'V' + n(y + 190) + 'Q' + n(x + 90) + ' ' + n(y + 150) + ' ' + n(x) + ' ' + n(y - 40) + 'Z', p[6], 'opacity=".2"'); }
      return s + figure(470, 830, 0.8, p[6]);
    },
    etoiles: function (r, p) {
      var s = stars(r, 170, 1000, p[3]), i, pts = [];
      s += path('M-50 700Q300 300 950 120L950 300Q400 460 -50 900Z', p[3], 'opacity=".10"');
      for (i = 0; i < 7; i++) pts.push([130 + i * 106 + (r() - 0.5) * 50, 620 - i * 58 + (r() - 0.5) * 150]);
      s += line('M' + pts.map(function (q) { return n(q[0]) + ' ' + n(q[1]); }).join('L'), p[3], 3, 'opacity=".55"'); pts.forEach(function (q, i) { s += halo(q[0], q[1], 46) + disc(q[0], q[1], i === 6 ? 15 : 8, i === 6 ? p[7] : p[3]); });
      return s + land(crest(r, 900, 880, 170, 6), p[5]) + hill(r, 1000, 50, p[6]) + figure(200 + r() * 420, 985, 0.85, p[6]);
    },
    barre: function (r, p) {
      var y = 560 + r() * 40, s = halo(450, y, 560) + box(0, 860, W, 340, p[5]) + box(0, 860, W, 8, p[4]) + box(30, y - 9, 840, 18, p[3]), i;
      [[150, 178, p[6]], [196, 150, p[7]], [236, 110, p[4]]].forEach(function (q) { [q[0], W - q[0]].forEach(function (x) { s += box(x - 19, y - q[1], 38, q[1] * 2, q[2], 'rx="12"') + box(x - 19, y - q[1], 9, q[1] * 2, p[3], 'rx="5" opacity=".22"'); }); });
      return s + box(262, y - 22, 26, 44, p[3], 'rx="6"') + box(612, y - 22, 26, 44, p[3], 'rx="6"') + path('M330 860V' + n(y + 12) + 'M570 860', 'none') + box(318, y + 10, 22, 860 - y - 10, p[4]) + box(560, y + 10, 22, 860 - y - 10, p[4]) + path('M302 ' + n(y - 14) + 'v36h54v-36h-14v22h-26v-22ZM544 ' + n(y - 14) + 'v36h54v-36h-14v22h-26v-22Z', p[4]);
    },
    halteres: function (r, p) {
      var s = halo(450, 560, 560) + box(0, 880, W, 320, p[5]) + box(0, 880, W, 8, p[4]), i;
      for (i = 0; i < 3; i++) { var y = 800 - i * 168, w = 210 + i * 14, x = 450 + (r() - 0.5) * 30, h = 78 - i * 10; s += box(x - w * 0.5, y - 15, w, 30, p[3]); [-1, 1].forEach(function (k) { var cx = x + k * (w * 0.5 + 36); s += path('M' + n(cx - 48) + ' ' + n(y - h * 0.55) + 'L' + n(cx - 26) + ' ' + n(y - h) + 'H' + n(cx + 26) + 'L' + n(cx + 48) + ' ' + n(y - h * 0.55) + 'V' + n(y + h * 0.55) + 'L' + n(cx + 26) + ' ' + n(y + h) + 'H' + n(cx - 26) + 'L' + n(cx - 48) + ' ' + n(y + h * 0.55) + 'Z', i === 1 ? p[7] : p[6]) + box(cx - 30, y - h * 0.5, 10, h, p[3], 'opacity=".25"'); }); }
      return s;
    },
    piste: function (r, p) {
      var s = sun(450, 420, 110), i, d = ''; s += hill(r, 560, 50, p[4]) + box(0, 590, W, 610, p[5]);
      s += path('M400 590H500L1080 1200H-180Z', p[7], 'opacity=".9"');
      for (i = 0; i <= 6; i++) d += 'M' + n(400 + i * 100 / 6) + ' 590L' + n(-180 + i * 210) + ' 1200';
      return s + line(d, p[3], 7, 'opacity=".85"') + figure(452, 760, 1.25, p[6]);
    },
    drapeau: function (r, p) {
      var x = 430 + r() * 90, y = 470, s = sun(r() < 0.5 ? 190 : 720, 330, 74) + land(crest(r, 700, 680, 170, 6), p[4], 'opacity=".65"');
      s += path('M0 1080L' + n(x - 210) + ' 760L' + n(x - 150) + ' 720L' + n(x) + ' ' + y + 'L' + n(x + 90) + ' 640L' + n(x + 150) + ' 660L' + W + ' 1010V' + H + 'H0Z', p[5]) + path('M' + n(x) + ' ' + y + 'L' + n(x + 90) + ' 640L' + n(x + 150) + ' 660L' + W + ' 1010V' + H + 'H' + n(x - 30) + 'L' + n(x + 30) + ' 800L' + n(x - 24) + ' 640Z', p[6], 'opacity=".4"');
      return s + line('M' + n(x) + ' ' + y + 'V300', p[6], 9) + path('M' + n(x) + ' 300Q' + n(x + 60) + ' 270 ' + n(x + 110) + ' 306T' + n(x + 190) + ' 306V400Q' + n(x + 150) + ' 420 ' + n(x + 100) + ' 396T' + n(x) + ' 396Z', p[7]) + figure(x - 34, 520, 0.75, p[6]) + hill(r, 1020, 60, p[6]);
    },
    ballons: function (r, p) {
      var s = sun(450, 720, 130), i, c = [[240 + r() * 90, 350, 1.25], [630 + r() * 70, 270, 0.8], [560 + r() * 60, 560, 0.55], [170, 640, 0.4]];
      s += hill(r, 790, 110, p[4], 'opacity=".8"') + hill(r, 900, 80, p[5]) + hill(r, 1000, 60, p[6]);
      c.forEach(function (q, i) { var a = i % 2 ? p[3] : p[7], b = i % 2 ? p[4] : p[6]; s += '<g transform="translate(' + n(q[0]) + ' ' + n(q[1]) + ') scale(' + q[2] + ')">' + path('M0 150C-60 90-110 50-110-10A110 110 0 0 1 110-10C110 50 60 90 0 150Z', a) + path('M0 150C-22 90-44 50-44-10Q-40-90 0-120Q40-90 44-10C44 50 22 90 0 150Z', b, 'opacity=".7"') + line('M-20 128L-15 176M20 128L15 176', p[6], 4) + box(-20, 174, 40, 30, p[6], 'rx="5"') + '</g>'; });
      return s;
    }
  };
  // Petite silhouette, pieds en (x, y).
  function figure(x, y, k, col) {
    return '<g transform="translate(' + n(x) + ' ' + n(y) + ') scale(' + k + ')">' + disc(0, -112, 14, col) + path('M-17-94Q0-102 17-94L22-44L13-46L11 0H2L0-38L-2 0H-11L-13-46L-22-44Z', col) + '</g>';
  }
  function svg(id) {
    var x = BY[id]; if (!x) return '';
    var p = PALS[x.pal], stop = function (o, c, a) { return '<stop offset="' + o + '" stop-color="' + c + '"' + (a === undefined ? '' : ' stop-opacity="' + a + '"') + '/>'; };
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1200" width="900" height="1200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="k" x2="0" y2="1">' + stop(0, p[0]) + stop(0.38, p[1]) + stop(0.72, p[2]) + '</linearGradient><linearGradient id="s" x2="0" y2="1">' + stop(0, p[3]) + stop(1, p[7]) + '</linearGradient><radialGradient id="h">' + stop(0, p[3], 0.75) + stop(0.35, p[2], 0.35) + stop(1, p[2], 0) + '</radialGradient></defs>' +
      box(0, 0, W, H, 'url(#k)') + SCENES[x.scene](rng(x.seed * 7919), p) + '</svg>';
  }
  return { themes: THEMES.map(function (t) { return { key: t.key, name: t.name }; }), list: LIST.map(function (x) { return { id: x.id, theme: x.theme, text: x.text }; }), get: function (id) { return BY[id] || null; }, svg: svg };
});
