// The places of Valorant's maps: read once a week from the public list, kept in the database. The last good copy is used when the list does not answer.
import Maps from '../maps.js';
const KEY = 'valmaps', WEEK = 7 * 864e5; let failed = 0;
export async function valMaps(env) {
  let old = null; try { old = JSON.parse((await env.DB.prepare('SELECT value FROM meta WHERE key = ?').bind(KEY).first())?.value || 'null'); } catch {}
  if (!Maps.valid(old?.v)) old = null;
  if (old && Date.now() - old.t < WEEK || Date.now() - failed < 6e5) return old?.v || [];
  try {
    const r = await fetch(Maps.SRC, {headers:{Accept:'application/json', 'User-Agent':'Aronastan (personal)'}, signal:AbortSignal.timeout(8000)}); if (!r.ok) throw new Error('status ' + r.status);
    const v = Maps.tidy(await r.json()); if (v.length < 5) throw new Error('too few maps');
    await env.DB.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(KEY, JSON.stringify({t:Date.now(), v})).run(); return v;
  } catch (e) { failed = Date.now(); console.warn('maps', e?.message); return old?.v || []; }
}
// What the teacher needs: the exact names, for the maps the lesson is about, or for those played now.
export const namesFor = (list, text) => { const said = list.filter(m => new RegExp('(?:^|[^\\p{L}])' + m.n + '(?![\\p{L}])', 'iu').test(text)), one = said.length ? null : Maps.guess(text, list); return Object.fromEntries((said.length ? said : one ? [one] : list.filter(m => Maps.POOL.includes(m.n))).slice(0, 7).map(m => [m.n, m.p.map(p => p[0])])); };
