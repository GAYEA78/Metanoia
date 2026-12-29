// Recherche par le sens : chaque passage reçoit une empreinte (Workers AI, bge-m3) rangée dans Vectorize.
// Tout est facultatif : sans index ou en cas de panne, la recherche par mots continue seule.
import Core from '../core.js';

const MODEL = '@cf/baai/bge-m3', WINDOW = 1300;
export const hasVectors = env => typeof env.VECTORS?.query === 'function' && typeof env.AI?.run === 'function';
const spaces = new Map();
// Un espace par personne, sans y écrire son adresse e-mail.
async function space(user) {
  if (!spaces.has(user)) spaces.set(user, [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('aronastan:' + user)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join(''));
  return spaces.get(user);
}
const soon = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('délai')), ms); })]).finally(() => clearTimeout(t)); };
const embed = async (env, text, ms) => { const r = await soon(env.AI.run(MODEL, {text}), ms); if (!Array.isArray(r?.data) || r.data.length !== text.length) throw new Error('empreinte'); return r.data; };

// Les petits passages voisins sont réunis ; l'empreinte porte le numéro du premier.
export function windows(rows) {
  const out = []; let cur = null;
  for (const r of rows) {
    if (Core.isToc(r.body)) { cur = null; continue; }
    const body = Core.tidy(r.body).replace(/^\[[^\]]{1,60}, continued\] /, '').replace(/\s+/g, ' ');
    if (!cur || cur.text.length > 500 || cur.text.length + body.length > WINDOW) out.push(cur = {id:r.id, text:''});
    cur.text += (cur.text ? '\n' : '') + body.slice(0, 2400);
  }
  return out;
}
export async function indexPart(env, user, doc, first, last) {
  const rows = (await env.DB.prepare('SELECT id, body FROM chunks WHERE user = ? AND doc = ? AND n BETWEEN ? AND ? ORDER BY n').bind(user, doc, first, last).all()).results, list = windows(rows), namespace = await space(user);
  for (let i = 0; i < list.length; i += 20) {
    const some = list.slice(i, i + 20), values = await embed(env, some.map(w => w.text), 25000);
    await env.VECTORS.upsert(some.map((w, j) => ({id:String(w.id), namespace, values:values[j]})));
  }
}
// Renvoie les identifiants de passages, du plus proche au moins proche.
export async function similar(env, user, texts) {
  if (!hasVectors(env)) return [];
  try {
    const values = await embed(env, texts, 4000), namespace = await space(user), best = new Map();
    const all = await soon(Promise.all(values.map(v => env.VECTORS.query(v, {topK:12, namespace}))), 4000);
    all.forEach(r => (r?.matches || []).forEach((m, i) => { const near = m.score - i * 0.004; if (m.score >= 0.5 && near > (best.get(+m.id) || 0)) best.set(+m.id, near); }));
    return [...best].map(([id, score]) => ({id, score})).sort((a, b) => b.score - a.score).slice(0, 14);
  } catch (e) { console.warn('sens', e?.message); return []; }
}
export async function forget(env, user, doc) {
  if (typeof env.VECTORS?.deleteByIds !== 'function') return;
  try {
    const ids = (await env.DB.prepare('SELECT id FROM chunks WHERE user = ? AND doc = ?').bind(user, doc).all()).results.map(r => String(r.id));
    for (let i = 0; i < ids.length; i += 500) await env.VECTORS.deleteByIds(ids.slice(i, i + 500));
  } catch (e) { console.warn('oubli', e?.message); }
}
