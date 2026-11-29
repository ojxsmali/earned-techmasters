// EARNED engine: deterministic, pure TypeScript, no I/O.
// A marketplace has hundreds of strategies. Most have no edge; a few do.
// Ranked by return, the top is crowded with lucky, volatile, short records.
// We learn from the WHOLE marketplace what luck looks like (empirical-Bayes
// mixture fitted by EM), give each creator P(skill), and settle escrowed
// subscription fees as fee × P(skill) to the creator, the rest refunded.

export type Creator = {
  id: number;
  name: string;
  skilled: boolean; // ground truth (only the simulator knows)
  vol: number; // daily volatility
  days: number; // length of the public record
  returns: number[]; // daily returns, public record
  future: number[]; // next 250 days (out-of-sample)
};

export type Scored = Creator & {
  total: number; // sum of daily returns over the record (≈ total return)
  recent: number; // sum of the last LEADERBOARD_DAYS daily returns: what leaderboards rank by
  sharpe: number; // annualised Sharpe of the record
  z: number; // daily Sharpe × √days: how many standard errors from zero
  pSkill: number; // posterior probability of skill
  luckTwins: number; // expected no-edge creators with a record at least this good
};

export type Fit = { pi: number; mu: number; tau: number; iters: number };

// ---------- seeded RNG ----------
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
function gauss(r: () => number) {
  const u = Math.max(1e-12, r()), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function normCdf(x: number) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}
const npdf = (x: number, m: number, v: number) => Math.exp(-((x - m) ** 2) / (2 * v)) / Math.sqrt(2 * Math.PI * v);

// ---------- a simulated marketplace ----------
export type MarketConfig = { creators: number; skillShare: number; skillSharpe: number; seed: number };
export const DEFAULT_MARKET: MarketConfig = { creators: 600, skillShare: 0.08, skillSharpe: 1.0, seed: 42 };
// Marketplaces rank by recent ROI; we use the last 60 trading days.
export const LEADERBOARD_DAYS = 60;

const FIRST = ["Alpha", "Delta", "Theta", "Gamma", "Nova", "Apex", "Quant", "Turbo", "Zen", "Iron", "Moon", "Swift", "Prime", "Pulse", "Vega", "Orbit"];
const LAST = ["Scalper", "Breakout", "Grid", "Momentum", "Reversion", "Carry", "Straddle", "Trend", "Hedge", "Sniper", "Wave", "Flow"];

export function simulateMarket(cfg: MarketConfig = DEFAULT_MARKET): Creator[] {
  const r = rng(cfg.seed);
  const out: Creator[] = [];
  for (let id = 0; id < cfg.creators; id++) {
    const skilled = r() < cfg.skillShare;
    const vol = 0.005 + r() * 0.035; // 0.5% – 4% a day
    const days = 60 + Math.floor(r() * 440); // 60 – 500 trading days of record
    const srAnn = skilled ? Math.max(0.4, cfg.skillSharpe + 0.3 * gauss(r)) : 0;
    const mu = (srAnn / Math.sqrt(252)) * vol;
    const draw = () => mu + vol * gauss(r);
    const returns = Array.from({ length: days }, draw);
    const future = Array.from({ length: 250 }, draw);
    const name = `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]} #${100 + id}`;
    out.push({ id, name, skilled, vol, days, returns, future });
  }
  return out;
}

// ---------- the skill model ----------
// Daily Sharpe s_i with standard error 1/√T_i.
// Luck: s ~ N(0, 1/T).  Skill: s ~ N(mu, tau² + 1/T).  Mix weight pi.
// EM learns pi, mu, tau from all creators at once.
function stats(xs: number[]) {
  const n = xs.length;
  const m = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, n - 1)) || 1e-9;
  return { n, m, sd, sr: m / sd };
}

// tau (the spread of true skill) is fixed: ~0.3 annual Sharpe. Letting EM learn
// it too makes the skill bump smear into the luck bump and overstates pi.
export const SKILL_SPREAD = 0.3 / Math.sqrt(252);
// "Skill" = an edge worth paying a fee for: annual Sharpe of at least 0.75.
// Without this floor EM can trade "many creators, tiny edge" for "few, real edge".
export const MIN_SKILL = 0.75 / Math.sqrt(252);

