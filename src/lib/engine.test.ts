import { describe, expect, it } from "vitest";
import { DEFAULT_MARKET, simulateMarket, score, fitSkill, pSkill, payout, settle, explain, evidence, PAYOUT } from "./engine";

describe("market simulation", () => {
  it("is deterministic", () => {
    expect(simulateMarket(DEFAULT_MARKET)).toEqual(simulateMarket(DEFAULT_MARKET));
  });
  it("has roughly the configured share of skilled creators", () => {
    const m = simulateMarket(DEFAULT_MARKET);
    const share = m.filter((c) => c.skilled).length / m.length;
    expect(share).toBeGreaterThan(0.05);
    expect(share).toBeLessThan(0.12);
  });
});

describe("skill model", () => {
  it("learns the skilled share from the population", () => {
    const m = simulateMarket(DEFAULT_MARKET);
    const { fit } = score(m);
    const truth = m.filter((c) => c.skilled).length / m.length;
    expect(Math.abs(fit.pi - truth)).toBeLessThan(0.05);
  });
  it("finds no skill in a market of pure luck", () => {
    const { fit } = score(simulateMarket({ ...DEFAULT_MARKET, skillShare: 0 }));
    expect(fit.pi).toBeLessThan(0.05);
  });
  it("P(skill) rises with evidence: same Sharpe, longer record", () => {
    const f = fitSkill([{ sr: 0, n: 100 }, { sr: 0.07, n: 300 }]);
    const fit = { ...f, pi: 0.1 };
    expect(pSkill(0.07, 500, fit)).toBeGreaterThan(pSkill(0.07, 60, fit));
  });
  it("skilled creators score higher than lucky ones on average", () => {
    const { scored } = score(simulateMarket(DEFAULT_MARKET));
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(avg(scored.filter((c) => c.skilled).map((c) => c.pSkill))).toBeGreaterThan(2 * avg(scored.filter((c) => !c.skilled).map((c) => c.pSkill)));
  });
});

describe("fees", () => {
  it("payout curve: nothing below the floor, everything above the bar", () => {
    expect(payout(PAYOUT.floor - 0.01)).toBe(0);
    expect(payout(PAYOUT.bar)).toBe(1);
    expect(payout(0.99)).toBe(1);
  });
  it("settlement always adds up to the fee", () => {
    for (const p of [0, 0.2, 0.37, 0.6, 1]) {
      const s = settle(999, p);
      expect(s.toCreator + s.refund).toBe(999);
    }
  });
  it("explanations mention the payout", () => {
    const { scored } = score(simulateMarket(DEFAULT_MARKET));
    const lines = explain(scored[0], scored.length);
    expect(lines.at(-1)).toMatch(/earns \d+% of each fee/);
  });
});

describe("evidence", () => {
  it("cuts fees paid for luck and picks more skill than the ROI leaderboard", () => {
    const e = evidence(12);
    expect(e.byEarned.skilledShare).toBeGreaterThan(e.byReturn.skilledShare + 0.1);
    expect(e.perHundred.luck).toBeLessThan(e.perHundred.flatLuck / 3);
  });
});
