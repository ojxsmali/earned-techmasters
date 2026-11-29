"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_MARKET, simulateMarket, score, pSkill, payout, normCdf, PAYOUT } from "@/lib/engine";

// "Skill machine": feed it a strategy, watch a coin run the same three steps
// EARNED runs on every strategy: Learn (the market), Score (P(skill)), Settle (fee split).

type Input = { ret: number; days: number; vol: number }; // total return, trading days, daily swings
const PRESETS: { id: string; label: string; note: string; v: Input }[] = [
  { id: "hot", label: "Hot streak", note: "Leaderboard-style: big return, short record, wild swings", v: { ret: 0.6, days: 70, vol: 0.038 } },
  { id: "pro", label: "Steady pro", note: "Modest swings, a long record that keeps working", v: { ret: 0.8, days: 480, vol: 0.012 } },
  { id: "flip", label: "Coin flip", note: "Almost nothing, for a long time", v: { ret: 0.05, days: 300, vol: 0.025 } },
];

const phi = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function SkillMachine() {
  const { fit, scored } = useMemo(() => score(simulateMarket(DEFAULT_MARKET)), []);
  const [inp, setInp] = useState<Input>(PRESETS[0].v);
  const [preset, setPreset] = useState<string | null>("hot");
  const [run, setRun] = useState(0); // bumps on every change; replays the coin
  const [stage, setStage] = useState(3);

  const sr = inp.ret / inp.days / inp.vol; // daily Sharpe
  const z = sr * Math.sqrt(inp.days);
  const p = sr > 0 ? pSkill(sr, inp.days, fit) : 0;
  const pay = payout(p);
  const twins = scored.length * (1 - fit.pi) * (1 - normCdf(z));

  // replay the coin through the stages after every change (debounced while dragging);
  // on first load the machine simply starts finished
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setStage(0);
    const t = [setTimeout(() => setStage(1), 220), setTimeout(() => setStage(2), 560), setTimeout(() => setStage(3), 900)];
    return () => t.forEach(clearTimeout);
  }, [run]);
  const bump = useRef<ReturnType<typeof setTimeout> | null>(null);
  const change = (next: Partial<Input>, keepPreset = false) => {
    setInp((v) => ({ ...v, ...next }));
    if (!keepPreset) setPreset(null);
    if (bump.current) clearTimeout(bump.current);
    bump.current = setTimeout(() => setRun((r) => r + 1), 140);
  };

  return (
    <div className="card overflow-hidden">
      {/* control deck */}
      <div className="grid gap-6 border-b border-line p-5 sm:p-7 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <div className="text-sm font-bold text-sub">Start with a strategy</div>
          <div className="mt-3 flex flex-wrap gap-2">
            {PRESETS.map((pr) => (
              <button key={pr.id} onClick={() => { setPreset(pr.id); change(pr.v, true); }}
                className={`btn px-4 py-2.5 text-[15px] ${preset === pr.id ? "btn-ink" : "btn-plain"}`}>
                {pr.label}
              </button>
            ))}
          </div>
          <p className="mt-3 min-h-6 text-sub">{PRESETS.find((x) => x.id === preset)?.note ?? "Your own strategy. Drag the coin in step 2, or use the sliders."}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Slider label="Total return" value={inp.ret} min={-0.5} max={2} step={0.01} show={`${inp.ret >= 0 ? "+" : "−"}${Math.abs(inp.ret * 100).toFixed(0)}%`} onChange={(v) => change({ ret: v })} />
          <Slider label="Track record" value={inp.days} min={40} max={500} step={5} show={`${inp.days} days`} onChange={(v) => change({ days: v })} />
          <Slider label="Daily swings" value={inp.vol} min={0.005} max={0.04} step={0.001} show={`${(inp.vol * 100).toFixed(1)}%`} onChange={(v) => change({ vol: v })} />
        </div>
      </div>

      {/* the machine: three stages on one track */}
      <div className="relative p-5 sm:p-7">
        <Track stage={stage} />
        <div className="relative grid gap-4 lg:grid-cols-3">
          <Stage n={1} on={stage >= 1} title="Learn what luck looks like" text={`The model reads all ${scored.length} strategies at once and fits two hills: no-edge luck and real skill. It found about ${Math.round(fit.pi * 100)}% have an edge.`}>
            <LearnChart scored={scored} fit={fit} z={z} />
          </Stage>
          <Stage n={2} on={stage >= 2} title="Score your strategy" text={`For a ${inp.days}-day record, the hills sit this far apart. Drag the coin: the bar above it shows how much of that spot is skill, which is P(skill).`}>
            <ScoreChart fit={fit} days={inp.days} z={z} p={p} onDrag={(nz) => change({ ret: clamp(nz * inp.vol * Math.sqrt(inp.days), -0.5, 2) })} />
          </Stage>
          <Stage n={3} on={stage >= 3} title="Settle the fee" text={`Below ${Math.round(PAYOUT.floor * 100)}% the trader gets the whole fee back. From ${Math.round(PAYOUT.bar * 100)}% the creator gets all of it.`}>
            <SettleChart p={p} pay={pay} />
          </Stage>
        </div>

        {/* verdict line */}
        <div aria-live="polite" className="mt-5 grid gap-3 rounded-2xl bg-ink p-5 text-white sm:grid-cols-[auto_1fr] sm:items-center sm:gap-6">
          <div className="flex items-baseline gap-3">
            <span className="text-sm font-bold text-white/60">P(skill)</span>
            <Count value={p * 100} className={`display text-6xl font-extrabold ${p < 0.3 ? "text-[#ff7a6e]" : "text-gold"}`} suffix="%" />
          </div>
          <p className="text-[17px] leading-snug text-white/80">
            A Sharpe of <b className="text-white">{(sr * Math.sqrt(252)).toFixed(2)}</b> over {inp.days} days.{" "}
            {sr <= 0
              ? <>A losing record has nothing to pay for.</>
              : twins >= 1
              ? <>About <b className="text-white">{Math.round(twins)}</b> of {scored.length} no-edge strategies would post a record this good by pure chance.</>
              : <>Fewer than 1 in {scored.length} no-edge strategies would post a record this good.</>}{" "}
            The creator gets <b className="text-gold">{Math.round(pay * 100)}%</b> of the fee; <b className="text-white">{Math.round((1 - pay) * 100)}%</b> goes back to traders.
          </p>
        </div>
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm font-bold text-sub">
        {label}<span className="tnum display text-xl font-extrabold text-ink">{show}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)}
        className="mt-2 h-2 w-full cursor-pointer accent-[#f5b301]" />
    </label>
  );
}

