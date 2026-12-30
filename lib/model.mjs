// Les IA qui se relaient. Quand l'une a épuisé son quota, répond mal ou pas du tout, la suivante prend le relais dans la même demande.
//   groq    Groq, gratuit, limité à la minute et à la journée, modèle par modèle
//   cf      Workers AI de Cloudflare, gratuit, limité à la journée pour tout le compte
//   gemini  Google AI Studio, gratuit ; Google peut lire et réutiliser ce qu'il reçoit
//   free    modèles gratuits d'OpenRouter ; certains hébergeurs réutilisent ce qu'ils reçoivent
//   paid    OpenRouter payant, quelques millièmes de dollar par réponse, seulement si OPENROUTER_PAID vaut 1
// Une IA épuisée se repose jusqu'à l'heure de son retour, notée dans la table meta : personne n'attend une IA qui dira non.
const plain = {chat_template_kwargs:{enable_thinking:false}};
const ROUTER = 'https://openrouter.ai/api/v1/chat/completions';
const NAMES = {groq:'Groq', cf:'Cloudflare', gemini:'Google Gemini', free:'OpenRouter', paid:'OpenRouter +'};
const provider = step => step.slice(0, step.indexOf(':')), modelOf = step => step.slice(step.indexOf(':') + 1);
const paid = env => !!env.OPENROUTER_API_KEY && /^(1|true|yes|oui|on)$/i.test(String(env.OPENROUTER_PAID || '').trim());
const usable = (env, p) => p === 'cf' ? typeof env.AI?.run === 'function' : p === 'groq' ? !!env.GROQ_API_KEY : p === 'gemini' ? !!env.GEMINI_API_KEY : p === 'free' ? !!env.OPENROUTER_API_KEY : p === 'paid' ? paid(env) : false;

// Les renforts, dans l'ordre : gratuits et discrets, puis gratuits qui réutilisent les données, puis payant.
// secret : rien ne part chez une IA qui réutilise ce qu'elle reçoit.
export function backups(env, {image = false, secret = false} = {}) {
  const gemini = secret ? [] : ['gemini:' + (env.GEMINI_MODEL || 'gemini-3.8-flash'), 'gemini:gemini-3.5-flash-lite'];
  const free = [...(secret ? [] : ['free:' + (env.OPENROUTER_MODEL || 'nvidia/nemotron-3.5-super-vl:free')]), 'free:openrouter/free'];
  return [...(image ? [] : ['groq:qwen/qwen3.8-27b']), ...gemini, ...free, 'paid:' + (image ? 'google/gemini-3.5-flash-lite' : 'openai/gpt-oss-120b')];
}

