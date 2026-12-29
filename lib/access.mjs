// Identité : jeton signé par Cloudflare Access. Sans jeton valide, l'API refuse.
let keys = null, keysAt = 0;
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const json = s => JSON.parse(new TextDecoder().decode(bytes(s)));

async function certs(team, force) {
  if (!force && keys && Date.now() - keysAt < 3600e3) return keys;
  const res = await fetch('https://' + team + '/cdn-cgi/access/certs');
  if (!res.ok) throw new Error('certs');
  keys = (await res.json()).keys; keysAt = Date.now();
  return keys;
}

export async function identify(request, env) {
  const host = new URL(request.url).hostname;
  if (env.DEV_USER && (host === 'localhost' || host === '127.0.0.1')) return env.DEV_USER;
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return null;
  const cookie = /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(request.headers.get('cookie') || '');
  const token = request.headers.get('cf-access-jwt-assertion') || cookie?.[1];
  if (!token) return null;
  try {
    const [h, p, s] = token.split('.'), head = json(h), claims = json(p);
    if (head.alg !== 'RS256') return null;
    const find = list => list.find(k => k.kid === head.kid);
    const jwk = find(await certs(env.ACCESS_TEAM)) || find(await certs(env.ACCESS_TEAM, true));
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', {kty:jwk.kty, n:jwk.n, e:jwk.e, alg:'RS256', ext:true}, {name:'RSASSA-PKCS1-v1_5', hash:'SHA-256'}, false, ['verify']);
    if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(s), new TextEncoder().encode(h + '.' + p))) return null;
    const now = Date.now() / 1000, aud = [].concat(claims.aud || []);
    if (!aud.includes(env.ACCESS_AUD) || claims.iss !== 'https://' + env.ACCESS_TEAM || !(claims.exp > now) || claims.nbf > now + 60) return null;
    return (claims.email || '').toLowerCase() || null;
  } catch { return null; }
}
// When he last signed in, from the token identify() has just checked.
export function signedAt(request) { const t = request.headers.get('cf-access-jwt-assertion') || /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(request.headers.get('cookie') || '')?.[1]; try { return +json(t.split('.')[1]).iat || 0; } catch { return 0; } }
export const resetKeys = () => { keys = null; };