function Track({ stage }: { stage: number }) {
  // a rail above the three stages; the coin stops over the stage it has reached
  const x = ["0%", "16.6%", "50%", "83.3%"][stage];
  return (
    <div aria-hidden className="pointer-events-none relative mx-1 mb-6 hidden h-1 rounded-full bg-line lg:block">
      {["16.6%", "50%", "83.3%"].map((s) => <span key={s} className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-line" style={{ left: s }} />)}
      <span className="absolute inset-y-0 left-0 rounded-full bg-gold transition-[width] duration-300 ease-out" style={{ width: x }} />
      <span className="absolute top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-gold shadow-[inset_0_-4px_0_#9a6b00,0_6px_14px_-6px_rgba(154,107,0,.9)] transition-[left] duration-300 [transition-timing-function:cubic-bezier(.3,1.5,.5,1)]" style={{ left: x }}>
        <span className="display text-sm font-extrabold">₹</span>
      </span>
    </div>
  );
}

function Stage({ n, on, title, text, children }: { n: number; on: boolean; title: string; text: string; children: React.ReactNode }) {
  return (
    <section className={`relative flex flex-col rounded-2xl border bg-white p-5 transition-all duration-300 ${on ? "-translate-y-1 border-gold shadow-[0_16px_34px_-22px_rgba(154,107,0,.8)]" : "border-line"}`} aria-label={`Step ${n}: ${title}`}>
      <div className="flex items-center gap-3">
        <span className={`display grid size-10 shrink-0 place-items-center rounded-full text-lg font-extrabold transition-colors duration-300 ${on ? "bg-gold shadow-[inset_0_-4px_0_#9a6b00]" : "bg-well text-sub"}`}>{n}</span>
        <h3 className="display text-2xl font-extrabold leading-tight">{title}</h3>
      </div>
      <p className="mt-2 min-h-[72px] text-[15px] leading-snug text-sub">{text}</p>
      <div className="mt-3 flex-1">{children}</div>
    </section>
  );
}

// ---------- charts ----------
const W = 320, H = 170, PADX = 10, BASE = 140;

function LearnChart({ scored, fit, z }: { scored: { z: number; days: number }[]; fit: { pi: number; mu: number; tau: number }; z: number }) {
  const lo = -4, hi = 5, bw = 0.45, nb = Math.round((hi - lo) / bw);
  const X = (v: number) => PADX + ((v - lo) / (hi - lo)) * (W - 2 * PADX);
  const bins = new Array(nb).fill(0);
  for (const c of scored) { const k = Math.floor((c.z - lo) / bw); if (k >= 0 && k < nb) bins[k]++; }
  const N = scored.length;
  const luck = (v: number) => (1 - fit.pi) * N * bw * phi(v);
  const skill = (v: number) => {
    let s = 0;
    for (const c of scored) { const sd = Math.sqrt(1 + fit.tau * fit.tau * c.days); s += phi((v - fit.mu * Math.sqrt(c.days)) / sd) / sd; }
    return (fit.pi * bw * s);
  };
  const ymax = Math.max(...bins, luck(0)) * 1.08;
  const Y = (c: number) => BASE - (c / ymax) * (BASE - 10);
  const xs = Array.from({ length: 90 }, (_, i) => lo + (i / 89) * (hi - lo));
  const area = (f: (v: number) => number) => `M${X(lo)},${BASE} ` + xs.map((v) => `L${X(v).toFixed(1)},${Y(f(v)).toFixed(1)}`).join(" ") + ` L${X(hi)},${BASE} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Histogram of all strategies' scores with the fitted luck and skill hills">
      {bins.map((c, k) => (
        <rect key={k} x={X(lo + k * bw) + 1} y={Y(c)} width={X(lo + (k + 1) * bw) - X(lo + k * bw) - 2} height={BASE - Y(c)} fill="#dbe0e7" rx={2} />
      ))}
      <path d={area(luck)} fill="#ef3b2d" opacity={0.16} />
      <path d={area(luck)} fill="none" stroke="#ef3b2d" strokeWidth={2.5} />
      <path d={area(skill)} fill="#f5b301" opacity={0.25} />
      <path d={area(skill)} fill="none" stroke="#d99c00" strokeWidth={2.5} />
      <line x1={X(lo)} x2={X(hi)} y1={BASE} y2={BASE} stroke="#0d1117" strokeOpacity={0.2} />
      <text x={X(-1.7)} y={Y(luck(-1.7)) - 6} fontSize={12} fontWeight={800} fill="#ef3b2d" textAnchor="middle">luck</text>
      <text x={X(3.3)} y={Y(skill(3.3)) - 8} fontSize={12} fontWeight={800} fill="#9a6b00" textAnchor="middle">skill</text>
      <Coin x={clamp(X(z), PADX, W - PADX)} y={BASE + 13} />
      <text x={W / 2} y={H - 1} fontSize={11} fill="#4f5866" textAnchor="middle">score (standard errors above zero)</text>
    </svg>
  );
}

function ScoreChart({ fit, days, z, p, onDrag }: { fit: { pi: number; mu: number; tau: number }; days: number; z: number; p: number; onDrag: (z: number) => void }) {
  const lo = -4, hi = 7;
  const X = (v: number) => PADX + ((v - lo) / (hi - lo)) * (W - 2 * PADX);
  const sd = Math.sqrt(1 + fit.tau * fit.tau * days), m = fit.mu * Math.sqrt(days);
  const luck = (v: number) => (1 - fit.pi) * phi(v);
  const skill = (v: number) => (fit.pi * phi((v - m) / sd)) / sd;
  const ymax = luck(0) * 1.1;
  const Y = (c: number) => BASE - (Math.min(c, ymax) / ymax) * (BASE - 10);
  // skill hill is small next to luck: draw it 4x taller so the shape reads; P is computed exactly
  const SK = 4;
  const xs = Array.from({ length: 110 }, (_, i) => lo + (i / 109) * (hi - lo));
  const area = (f: (v: number) => number) => `M${X(lo)},${BASE} ` + xs.map((v) => `L${X(v).toFixed(1)},${Y(f(v)).toFixed(1)}`).join(" ") + ` L${X(hi)},${BASE} Z`;
  const zc = clamp(z, lo, hi);
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const toZ = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect();
    const fx = ((clientX - r.left) / r.width) * W;
    return clamp(lo + ((fx - PADX) / (W - 2 * PADX)) * (hi - lo), lo, hi);
  };
  return (
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none select-none"
      onPointerMove={(e) => { if (dragging.current) onDrag(toZ(e.clientX)); }}
      onPointerUp={() => { dragging.current = false; }} onPointerLeave={() => { dragging.current = false; }}
      role="img" aria-label={`Luck and skill hills for a ${days}-day record. Your strategy scores ${zc.toFixed(1)}, P(skill) ${Math.round(p * 100)}%.`}>
      <path d={area(luck)} fill="#ef3b2d" opacity={0.14} />
      <path d={area(luck)} fill="none" stroke="#ef3b2d" strokeWidth={2.5} />
      <path d={area((v) => skill(v) * SK)} fill="#f5b301" opacity={0.25} />
      <path d={area((v) => skill(v) * SK)} fill="none" stroke="#d99c00" strokeWidth={2.5} />
      <line x1={X(lo)} x2={X(hi)} y1={BASE} y2={BASE} stroke="#0d1117" strokeOpacity={0.2} />
      <line x1={X(zc)} x2={X(zc)} y1={12} y2={BASE} stroke="#0d1117" strokeWidth={2} strokeDasharray="3 4" />
      {/* the share at this point, as a little split bar */}
      <g transform={`translate(${clamp(X(zc) - 34, 2, W - 70)}, 14)`}>
        <rect width={68} height={14} rx={7} fill="#ef3b2d" />
        <rect width={Math.max(0, 68 * p)} height={14} rx={7} fill="#f5b301" style={{ transition: "width 400ms cubic-bezier(.3,1.4,.5,1)" }} />
      </g>
      <g onPointerDown={(e) => { dragging.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); }} className="cursor-grab active:cursor-grabbing">
        <circle cx={X(zc)} cy={BASE + 13} r={18} fill="transparent" />
        <Coin x={X(zc)} y={BASE + 13} big />
      </g>
      {/* labels ride on the outer slope of each hill, so they never collide */}
      <text x={X(-1.5)} y={Y(luck(-1.5)) - 6} fontSize={11} fontWeight={800} fill="#ef3b2d" textAnchor="end">luck</text>
      <text x={X(Math.min(hi - 0.3, m + 1.3 * sd))} y={Math.min(BASE - 6, Y(skill(m + 1.3 * sd) * SK) - 6)} fontSize={11} fontWeight={800} fill="#9a6b00" textAnchor="start">skill (×{SK} tall)</text>
    </svg>
  );
}

function SettleChart({ p, pay }: { p: number; pay: number }) {
  const X = (v: number) => PADX + v * (W - 2 * PADX);
  const Y = (v: number) => BASE - v * (BASE - 24);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Payout curve. At P(skill) ${Math.round(p * 100)}% the creator gets ${Math.round(pay * 100)}% of the fee.`}>
        <rect x={X(0)} y={Y(1)} width={X(PAYOUT.floor) - X(0)} height={Y(0) - Y(1)} rx={6} fill="#ef3b2d" opacity={0.1} />
        <line x1={X(0)} x2={X(1)} y1={BASE} y2={BASE} stroke="#0d1117" strokeOpacity={0.2} />
        <polyline points={`${X(0)},${Y(0)} ${X(PAYOUT.floor)},${Y(0)} ${X(PAYOUT.bar)},${Y(1)} ${X(1)},${Y(1)}`} fill="none" stroke="#f5b301" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
        <g style={{ transform: `translate(${X(p)}px, ${Y(pay)}px)`, transition: "transform 500ms cubic-bezier(.3,1.5,.5,1)" }}>
          <line x1={0} x2={0} y1={0} y2={BASE - Y(pay)} stroke="#0d1117" strokeWidth={1.5} strokeDasharray="3 4" />
          <Coin x={0} y={0} />
        </g>
        {[0, PAYOUT.floor, PAYOUT.bar, 1].map((v) => <text key={v} x={X(v)} y={BASE + 16} fontSize={11} fill="#4f5866" textAnchor="middle">{Math.round(v * 100)}%</text>)}
        <text x={X(0.075)} y={Y(0.55)} fontSize={11} fontWeight={800} fill="#ef3b2d" textAnchor="middle">refund</text>
        <text x={W / 2} y={H - 1} fontSize={11} fill="#4f5866" textAnchor="middle">P(skill) at settlement</text>
      </svg>
      <div className="mt-1 flex h-10 overflow-hidden rounded-xl bg-red text-[13px] font-extrabold text-white">
        <div className="flex items-center overflow-hidden whitespace-nowrap bg-gold text-ink transition-[width] duration-500 [transition-timing-function:cubic-bezier(.3,1.3,.5,1)]" style={{ width: `${pay * 100}%`, paddingInline: pay > 0 ? 12 : 0 }}>
          {pay > 0.3 && `${Math.round(pay * 100)}% creator`}
        </div>
        <div className="flex flex-1 items-center justify-end overflow-hidden whitespace-nowrap" style={{ paddingInline: pay < 1 ? 12 : 0 }}>{pay < 0.7 && `${Math.round((1 - pay) * 100)}% back`}</div>
      </div>
    </div>
  );
}

function Coin({ x, y, big }: { x: number; y: number; big?: boolean }) {
  const r = big ? 13 : 10;
  return (
    <g transform={`translate(${x},${y})`}>
      <circle r={r} fill="#f5b301" stroke="#9a6b00" strokeWidth={2} />
      <text y={r * 0.38} fontSize={r * 1.05} fontWeight={800} textAnchor="middle" fill="#0d1117" style={{ fontFamily: "var(--font-display)" }}>₹</text>
    </g>
  );
}

// count up to the new value whenever it changes
function Count({ value, className, suffix }: { value: number; className: string; suffix: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now(), a = from.current, b = value;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 600), e = 1 - Math.pow(1 - k, 3);
      setShown(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = b; };
  }, [value]);
  return <span className={`tnum ${className}`}>{Math.round(shown)}{suffix}</span>;
}