// ---------- repos ----------
const DAY = 864e5, notes = new WeakMap();
const memo = env => { const k = env.DB || env; if (!notes.has(k)) notes.set(k, {read:0, map:new Map()}); return notes.get(k); };
export const forgetRests = env => notes.delete(env.DB || env);
async function rests(env, fresh = false) {
  const m = memo(env), now = Date.now();
  if (env.DB && (fresh || now - m.read > 15000)) try {
    const {results} = await env.DB.prepare("SELECT key, value FROM meta WHERE key LIKE 'ia:%'").all();
    for (const r of results) { const [until, why] = String(r.value).split('|'), slot = r.key.slice(3); if (+until > (m.map.get(slot)?.until || 0)) m.map.set(slot, {until:+until, why}); }
    m.read = now;
  } catch {}
  for (const [k, v] of m.map) if (v.until <= now) m.map.delete(k);
  return m.map;
}
async function rest(env, slot, ms, why) {
  const until = Date.now() + Math.max(2000, Math.min(ms, DAY * 1.1)); memo(env).map.set(slot, {until, why});
  if (env.DB && ms > 20000) await env.DB.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind('ia:' + slot, until + '|' + why).run().catch(() => {});
}
async function wake(env, step) {
  const m = memo(env).map, slots = [step, provider(step)]; if (!slots.some(s => m.has(s))) return;
  slots.forEach(s => m.delete(s)); if (env.DB) await env.DB.prepare('DELETE FROM meta WHERE key IN (?, ?)').bind(...slots.map(s => 'ia:' + s)).run().catch(() => {});
}
// Combien de réponses chaque IA a données aujourd'hui (heure universelle).
async function count(env, p) {
  if (!env.DB) return; const day = new Date().toISOString().slice(0, 10);
  await env.DB.prepare("INSERT INTO meta (key, value) VALUES (?1, ?2 || '|1') ON CONFLICT (key) DO UPDATE SET value = ?2 || '|' || (CASE WHEN substr(value, 1, 10) = ?2 THEN CAST(substr(value, 12) AS INTEGER) + 1 ELSE 1 END)").bind('iaok:' + p, day).run().catch(() => {});
}
const utcMidnight = () => DAY - Date.now() % DAY + 60000;
// Cloudflare rend parfois son quota avec du retard : dans les trois premières heures du jour, on redemande toutes les vingt minutes au lieu de perdre la journée.
const cfBack = () => Date.now() % DAY < 3 * 36e5 ? 12e5 : utcMidnight();
const pacificMidnight = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', {timeZone:'America/Los_Angeles', hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).format(Date.now()).split(':').map(Number); return DAY - (h * 60 + m) * 60000 + 60000; };
const span = s => { let t = 0; for (const [, n, u] of String(s).matchAll(/([\d.]+)\s*(ms|h|m|s)/g)) t += +n * ({ms:1, s:1000, m:60000, h:36e5})[u]; return t; };
// Quand revenir : ce que dit le fournisseur, sinon une demi-minute.
function pause(p, headers, body) {
  if (p === 'gemini') { if (/PerDay|per day/i.test(body)) return pacificMidnight(); const d = /"retryDelay"\s*:\s*"([\d.]+)s"/.exec(body); if (d) return +d[1] * 1000 + 1000; }
  if (p === 'free' || p === 'paid') { const at = +headers.get('x-ratelimit-reset'); if (at > Date.now()) return at - Date.now() + 1000; if (/per-day/i.test(body)) return utcMidnight(); }
  const after = headers.get('retry-after'); if (after && +after >= 0) return +after * 1000 + 1000;
  const said = /try again in ([\dhms.\s]+)/i.exec(body); return said && span(said[1]) + 1000 || 30000;
}

