// Deux fournisseurs d'IA qui se relaient : Groq (rapide, limité à la minute) et Workers AI de Cloudflare (limité à la journée).
const plain = {chat_template_kwargs:{enable_thinking:false}};

async function groq(env, model, o) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method:'POST', signal:AbortSignal.timeout(o.wait),
    headers:{Authorization:'Bearer ' + env.GROQ_API_KEY, 'Content-Type':'application/json'},
    body:JSON.stringify({model, max_completion_tokens:o.max, ...(o.json ? {response_format:{type:'json_object'}} : {}),
      ...(model.startsWith('openai/gpt-oss') ? {reasoning_effort:o.effort} : {}), messages:o.messages})
  });
  if (!response.ok) throw {status:response.status === 429 || response.status === 413 ? 429 : 502};
  return (await response.json()).choices?.[0]?.message?.content;
}
async function cloudflare(env, model, o) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no({status:504}), o.wait); });
  try {
    const r = await Promise.race([env.AI.run(model, {messages:o.messages, max_tokens:o.max, ...(o.json && model.includes('gpt-oss') ? {response_format:{type:'json_object'}} : {}), ...(model.includes('gpt-oss') ? {reasoning_effort:o.effort} : plain)}), late]);
    // Selon le modèle, la réponse arrive sous l'une de ces trois formes.
    return r?.choices?.[0]?.message?.content || (typeof r?.response === 'object' && r.response ? JSON.stringify(r.response) : r?.response) || (r?.output || []).flatMap(x => x.type === 'message' ? x.content || [] : []).map(c => c.text || '').join('');
  } catch (e) {
    if (e?.status === 504) throw e;
    // Quota du jour épuisé ou modèle surchargé : ce n'est pas la faute du texte envoyé.
    throw {status:/neuron|capacity|limit|3040|3036|4006|429/i.test(e?.message || '') ? 429 : 502};
  } finally { clearTimeout(timer); }
}
function parse(text) {
  const s = String(text || ''), from = s.indexOf('{'), to = s.lastIndexOf('}');
  const v = JSON.parse(from >= 0 && to > from ? s.slice(from, to + 1) : s);
  if (!v || typeof v !== 'object') throw new Error('json');
  return v;
}
// route : ['groq:modèle', 'cf:modèle', …], essayés dans l'ordre. rescue : que faire d'une réponse hors format.
export async function chat(env, route, {system, user, image = '', max = 1500, effort = 'low', json = true, wait = 25000, rescue = null}) {
  const text = typeof user === 'string' ? user : JSON.stringify(user);
  const o = {max, effort, json, wait, messages:[{role:'system', content:system}, {role:'user', content:image ? [{type:'text', text}, {type:'image_url', image_url:{url:image}}] : text}]};
  let status = 503;
  for (const step of route) {
    const cf = step.startsWith('cf:'), model = step.slice(step.indexOf(':') + 1);
    if (cf ? typeof env.AI?.run !== 'function' : !env.GROQ_API_KEY) continue;
    try {
      const out = await (cf ? cloudflare : groq)(env, model, o);
      if (json) {
        try { return parse(out); }
        // Le modèle a répondu en texte libre : mieux vaut cette réponse que rien.
        catch (e) { if (rescue && /^[^{]/.test(String(out || '').trim()) && String(out).length > 30) return rescue(String(out)); throw e; }
      }
      if (String(out || '').trim()) return String(out);
      throw {status:502};
    } catch (e) {
      const now = e?.status || (e?.name === 'TimeoutError' ? 504 : 502);
      if (status !== 429) status = now;
      console.warn('ia', model, now);
    }
  }
  throw {status};
}
export const hasModel = env => !!env.GROQ_API_KEY || typeof env.AI?.run === 'function';
