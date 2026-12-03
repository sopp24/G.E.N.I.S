/* G.E.N.I.S — adresses web : validation stricte avant d'ouvrir une page dans une fenêtre ou de la faire lire par la passerelle. Module PUR (aucun DOM).
   Règles : https uniquement (http est relevé en https), pas d'identifiants dans l'adresse, port 443, nom de domaine public à point (aucune adresse IP,
   aucun « localhost », aucun nom réservé du réseau local), longueur bornée. Une adresse de la même origine que G.E.N.I.S est signalée (`sameOrigin`) :
   elle ne doit JAMAIS être ouverte avec les droits de G.E.N.I.S (même stockage). */
export const MAX_URL = 400, MAX_QUERY = 200;
const RESERVED = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|private|test|invalid|example|onion)$/i;
/** Sites connus pour refuser l'affichage dans un cadre (X-Frame-Options / frame-ancestors) : on propose directement le mode lecture. */
export const FRAME_BLOCKED = /(^|\.)(google\.[a-z.]{2,6}|youtube\.com|youtu\.be|facebook\.com|instagram\.com|x\.com|twitter\.com|linkedin\.com|github\.com|reddit\.com|amazon\.[a-z.]{2,6}|netflix\.com|bing\.com|duckduckgo\.com|openai\.com|chatgpt\.com|claude\.ai|discord\.com|whatsapp\.com|paypal\.com|apple\.com|microsoft\.com|live\.com|office\.com|dropbox\.com|stackoverflow\.com|medium\.com|lemonde\.fr|lefigaro\.fr|bbc\.com|nytimes\.com)$/i;

/** Texte qui ressemble à une adresse (domaine.tld éventuellement suivi d'un chemin), par opposition à des mots à chercher. */
export const looksLikeUrl = s => /^(https?:\/\/)?[^\s/?#]+\.[a-z]{2,}([/?#]\S*)?$/i.test(String(s || '').trim());

/** @returns {{ok:true,url:string,host:string,sameOrigin:boolean,blocked:boolean}|{ok:false,reason:string}} */
export function safeWebUrl(input, { origin = '' } = {}) {
  let s = String(input ?? '').trim();
  if (!s) return { ok: false, reason: 'Adresse vide.' };
  if (s.length > MAX_URL) return { ok: false, reason: `Adresse trop longue (${MAX_URL} caractères au maximum).` };
  if (/[\u0000-\u001f\u007f\s]/.test(s)) return { ok: false, reason: 'L’adresse contient des caractères non autorisés.' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s.replace(/^\/\//, '');
  else if (/^http:\/\//i.test(s)) s = 'https://' + s.slice(7);
  let u; try { u = new URL(s); } catch { return { ok: false, reason: 'Adresse invalide.' }; }
  if (u.protocol !== 'https:') return { ok: false, reason: 'Seules les adresses https sont ouvertes (pas de javascript:, data:, file:, ftp:…).' };
  if (u.username || u.password) return { ok: false, reason: 'Les adresses contenant un identifiant ou un mot de passe sont refusées.' };
  if (u.port && u.port !== '443') return { ok: false, reason: 'Seul le port standard (443) est autorisé.' };
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || RESERVED.test(host) || /^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return { ok: false, reason: 'Seuls les sites publics portant un nom de domaine sont ouverts (pas d’adresse IP ni de réseau local).' };
  if (!/^(?:[a-z0-9-]+\.)+(?:xn--[a-z0-9-]+|[a-z]{2,})$/.test(host)) return { ok: false, reason: 'Nom de domaine invalide.' };
  if (u.search.length > MAX_QUERY) return { ok: false, reason: `Paramètres d’adresse trop longs (${MAX_QUERY} caractères au maximum) : une adresse n’a pas à transporter de données.` };
  u.hash = ''; const url = u.href;
  return { ok: true, url, host, sameOrigin: !!origin && u.origin === origin, blocked: FRAME_BLOCKED.test(host) };
}
/** Mots à chercher : la recherche web générale ne s'affiche pas dans un cadre, on cherche donc sur Wikipédia (qui l'autorise). */
export const searchTarget = (q, lang = 'fr') => { let s = String(q).trim().slice(0, 120); while (encodeURIComponent(s).length > 150) s = s.slice(0, -1); /* borné après encodage : « é » pèse 6 caractères */ return { url: `https://${lang}.wikipedia.org/w/index.php?search=${encodeURIComponent(s)}&ns0=1`, label: 'Wikipédia' }; };
export const webSearchUrl = q => `https://duckduckgo.com/?q=${encodeURIComponent(String(q).trim().slice(0, 200))}`;
/** Titre court affichable pour une adresse : « nom-de-domaine/chemin ». */
export const prettyUrl = url => { try { const u = new URL(url); return (u.hostname.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname)).slice(0, 60); } catch { return String(url).slice(0, 60); } };