// ---------- appels ----------
// Groq, Gemini et OpenRouter parlent la même langue ; chaque erreur dit qui se repose et combien de temps.
async function http(env, step, o) {
  const p = provider(step), model = modelOf(step), oss = model.includes('gpt-oss'), think = o.effort || 'low';
  const url = p === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : p === 'gemini' ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' : ROUTER;
  const key = p === 'groq' ? env.GROQ_API_KEY : p === 'gemini' ? env.GEMINI_API_KEY : env.OPENROUTER_API_KEY;
  // Gemini et les modèles d'OpenRouter comptent leur réflexion dans la longueur permise.
  const room = o.max + (think === 'medium' ? 8000 : 4000);
  const body = {model, messages:o.messages, ...(o.json ? {response_format:{type:'json_object'}} : {}),
    ...(p === 'groq' ? {max_completion_tokens:o.max, ...(oss ? {reasoning_effort:think} : {})}
      : p === 'gemini' ? {max_tokens:room, reasoning_effort:think}
      : {max_tokens:room, reasoning:{effort:think}, ...(o.secret || p === 'paid' ? {provider:{data_collection:'deny'}} : {})})};
  const r = await fetch(url, {method:'POST', signal:AbortSignal.timeout(o.time), headers:{Authorization:'Bearer ' + String(key).trim(), 'Content-Type':'application/json'}, body:JSON.stringify(body)});
  const raw = r.ok ? '' : await r.text().catch(() => ''), data = r.ok ? await r.json() : null;
  // OpenRouter annonce parfois l'erreur de l'hébergeur dans une réponse 200.
  const status = r.ok ? data?.error ? +data.error.code || 502 : 200 : r.status, said = raw || (data?.error ? JSON.stringify(data.error) : '');
  if (status === 200) { const c = data?.choices?.[0]?.message?.content; return typeof c === 'string' ? c : (Array.isArray(c) ? c : []).map(x => x.text || '').join(''); }
  // Texte trop long pour ce modèle : il n'est pas épuisé, le suivant s'en charge.
  if (status === 413) throw {status:429, big:true};
  if (status === 401 || status === 403 || (status === 400 && /api.?key/i.test(said))) throw {status:502, slot:p, ms:18e5, why:'key'};
  if (status === 402) throw {status:429, slot:p, ms:36e5, why:'credit'};
  if (status === 429) {
    // Un hébergeur gratuit saturé n'épuise pas tout OpenRouter ; la limite du compte, si.
    const whole = p === 'paid' || (p === 'free' && (r.headers.get('x-ratelimit-reset') || /free-models-per/i.test(said)));
    const ms = pause(p, r.headers, said); throw {status:429, slot:whole ? p : step, ms, why:ms > 12e4 ? 'day' : 'busy'};
  }
  if (status === 404) throw {status:502, slot:step, ms:216e5, why:'gone'};
  throw {status:502, ...(status >= 500 ? {slot:step, ms:8000, why:'busy'} : {})};
}
async function cloudflare(env, step, o) {
  const model = modelOf(step); let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no({status:504}), o.time); });
  try {
    const r = await Promise.race([env.AI.run(model, {messages:o.messages, max_tokens:o.max, ...(o.json && model.includes('gpt-oss') ? {response_format:{type:'json_object'}} : {}), ...(model.includes('gpt-oss') ? {reasoning_effort:o.effort} : plain)}), late]);
    // Selon le modèle, la réponse arrive sous l'une de ces trois formes.
    return r?.choices?.[0]?.message?.content || (typeof r?.response === 'object' && r.response ? JSON.stringify(r.response) : r?.response) || (r?.output || []).flatMap(x => x.type === 'message' ? x.content || [] : []).map(c => c.text || '').join('');
  } catch (e) {
    if (e?.status === 504) throw e;
    const m = String(e?.message || '');
    // Quota du jour épuisé : tous les modèles de Cloudflare se reposent jusqu'à minuit, heure universelle.
    if (/neuron|daily|3036|4006/i.test(m)) throw {status:429, slot:'cf', ms:cfBack(), why:'day'};
    if (/capacity|limit|3040|429/i.test(m)) throw {status:429, slot:step, ms:6000, why:'busy'};
    throw {status:502};
  } finally { clearTimeout(timer); }
}
function parse(text) {
  const s = String(text || '').replace(/^\s*<think>[\s\S]*?<\/think>/i, ''), from = s.indexOf('{'), to = s.lastIndexOf('}');
  const v = JSON.parse(from >= 0 && to > from ? s.slice(from, to + 1) : s);
  if (!v || typeof v !== 'object') throw new Error('json');
  return v;
}
// route : ['groq:modèle', 'cf:modèle', …], essayés dans l'ordre, puis les renforts sauf si more vaut false.
// rescue : que faire d'une réponse hors format. secret : texte intime, jamais envoyé à une IA qui réutilise les données.
// hide : champs de user retirés avant l'envoi à une telle IA. ok : dit si une réponse est utilisable, sinon la suivante est essayée.
export async function chat(env, route, {system, user, image = '', max = 1500, effort = 'low', json = true, wait = 25000, rescue = null, more = true, secret = false, hide = [], ok = null, force = false}) {
  const text = u => typeof u === 'string' ? u : JSON.stringify(u);
  const messages = u => [{role:'system', content:system}, {role:'user', content:image ? [{type:'text', text:text(u)}, {type:'image_url', image_url:{url:image}}] : text(u)}];
  const full = messages(user), shy = hide.length && user && typeof user === 'object' ? messages(Object.fromEntries(Object.entries(user).filter(([k]) => !hide.includes(k)))) : full;
  const steps = [...new Set(more ? [...route, ...backups(env, {image:!!image, secret})] : route)].filter(s => usable(env, provider(s)));
  const end = Date.now() + (wait > 55000 ? wait * 1.3 : Math.min(wait * 1.7 + 8000, 70000)), late = [];
  let status = 503, back = 0;
  const attempt = async step => {
    const p = provider(step), time = Math.min(wait, end - Date.now()), o = {max, effort, json, secret, time, messages:p === 'gemini' || p === 'free' ? shy : full};
    try {
      let out = await (p === 'cf' ? cloudflare : http)(env, step, o);
      if (json) {
        try { out = parse(out); }
        // Le modèle a répondu en texte libre : mieux vaut cette réponse que rien.
        catch (e) { if (rescue && /^[^{]/.test(String(out || '').trim()) && String(out).length > 30) out = rescue(String(out)); else throw e; }
      } else { out = String(out || '').replace(/^\s*<think>[\s\S]*?<\/think>/i, ''); if (!out.trim()) throw {status:502}; }
      // Un JSON correct mais vide ne sert à rien : au suivant.
      if (ok && !ok(out)) throw {status:502};
      await Promise.all([count(env, p), force ? wake(env, step) : null]);
      return {out};
    } catch (e) {
      const slow = e?.name === 'TimeoutError' || e?.status === 504, now = slow ? 504 : e?.status || 502;
      if (e?.slot) await rest(env, e.slot, e.ms, e.why); else if (slow) await rest(env, step, 60000, 'slow');
      if (e?.slot && e.why === 'busy' || slow) late.push(step);
      if (status !== 429) status = now;
      console.warn('ia', step, now, e?.why || '');
      return null;
    }
  };
  const tired = await rests(env), asleep = step => { const a = tired.get(step), b = tired.get(provider(step)), r = !a || b && b.until > a.until ? b : a; return r && r.until > Date.now() ? r : null; };
  for (const step of steps) {
    if (end - Date.now() < 3000) break;
    const r = force ? null : asleep(step);
    if (r) { status = 429; if (r.why === 'busy' || r.why === 'slow') late.push(step); continue; }
    const done = await attempt(step); if (done) return done.out;
  }
  // Personne n'a répondu : on attend quelques secondes la première qui revient, plutôt que de renoncer.
  const next = [...new Set(late)].map(step => ({step, until:asleep(step)?.until || 0})).sort((a, b) => a.until - b.until);
  for (const {step, until} of force ? [] : next.slice(0, 2)) {
    const soon = until - Date.now(), slow = asleep(step)?.why === 'slow'; if (!slow && soon > 9000 || end - Date.now() < (slow ? 0 : Math.max(0, soon)) + 4000) continue;
    if (!slow && soon > 0) await new Promise(ok => setTimeout(ok, soon));
    const done = await attempt(step); if (done) return done.out;
  }
  for (const step of steps) { const r = asleep(step); if (r && (!back || r.until < back)) back = r.until; }
  throw {status, ...(status === 429 && back ? {until:back} : {})};
}
export const hasModel = env => ['groq', 'cf', 'gemini', 'free'].some(p => usable(env, p));

// ---------- état, pour les réglages ----------
const SHOWN = env => ({groq:['groq:' + (env.ASK_MODEL || 'openai/gpt-oss-120b'), 'groq:openai/gpt-oss-20b', 'groq:qwen/qwen3.8-27b'], cf:['cf:@cf/openai/gpt-oss-120b', 'cf:@cf/openai/gpt-oss-20b'], ...Object.fromEntries(['gemini', 'free', 'paid'].map(p => [p, backups(env).filter(s => provider(s) === p)]))});
export async function engines(env) {
  const tired = await rests(env, true), day = new Date().toISOString().slice(0, 10), used = {};
  if (env.DB) try { (await env.DB.prepare("SELECT key, value FROM meta WHERE key LIKE 'iaok:%'").all()).results.forEach(r => { const [d, n] = r.value.split('|'); if (d === day) used[r.key.slice(5)] = +n; }); } catch {}
  return Object.entries(SHOWN(env)).map(([id, steps]) => {
    const own = tired.get(id), each = steps.map(s => tired.get(s)).filter(r => r && r.why !== 'busy' && r.why !== 'slow'), all = own || (each.length === steps.length ? each.sort((a, b) => a.until - b.until)[0] : null);
    return {id, name:NAMES[id], state:!usable(env, id) ? 'off' : !all ? 'ready' : ['key', 'credit', 'gone'].includes(all.why) ? all.why : 'rest', ...(all && usable(env, id) ? {until:all.until} : {}), today:used[id] || 0};
  });
}
// Une vraie petite question à chaque IA branchée : dit tout de suite si une clé marche.
export async function ping(env) {
  const said = {};
  await Promise.all(Object.entries(SHOWN(env)).filter(([p]) => usable(env, p)).map(async ([p, steps]) => {
    for (const step of p === 'groq' || p === 'cf' ? [...steps].reverse().slice(0, 2) : steps) try { await chat(env, [step], {system:'Reply in JSON only: {"ok":true}', user:'Are you there?', max:400, wait:15000, more:false, force:true}); said[p] = 'ok'; break; } catch (e) { said[p] = e?.status === 504 ? 'slow' : 'no'; }
  }));
  return (await engines(env)).map(x => ({...x, ...(said[x.id] ? {said:said[x.id]} : {})}));
}
