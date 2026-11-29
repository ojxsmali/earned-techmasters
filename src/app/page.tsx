import { Universe, Head } from "@/components/leaderboard";
import { SkillGame } from "@/components/skill-game";
import { SiteNav } from "@/components/site-nav";
import { SkillMachine } from "@/components/skill-machine";
import { LEADERBOARD_DAYS } from "@/lib/engine";
import ev from "@/lib/evidence.json";

const rs = (v: number) => `₹${v.toFixed(0)}`;
const pc = (v: number) => `${(v * 100).toFixed(0)}%`;

export default function Home() {
  const ph = ev.perHundred;
  return (
    <main className="mx-auto max-w-[1320px] px-3 pb-16 sm:px-6">
      <div id="top" />
      <SiteNav />
      <div className="h-4" />

      <Universe />

      <section id="game" className="scroll-mt-28 pt-20">
        <Head k="02 · The game" t="Skill or luck?" s="Two strategies from the top of the ROI leaderboard. Pick the one with the real edge. EARNED plays too." />
        <SkillGame />
      </section>

      <section id="how" className="scroll-mt-28 pt-20">
        <Head k="03 · How it works" t="Feed it a strategy." s="Pick a preset, move the sliders or drag the coin. It runs the same three steps EARNED runs on every strategy in the marketplace. No price prediction, no strategy writing. One question: was it skill?" />
        <SkillMachine />
      </section>

      <section id="proof" className="scroll-mt-28 pt-20">
        <Head k="04 · Proof" t={`${(ev.markets * ev.creators).toLocaleString()} strategies tested.`} s={`${ev.markets} simulated marketplaces of ${ev.creators} strategies each. Traders follow the top ${ev.topN} by ${LEADERBOARD_DAYS}-day ROI. Reproducible with scripts/evidence.ts.`} />
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Stat k="Actually skilled, top 20" a={pc(ev.byReturn.skilledShare)} b={pc(ev.byEarned.skilledShare)} />
          <Stat k="Next year, at equal risk" a={`+${(ev.byReturn.oosAnnual * 100).toFixed(1)}%`} b={`+${(ev.byEarned.oosAnnual * 100).toFixed(1)}%`} />
          <Stat k="Of ₹100 fees: paid for luck" a={rs(ph.flatLuck)} b={rs(ph.luck)} />
          <Stat k="Of ₹100 fees: back to you" a="₹0" b={rs(ph.refund)} />
        </div>
        <div className="card mt-4 p-6 text-sub">
          <b className="text-ink">The honest trade-off.</b> A real Sharpe-1 edge can&apos;t be fully proven in one year, so skilled creators keep about half their fees ({rs(ph.skill)} of {rs(ph.flatSkill)}) at the first settlement.
          Rolling escrow, where unpaid fees carry over while the record grows, is the Round 2 fix. Simulated data, not live results.
        </div>
      </section>

      <section className="pt-20">
        <Head k="05 · Inside AlgoHub" t="Where it plugs in." s="Built for the Algo Marketplace, using the Trade Data it already has." />
        <div className="grid gap-4 md:grid-cols-2">
          <Step n="M" t="Algo Marketplace" b="Every listing shows P(skill) next to ROI, and the leaderboard can sort by it. Creator fees go to escrow and settle automatically." />
          <Step n="T" t="Trade Data" b="Each strategy's verified fills give the daily return series. No self-reported numbers, and nothing new for creators to upload." />
        </div>
      </section>

      <footer className="card mt-20 flex flex-wrap items-center justify-between gap-3 px-6 py-5 text-sm">
        <span className="display text-lg font-extrabold">EARNED · Team Techmasters <span className="text-faint text-sm font-bold">· ID TM-A0A3E76B902</span></span>
        <span className="text-faint">Algo Trading Innovation Challenge · Delta Exchange × Techfest, IIT Bombay · 2026</span>
      </footer>
    </main>
  );
}

function Step({ n, t, b }: { n: string; t: string; b: string }) {
  return (
    <div className="card p-7 transition-transform duration-200 hover:-translate-y-1">
      <div className="display grid size-12 place-items-center rounded-full bg-gold text-xl font-extrabold shadow-[inset_0_-4px_0_#9a6b00]">{n}</div>
      <h3 className="display mt-5 text-3xl font-extrabold leading-tight">{t}</h3>
      <p className="mt-3 text-sub">{b}</p>
    </div>
  );
}

function Stat({ k, a, b }: { k: string; a: string; b: string }) {
  return (
    <div className="card p-6">
      <div className="text-sm font-semibold text-faint">{k}</div>
      <div className="mt-6 flex items-end justify-between gap-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-red">ROI board</div>
          <div className="display tnum text-3xl font-extrabold text-faint line-through decoration-red decoration-[3px]">{a}</div>
        </div>
        <div className="text-right">
          <div className="text-xs font-bold uppercase tracking-wide text-gold-deep">EARNED</div>
          <div className="display tnum text-6xl font-extrabold">{b}</div>
        </div>
      </div>
    </div>
  );
}

