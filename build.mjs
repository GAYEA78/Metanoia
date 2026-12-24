// Copie l'application dans public/ : core.js est intégré à la page, le service worker reçoit l'empreinte de la version.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const core = fs.readFileSync('core.js', 'utf8'), tag = '<script src="core.js"></script>';
let html = fs.readFileSync('index.html', 'utf8');
if (!html.includes(tag)) throw new Error('core.js introuvable dans index.html');
html = html.replace(tag, () => '<script>\n' + core + '</script>');
html = html.replace('href="icons/apple-touch-icon.png"', () => 'href="data:image/png;base64,' + fs.readFileSync('icons/apple-touch-icon.png', 'base64') + '"');
const sw = fs.readFileSync('sw.js', 'utf8');
const hash = createHash('sha256').update(html).update(sw).digest('hex').slice(0, 12);
fs.mkdirSync('public/icons', {recursive:true});
fs.writeFileSync('public/index.html', html);
fs.writeFileSync('public/sw.js', sw.replace('__BUILD__', hash));
fs.copyFileSync('manifest.webmanifest', 'public/manifest.webmanifest');
for (const f of fs.readdirSync('icons')) fs.copyFileSync('icons/' + f, 'public/icons/' + f);
fs.writeFileSync('public/_headers', '/sw.js\n  Cache-Control: no-cache\n/\n  Cache-Control: no-cache\n  X-Frame-Options: DENY\n  Referrer-Policy: same-origin\n  X-Content-Type-Options: nosniff\n');
