// Données : une ligne par personne, un instantané par jour, images, textes de cours, abonnements.
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS states (user TEXT PRIMARY KEY, version INTEGER NOT NULL, json TEXT NOT NULL, updated TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS history (user TEXT NOT NULL, day TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (user, day))',
  'CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, user TEXT NOT NULL, type TEXT NOT NULL, data BLOB NOT NULL)',
  'CREATE TABLE IF NOT EXISTS texts (user TEXT NOT NULL, chapter TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (user, chapter))',
  'CREATE TABLE IF NOT EXISTS subs (endpoint TEXT PRIMARY KEY, user TEXT NOT NULL, json TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS reminders (user TEXT PRIMARY KEY, next INTEGER, json TEXT NOT NULL)',
  // Liens de lecture seule des widgets (empreinte seulement) et indices de préparation affichés dessus.
  'CREATE TABLE IF NOT EXISTS links (hash TEXT PRIMARY KEY, user TEXT NOT NULL, created TEXT NOT NULL, seen TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS scores (user TEXT PRIMARY KEY, json TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, user TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL, ready INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, locked INTEGER NOT NULL DEFAULT 0)',
  // The private page: its entries, and one line with the PIN (salted hash), the open session and the next notifications.
  'CREATE TABLE IF NOT EXISTS mind (user TEXT NOT NULL, id TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (user, id))',
  'CREATE TABLE IF NOT EXISTS mind_set (user TEXT PRIMARY KEY, salt TEXT NOT NULL, pin TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, wait INTEGER NOT NULL DEFAULT 0, token TEXT, until INTEGER NOT NULL DEFAULT 0, ask INTEGER, act INTEGER, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS pieces (file TEXT NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (file, n))',
  // The video of the day: channels and their videos (public), what he was given, the profiles he added, and when the next one is due.
  'CREATE TABLE IF NOT EXISTS channels (id TEXT PRIMARY KEY, name TEXT NOT NULL, about TEXT NOT NULL, lang TEXT NOT NULL, own INTEGER NOT NULL DEFAULT 0, checked INTEGER NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS videos (id TEXT PRIMARY KEY, channel TEXT NOT NULL, title TEXT NOT NULL, about TEXT NOT NULL, views INTEGER NOT NULL, made TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS videos_channel ON videos (channel)',
  'CREATE TABLE IF NOT EXISTS picks (user TEXT NOT NULL, video TEXT NOT NULL, day TEXT NOT NULL, title TEXT NOT NULL, channel TEXT NOT NULL, name TEXT NOT NULL, why TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (user, video))',
  'CREATE TABLE IF NOT EXISTS taste (user TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL, PRIMARY KEY (user, id))',
  'CREATE TABLE IF NOT EXISTS video_set (user TEXT PRIMARY KEY, tz TEXT NOT NULL, hour TEXT NOT NULL, next INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, profile TEXT NOT NULL, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
];
const LIBRARY = [
  // Documents de Aronai : fiche, extraits, et index plein texte tenu à jour par les déclencheurs.
  "CREATE TABLE IF NOT EXISTS docs (user TEXT NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, course TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', chars INTEGER NOT NULL DEFAULT 0, parts INTEGER NOT NULL DEFAULT 0, ready INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, PRIMARY KEY (user, id))",
  "CREATE TABLE IF NOT EXISTS chunks (id INTEGER PRIMARY KEY, user TEXT NOT NULL, doc TEXT NOT NULL, n INTEGER NOT NULL, loc TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, UNIQUE (user, doc, n))",
  "CREATE VIRTUAL TABLE IF NOT EXISTS library USING fts5(body, content='chunks', content_rowid='id', tokenize='unicode61 remove_diacritics 2')",
  'CREATE TRIGGER IF NOT EXISTS chunks_add AFTER INSERT ON chunks BEGIN INSERT INTO library(rowid, body) VALUES (new.id, new.body); END',
  "CREATE TRIGGER IF NOT EXISTS chunks_del AFTER DELETE ON chunks BEGIN INSERT INTO library(library, rowid, body) VALUES ('delete', old.id, old.body); END",
  "CREATE TRIGGER IF NOT EXISTS chunks_fix AFTER UPDATE OF body ON chunks BEGIN INSERT INTO library(library, rowid, body) VALUES ('delete', old.id, old.body); INSERT INTO library(rowid, body) VALUES (new.id, new.body); END",
  // Notes de lecture : une ligne par partie du document (c'est aussi la file d'attente), et le bilan du document entier.
  "CREATE TABLE IF NOT EXISTS reads (user TEXT NOT NULL, doc TEXT NOT NULL, total INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'lecture', claimed INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, summary TEXT NOT NULL DEFAULT '', data TEXT NOT NULL DEFAULT '{}', PRIMARY KEY (user, doc))",
  "CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, user TEXT NOT NULL, doc TEXT NOT NULL, part INTEGER NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, loc TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '', words TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0, sense INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, UNIQUE (user, doc, part))",
  "CREATE VIRTUAL TABLE IF NOT EXISTS notebook USING fts5(title, body, words, content='notes', content_rowid='id', tokenize='unicode61 remove_diacritics 2')",
  'CREATE TRIGGER IF NOT EXISTS notes_add AFTER INSERT ON notes BEGIN INSERT INTO notebook(rowid, title, body, words) VALUES (new.id, new.title, new.body, new.words); END',
  "CREATE TRIGGER IF NOT EXISTS notes_del AFTER DELETE ON notes BEGIN INSERT INTO notebook(notebook, rowid, title, body, words) VALUES ('delete', old.id, old.title, old.body, old.words); END",
  "CREATE TRIGGER IF NOT EXISTS notes_fix AFTER UPDATE OF body ON notes BEGIN INSERT INTO notebook(notebook, rowid, title, body, words) VALUES ('delete', old.id, old.title, old.body, old.words); INSERT INTO notebook(rowid, title, body, words) VALUES (new.id, new.title, new.body, new.words); END"
];
// À changer avec les tables : évite de tout revérifier à chaque démarrage.
const VERSION = '7';
let ready = null, readyFor = null;
export function open(db) {
  if (readyFor !== db) {
    readyFor = db;
    const run = async list => db.batch(list.map(s => db.prepare(s)));
    const known = async () => (await db.prepare("SELECT value FROM meta WHERE key = 'schema'").first())?.value === VERSION;
    // La bibliothèque se prépare à part : un souci de ce côté ne bloque jamais le planning.
    const library = async () => { await run(LIBRARY); await db.prepare("INSERT INTO meta (key, value) VALUES ('schema', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").bind(VERSION).run(); };
    ready = known().catch(() => false).then(ok => ok || run(SCHEMA).then(() => library().catch(e => { readyFor = null; console.error('bibliothèque', e?.message); })))
      .catch(e => { readyFor = null; throw e; });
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
