// Les tailles et les dates, écrites comme dans le Finder. Servent au moteur et à l'écran.
/** « 59,2 Go » : un Go vaut mille Mo, comme dans le Finder. */
export function octets(n) {
  if (!(n >= 1000)) return n === 0 ? 'vide' : `${n ?? 0} octet${n > 1 ? 's' : ''}`; let i = -1; do { n /= 1000; i++; } while (n >= 999.5 && i < 3);
  return `${n >= 100 || i === 0 ? Math.round(n) : (Math.round(n * 10) / 10).toString().replace('.', ',')} ${['ko', 'Mo', 'Go', 'To'][i]}`;
}
const JOUR = 864e5, minuit = t => new Date(t).setHours(0, 0, 0, 0);
/** « aujourd’hui à 14:05 », « hier à 9:12 », « 3 mars 2025 ». « s » en secondes. */
export function quand(s, { court = false, ici = Date.now() } = {}) {
  if (!s) return ''; const d = new Date(s * 1000), j = Math.round((minuit(ici) - minuit(d)) / JOUR), h = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (j === 0) return `aujourd’hui à ${h}`; if (j === 1) return `hier à ${h}`; const x = d.toLocaleDateString('fr-FR', { day: 'numeric', month: court ? 'short' : 'long', year: 'numeric' }); return court ? x : `${x} à ${h}`;
}
export function duree(s) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h} h ${String(m).padStart(2, '0')}` : m ? `${m} min ${String(s % 60).padStart(2, '0')}` : `${s} seconde${s > 1 ? 's' : ''}`; }
