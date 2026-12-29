// Erasing a thing everywhere on the server: the text of lessons, files Aronai has read, attachments, profiles, past videos, private entries, and the daily copies kept for thirty days.
import Core from '../core.js';
import {dropDoc} from './docs.mjs';
import {dropFile} from './files.mjs';
import {forget} from './vectors.mjs';
import {unlocked} from './mind.mjs';

const list = (x, n = 400) => (Array.isArray(x) ? x : []).slice(0, n), text = (x, n) => typeof x === 'string' ? x.trim().slice(0, n) : '', ids = (x, n) => list(x, n).filter(v => typeof v === 'string' && /^[\w-]{1,64}$/.test(v));
export const words = x => list(x, 8).map(w => text(w, 60)).filter(w => w.replace(/[^\p{L}\p{N}]/gu, '').length > 1);
const json = x => { try { return JSON.parse(x) || {}; } catch { return {}; } };
const privately = async (db, user) => (await db.prepare('SELECT id, data FROM mind WHERE user = ?').bind(user).all()).results;

// What the server knows about it. Private entries are only counted.
export async function find(db, user, body) {
  const w = words(body.words), hit = Core.finder(w), topics = new Set(list(body.topics, 60).map(t => text(t, 120))); if (!w.length) return null;
  const docs = (await db.prepare("SELECT id, name, course, note FROM docs WHERE user = ? AND kind != 'chapitre'").bind(user).all()).results, out = docs.filter(d => hit(d.name, d.note, d.course) || topics.has(d.course)).map(d => ({id:d.id, name:d.name, sub:d.course || 'file Aronai has read'}));
  // Files that only speak of it inside: shown, never ticked for him.
  let inside = []; try { inside = (await db.prepare("SELECT DISTINCT c.doc FROM library l JOIN chunks c ON c.id = l.rowid WHERE library MATCH ? AND c.user = ? LIMIT 12").bind(w.map(x => '"' + x.replace(/"/g, ' ') + '"').join(' OR '), user).all()).results.map(r => r.doc); } catch {}
  for (const d of docs) if (inside.includes(d.id) && !out.some(o => o.id === d.id)) out.push({id:d.id, name:d.name, sub:'mentions it inside', off:true});
  const named = x => x.split('\n').filter(l => hit(l)).length, taste = (await db.prepare('SELECT id, name, body FROM taste WHERE user = ?').bind(user).all()).results.map(p => ({id:p.id, name:p.name, n:named(p.body)})).filter(p => p.n);
  return {docs:out.slice(0, 40), profiles:taste, videos:(await db.prepare('SELECT title, name FROM picks WHERE user = ?').bind(user).all()).results.filter(p => hit(p.title, p.name)).length, mind:(await privately(db, user)).filter(r => { const d = json(r.data); return hit(d.text, d.title, d.note, d.thought, d.answer, d.fair, ...list(d.files).map(f => f.name)); }).length};
}
export async function erase(env, db, user, body, token) {
  const w = words(body.words), hit = Core.finder(w); if (!w.length) return null; const done = {};
  const chapters = ids(body.chapters), docs = ids(body.docs, 60), files = ids(body.files, 120);
  for (const c of chapters) { await db.prepare('DELETE FROM texts WHERE user = ? AND chapter IN (?, ?)').bind(user, c, 'v-' + c).run(); await forget(env, user, 'ch-' + c); await dropDoc(db, user, 'ch-' + c).catch(() => {}); }
  for (const d of docs) { await forget(env, user, d); await dropDoc(db, user, d); }
  for (const f of files) await dropFile(db, user, f);
  if (body.profiles === true) for (const p of (await db.prepare('SELECT id, body FROM taste WHERE user = ?').bind(user).all()).results) { const kept = p.body.split('\n').filter(l => !hit(l)).join('\n'); if (kept !== p.body) await (kept.trim().length < 40 ? db.prepare('DELETE FROM taste WHERE user = ? AND id = ?').bind(user, p.id) : db.prepare('UPDATE taste SET body = ? WHERE user = ? AND id = ?').bind(kept, user, p.id)).run(); }
  if (body.profiles === true) { const r = await db.prepare('SELECT profile FROM video_set WHERE user = ?').bind(user).first(); if (r) await db.prepare('UPDATE video_set SET profile = ? WHERE user = ?').bind(r.profile.split(/(?<=[.\n])/).filter(l => !hit(l)).join(''), user).run(); }
  if (body.videos === true) for (const p of (await db.prepare('SELECT video, title, name FROM picks WHERE user = ?').bind(user).all()).results) if (hit(p.title, p.name)) await db.prepare('DELETE FROM picks WHERE user = ? AND video = ?').bind(user, p.video).run();
  if (body.mind === true) { // Only with the PIN given in the last minutes.
    const open = await unlocked(db, user, token); if (!open) return {locked:true}; let n = 0;
    for (const r of await privately(db, user)) { const d = json(r.data); if (!hit(d.text, d.title, d.note, d.thought, d.answer, d.fair, ...list(d.files).map(f => f.name))) continue; for (const f of list(d.files)) await dropFile(db, user, f.id); await db.prepare('DELETE FROM mind WHERE user = ? AND id = ?').bind(user, r.id).run(); n++; }
    const d = json(open.data); if (d.plan) { d.plan.struggles = list(d.plan.struggles).filter(s => !hit(s.name, s.pattern, s.fix, s.proof)); d.plan.actions = list(d.plan.actions).filter(a => !hit(a.title, a.how)); if (hit(d.plan.message)) d.plan.message = ''; if (!d.plan.actions.length) d.plan = null; } if (d.prefs?.contact && hit(d.prefs.contact.name)) d.prefs.contact = null;
    await db.prepare('UPDATE mind_set SET data = ? WHERE user = ?').bind(JSON.stringify(d), user).run(); done.mind = n;
  }
  return done;
}
// One of the copies of the last thirty days: same search, same removal, except what he chose to keep. One at a time, so that a long list stays light.
export async function eraseDay(db, user, body) {
  const w = words(body.words), day = text(body.day, 10); if (!w.length || !/^\d{4}-\d\d-\d\d$/.test(day)) return null;
  const row = await db.prepare('SELECT json FROM history WHERE user = ? AND day = ?').bind(user, day).first(); if (!row) return {gone:0};
  const keep = new Set(list(body.keep).map(k => text(k, 120))), old = json(row.json), gone = Core.traces(old, {words:w, topics:ids(body.topics, 60)}).filter(x => !x.off && !keep.has(Core.traceKey(x))); if (!gone.length) return {gone:0}; gone.words = w;
  await db.prepare('UPDATE history SET json = ? WHERE user = ? AND day = ?').bind(JSON.stringify(Core.wipe(old, gone)), user, day).run(); return {gone:gone.length};
}