export function fitSkill(xs: { sr: number; n: number }[], iters = 300): Fit {
  let pi = 0.2, mu = 0.05;
  const tau = SKILL_SPREAD;
  let k = 0;
  for (; k < iters; k++) {
    let sw = 0, swx = 0, swp = 0;
    for (const x of xs) {
      const se2 = 1 / x.n;
      const a = (1 - pi) * npdf(x.sr, 0, se2);
      const b = pi * npdf(x.sr, mu, tau * tau + se2);
      const w = b / (a + b || 1e-300);
      const prec = 1 / (tau * tau + se2);
      sw += w; swx += w * x.sr * prec; swp += w * prec;
    }
    const nPi = Math.min(0.95, Math.max(0.001, sw / xs.length));
    const nMu = Math.max(MIN_SKILL, swx / Math.max(1e-12, swp));
    const done = Math.abs(nPi - pi) + Math.abs(nMu - mu) < 1e-10;
    pi = nPi; mu = nMu;
    if (done) break;
  }
  return { pi, mu, tau, iters: k };
}

export function pSkill(sr: number, n: number, f: Fit) {
  const se2 = 1 / n;
  const a = (1 - f.pi) * npdf(sr, 0, se2);
  const b = f.pi * npdf(sr, f.mu, f.tau * f.tau + se2);
  return b / (a + b || 1e-300);
}

export function score(creators: Creator[], includeLiveYear = false): { scored: Scored[]; fit: Fit } {
  const st = creators.map((c) => stats(includeLiveYear ? [...c.returns, ...c.future] : c.returns));
  const fit = fitSkill(st.map((s) => ({ sr: s.sr, n: s.n })));
  const nLuck = creators.length * (1 - fit.pi);
  const scored = creators.map((c, i) => {
    const s = st[i];
    const z = s.sr * Math.sqrt(s.n);
    return {
      ...c,
      total: s.m * s.n,
      recent: c.returns.slice(-LEADERBOARD_DAYS).reduce((a, b) => a + b, 0),
      sharpe: s.sr * Math.sqrt(252),
      z,
      pSkill: s.sr > 0 ? pSkill(s.sr, s.n, fit) : 0, // no fee for a losing record
      luckTwins: nLuck * (1 - normCdf(z)),
    };
  });
  return { scored, fit };
}

// ---------- fee settlement ----------
// Each subscription fee sits in escrow; at settlement the creator receives
// fee × P(skill) and the subscriber gets the rest back.
// Payout curve: nothing below FLOOR, the full fee from BAR, linear between.
export const PAYOUT = { floor: 0.15, bar: 0.6 };
export function payout(p: number) {
  return Math.max(0, Math.min(1, (p - PAYOUT.floor) / (PAYOUT.bar - PAYOUT.floor)));
}

export function settle(fee: number, p: number) {
  const toCreator = Math.round(fee * payout(p));
  return { toCreator, refund: fee - toCreator };
}

// ---------- plain-English explanation ----------
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
export function explain(c: Scored, market: number): string[] {
  const lines: string[] = [];
  lines.push(`Return ${c.total >= 0 ? "+" : ""}${pct(c.total)} over ${c.days} trading days, at ${(c.vol * 100).toFixed(1)}% daily swings.`);
  lines.push(`That's ${Math.abs(c.z).toFixed(1)} standard errors ${c.z >= 0 ? "above" : "below"} zero (Sharpe ${c.sharpe.toFixed(2)}).`);
  if (c.total > 0) {
    const twins = c.luckTwins;
    lines.push(
      twins >= 1
        ? `Among ${market} strategies, about ${Math.round(twins)} with no edge at all would show a record this good by chance.`
        : `Fewer than 1 in ${market} no-edge strategies would show a record this good by chance.`,
    );
  }
  const pay = payout(c.pSkill);
  lines.push(`P(skill) ${pct(c.pSkill)}: the creator earns ${pct(pay)} of each fee, ${pct(1 - pay)} goes back to traders.`);
  return lines;
}

