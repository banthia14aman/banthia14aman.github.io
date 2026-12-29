// Membership and redemption rules, with no browser or database in them, so the page and the tests share one copy.
// supabase/migrations/0001_schema.sql enforces the same rules on the server for the real product.

export const BRAND = 'Mayura'; // placeholder name: change it here, in index.html and in the README
export const FEE = 1000;       // rupees a year, GST included
export const GST_PCT = 18;
export const feeSplit = (fee = FEE) => {
  const net = Math.round((fee * 100 * 100) / (100 + GST_PCT)) / 100;
  return { fee, net, gst: Math.round((fee - net) * 100) / 100 };
};

export const CATEGORIES = ['Jewellery', 'Dining', 'Health', 'Clothing', 'Stays', 'Home', 'Weddings'];
export const CITIES = ['Ahmedabad', 'Delhi', 'Indore', 'Jaipur', 'Mumbai', 'Pune', 'Surat'];

/** Calendar day in India, YYYY-MM-DD. Expiry and monthly limits follow this, wherever the phone is. */
export const istDay = (d = new Date()) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/* ---- card codes (from IIT Delhi Live: new_pass_code + norm_code) ---- */

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L, so a code can be typed at a counter
export function newCode(taken = () => false) {
  for (;;) {
    let c = '';
    while (c.length < 8) {
      const b = crypto.getRandomValues(new Uint8Array(1))[0];
      if (b < 248) c += ALPHABET[b % 31]; // 248 = 8 x 31, so every letter is equally likely
    }
    c = `${c.slice(0, 4)}-${c.slice(4)}`;
    if (!taken(c)) return c;
  }
}
/** Accepts "7kq4m2xp", " 7KQ4-M2XP " or a scanned QR that ends in the code. */
export function normCode(raw) {
  const k = String(raw ?? '').replace(/^.*[/:#?=]/s, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return k.length === 8 ? `${k.slice(0, 4)}-${k.slice(4)}` : k;
}
export const qrText = (code, dealId = '') => `${BRAND.toUpperCase()}:${dealId}:${code}`;
/** A card QR carries only the card; a deal QR also says which deal the member picked. */
export function parseScan(raw) {
  const m = /^[A-Z]+:([a-z0-9]*):/.exec(String(raw ?? '').trim());
  return { code: normCode(raw), dealId: m?.[1] || null };
}

/* ---- membership ---- */

export function memberState(m, now = new Date()) {
  if (!m) return 'unknown';
  if (m.blocked) return 'blocked';
  return istDay(now) > m.expires_on ? 'expired' : 'active';
}
/** One year, last day included: joining on 5 Mar 2027 is valid through 4 Mar 2028. */
export function yearFrom(day) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
export function newMember({ name, phone, city }, { code, method, now = new Date() }) {
  const day = istDay(now);
  return { code, name: String(name).trim(), phone: normPhone(phone), city, joined_on: day, expires_on: yearFrom(day), blocked: false,
    payments: [{ at: now.toISOString(), amount: FEE, method, simulated: true }] };
}
/** Renewing early keeps the days left; renewing late starts today. */
export function renewed(m, method, now = new Date()) {
  const today = istDay(now);
  const next = new Date(`${m.expires_on}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const start = m.expires_on >= today ? next.toISOString().slice(0, 10) : today;
  return { expires_on: yearFrom(start), payments: [...(m.payments || []), { at: now.toISOString(), amount: FEE, method, simulated: true }] };
}
export const normPhone = (p) => String(p ?? '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
export function joinErrors(f) {
  const e = {};
  if (String(f.name ?? '').trim().length < 2) e.name = 'Enter the name to print on the card.';
  if (!/^[6-9]\d{9}$/.test(normPhone(f.phone))) e.phone = 'Enter a 10-digit Indian mobile number.';
  if (!CITIES.includes(f.city)) e.city = 'Pick a city.';
  return e;
}

/* ---- deals ---- */

export const LIMITS = { once: 'Once per member', monthly: 'Once a month', unlimited: 'Every visit' };
const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export const offerBig = (d) => (d.kind === 'percent' ? `${d.value}%` : d.kind === 'flat' ? inr(d.value) : 'Free');
export const offerRest = (d) => (d.kind === 'gift' ? d.applies_to : `off ${d.applies_to}`);
export const dealLive = (d, now = new Date()) => d.status === 'live' && (!d.ends_on || istDay(now) <= d.ends_on);

/** The slot a redemption takes. Two phones redeeming one deal at the same moment ask for the same slot, and one gets it. */
export function slotId(deal, code, now = new Date(), rand = () => crypto.randomUUID().slice(0, 8)) {
  const period = deal.limit === 'once' ? 'once' : deal.limit === 'monthly' ? istDay(now).slice(0, 7) : rand();
  return `${deal.id}~${code}~${period}`;
}
export function saving(deal, bill) {
  const b = Number(bill) || 0;
  if (deal.kind === 'gift') return deal.value;
  const s = deal.kind === 'percent' ? (b * deal.value) / 100 : Math.min(deal.value, b);
  return Math.round(deal.cap ? Math.min(s, deal.cap) : s);
}

/** Can this member use this deal at this shop now? Returns 'ok' or the reason not. */
export function dealState(db, deal, code, shopId, now = new Date()) {
  if (!deal) return 'no_deal';
  if (deal.shop_id !== shopId) return 'wrong_shop';
  if (!dealLive(deal, now)) return 'not_live';
  if (deal.limit !== 'unlimited' && db.redemptions.some((r) => r.id === slotId(deal, code, now))) return deal.limit === 'once' ? 'used' : 'used_month';
  return 'ok';
}

/** Step 1 at the counter: is the card good, and which of this shop's deals can it use? Nothing is recorded as used. */
export function lookup(db, raw, shopId, now = new Date()) {
  const { code, dealId } = parseScan(raw);
  const member = db.members.find((m) => m.code === code);
  if (!member) return { ok: false, reason: 'unknown', code };
  const st = memberState(member, now);
  if (st !== 'active') return { ok: false, reason: st, code, member };
  if (dealId) {
    const deal = db.deals.find((d) => d.id === dealId);
    const s = dealState(db, deal, code, shopId, now);
    if (s === 'wrong_shop') return { ok: false, reason: s, code, member, deal };
  }
  const deals = db.deals.filter((d) => d.shop_id === shopId && dealLive(d, now)).map((deal) => ({ deal, state: dealState(db, deal, code, shopId, now) }));
  return { ok: true, reason: 'valid', code, member, deals, dealId };
}

/** Step 2: everything is checked again, then the caller saves `row` at `row.id` only if that slot is empty. */
export function redemption(db, { raw, dealId, shopId, bill, now = new Date() }) {
  const look = lookup(db, raw, shopId, now);
  if (!look.ok) return look;
  const deal = db.deals.find((d) => d.id === dealId);
  const s = dealState(db, deal, look.code, shopId, now);
  if (s !== 'ok') return { ok: false, reason: s, code: look.code, member: look.member, deal };
  const amount = Number(bill);
  if (!Number.isFinite(amount) || amount < 0 || (deal.kind !== 'gift' && amount <= 0)) return { ok: false, reason: 'bad_bill', code: look.code, member: look.member, deal };
  if (deal.min_bill && amount < deal.min_bill) return { ok: false, reason: 'below_min', code: look.code, member: look.member, deal };
  return { ok: true, reason: 'redeemed', member: look.member, deal,
    row: { id: slotId(deal, look.code, now), deal_id: deal.id, shop_id: shopId, code: look.code, bill: amount, saved: saving(deal, amount), at: now.toISOString() } };
}

export const REASONS = {
  unknown: 'Not a valid card', expired: 'Card has expired', blocked: 'Card is blocked', wrong_shop: 'This offer belongs to another shop',
  not_live: 'This offer is not running', used: 'Already used by this member', used_month: 'Already used this month', no_deal: 'Offer not found',
  bad_bill: 'Enter the bill amount', below_min: 'Bill is below the minimum for this offer', valid: 'Valid card', redeemed: 'Visit recorded',
};

/* ---- listings ---- */

/** Clean what a shop typed or Claude read from a flyer. Nothing is trusted: unknown values are dropped and named in `missing`. */
export function cleanListing(x) {
  const o = x && typeof x === 'object' ? x : {};
  const txt = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const num = (v) => { const n = typeof v === 'string' ? Number(v.replace(/[₹,%\s]/g, '') || NaN) : v; return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; };
  const pick = (v, list) => list.find((c) => c.toLowerCase() === String(v ?? '').trim().toLowerCase()) || '';
  const l = {
    shop_name: txt(o.shop_name, 80), category: pick(o.category, CATEGORIES), city: pick(o.city, CITIES), area: txt(o.area, 60),
    address: txt(o.address, 160), phone: normPhone(txt(String(o.phone ?? ''), 20)), kind: pick(o.kind, ['percent', 'flat', 'gift']),
    value: num(o.value), applies_to: txt(o.applies_to, 80), min_bill: num(o.min_bill), cap: num(o.cap),
    limit: pick(o.limit, Object.keys(LIMITS)), ends_on: /^\d{4}-\d\d-\d\d$/.test(o.ends_on ?? '') ? o.ends_on : '', terms: txt(o.terms, 300),
  };
  if (l.kind === 'percent' && l.value > 100) l.value = 0;
  if (l.phone && !/^\d{8,11}$/.test(l.phone)) l.phone = '';
  const missing = ['shop_name', 'category', 'city', 'area', 'kind', 'value', 'applies_to', 'limit'].filter((k) => !l[k]);
  return { listing: l, missing };
}
