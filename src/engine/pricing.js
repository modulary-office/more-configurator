/* Client side of pricing.
   The price RULES and the supplier numbers live on the server (WordPress plugin modulary-pricing.php,
   /wp-json/modulary/v1/price). The browser only sends the chosen options + metrics and gets back the
   final CUSTOMER price. Nothing here reveals supplier cost, markup or the supplier's name. */

const ENDPOINT = (typeof window !== 'undefined' && window.MRCFG_PRICE_URL) || 'https://modulary.co.il/wp-json/modulary/v1/price';

const cache = new Map();
const keyOf = (id, S) => id + '|' + JSON.stringify(S);

/* synchronous: the last price known for this exact configuration, or a "pending" marker.
   Callers render the pending state and listen for the async result via requestPrice(). */
export function price(product, S) {
  if (!product || !product.pricing || !product.pricing.viaServer) return { total: 0, lines: [] };
  return cache.get(keyOf(product.id, S)) || { total: 0, lines: [], pending: true };
}

/* fetch the price for this configuration from the server, cache it, and return it.
   custom = the keys the client has marked as a typed (non-standard) size. */
export async function requestPrice(product, S, metrics, custom) {
  if (!product || !product.pricing || !product.pricing.viaServer) return { total: 0, lines: [] };
  const k = keyOf(product.id, S);
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product: product.id, S, metrics, custom: custom || [] }),
    });
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    const res = { total: +j.total || 0, quote: !!j.quote, note: j.note, currency: j.currency, lines: [] };
    cache.set(k, res);
    return res;
  } catch (e) {
    const res = { total: 0, lines: [], error: true };
    cache.set(k, res);
    return res;
  }
}

export const fmtPrice = (n, cur = '₪') => cur === '₪'
  ? new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 0 }).format(n)
  : n.toLocaleString('he-IL') + ' ' + cur;