// ---------- evidence ----------
export type Evidence = {
  markets: number;
  creators: number;
  topN: number;
  byReturn: { skilledShare: number; oosAnnual: number };
  byEarned: { skilledShare: number; oosAnnual: number };
  luckFeeShare: { flat: number; earned: number }; // share of leaderboard fees paid to no-edge creators
  skilledKeep: number; // share of fees skilled leaderboard creators still receive under EARNED
  refunded: number; // share of all leaderboard fees returned to subscribers
  perHundred: { flatLuck: number; flatSkill: number; luck: number; skill: number; refund: number }; // ₹ of every ₹100 of leaderboard fees
  fitError: number; // mean |estimated skill share − true share|
  pairAccuracy: number; // skilled vs lucky pairs from the top-40 ROI leaderboard: how often EARNED scores the skilled one higher
  pairs: number;
};

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

// Subscribers follow the top-N leaderboard by recent ROI (status quo).
// Out-of-sample results are compared at equal risk (each copy scaled to 1% daily vol).
export function evidence(markets: number, topN = 20): Evidence {
  const acc = { rS: [] as number[], rO: [] as number[], eS: [] as number[], eO: [] as number[], fF: [] as number[], fE: [] as number[], keep: [] as number[], fitE: [] as number[], ref: [] as number[], pl: [] as number[], ps: [] as number[] };
  let creators = 0;
  let pairRight = 0, pairN = 0;
  for (let k = 0; k < markets; k++) {
    const cfg = { ...DEFAULT_MARKET, seed: 1000 + k };
    const market = simulateMarket(cfg);
    const { scored, fit } = score(market);
    // escrow settles after the subscription year, on the record plus that live year
    const settleP = new Map(score(market, true).scored.map((c) => [c.id, c.pSkill]));
    creators = scored.length;
    const oos = (c: Scored) => (mean(c.future) / c.vol) * 0.01 * 252;
    const byRet = [...scored].sort((a, b) => b.recent - a.recent).slice(0, topN);
    const byP = [...scored].sort((a, b) => b.pSkill - a.pSkill || b.z - a.z).slice(0, topN);
    acc.rS.push(mean(byRet.map((c) => +c.skilled))); acc.rO.push(mean(byRet.map(oos)));
    acc.eS.push(mean(byP.map((c) => +c.skilled))); acc.eO.push(mean(byP.map(oos)));
    // fees on the status-quo leaderboard: flat vs EARNED
    const flatLuck = mean(byRet.map((c) => +!c.skilled));
    const P = (c: Scored) => payout(settleP.get(c.id)!);
    const paid = byRet.reduce((a, c) => a + P(c), 0);
    const paidLuck = byRet.filter((c) => !c.skilled).reduce((a, c) => a + P(c), 0);
    acc.fF.push(flatLuck); acc.fE.push(paid > 0 ? paidLuck / paid : 0);
    acc.ref.push(1 - paid / byRet.length);
    acc.pl.push((paidLuck / byRet.length) * 100); acc.ps.push(((paid - paidLuck) / byRet.length) * 100);
    const sk = byRet.filter((c) => c.skilled);
    if (sk.length) acc.keep.push(mean(sk.map(P)));
    acc.fitE.push(Math.abs(fit.pi - scored.filter((c) => c.skilled).length / scored.length));
    // skilled vs lucky pairs from the top 40 of the ROI leaderboard
    const top40 = [...scored].sort((a, b) => b.recent - a.recent).slice(0, 40);
    const ts = top40.filter((c) => c.skilled), tl = top40.filter((c) => !c.skilled);
    for (let i = 0; i < Math.min(ts.length, tl.length); i++) { pairN++; if (ts[i].pSkill > tl[i].pSkill) pairRight++; }
  }
  return {
    markets, creators, topN,
    byReturn: { skilledShare: mean(acc.rS), oosAnnual: mean(acc.rO) },
    byEarned: { skilledShare: mean(acc.eS), oosAnnual: mean(acc.eO) },
    luckFeeShare: { flat: mean(acc.fF), earned: mean(acc.fE) },
    skilledKeep: mean(acc.keep),
    refunded: mean(acc.ref),
    perHundred: { flatLuck: mean(acc.fF) * 100, flatSkill: (1 - mean(acc.fF)) * 100, luck: mean(acc.pl), skill: mean(acc.ps), refund: mean(acc.ref) * 100 },
    fitError: mean(acc.fitE),
    pairAccuracy: pairRight / Math.max(1, pairN),
    pairs: pairN,
  };
}
