/* G.E.N.I.S — lire une page web (texte) pour la fenêtre « mode lecture » et pour l'IA.
   Le navigateur ne peut pas lire une page d'un autre site (CORS) : Wikipédia est lu directement (API publique), le reste passe par la passerelle
   (route /proxy/page, très encadrée côté serveur). Dans tous les cas le texte lu est une DONNÉE non fiable : il n'est jamais exécuté, jamais interprété
   comme une instruction, et la fenêtre l'affiche en texte brut (aucun HTML d'origine n'atteint l'interface). */
import * as gateway from './gateway.js';
import { getJson } from './util.js';
import { safeWebUrl } from './web-url.js';

export class ReadError extends Error { constructor(code, message) { super(message); this.name = 'ReadError'; this.code = code; } }
const cache = new Map(), TTL = 5 * 60000;
const clip = (s, n) => String(s ?? '').slice(0, n);
const shape = (url, o, via, maxChars) => { const text = clip(o.text, 60000); return { url, title: clip(o.title, 200), description: clip(o.description, 400), headings: (o.headings || []).slice(0, 40).map(h => ({ level: +h.level || 2, text: clip(h.text, 160) })), links: (o.links || []).slice(0, 40).map(l => ({ text: clip(l.text, 120), url: clip(l.url, 400) })), text: text.slice(0, maxChars), truncated: text.length > maxChars, chars: text.length, via }; };

async function readWikipedia(lang, rawTitle, url, signal, maxChars) {
  const title = decodeURIComponent(rawTitle).replace(/_/g, ' ');
  const j = await getJson(`https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=wiki&redirects=1&titles=${encodeURIComponent(title)}&format=json&origin=*`, { signal });
  const p = Object.values(j.query?.pages || {})[0]; if (!p || p.missing != null || !p.extract) throw new ReadError('NOT_FOUND', `Aucun article Wikipédia « ${title} ».`);
  const headings = [], lines = []; for (const l of p.extract.split('\n')) { const m = l.match(/^(=+)\s*(.+?)\s*=+\s*$/); if (m) { headings.push({ level: Math.min(3, m[1].length), text: m[2] }); lines.push(m[2]); } else if (l.trim()) lines.push(l.trim()); }
  return shape(url, { title: p.title, description: (lines[0] || '').match(/^[^.!?]+[.!?]/)?.[0] || '', headings, links: [], text: lines.join('\n') }, 'wikipedia', maxChars);
}
/** Lit une page. @returns {{url,title,description,headings,links,text,truncated,chars,via}} @throws {ReadError} message prêt à afficher */
export async function readPage(input, { signal, maxChars = 8000 } = {}) {
  const v = safeWebUrl(input, { origin: globalThis.location?.origin || '' });
  if (!v.ok) throw new ReadError('BAD_URL', v.reason);
  if (v.sameOrigin) throw new ReadError('BAD_URL', 'Cette adresse appartient à G.E.N.I.S. (même origine) : elle n’est jamais lue ni ouverte avec ses droits.');
  const hit = cache.get(v.url); if (hit && Date.now() - hit.t < TTL) return { ...hit.data, text: hit.data.text.slice(0, maxChars), truncated: hit.data.chars > maxChars };
  let data; const wiki = v.url.match(/^https:\/\/([a-z-]{2,12})\.wikipedia\.org\/wiki\/([^?#]+)/i);
  try {
    if (wiki) data = await readWikipedia(wiki[1].toLowerCase(), wiki[2], v.url, signal, 60000);
    else if (gateway.isConfigured()) data = shape(v.url, await gateway.page(v.url, signal), 'passerelle', 60000);
    else throw new ReadError('NO_GATEWAY', 'Lire une page demande la passerelle (Réglages › Passerelle IA) : le navigateur n’a pas le droit de lire un autre site. Wikipédia, lui, fonctionne sans.');
  } catch (e) {
    if (e instanceof ReadError || signal?.aborted) throw e;
    throw new ReadError(e.code === 'NO_CONFIG' ? 'NO_GATEWAY' : e.status === 404 ? 'OLD_GATEWAY' : 'FAILED', e.status === 404 ? 'La passerelle ne connaît pas la lecture de pages : redéployez la dernière version de worker.js.' : e.userMessage || e.message || 'Lecture impossible.');
  }
  if (!data.text.trim() && !data.title) throw new ReadError('EMPTY', 'La page ne contient pas de texte lisible (contenu dynamique ou protégé).');
  cache.set(v.url, { t: Date.now(), data }); if (cache.size > 24) cache.delete(cache.keys().next().value);
  return { ...data, text: data.text.slice(0, maxChars), truncated: data.chars > maxChars };
}
export const clearReadCache = () => cache.clear();
