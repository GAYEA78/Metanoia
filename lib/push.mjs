// Notifications Web Push : clés VAPID créées au premier usage, message chiffré (RFC 8291).
const enc = new TextEncoder();
export const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; } return out; };
const EC = {name:'ECDH', namedCurve:'P-256'};

export async function vapid(db) {
  const get = () => db.prepare("SELECT value FROM meta WHERE key = 'vapid'").first();
  let row = await get();
  if (!row) {
    const pair = await crypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign', 'verify']);
    const value = JSON.stringify({pub:b64(await crypto.subtle.exportKey('raw', pair.publicKey)), jwk:await crypto.subtle.exportKey('jwk', pair.privateKey)});
    await db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('vapid', ?)").bind(value).run();
    row = await get();
  }
  return JSON.parse(row.value);
}

async function hkdf(salt, ikm, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF', hash:'SHA-256', salt, info}, key, len * 8));
}
export async function encrypt(text, p256dh, auth, fixed) {
  const ua = un64(p256dh), pair = fixed?.pair || await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const salt = fixed?.salt || crypto.getRandomValues(new Uint8Array(16));
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH', public:uaKey}, pair.privateKey, 256));
  const ikm = await hkdf(un64(auth), shared, join(enc.encode('WebPush: info\0'), ua, as), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv:nonce}, aes, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, as.length]), as, body);
}

export const PUSH_HOSTS = /(^|\.)(googleapis\.com|push\.apple\.com|mozilla\.com|mozaws\.net|notify\.windows\.com)$/;
export async function send(db, sub, message, subject) {
  const {pub, jwk} = await vapid(db), url = new URL(sub.endpoint);
  const part = o => b64(enc.encode(JSON.stringify(o)));
  const unsigned = part({typ:'JWT', alg:'ES256'}) + '.' + part({aud:url.origin, exp:Math.floor(Date.now() / 1000) + 43200, sub:subject});
  const key = await crypto.subtle.importKey('jwk', jwk, {name:'ECDSA', namedCurve:'P-256'}, false, ['sign']);
  const sig = b64(await crypto.subtle.sign({name:'ECDSA', hash:'SHA-256'}, key, enc.encode(unsigned)));
  const res = await fetch(sub.endpoint, {method:'POST', signal:AbortSignal.timeout(10000),
    headers:{Authorization:'vapid t=' + unsigned + '.' + sig + ', k=' + pub, 'Content-Encoding':'aes128gcm', 'Content-Type':'application/octet-stream', TTL:'1800', Urgency:'high'},
    body:await encrypt(JSON.stringify(message), sub.keys.p256dh, sub.keys.auth)});
  if (res.status === 404 || res.status === 410) await db.prepare('DELETE FROM subs WHERE endpoint = ?').bind(sub.endpoint).run();
  return res.ok;
}
export const subject = env => 'https://' + (env.PUBLIC_HOST || env.ACCESS_TEAM || 'example.com');

export async function deliver(db, env, now = Date.now()) {
  const {results} = await db.prepare('SELECT user, json FROM reminders WHERE next <= ?').bind(now).all();
  for (const row of results) {
    const list = JSON.parse(row.json), rest = list.filter(r => r.at > now);
    // On avance d'abord : un envoi raté ne doit pas se répéter toutes les cinq minutes.
    const upd = await db.prepare('UPDATE reminders SET next = ?, json = ? WHERE user = ? AND json = ?').bind(rest[0]?.at ?? null, JSON.stringify(rest), row.user, row.json).run();
    if (!upd.meta.changes) continue;
    const due = list.filter(r => r.at <= now && r.until > now).slice(-3);
    if (!due.length) continue;
    const subs = await db.prepare('SELECT json FROM subs WHERE user = ?').bind(row.user).all();
    await Promise.allSettled(subs.results.flatMap(s => due.map(r => send(db, JSON.parse(s.json), {title:r.title, body:r.body, url:r.url, tag:r.tag}, subject(env)))));
  }
}
