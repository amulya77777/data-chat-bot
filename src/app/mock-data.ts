import { CustomerPlan, CustomerRow, CustomerStatus, ResponseStat } from './models';

/** Small deterministic PRNG so the mock dataset is identical on every load. */
function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST_NAMES = [
  'Aarav', 'Mia', 'Ethan', 'Olivia', 'Noah', 'Sophia', 'Lucas', 'Emma', 'Aiden', 'Isabella',
  'James', 'Amelia', 'Henry', 'Harper', 'Leo', 'Evelyn', 'Priya', 'Mateo', 'Yuki', 'Fatima',
  'Diego', 'Chloe', 'Arjun', 'Zara', 'Omar', 'Hana', 'Liam', 'Ava', 'Kenji', 'Sara',
];
const LAST_NAMES = [
  'Shah', 'Chen', 'Walker', 'Martin', 'Wilson', 'Lee', 'Brown', 'Davis', 'Garcia', 'Moore',
  'Taylor', 'Clark', 'Patel', 'Kim', 'Rossi', 'Müller', 'Silva', 'Tanaka', 'Khan', 'Nguyen',
  'Lopez', 'Singh', 'Dubois', 'Haddad', 'Novak',
];
const COMPANIES = [
  'Northwind Labs', 'Bluepeak Systems', 'Lumen Retail', 'Orbit Logistics', 'Cedar Health',
  'Pixelforge', 'Quanta Finance', 'Harbor & Co', 'Nimbus Cloud', 'Atlas Foods', 'Verde Energy',
  'Brightline Media', 'Ironclad Security', 'Sable Travel', 'Kite Education', 'Monarch Legal',
  'Tidewater Marine', 'Copperleaf Studio', 'Summit Analytics', 'Redwood Robotics',
];
const REGIONS: Record<string, string[]> = {
  'North America': ['United States', 'Canada', 'Mexico'],
  Europe: ['Germany', 'France', 'United Kingdom', 'Spain', 'Netherlands'],
  'Asia Pacific': ['India', 'Japan', 'Australia', 'Singapore', 'South Korea'],
  'Latin America': ['Brazil', 'Argentina', 'Chile', 'Colombia'],
  'Middle East & Africa': ['UAE', 'Saudi Arabia', 'South Africa', 'Egypt'],
};
export const REGION_NAMES = Object.keys(REGIONS);
export const PLANS: CustomerPlan[] = ['Starter', 'Growth', 'Pro', 'Enterprise'];
export const STATUSES: CustomerStatus[] = ['Active', 'Pending', 'Inactive', 'Churned'];

const PLAN_REVENUE: Record<CustomerPlan, [number, number]> = {
  Starter: [400, 6_000],
  Growth: [4_000, 22_000],
  Pro: [15_000, 60_000],
  Enterprise: [45_000, 180_000],
};

function pick<T>(rand: () => number, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)];
}

function weighted<T>(rand: () => number, entries: [T, number][]): T {
  const r = rand();
  let acc = 0;
  for (const [value, weight] of entries) {
    acc += weight;
    if (r < acc) return value;
  }
  return entries[entries.length - 1][0];
}

export function createMockCustomers(count = 500, seed = 20261219): CustomerRow[] {
  const rand = mulberry32(seed);
  const start = Date.UTC(2025, 0, 1);
  const end = Date.UTC(2026, 11, 15);

  return Array.from({ length: count }, (_, i) => {
    const first = pick(rand, FIRST_NAMES);
    const last = pick(rand, LAST_NAMES);
    const company = pick(rand, COMPANIES);
    const region = pick(rand, REGION_NAMES);
    const plan = weighted<CustomerPlan>(rand, [
      ['Starter', 0.36],
      ['Growth', 0.3],
      ['Pro', 0.22],
      ['Enterprise', 0.12],
    ]);
    const status = weighted<CustomerStatus>(rand, [
      ['Active', 0.6],
      ['Pending', 0.17],
      ['Inactive', 0.14],
      ['Churned', 0.09],
    ]);
    const [min, max] = PLAN_REVENUE[plan];
    const revenue = Math.round((min + rand() * (max - min)) / 10) * 10;
    const orders = Math.max(1, Math.round(revenue / (300 + rand() * 1500)));
    const lastOrder = new Date(start + rand() * (end - start)).toISOString().slice(0, 10);
    const domain = company.toLowerCase().replace(/[^a-z]+/g, '') + '.com';
    const email = `${first}.${last}`.toLowerCase().normalize('NFD').replace(/[^a-z.]/g, '') + `@${domain}`;

    return {
      id: `CUS-${String(10001 + i)}`,
      name: `${first} ${last}`,
      email,
      company,
      region,
      country: pick(rand, REGIONS[region]),
      plan,
      status,
      orders,
      revenue,
      lastOrder,
    };
  });
}

export interface QueryResult {
  text: string;
  rows: CustomerRow[];
  filters: string[];
  stats: ResponseStat[];
}

