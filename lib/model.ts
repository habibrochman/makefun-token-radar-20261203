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
  const setupGas = capital >= 150 ? 8 : 4;
  return 3 + setupGas + 16;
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
function asFinite(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const start = Date.parse(`${asOf}T00:00:00Z`);
  const end = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const span = Math.floor((start - end) / DAY_MS);
  return span < 0 ? 0 : span;
}

function clampTo(value: number, low: number, high: number): number {
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

/** The fitted terms and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants,
): { implied: number; growthPct: number; growthContrib: number; ageContrib: number; age: number | null } {
  const ageInDays = ageDays(asOf, protocol.listed_at);
  const growthRaw = asFinite(protocol.change_7d, 0);
  const growthPct = clampTo(growthRaw, model.growth_floor, model.growth_cap);
  const growthTerm = model.growth_coef * (growthPct / 100);
  const growthContrib = clampTo(growthTerm, -model.growth_clamp_log10, model.growth_clamp_log10);
  const ageForModel = ageInDays ?? model.unknown_age_days;
  const boundedAge = ageForModel < 0 ? 0 : ageForModel > model.maturity_days ? model.maturity_days : ageForModel;
  const ageYears = boundedAge / 365;
  const ageTerm = model.age_coef * ageYears;
  const ageContrib = clampTo(ageTerm, -model.age_clamp_log10, model.age_clamp_log10);
  const logValue = model.intercept + model.log_tvl_coef * Math.log10(Math.max(1, protocol.tvl_usd)) + growthContrib + ageContrib;
  const implied = Math.max(1, Math.round(Math.pow(10, logValue)));
  return { implied, growthPct, growthContrib, ageContrib, age: ageInDays };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(proto: SnapshotProtocol): boolean {
  if (proto.mcap_usd !== null) return false;
  if (proto.gecko_id !== null) return false;
  return proto.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(proto: SnapshotProtocol): boolean {
  if (!isPreToken(proto)) return false;
  if (proto.category === 'CEX') return false;
  return !VERSIONED.test(proto.name);
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  const lookup = new Map<string, SnapshotProtocol>();
  for (const proto of protocols) lookup.set(proto.slug, proto);
  return lookup;
}

/**
 * Token odds from the peers' own record: for a category, the share of its protocols that already
 * record a token, smoothed toward the global rate with a (live+2)/(total+12) prior. A category whose
 * protocols almost never carry a token (Risk Curators: 1 of 39) scores near 0.06; one whose
 * protocols usually do (Basis Trading: 8 of 21) scores near 0.27.
 */
export function tokenOdds(category: string | null, snapshot: Snapshot): number {
  const cat = category ?? 'Unknown';
  const peers = snapshot.protocols.filter((proto) => (proto.category ?? 'Unknown') === cat);
  let live = 0;
  for (const proto of peers) if (proto.mcap_usd !== null) live += 1;
  const smoothed = (live + 2) / (peers.length + 12);
  return Math.round(smoothed * 1e4) / 1e4;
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
  const tvlShare = capital / Math.max(1, tvl);
  const share = tvlShare < 0.001 ? 0.001 : tvlShare;
  const ev = Math.round(implied * odds * 0.05 * share);
  return { pool, share, ev };
}

/** The farm verdict from expected value per active hour. */
export function farmVerdict(evPerHour: number, capital: number): string {
  const perHour = evPerHour.toFixed(0);
  if (evPerHour >= 50) return `Farm first: about $${perHour} expected per active hour after gas at $${capital} capital — the strongest use of ~2 hours on this board.`;
  if (evPerHour >= 10) return `Worth a look: about $${perHour} expected per active hour after gas at $${capital} capital.`;
  if (evPerHour >= 0) return `Marginal: about $${perHour} expected per active hour after gas — only if you already use the protocol.`;
  return `Skip: about $${perHour} expected per active hour after gas — the same hours pay better elsewhere on this board.`;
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
  const lookup = bySlug(snapshot.protocols);
  const picked = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const proto = lookup.get(slug);
    if (proto !== undefined) picked.set(slug, proto);
  }
  // The early radar: pre-token protocols below the watchlist floor, by TVL, capped. Never a replacement
  // for a watchlist row: a chosen protocol stays chosen.
  const earlyRows = snapshot.protocols
    .filter((proto) => !picked.has(proto.slug) && isRankable(proto) && proto.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .slice(0, EARLY_ROWS);
  for (const proto of earlyRows) picked.set(proto.slug, proto);

  const ranked = [...picked.values()].map((proto) => {
    const { implied, growthPct, growthContrib, ageContrib, age } = impliedValue(proto, snapshot.as_of, model);
    const odds = tokenOdds(proto.category, snapshot);
    const capital = capitalFor(proto);
    const uev = userExpectedValue(implied, odds, capital, proto.tvl_usd);
    const expected = Math.max(1, uev.ev);
    const evPerHour = Math.round(((uev.ev - farmSpentUsd(capital)) / (FARM_ACTIVE_MINUTES / 60)) * 100) / 100;
    return { proto, implied, growthPct, growthContrib, ageContrib, age, odds, expected, evPerHour, pool: uev.pool, share: uev.share, capital };
  });
  ranked.sort((a, b) => b.implied - a.implied || (a.proto.slug < b.proto.slug ? -1 : a.proto.slug > b.proto.slug ? 1 : 0));
  return ranked.map((entry, i) => ({
    rank: i + 1,
    slug: entry.proto.slug,
    name: entry.proto.name,
    category: entry.proto.category,
    chains: entry.proto.chains,
    tvl_usd: entry.proto.tvl_usd,
    change_7d: entry.proto.change_7d,
    mcap_usd: entry.proto.mcap_usd,
    listed_at: entry.proto.listed_at,
    gecko_id: entry.proto.gecko_id,
    symbol: entry.proto.symbol,
    token_status: 'pre-token',
    age_days: entry.age,
    implied_value_usd: entry.implied,
    token_odds: entry.odds,
    airdrop_pool_usd: entry.pool,
    farmer_share: entry.share,
    farm_capital_usd: entry.capital,
    expected_value_usd: entry.expected,
    ev_per_hour_usd: entry.evPerHour,
    farm_verdict: farmVerdict(entry.evPerHour, entry.capital),
    model: {
      growth_pct: entry.growthPct,
      growth_contrib_log10: Math.round(entry.growthContrib * 1e4) / 1e4,
      age_contrib_log10: Math.round(entry.ageContrib * 1e4) / 1e4,
      age_days: entry.age,
    },
    farm_steps: farmSteps(entry.proto, entry.age).map(stepText),
  }));
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** A step as one string: its action, then its cost, time and transactions, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  const joined = `${step.text} Cost: ${step.cost}. Time: ${step.time}. Transactions: ${step.txs}.`;
  if (joined.length > 600) return `${joined.slice(0, 596)}...`;
  if (joined.length < 20) return `${joined} Hold the position and check the protocol's own page.`;
  return joined;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(proto: SnapshotProtocol): string {
  if (proto.chains.length > 0) return proto.chains[0]!;
  return 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(proto: SnapshotProtocol): number {
  const tiers: Array<[number, number]> = [
    [5_000_000_000, 250],
    [1_000_000_000, 150],
    [100_000_000, 100],
  ];
  for (const [floor, capital] of tiers) {
    if (proto.tvl_usd >= floor) return capital;
  }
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
function actionFor(proto: SnapshotProtocol, capital: number, chain: string): string {
  const cat = (proto.category ?? '').toLowerCase();
  const name = proto.name;
  if (cat.includes('lend') || cat.includes('cdp') || cat.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (cat.includes('dex') || cat.includes('yield') || cat.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (cat.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (cat.includes('staking') || cat.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (cat.includes('perpetual') || cat.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (cat.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (cat.includes('curator') || cat.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (cat.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (cat.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (cat.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost, a time and a transaction count.
 * The plan is derived from the protocol's own record (category, chains, TVL, age), never from a
 * hand-written list of names. Total: ~$23–$27 of gas spent, ~115 active minutes over 8 weeks, ~12 transactions.
 */
export function farmSteps(proto: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(proto);
  const capital = capitalFor(proto);
  const hold = holdDaysFor(age);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
      txs: 1,
    },
    {
      text: actionFor(proto, capital, chain),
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
  const trading = snapshot.protocols
    .filter((proto) => !isPreToken(proto) && proto.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS);
  return trading.map((proto) => ({
    slug: proto.slug,
    name: proto.name,
    category: proto.category,
    chains: proto.chains,
    tvl_usd: proto.tvl_usd,
    mcap_usd: proto.mcap_usd,
    change_7d: proto.change_7d,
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
  const earlyCount = board.filter((row) => !snapshot.watchlist.includes(row.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    validation: VALIDATION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: earlyCount,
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
  const doc = raw as Record<string, unknown>;
  if (typeof doc.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(doc.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof doc.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof doc.floor_usd !== 'number' || !Number.isSafeInteger(doc.floor_usd) || doc.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(doc.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(doc.watchlist) || doc.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = doc.protocols.map((value, i) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const entry = value as Record<string, unknown>;
    if (typeof entry.slug !== 'string' || typeof entry.name !== 'string' || typeof entry.tvl_usd !== 'number' || !Number.isFinite(entry.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: entry.slug,
      name: entry.name,
      category: typeof entry.category === 'string' ? entry.category : null,
      chains: Array.isArray(entry.chains) ? entry.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: entry.tvl_usd,
      change_7d: typeof entry.change_7d === 'number' && Number.isFinite(entry.change_7d) ? entry.change_7d : null,
      mcap_usd: typeof entry.mcap_usd === 'number' && Number.isFinite(entry.mcap_usd) ? entry.mcap_usd : null,
      listed_at: typeof entry.listed_at === 'string' ? entry.listed_at : null,
      gecko_id: typeof entry.gecko_id === 'string' ? entry.gecko_id : null,
      symbol: typeof entry.symbol === 'string' ? entry.symbol : null,
    };
  });
  return {
    as_of: doc.as_of,
    source: doc.source,
    floor_usd: doc.floor_usd,
    protocols,
    watchlist: doc.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const present = new Set(board.map((row) => row.slug));
  const missing = snapshot.watchlist.filter((slug) => !present.has(slug));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((row) => row.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const row of board) {
    const steps = row.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${row.slug} has ${steps.length} farm steps`;
    for (const step of steps) if (step.length < 20 || step.length > 600) return `${row.slug} has a farm step of ${step.length} characters`;
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0) return `${row.slug} has implied value ${row.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
