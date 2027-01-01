// Copie l'application dans public/ : core.js, guide.js, images.js, corps.js, tools.js, aimcore.js, rifle.js, maps.js, level.js, fight.js, body.js, scene.js, sound.js et aim.js sont intégrés à la page, le service worker reçoit l'empreinte de la version, arena/ (formes, matières, lumière, sons) la sienne.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
let html = fs.readFileSync('index.html', 'utf8');
const arena = createHash('sha256'); for (const f of fs.readdirSync('arena').sort()) arena.update(f).update(fs.readFileSync('arena/' + f));
const arenaVersion = arena.digest('hex').slice(0, 10);
for (const file of ['core.js', 'guide.js', 'images.js', 'corps.js', 'tools.js', 'aimcore.js', 'rifle.js', 'maps.js', 'level.js', 'fight.js', 'body.js', 'scene.js', 'sound.js', 'aim.js']) {
  const tag = '<script src="' + file + '"></script>';
  if (!html.includes(tag)) throw new Error(file + ' introuvable dans index.html');
  html = html.replace(tag, () => '<script>\n' + fs.readFileSync(file, 'utf8').replace('__ARENA__', arenaVersion) + '</script>');
}
html = html.replaceAll('arena/saltworks.webp', 'arena/saltworks.webp?v=' + arenaVersion);
html = html.replace('href="icons/apple-touch-icon.png"', () => 'href="data:image/png;base64,' + fs.readFileSync('icons/apple-touch-icon.png', 'base64') + '"');
const sw = fs.readFileSync('sw.js', 'utf8');
const hash = createHash('sha256').update(html).update(sw).digest('hex').slice(0, 12);
fs.mkdirSync('public/icons', {recursive:true});
fs.writeFileSync('public/index.html', html);
fs.writeFileSync('public/sw.js', sw.replace('__BUILD__', hash));
fs.copyFileSync('manifest.webmanifest', 'public/manifest.webmanifest');
fs.mkdirSync('public/corps', {recursive:true});
for (const f of fs.readdirSync('corps')) fs.copyFileSync('corps/' + f, 'public/corps/' + f);
fs.cpSync('arena', 'public/arena', {recursive:true});
fs.cpSync('widget', 'public/widget', {recursive:true});
for (const f of fs.readdirSync('icons')) fs.copyFileSync('icons/' + f, 'public/icons/' + f);
fs.writeFileSync('public/_headers', '/sw.js\n  Cache-Control: no-cache\n/\n  Cache-Control: no-cache\n  X-Frame-Options: DENY\n  Referrer-Policy: same-origin\n  X-Content-Type-Options: nosniff\n');