const REGION_ALIASES: [RegExp, string][] = [
  [/\b(north america|usa|united states|canada|mexico)\b/, 'North America'],
  [/\b(europe|eu|emea|germany|france|uk|spain)\b/, 'Europe'],
  [/\b(asia pacific|apac|asia|india|japan|australia|singapore)\b/, 'Asia Pacific'],
  [/\b(latin america|latam|south america|brazil|argentina|chile)\b/, 'Latin America'],
  [/\b(middle east|africa|mea|uae)\b/, 'Middle East & Africa'],
];

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/**
 * A tiny keyword "query engine" that stands in for a real LLM + SQL backend.
 * It understands statuses, plans, regions, revenue thresholds, sorting and row limits.
 * Anything it does not recognise falls back to returning the full 500-row dataset.
 */
export function runMockQuery(prompt: string, data: CustomerRow[]): QueryResult {
  const q = prompt.toLowerCase();
  const filters: string[] = [];
  let rows = [...data];

  const statuses = STATUSES.filter((s) => new RegExp(`\\b${s.toLowerCase()}\\b`).test(q));
  if (statuses.length) {
    rows = rows.filter((r) => statuses.includes(r.status));
    filters.push(`Status: ${statuses.join(', ')}`);
  }

  const plans = PLANS.filter((p) => new RegExp(`\\b${p.toLowerCase()}\\b`).test(q));
  if (plans.length) {
    rows = rows.filter((r) => plans.includes(r.plan));
    filters.push(`Plan: ${plans.join(', ')}`);
  }

  const regions = REGION_ALIASES.filter(([re]) => re.test(q)).map(([, name]) => name);
  if (regions.length) {
    rows = rows.filter((r) => regions.includes(r.region));
    filters.push(`Region: ${[...new Set(regions)].join(', ')}`);
  }

  const threshold = q.match(/(over|above|more than|greater than|>|under|below|less than|<)\s*\$?\s*(\d+(?:\.\d+)?)\s*(k|m)?/);
  if (threshold) {
    const mult = threshold[3] === 'k' ? 1_000 : threshold[3] === 'm' ? 1_000_000 : 1;
    const amount = Number(threshold[2]) * mult;
    const above = /over|above|more|greater|>/.test(threshold[1]);
    const field = /order/.test(q) && !/revenue|\$/.test(q) ? 'orders' : 'revenue';
    rows = rows.filter((r) => (above ? r[field] > amount : r[field] < amount));
    const shown = field === 'revenue' ? usd.format(amount) : amount.toLocaleString();
    filters.push(`${field === 'revenue' ? 'Revenue' : 'Orders'} ${above ? '>' : '<'} ${shown}`);
  }

  const asc = /\b(lowest|bottom|least|smallest|ascending)\b/.test(q);
  const wantsRank = /\b(top|highest|best|biggest|largest|lowest|bottom|least|sort|rank)\b/.test(q);
  if (/\b(recent|latest|newest)\b/.test(q)) {
    rows.sort((a, b) => b.lastOrder.localeCompare(a.lastOrder));
    filters.push('Sorted by last order (newest)');
  } else if (wantsRank || /\bby (revenue|orders)\b/.test(q)) {
    const key = /\borders?\b/.test(q) && !/\brevenue\b/.test(q) ? 'orders' : 'revenue';
    rows.sort((a, b) => (asc ? a[key] - b[key] : b[key] - a[key]));
    filters.push(`Sorted by ${key} (${asc ? 'low → high' : 'high → low'})`);
  }

  const limitMatch =
    q.match(/\b(?:top|first|bottom|last|show|limit|give me|get)\s+(\d{1,4})\b/) ??
    q.match(/\b(\d{1,4})\s+(?:rows|records|customers|results|entries)\b/);
  if (limitMatch) {
    const limit = Number(limitMatch[1]);
    if (limit > 0 && limit < rows.length) {
      rows = rows.slice(0, limit);
      filters.push(`Limit ${limit}`);
    }
  }

  const revenue = rows.reduce((s, r) => s + r.revenue, 0);
  const orders = rows.reduce((s, r) => s + r.orders, 0);
  const active = rows.filter((r) => r.status === 'Active').length;

  const stats: ResponseStat[] = [
    { label: 'Rows', value: rows.length.toLocaleString() },
    { label: 'Total revenue', value: compactUsd.format(revenue) },
    { label: 'Avg revenue', value: rows.length ? usd.format(revenue / rows.length) : '—' },
    { label: 'Orders', value: orders.toLocaleString() },
    { label: 'Active', value: rows.length ? `${Math.round((active / rows.length) * 100)}%` : '—' },
  ];

  let text: string;
  if (!rows.length) {
    text = `I couldn't find any customers matching "${prompt}". Try loosening a filter, for example drop the region or the revenue threshold.`;
  } else if (!filters.length) {
    text = `Here is the full customer dataset: ${rows.length.toLocaleString()} rows. You can search, filter by status, sort any column, change page size or export the table to CSV.`;
  } else {
    text = `I found ${rows.length.toLocaleString()} matching ${rows.length === 1 ? 'customer' : 'customers'} with ${usd.format(revenue)} in combined revenue. The filters I applied are listed below.`;
  }

  return { text, rows, filters, stats };
}
