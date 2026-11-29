"use client";

import { useMemo, useState } from "react";
import { DEFAULT_MARKET, simulateMarket, score, Scored, rng } from "@/lib/engine";
import ev from "@/lib/evidence.json";

const ROUNDS = 8;

// Pairs from the top 40 of the ROI leaderboard: one skilled, one lucky.
// That is the real choice a subscriber faces.
function makePairs(seed: number): [Scored, Scored][] {
  const pairs: [Scored, Scored][] = [];
  const r = rng(seed * 13 + 1);
  for (let k = 0; pairs.length < ROUNDS && k < 20; k++) {
    const { scored } = score(simulateMarket({ ...DEFAULT_MARKET, seed: seed * 100 + k }));
    const top = [...scored].sort((a, b) => b.recent - a.recent).slice(0, 40);
    const sk = top.filter((c) => c.skilled), lk = top.filter((c) => !c.skilled);
    for (let i = 0; i < Math.min(sk.length, lk.length) && pairs.length < ROUNDS; i++)
      pairs.push(r() < 0.5 ? [sk[i], lk[i]] : [lk[i], sk[i]]);
  }
  return pairs;
}

export function SkillGame() {
  // seed 2: EARNED scores 6/8 (near its long-run rate) and A/B are balanced 4/4
  const [seed, setSeed] = useState(2);
  const pairs = useMemo(() => makePairs(seed), [seed]);
  const [round, setRound] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [tally, setTally] = useState({ you: 0, earned: 0 });

  const done = round >= pairs.length;
  const pair = pairs[Math.min(round, pairs.length - 1)];
  const earnedPick = pair[0].pSkill >= pair[1].pSkill ? 0 : 1;
  const answer = pair[0].skilled ? 0 : 1;

  const choose = (k: number) => {
    if (pick !== null) return;
    setPick(k);
    setTally((s) => ({ you: s.you + (k === answer ? 1 : 0), earned: s.earned + (earnedPick === answer ? 1 : 0) }));
  };
  const next = () => { setPick(null); setRound((x) => x + 1); };
  const restart = () => { setSeed((x) => x + 1); setRound(0); setPick(null); setTally({ you: 0, earned: 0 }); };

  if (done) {
    return (
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-8 text-center">
          <div className="text-sm font-bold text-faint">You</div>
          <div className="display tnum text-8xl font-extrabold">{tally.you}<span className="text-3xl text-faint">/{pairs.length}</span></div>
        </div>
        <div className="card bg-gold! p-8 text-center">
          <div className="text-sm font-bold">EARNED</div>
          <div className="display tnum text-8xl font-extrabold">{tally.earned}<span className="text-3xl opacity-50">/{pairs.length}</span></div>
        </div>
        <div className="card flex flex-col justify-between gap-4 p-7">
          <p className="text-lg leading-snug text-sub">
            Short games are noisy. Over {ev.pairs.toLocaleString()} leaderboard pairs, EARNED picks the skilled one{" "}
            <b className="text-ink">{Math.round(ev.pairAccuracy * 100)}%</b> of the time (a coin flip gets 50%), for all 600 strategies at once, every day.
          </p>
          <button onClick={restart} className="btn btn-ink self-start px-6 py-3">Play a new market ↻</button>
        </div>
      </div>
    );
  }

  return (
    <div className="card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5" aria-label={`Round ${round + 1} of ${pairs.length}`}>
          {pairs.map((_, i) => (
            <span key={i} className={`h-2.5 rounded-full transition-all duration-300 ${i < round ? "w-5 bg-faint" : i === round ? "w-10 bg-gold" : "w-5 bg-line"}`} />
          ))}
        </div>
        <div className="flex gap-2 text-sm font-bold">
          <span className="rounded-xl bg-well px-3 py-1.5">You {tally.you}</span>
          <span className="rounded-xl bg-gold px-3 py-1.5">EARNED {tally.earned}</span>
        </div>
      </div>
      <h3 className="display mt-4 text-4xl font-extrabold">Which one would you pay for?</h3>
      <p className="mt-1 text-sub">Both are in the top 40 of the 60-day ROI leaderboard. One has a real edge, the other got lucky.</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {pair.map((c, k) => (
          <Card key={c.id} c={c} label={k === 0 ? "A" : "B"} onPick={() => choose(k)} state={pick === null ? "open" : k === answer ? "right" : "wrong"} picked={pick === k} earned={earnedPick === k} />
        ))}
      </div>
      {pick !== null && (
        <div className="rise mt-5 flex flex-wrap items-center gap-4 rounded-2xl bg-well p-4">
          <p className="flex-1 text-lg">
            {pick === answer ? <b className="text-gold-deep">Correct.</b> : <b className="text-red">That was luck.</b>}{" "}
            <span className="text-sub">
              EARNED {earnedPick === answer ? "got it right" : pick === answer ? "got this one wrong" : "got this one wrong too"}: it gave the skilled one {Math.round(pair[answer].pSkill * 100)}% and the lucky one {Math.round(pair[1 - answer].pSkill * 100)}%.
            </span>
          </p>
          <button onClick={next} className="btn btn-ink px-6 py-3">Next →</button>
        </div>
      )}
    </div>
  );
}

function Card({ c, label, onPick, state, picked, earned }: { c: Scored; label: string; onPick: () => void; state: "open" | "right" | "wrong"; picked: boolean; earned: boolean }) {
  let acc = 0;
  const eq = c.returns.map((r) => (acc += r));
  const lo = Math.min(0, ...eq), hi = Math.max(0.01, ...eq);
  const W = 400, H = 150;
  const d = eq.map((v, i) => `${i ? "L" : "M"}${((i / (eq.length - 1)) * W).toFixed(1)},${(6 + (1 - (v - lo) / (hi - lo)) * (H - 12)).toFixed(1)}`).join("");
  const stroke = state === "open" ? "#0d1117" : c.skilled ? "#d99c00" : "#ef3b2d";
  return (
    <button
      onClick={onPick}
      disabled={state !== "open"}
      className={`relative cursor-pointer rounded-2xl border bg-white p-5 text-left transition-all duration-200 active:scale-[0.97] disabled:cursor-default ${state === "open" ? "border-line hover:-translate-y-1 hover:shadow-[0_10px_0_#dbe0e7]" : c.skilled ? "border-gold" : "border-red"} ${picked ? "ring-4 ring-ink" : ""}`}
    >
      <div className="flex items-center justify-between">
        <span className="display grid size-12 place-items-center rounded-xl bg-ink text-2xl font-extrabold text-white">{label}</span>
        <span className="tnum text-sm text-faint">{c.days} days · {(c.vol * 100).toFixed(1)}%/day swings</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" aria-label={`Strategy ${label} cumulative return`}>
        <path d={d} fill="none" stroke={stroke} strokeWidth={3} strokeLinejoin="round" />
      </svg>
      <div className="display tnum mt-1 text-2xl font-extrabold">Total {c.total >= 0 ? "+" : "−"}{Math.abs(c.total * 100).toFixed(0)}%</div>
      {state !== "open" && (
        <div className="rise mt-3 flex flex-wrap gap-2 text-xs font-black">
          <span className={`rounded-md px-2.5 py-1 ${c.skilled ? "bg-gold text-ink" : "bg-red text-white"}`}>{c.skilled ? "SKILL" : "LUCK"}</span>
          <span className="rounded-md bg-well px-2.5 py-1">P(skill) {Math.round(c.pSkill * 100)}%</span>
          {earned && <span className="rounded-md bg-ink px-2.5 py-1 text-white">EARNED&apos;s pick</span>}
        </div>
      )}
    </button>
  );
}
