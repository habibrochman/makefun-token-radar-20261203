// The token radar's model, v2 ("radar-2"): one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and adds
// pre-token protocols below the watchlist floor: the early rows the radar exists to find. A protocol is
// pre-token when its index entry records no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed into
// the ranked board.
//
// Implied value is FITTED, not assumed: a log-space regression on the snapshot's own 128 live-token
// protocols, log10(market cap) on log10(TVL), seven-day growth and age. Full-fit coefficients
// (intercept 2.9691, log10 TVL 0.5249, growth -1.678, age -0.0611) come from that fit; the growth term
// is shrunk to -0.5 and clamped because the two held-out fits agreed on its sign but not its size
// (-3.55 vs -0.51), and the age term is kept small because both fits agreed it is slightly negative:
// a protocol that has run years with no token is worth LESS per TVL, not more.
//
//   logImplied = 2.9691 + 0.5249 x log10(tvl_usd)
//              + clamp(-0.5 x growthPct/100, -0.25, +0.25)
//              + clamp(-0.0611 x ageYears, -0.25, +0.25)
//   implied    = max(1, round(10 ^ logImplied))
//
// Held-out validation (two 50/50 splits of the 128 live-token protocols, seeds 7 and 8), geometric
// mean miss and median |log10| error against the live market caps:
//   trial 1: radar-2 miss x4.85 (median 0.56) vs starter miss x5.50 (median 0.64)
//   trial 2: radar-2 miss x4.31 (median 0.48) vs starter miss x5.51 (median 0.69)
// The fitted model beats the starter (flat 0.25 x growth x maturity) on both splits and both metrics.
// A category-median multiple was tried and REJECTED: miss x5.97-6.45, worse than the starter.
//
// Token odds come from the peers' own record: for a protocol's category, the share of protocols that
// already record a token, smoothed toward the global rate (live+2)/(total+12). Expected value is
// implied value x odds; the farm verdict divides the net expected value (minus the ~$25 of gas the
// plan spends) by the ~2 active hours the plan takes.
//
// No protocol name is ever special-cased: the same function scores every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants: fitted from the snapshot's live-token peers, stated in the dashboard. */
export interface ModelConstants {
  intercept: number;
  log_tvl_coef: number;
  growth_coef: number;
  growth_clamp_log10: number;
  age_coef: number;
  age_clamp_log10: number;
  unknown_age_days: number;
  growth_floor: number;
  growth_cap: number;
  maturity_days: number;
}

