// Link previews: title, text and picture of a page, read by the server so that the page never sees who is asking.
import {feedUrl} from './ics.mjs';

const OEMBED = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, u => 'https://www.youtube.com/oembed?format=json&url=' + u],
  [/(^|\.)vimeo\.com$/, u => 'https://vimeo.com/api/oembed.json?url=' + u],
  [/(^|\.)spotify\.com$/, u => 'https://open.spotify.com/oembed?url=' + u],
  [/(^|\.)tiktok\.com$/, u => 'https://www.tiktok.com/oembed?url=' + u],
  [/(^|\.)(twitter|x)\.com$/, u => 'https://publish.twitter.com/oembed?omit_script=1&url=' + u]
];
const MAX = 400000, ENT = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', hellip:'…', mdash:'—', ndash:'–', rsquo:'’', lsquo:'‘', ldquo:'“', rdquo:'”'};
const text = (x, n) => String(x || '').replace(/<[^>]*>/g, ' ').replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (m, d, h, w) => { const c = d ? +d : h ? parseInt(h, 16) : 0; return w ? ENT[w.toLowerCase()] ?? m : c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; }).replace(/\s+/g, ' ').trim().slice(0, n);
const https = (x, base) => { try { const u = new URL(x, base); if (u.protocol === 'http:') u.protocol = 'https:'; return feedUrl(u.href) || ''; } catch { return ''; } };

export function parsePage(html, base) {
  const meta = {};
  for (const [tag] of html.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
    const at = n => { const m = new RegExp('\\s' + n + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(tag); return m ? m[1] ?? m[2] ?? m[3] : ''; };
    const k = (at('property') || at('name')).toLowerCase(); if (k && !meta[k]) meta[k] = at('content');
  }
  const title = text(meta['og:title'] || meta['twitter:title'] || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1], 200), img = text(meta['og:image:secure_url'] || meta['og:image'] || meta['twitter:image'] || meta['twitter:image:src'], 1500);
  return {title, desc:text(meta['og:description'] || meta['twitter:description'] || meta.description, 300), image:img ? https(img, base) : '', site:text(meta['og:site_name'], 60)};
}
async function read(res) {
  const reader = res.body?.getReader(); if (!reader) return '';
  const out = []; let size = 0;
  while (size < MAX) { const {done, value} = await reader.read(); if (done) break; out.push(value); size += value.length; }
  reader.cancel().catch(() => {});
  const all = new Uint8Array(size); let at = 0; for (const c of out) { all.set(c, at); at += c.length; }
  const set = /charset=["']?([\w-]+)/i.exec(res.headers.get('content-type') || '')?.[1] || /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder().decode(all.slice(0, 2000)))?.[1] || 'utf-8';
  try { return new TextDecoder(set).decode(all); } catch { return new TextDecoder().decode(all); }
}
const HEAD = {'User-Agent':'Mozilla/5.0 (compatible; AronastanPreview/1.0; facebookexternalhit/1.1)', Accept:'text/html,application/xhtml+xml,*/*;q=0.5', 'Accept-Language':'en-US,en;q=0.8'};
// Always answers something for a valid address: at worst, the name of the site.
export async function preview(value) {
  const url = https(value); if (!url) return null;
  const host = new URL(url).hostname.replace(/^www\./, ''), out = {url, title:'', desc:'', image:'', site:host};
  const embed = OEMBED.find(([re]) => re.test(new URL(url).hostname));
  if (embed) try {
    const r = await fetch(embed[1](encodeURIComponent(url)), {signal:AbortSignal.timeout(6000), headers:HEAD});
    if (r.ok) { const j = await r.json(); out.title = text(j.title, 200) || text(j.html, 200); out.desc = text(j.author_name, 120); out.image = j.thumbnail_url ? https(j.thumbnail_url) : ''; out.site = text(j.provider_name, 60) || host; if (out.title) return out; }
  } catch {}
  try {
    let next = url, res = null;
    // Each redirect is checked again before it is followed.
    for (let i = 0; i < 5 && next; i++) { res = await fetch(next, {redirect:'manual', signal:AbortSignal.timeout(8000), headers:HEAD}); if (res.status < 300 || res.status > 399) break; const to = https(res.headers.get('location') || '', next); if (!to) return out; next = to; }
    const type = res.headers.get('content-type') || '';
    if (!res.ok) return out;
    if (/^image\//.test(type)) return {...out, title:decodeURIComponent(new URL(url).pathname.split('/').pop() || host).slice(0, 120), image:url};
    if (!/html|xml/.test(type)) return {...out, title:decodeURIComponent(new URL(url).pathname.split('/').pop() || host).slice(0, 120), desc:/pdf/.test(type) ? 'PDF' : ''};
    const p = parsePage(await read(res), next); return {url, title:p.title, desc:p.desc, image:p.image, site:p.site || host};
  } catch { return out; }
}
