// Données : une ligne par personne, un instantané par jour, images, textes de cours, abonnements.
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS states (user TEXT PRIMARY KEY, version INTEGER NOT NULL, json TEXT NOT NULL, updated TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS history (user TEXT NOT NULL, day TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (user, day))',
  'CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, user TEXT NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL)',
  'CREATE TABLE IF NOT EXISTS texts (user TEXT NOT NULL, chapter TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (user, chapter))',
  'CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, user TEXT NOT NULL, json TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS reminders (user TEXT PRIMARY KEY, next INTEGER, json TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
];
let ready = null, readyFor = null;
export function open(db) {
  if (readyFor !== db) {
    readyFor = db;
    ready = db.batch(SCHEMA.map(s => db.prepare(s))).catch(e => { readyFor = null; throw e; });
  }
  return ready;
}

export const MAX_STATE = 1800000;
export const readState = (db, user) => db.prepare('SELECT version, json FROM states WHERE user = ?').bind(user).first();
// Écrit seulement si personne n'a écrit entre-temps. Renvoie la nouvelle version, ou 0 en cas de conflit.
export async function writeState(db, user, base, json, now = new Date()) {
  const iso = now.toISOString(), day = iso.slice(0, 10);
  if (!base) {
    const r = await db.prepare('INSERT OR IGNORE INTO states (user, version, json, updated) VALUES (?, 1, ?, ?)').bind(user, json, iso).run();
    return r.meta.changes ? 1 : 0;
  }
  // Le premier enregistrement du jour garde la version de la veille, pendant 30 jours.
  const old = new Date(now.getTime() - 30 * 864e5).toISOString().slice(0, 10);
  const r = await db.batch([
    db.prepare('INSERT OR IGNORE INTO history (user, day, json) SELECT user, ?, json FROM states WHERE user = ? AND version = ?').bind(day, user, base),
    db.prepare('UPDATE states SET version = version + 1, json = ?, updated = ? WHERE user = ? AND version = ?').bind(json, iso, user, base),
    db.prepare('DELETE FROM history WHERE user = ? AND day < ?').bind(user, old)
  ]);
  return r[1].meta.changes ? base + 1 : 0;
}