export const MODEL: ModelConstants = {
  intercept: 2.9691,
  log_tvl_coef: 0.5249,
  growth_coef: -0.5,
  growth_clamp_log10: 0.25,
  age_coef: -0.0611,
  age_clamp_log10: 0.25,
  unknown_age_days: 365,
  growth_floor: -60,
  growth_cap: 120,
  maturity_days: 1095,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many pre-token protocols below the watchlist floor the early radar carries, by TVL. */
export const EARLY_ROWS = 158;

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The held-out validation the model reports, fitted and tested on the snapshot's live peers. */
export const VALIDATION = {
  fitted_on: 128,
  method: 'log10 OLS on the snapshot’s 128 live-token protocols (log10 TVL, 7-day growth, age)',
  trials: [
    { seed: 7, miss: 4.85, medlog: 0.56, starter_miss: 5.5, starter_medlog: 0.64 },
    { seed: 8, miss: 4.31, medlog: 0.48, starter_miss: 5.51, starter_medlog: 0.69 },
  ],
  rejected: 'category-median multiples: held-out miss x5.97–6.45, worse than the starter — rejected',
};

/** Active minutes the farm plan takes: 5 + 15 + 10×8 weekly + 10 + 5. */
export const FARM_ACTIVE_MINUTES = 115;

/** Gas the farm plan spends, in dollars (first tx $3 + setup gas $4–$8 + $2/week × 8). */
export function farmSpentUsd(capital: number): number {
  return 3 + (capital >= 150 ? 8 : 4) + 16;
}

/** A farm step: the action, what it costs, how long it takes, and how many transactions. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
  txs: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  token_odds: number;
  airdrop_pool_usd: number;
  farmer_share: number;
  farm_capital_usd: number;
  expected_value_usd: number;
  ev_per_hour_usd: number;
  farm_verdict: string;
  model: {
    growth_pct: number;
    growth_contrib_log10: number;
    age_contrib_log10: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  token_odds: number;
  airdrop_pool_usd: number;
  farmer_share: number;
  farm_capital_usd: number;
  expected_value_usd: number;
  ev_per_hour_usd: number;
  farm_verdict: string;
  growth_pct: number;
  growth_contrib_log10: number;
  age_contrib_log10: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  validation: typeof VALIDATION;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** The fitted terms and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; growthPct: number; growthContrib: number; ageContrib: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = clamp(rawGrowth, model.growth_floor, model.growth_cap);
  const growthContrib = clamp(model.growth_coef * (growthPct / 100), -model.growth_clamp_log10, model.growth_clamp_log10);
  const ageForModel = age ?? model.unknown_age_days;
  const ageYears = Math.min(Math.max(ageForModel, 0), model.maturity_days) / 365;
  const ageContrib = clamp(model.age_coef * ageYears, -model.age_clamp_log10, model.age_clamp_log10);
  const logImplied = model.intercept + model.log_tvl_coef * Math.log10(Math.max(1, protocol.tvl_usd)) + growthContrib + ageContrib;
  const implied = Math.max(1, Math.round(Math.pow(10, logImplied)));
  return { implied, growthPct, growthContrib, ageContrib, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/**
 * Token odds from the peers' own record: for a category, the share of its protocols that already
 * record a token, smoothed toward the global rate with a (live+2)/(total+12) prior. A category whose
 * protocols almost never carry a token (Risk Curators: 1 of 39) scores near 0.06; one whose
 * protocols usually do (Basis Trading: 8 of 21) scores near 0.27.
 */
export function tokenOdds(category: string | null, snapshot: Snapshot): number {
  const cat = category ?? 'Unknown';
  let live = 0;
  let total = 0;
  for (const p of snapshot.protocols) {
    if ((p.category ?? 'Unknown') !== cat) continue;
    total += 1;
    if (p.mcap_usd !== null) live += 1;
  }
  return Math.round(((live + 2) / (total + 12)) * 1e4) / 1e4;
}

/**
 * Per-user expected value, stated plainly so it can be checked:
 * - airdrop pool = 5% of implied value (a typical allocation to early users);
 * - the farmer captures a share of that pool equal to their capital share of TVL,
 *   floored at 1 in 1,000 (one farmer among a thousand active ones);
 * - gas across the plan is ~$23–$27, active time ~1.92 hours (115 minutes).
 * If you are one farmer among 10,000, divide these figures by ten.
 */
export function userExpectedValue(implied: number, odds: number, capital: number, tvl: number): { pool: number; share: number; ev: number } {
  const pool = Math.round(implied * 0.05);
  const share = Math.max(capital / Math.max(1, tvl), 0.001);
  return { pool, share, ev: Math.round(implied * odds * 0.05 * share) };
}

/** The farm verdict from expected value per active hour. */
export function farmVerdict(evPerHour: number, capital: number): string {
  if (evPerHour >= 50) return 'Farm first: about $' + evPerHour.toFixed(0) + ' expected per active hour after gas at $' + capital + ' capital — the strongest use of ~2 hours on this board.';
  if (evPerHour >= 10) return 'Worth a look: about $' + evPerHour.toFixed(0) + ' expected per active hour after gas at $' + capital + ' capital.';
  if (evPerHour >= 0) return 'Marginal: about $' + evPerHour.toFixed(0) + ' expected per active hour after gas — only if you already use the protocol.';
  return 'Skip: about $' + evPerHour.toFixed(0) + ' expected per active hour after gas — the same hours pay better elsewhere on this board.';
}

/** The headline sentence's figures: how many watchlist slugs, how many rows, how many live protocols. */
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped. Never a replacement
  // for a watchlist row: a chosen protocol stays chosen.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const { implied, growthPct, growthContrib, ageContrib, age } = impliedValue(p, snapshot.as_of, model);
    const odds = tokenOdds(p.category, snapshot);
    const capital = capitalFor(p);
    const uev = userExpectedValue(implied, odds, capital, p.tvl_usd);
    const expected = Math.max(1, uev.ev);
    const evPerHour = Math.round(((uev.ev - farmSpentUsd(capital)) / (FARM_ACTIVE_MINUTES / 60)) * 100) / 100;
    return { p, implied, growthPct, growthContrib, ageContrib, age, odds, expected, evPerHour, pool: uev.pool, share: uev.share, capital };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    token_odds: s.odds,
    airdrop_pool_usd: s.pool,
    farmer_share: s.share,
    farm_capital_usd: s.capital,
    expected_value_usd: s.expected,
    ev_per_hour_usd: s.evPerHour,
    farm_verdict: farmVerdict(s.evPerHour, s.capital),
    model: {
      growth_pct: s.growthPct,
      growth_contrib_log10: Math.round(s.growthContrib * 1e4) / 1e4,
      age_contrib_log10: Math.round(s.ageContrib * 1e4) / 1e4,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost, time and transactions, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}. Transactions: ${step.txs}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost, a time and a transaction count.
 * The plan is derived from the protocol's own record (category, chains, TVL, age), never from a
 * hand-written list of names. Total: ~$23–$27 of gas spent, ~115 active minutes over 8 weeks, ~12 transactions.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
      txs: 1,
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
      txs: 1,
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week for 8 weeks',
      txs: 8,
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
      txs: 0,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
      txs: 1,
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
      txs: 0,
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    token_odds: row.token_odds,
    airdrop_pool_usd: row.airdrop_pool_usd,
    farmer_share: row.farmer_share,
    farm_capital_usd: row.farm_capital_usd,
    expected_value_usd: row.expected_value_usd,
    ev_per_hour_usd: row.ev_per_hour_usd,
    farm_verdict: row.farm_verdict,
    growth_pct: row.model.growth_pct,
    growth_contrib_log10: row.model.growth_contrib_log10,
    age_contrib_log10: row.model.age_contrib_log10,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    validation: VALIDATION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
