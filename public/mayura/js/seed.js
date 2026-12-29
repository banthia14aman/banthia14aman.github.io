// Invented shops, members and visits, dated relative to the day they are loaded. No real business is listed here.
import { istDay, yearFrom, saving, slotId, FEE } from './rules.js';

const SHOPS = [
  ['s1', 'Peacock Lane Jewels', 'Jewellery', 'Pune', 'Laxmi Road'],
  ['s2', 'Tamarind Thali Room', 'Dining', 'Pune', 'Camp'],
  ['s3', 'Second Sunrise Path Lab', 'Health', 'Mumbai', 'Borivali West'],
  ['s4', 'Indigo Trunk Sarees', 'Clothing', 'Surat', 'Ring Road'],
  ['s5', 'Marble Swing Stays', 'Stays', 'Jaipur', 'Amer Road'],
  ['s6', 'Brass Lamp Interiors', 'Home', 'Ahmedabad', 'Navrangpura'],
  ['s7', 'Paper Marigold Weddings', 'Weddings', 'Indore', 'Vijay Nagar'],
  ['s8', 'Tin Roof Kitchen', 'Dining', 'Mumbai', 'Ghatkopar East'],
  ['s9', 'Blue Gate Opticians', 'Health', 'Delhi', 'Karol Bagh'],
  ['s10', 'Moonstone & Daughters', 'Jewellery', 'Mumbai', 'Zaveri Bazaar'],
  ['s11', 'Quilted Camel Home', 'Home', 'Jaipur', 'C-Scheme'],
  ['s12', 'Sugar Banyan Sweets', 'Dining', 'Ahmedabad', 'Maninagar'],
];
// id, shop, kind, value, applies to, min bill, cap, limit, status, terms
const DEALS = [
  ['d1', 's1', 'percent', 20, 'making charges', 0, 0, 'unlimited', 'live', 'On gold and diamond jewellery. Not on coins or bars.'],
  ['d2', 's1', 'gift', 1500, 'cleaning and polish for one set', 0, 0, 'once', 'live', 'Bring the set in any day except Sunday.'],
  ['d3', 's2', 'percent', 15, 'the food bill', 800, 750, 'unlimited', 'live', 'Dine-in only. Jain preparation on request.'],
  ['d4', 's3', 'percent', 30, 'full-body check-ups', 0, 1500, 'once', 'live', 'Home collection included within the city.'],
  ['d5', 's4', 'flat', 1000, 'a bill of ₹6,000 or more', 6000, 0, 'monthly', 'live', 'Not with other shop offers.'],
  ['d6', 's5', 'percent', 25, 'the room rate', 0, 0, 'unlimited', 'live', 'Two nights or more. Vegetarian kitchen.'],
  ['d7', 's6', 'percent', 12, 'custom furniture', 20000, 15000, 'once', 'live', 'Design visit is free for members.'],
  ['d8', 's7', 'flat', 25000, 'a full wedding booking', 300000, 0, 'once', 'live', 'Book at least 60 days ahead.'],
  ['d9', 's8', 'gift', 180, 'dessert for the table', 600, 0, 'monthly', 'live', 'One dessert for each table.'],
  ['d10', 's9', 'percent', 20, 'frames and lenses', 0, 3000, 'unlimited', 'live', 'Eye test is free for members.'],
  ['d11', 's10', 'percent', 10, 'making charges', 0, 0, 'unlimited', 'live', 'On all hallmarked gold.'],
  ['d12', 's11', 'flat', 500, 'a bill of ₹3,000 or more', 3000, 0, 'monthly', 'live', 'In store only.'],
  ['d13', 's12', 'percent', 10, 'festival gift boxes', 1000, 1000, 'unlimited', 'pending', 'Order two days ahead for 20 boxes or more.'],
  ['d14', 's9', 'gift', 400, 'contact lens case and solution', 0, 0, 'once', 'pending', 'While stocks last.'],
];
const MEMBERS = ['Asha', 'Rohan', 'Meera', 'Kavya', 'Nikhil', 'Sejal', 'Harsh', 'Pooja', 'Vikram', 'Ritu', 'Tanvi', 'Sameer', 'Isha', 'Manan', 'Divya', 'Kunal'];
const CODES = ['ASHA-2345', 'RHAN-2345', 'MEER-2345', 'KAVY-2346', 'NKHK-2347', 'SEJA-2348', 'HARS-2349', 'PQQJ-2352', 'VKRM-2353', 'RTUU-2354', 'TANV-2355', 'SAME-2356', 'ESHA-2357', 'MANA-2358', 'DVYA-2359', 'KUNA-2362'];
const TOWNS = ['Pune', 'Mumbai', 'Pune', 'Surat', 'Mumbai', 'Ahmedabad', 'Indore', 'Jaipur'];

export function seed(now = new Date()) {
  const DAY = 86400000;
  const ago = (d) => new Date(now.getTime() - d * DAY);
  let x = 7; // small fixed random sequence, so the sample numbers are the same every time
  const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;

  const shops = SHOPS.map(([id, name, category, city, area], i) => ({ id, name, category, city, area, address: `Shop ${i + 3}, ${area}`, phone: '', sample: true }));
  const deals = DEALS.map(([id, shop_id, kind, value, applies_to, min_bill, cap, limit, status, terms], i) => ({ id, shop_id, kind, value, applies_to, min_bill, cap, limit, status, terms, ends_on: '', note: '', source: 'sample', created_at: ago(status === 'pending' ? 1 : 80 - i).toISOString() }));
  const members = MEMBERS.map((n, i) => {
    const joined = i === 1 ? ago(400) : ago(Math.max(1, 58 - i * 3.7));
    const joined_on = istDay(joined);
    return { code: CODES[i], name: `${n} Sample`, phone: `90000${String(i + 1).padStart(5, '0')}`, city: TOWNS[i % 8], joined_on, expires_on: yearFrom(joined_on), blocked: i === 2,
      payments: [{ at: joined.toISOString(), amount: FEE, method: i % 3 ? 'UPI' : 'Card', simulated: true }], sample: true };
  });

  const live = deals.filter((d) => d.status === 'live');
  const base = { d1: 9000, d3: 1400, d4: 3200, d5: 8200, d6: 7600, d7: 64000, d8: 420000, d9: 1100, d10: 4200, d11: 14000, d12: 4100 };
  const rows = new Map();
  for (let i = 0; i < 120; i++) {
    const m = members[Math.floor(rnd() * members.length)];
    const d = live[Math.floor(rnd() ** 1.4 * live.length)];
    const age = rnd() ** 1.3 * 54 + 0.2;
    const at = new Date(Math.floor(ago(age).getTime() / DAY) * DAY + (5.5 + rnd() * 8) * 3600000); // 11 AM to 7 PM in India
    if (at >= now || istDay(at) < m.joined_on || m.blocked || istDay(at) > m.expires_on || (d.id === 'd8' && rnd() > 0.3)) continue;
    const bill = d.id === 'd2' ? 0 : Math.max(d.min_bill, Math.round((base[d.id] * (0.7 + rnd() * 0.9)) / 10) * 10);
    const id = slotId(d, m.code, at, () => `s${i}`);
    if (!rows.has(id)) rows.set(id, { id, deal_id: d.id, shop_id: d.shop_id, code: m.code, bill, saved: saving(d, bill), at: at.toISOString(), sample: true });
  }
  return { shops, deals, members, redemptions: [...rows.values()], scans: [] };
}
