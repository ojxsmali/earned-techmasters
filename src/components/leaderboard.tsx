"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_MARKET, LEADERBOARD_DAYS, simulateMarket, score, explain, payout, Scored } from "@/lib/engine";
import ev from "@/lib/evidence.json";

const CoinField = dynamic(() => import("./coin-field"), { ssr: false, loading: () => <div className="absolute inset-0 grid place-items-center text-faint">Minting 600 coins…</div> });

const ROWS = 12;
const pct = (x: number, d = 0) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(d)}%`;

// The hero (3D universe) and the leaderboard share one state.
export function Universe() {
  const [seed, setSeed] = useState(DEFAULT_MARKET.seed);
  const [sort, setSort] = useState<"roi" | "earned">("roi");
  const [truth, setTruth] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const [hover, setHover] = useState<{ id: number; x: number; y: number } | null>(null);
  const [compact, setCompact] = useState(false);

  // demo links: ?truth=1 reveals skill, ?sort=earned ranks by P(skill)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("truth") === "1") setTruth(true);
    if (q.get("sort") === "earned") setSort("earned");
    const mq = window.matchMedia("(max-width: 767px)");
    const on = () => setCompact(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const { scored } = useMemo(() => score(simulateMarket({ ...DEFAULT_MARKET, seed })), [seed]);
  const rows = useMemo(
    () => [...scored].sort((a, b) => (sort === "roi" ? b.recent - a.recent : b.pSkill - a.pSkill || b.z - a.z)).slice(0, ROWS),
    [scored, sort],
  );
  const top = useMemo(() => rows.map((c) => c.id), [rows]);
  const picked = scored.find((c) => c.id === sel) ?? rows[0];
  const skilledInTop = rows.filter((c) => c.skilled).length;
  const hovered = hover ? scored[hover.id] : null;
  const rankOf = (id: number) => top.indexOf(id);

  const select = (id: number) => setSel(id);
  const chosen = sel === null ? null : scored[sel];

  return (
    <>
      {/* HERO: the universe */}
      {/* phone: text, then scene, then buttons. md+: text and buttons float over the scene */}
      <section className="card relative flex select-none flex-col overflow-hidden bg-[#f6f7f9] md:block md:h-[min(88vh,780px)] md:min-h-[620px]">
        <div className="relative order-2 h-[440px] md:absolute md:inset-0 md:h-auto">
          <CoinField scored={scored} top={top} truth={truth} selected={sel} compact={compact} onSelect={select}
            onHover={(id, x, y) => setHover(id === null ? null : { id, x, y })} />
        </div>

        <div className="pointer-events-none relative z-10 order-1 p-6 pb-0 sm:p-10 md:absolute md:left-0 md:top-0">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-3 py-1 text-sm font-semibold text-sub backdrop-blur">
              <span className="size-2 rounded-full bg-gold" /> Delta Exchange AlgoHub · Algo Marketplace
            </div>
            <h1 className="display mt-5 text-[clamp(52px,7.6vw,112px)] font-extrabold leading-[0.88]">
              600 strategies.<br /><span className="text-gold-deep">Which ones</span><br />are skill?
            </h1>
            <p className="mt-5 max-w-md text-lg leading-snug text-sub">
              Every coin is a strategy on the marketplace. The front row is today&apos;s top 12 by {LEADERBOARD_DAYS}-day ROI.
              Drag to spin, tap a coin to inspect it, then reveal which ones were just lucky.
            </p>
          </div>
        </div>

        <div className="relative z-10 order-3 p-6 pt-2 sm:p-10 md:absolute md:bottom-0 md:left-0">
          <div className="flex flex-wrap items-center gap-3">
            <div className="seg" role="group" aria-label="Rank the front row by">
              <button aria-pressed={sort === "roi"} onClick={() => setSort("roi")}>Top 12 by ROI</button>
              <button aria-pressed={sort === "earned"} onClick={() => setSort("earned")}>Top 12 by EARNED</button>
            </div>
            <button onClick={() => setTruth((t) => !t)} className={`btn px-5 py-3 text-base ${truth ? "btn-plain" : "btn-red"}`}>
              {truth ? "Put them back" : "Reveal the lucky ones"}
            </button>
            <button onClick={() => { setSeed((s) => s + 1); setSel(null); }} className="btn btn-plain px-4 py-3 text-base">New market ↻</button>
            {truth && (
              <span className="rise rounded-2xl bg-ink px-4 py-3 text-base font-bold text-white">
                Front row: <span className="text-gold">{skilledInTop} skilled</span> · <span className="text-[#ff7a6e]">{ROWS - skilledInTop} lucky</span>
              </span>
            )}
          </div>
        </div>

        {chosen && (
          <div key={chosen.id} className="rise pointer-events-auto absolute right-4 top-4 z-20 w-72 rounded-2xl bg-ink p-4 text-white shadow-2xl sm:right-6 sm:top-6">
            <div className="flex items-start justify-between gap-2">
              <b className="display text-xl leading-tight">{chosen.name}</b>
              <button onClick={() => setSel(null)} aria-label="Close" className="btn grid size-8 shrink-0 place-items-center bg-white/10 text-white">×</button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-white/10 p-2.5"><div className="text-[11px] text-white/60">{LEADERBOARD_DAYS}-day ROI</div><div className="display tnum text-2xl font-extrabold">{pct(chosen.recent)}</div></div>
              <div className={`rounded-xl p-2.5 ${chosen.pSkill < 0.3 ? "bg-red" : "bg-gold text-ink"}`}><div className="text-[11px] opacity-70">P(skill)</div><div className="display tnum text-2xl font-extrabold">{Math.round(chosen.pSkill * 100)}%</div></div>
            </div>
            <div className="mt-2 text-sm text-white/70">Fee split: {Math.round(payout(chosen.pSkill) * 100)}% to creator, {Math.round((1 - payout(chosen.pSkill)) * 100)}% back to traders.</div>
            <a href="#board" className="btn btn-gold mt-3 block px-4 py-2 text-center text-sm">See the full record ↓</a>
          </div>
        )}

        {hovered && hover && (
          <div className="pointer-events-none fixed z-50 w-60 -translate-x-1/2 rounded-2xl bg-ink p-3 text-sm text-white shadow-xl" style={{ left: hover.x, top: hover.y - 118 }}>
            <div className="flex items-center justify-between gap-2">
              <b className="truncate">{hovered.name}</b>
              {truth && <span className={`rounded-md px-1.5 text-[11px] font-black ${hovered.skilled ? "bg-gold text-ink" : "bg-red"}`}>{hovered.skilled ? "SKILL" : "LUCK"}</span>}
            </div>
            <div className="tnum mt-1.5 grid grid-cols-2 gap-1 text-white/80">
              <span>{LEADERBOARD_DAYS}d ROI <b className="text-white">{pct(hovered.recent)}</b></span>
              <span>P(skill) <b className="text-gold">{Math.round(hovered.pSkill * 100)}%</b></span>
              <span>{hovered.days} days</span>
              <span>{rankOf(hovered.id) >= 0 ? `Rank #${rankOf(hovered.id) + 1}` : "Not in top 12"}</span>
            </div>
          </div>
        )}
      </section>

      {/* stat strip */}
      <section className="mt-4 grid gap-4 sm:grid-cols-3">
        <Strip big={`₹${ev.perHundred.flatLuck.toFixed(0)}`} tone="red" t="of every ₹100 in leaderboard fees pays for luck today." />
        <Strip big={`₹${ev.perHundred.luck.toFixed(0)}`} tone="gold" t={`with EARNED, and ₹${ev.perHundred.refund.toFixed(0)} goes back to traders.`} />
        <Strip big={`${Math.round(ev.pairAccuracy * 100)}%`} tone="ink" t="of skill-vs-luck calls right on the leaderboard (a coin flip gets 50%)." />
      </section>

      {/* BOARD */}
      <section id="board" className="scroll-mt-28 pt-20">
        <Head k="01 · The leaderboard" t="Same coins, as a list." s="Tap a row (or a coin above) to open its record. The fee bar shows how EARNED would split the creator's fee." />
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="card min-w-0 p-3 sm:p-5 lg:col-span-7">
            <ol className="space-y-1">
              {rows.map((c, i) => {
                const active = c.id === picked.id;
                return (
                  <li key={`${sort}-${seed}-${c.id}`} className="rise" style={{ animationDelay: `${i * 25}ms` }}>
                    <button onClick={() => setSel(c.id)}
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-2xl px-2 py-2.5 text-left transition-colors duration-150 sm:gap-3 sm:px-3 ${active ? "bg-ink text-white" : "hover:bg-well"}`}>
                      <span className={`tnum grid size-8 shrink-0 place-items-center rounded-full text-sm font-extrabold ${active ? "bg-gold text-ink" : "bg-well text-sub"}`}>{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
                      <span className="tnum w-14 text-right font-bold">{pct(c.recent)}</span>
                      <span className={`tnum hidden w-12 text-right text-sm sm:block ${active ? "text-white/60" : "text-faint"}`}>{c.days}d</span>
                      <SkillBar p={c.pSkill} active={active} />
                      {truth && (
                        <span className={`w-12 shrink-0 rounded-md py-0.5 text-center text-[11px] font-black ${c.skilled ? "bg-gold text-ink" : "bg-red text-white"}`}>{c.skilled ? "SKILL" : "LUCK"}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
          <CreatorPanel c={picked} market={scored.length} truth={truth} />
        </div>
      </section>
    </>
  );
}

function Strip({ big, t, tone }: { big: string; t: string; tone: "red" | "gold" | "ink" }) {
  const color = tone === "red" ? "text-red" : tone === "gold" ? "text-gold-deep" : "text-ink";
  return (
    <div className="card flex items-center gap-4 p-5">
      <span className={`display tnum text-5xl font-extrabold ${color}`}>{big}</span>
      <span className="text-sub">{t}</span>
    </div>
  );
}

export function Head({ k, t, s }: { k: string; t: string; s: string }) {
  return (
    <div className="mb-6">
      <div className="text-sm font-bold uppercase tracking-wider text-gold-deep">{k}</div>
      <h2 className="display mt-2 text-5xl font-extrabold leading-[0.95] sm:text-6xl">{t}</h2>
      <p className="mt-3 max-w-3xl text-lg text-sub">{s}</p>
    </div>
  );
}

function SkillBar({ p, active }: { p: number; active: boolean }) {
  return (
    <span className="flex items-center gap-2 sm:w-24" title={`P(skill) ${Math.round(p * 100)}%`}>
      <span className={`hidden h-2 flex-1 overflow-hidden rounded-full sm:block ${active ? "bg-white/15" : "bg-well"}`}>
        <span className={`block h-full rounded-full ${p < 0.3 ? "bg-red" : "bg-gold"}`} style={{ width: `${Math.max(4, p * 100)}%` }} />
      </span>
      <span className="tnum w-9 text-right text-sm font-extrabold">{Math.round(p * 100)}%</span>
    </span>
  );
}

function CreatorPanel({ c, market, truth }: { c: Scored; market: number; truth: boolean }) {
  const pay = payout(c.pSkill);
  let acc = 0;
  const eq = c.returns.map((r) => (acc += r));
  const lo = Math.min(0, ...eq), hi = Math.max(0.01, ...eq);
  const W = 500, H = 150;
  const yy = (v: number) => 8 + (1 - (v - lo) / (hi - lo)) * (H - 16);
  const d = eq.map((v, i) => `${i ? "L" : "M"}${((i / (eq.length - 1)) * W).toFixed(1)},${yy(v).toFixed(1)}`).join("");
  const split = W * (1 - LEADERBOARD_DAYS / c.days);
  const low = c.pSkill < 0.3;
  return (
    <aside key={c.id} className="card rise flex flex-col p-6 lg:col-span-5" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="display text-3xl font-extrabold leading-tight">{c.name}</div>
        {truth && <span className={`rounded-lg px-2.5 py-1 text-xs font-black ${c.skilled ? "bg-gold text-ink" : "bg-red text-white"}`}>{c.skilled ? "SKILL" : "LUCK"}</span>}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-well p-4">
          <div className="text-xs font-bold text-faint">{LEADERBOARD_DAYS}-day ROI</div>
          <div className="display tnum text-4xl font-extrabold">{pct(c.recent)}</div>
        </div>
        <div className={`rounded-2xl p-4 ${low ? "bg-red text-white" : "bg-gold text-ink"}`}>
          <div className="text-xs font-bold opacity-75">P(skill)</div>
          <div className="display tnum text-4xl font-extrabold">{Math.round(c.pSkill * 100)}%</div>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 w-full" role="img" aria-label="Cumulative return over the whole record">
        <rect x={split} y={0} width={W - split} height={H} fill="#ef3b2d" opacity={0.1} rx={10} />
        <text x={split - 8} y={18} fontSize={13} fontWeight={800} fill="#c42b1f" textAnchor="end">what the leaderboard sees →</text>
        <line x1={0} x2={W} y1={yy(0)} y2={yy(0)} stroke="#0d1117" strokeDasharray="4 5" opacity={0.25} />
        <path d={d} fill="none" stroke="#0d1117" strokeWidth={2.6} strokeLinejoin="round" />
      </svg>
      <div className="text-xs font-semibold text-faint">full record · {c.days} trading days</div>

      <ul className="mt-4 space-y-2 text-[15px] leading-snug text-sub">
        {explain(c, market).map((l) => (
          <li key={l} className="flex gap-2"><span className={`mt-1.5 size-2 shrink-0 rounded-full ${low ? "bg-red" : "bg-gold"}`} /><span>{l}</span></li>
        ))}
      </ul>

      <div className="mt-auto pt-5">
        <div className="flex justify-between text-xs font-bold text-faint">
          <span>Fee split at settlement</span><span>{Math.round(pay * 100)}% / {Math.round((1 - pay) * 100)}%</span>
        </div>
        <div className="mt-1.5 flex h-12 w-full overflow-hidden rounded-xl bg-red text-sm font-extrabold text-white">
          <div className={`flex items-center overflow-hidden whitespace-nowrap bg-gold text-ink transition-all duration-500 ${pay > 0 ? "px-4" : ""}`} style={{ width: `${pay * 100}%` }}>
            {pay > 0.22 && `${Math.round(pay * 100)}% to creator`}
          </div>
          <div className={`flex flex-1 items-center justify-end overflow-hidden whitespace-nowrap ${pay < 1 ? "px-4" : ""}`}>
            {pay < 0.78 && `${Math.round((1 - pay) * 100)}% back to traders`}
          </div>
        </div>
      </div>
    </aside>
  );
}
