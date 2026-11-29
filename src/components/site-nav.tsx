"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import ev from "@/lib/evidence.json";

// Top navigation: floating bar, scrollspy with a sliding gold pill,
// scroll-progress line, live stat chip, and a full-screen card menu on phones.

type Item = { id: string; label: string; n: string; icon: React.ReactNode };

const ITEMS: Item[] = [
  { id: "board", label: "Board", n: "01", icon: <IconBoard /> },
  { id: "game", label: "Game", n: "02", icon: <IconGame /> },
  { id: "how", label: "How", n: "03", icon: <IconHow /> },
  { id: "proof", label: "Proof", n: "04", icon: <IconProof /> },
];

export function SiteNav() {
  const [active, setActive] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [pill, setPill] = useState<{ x: number; w: number; show: boolean }>({ x: 0, w: 0, show: false });
  const menuBtn = useRef<HTMLButtonElement>(null);
  const firstMenuLink = useRef<HTMLAnchorElement>(null);

  // scroll: shrink state + progress line (written straight to the DOM, no re-render per frame)
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? window.scrollY / max : 0;
      bar.current?.style.setProperty("--progress", String(p));
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);

  // scrollspy: the section crossing the upper third of the screen is "here"
  useEffect(() => {
    const els = ITEMS.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const hit = ITEMS.find((i) => seen.get(i.id));
        setActive(hit ? hit.id : null);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // move the gold pill under the active link
  const measure = useCallback(() => {
    const el = active ? linkRefs.current[active] : null;
    const li = el?.parentElement; // the <li> is positioned, so measure it against the <ul>
    // with no section active, keep the pill where it was and just fade it out
    setPill((prev) => (li ? { x: li.offsetLeft, w: li.offsetWidth, show: true } : { ...prev, show: false }));
  }, [active]);
  useLayoutEffect(() => { measure(); }, [measure, scrolled]);
  useEffect(() => { window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, [measure]);

  // phone menu: Esc closes, focus moves in and back out
  useEffect(() => {
    if (!open) return;
    firstMenuLink.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); menuBtn.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);

  const luck = Math.round(ev.perHundred.flatLuck), earnedLuck = Math.round(ev.perHundred.luck);

  return (
    <>
      <div className="sticky top-0 z-40 -mx-3 px-3 pt-3 sm:-mx-6 sm:px-6">
        <div
          ref={bar}
          className={`relative mx-auto flex items-center gap-3 overflow-hidden rounded-[22px] border border-line bg-white/85 backdrop-blur-xl transition-all duration-300 ${scrolled ? "py-2 pl-2.5 pr-2 shadow-[0_14px_40px_-18px_rgba(13,17,23,.45)]" : "py-3 pl-3.5 pr-3 shadow-[0_1px_0_rgba(13,17,23,.04)]"}`}
        >
          {/* logo */}
          <a href="#top" className="group flex shrink-0 items-center gap-2.5 rounded-2xl pr-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-gold" aria-label="EARNED, back to top">
            <span className="coin-logo relative grid size-10 place-items-center [perspective:300px]">
              <span className="coin-logo-face grid size-10 place-items-center rounded-full bg-gold shadow-[inset_0_-4px_0_#9a6b00,0_4px_10px_-4px_rgba(154,107,0,.8)]">
                <span className="display text-lg font-extrabold text-ink">₹</span>
              </span>
            </span>
            <span className="leading-none">
              <span className="display block text-[26px] font-extrabold tracking-tight">EARNED</span>
              <span className={`block overflow-hidden text-[11px] font-bold uppercase tracking-[0.14em] text-faint transition-all duration-300 ${scrolled ? "max-h-0 opacity-0" : "mt-1 max-h-4 opacity-100"}`}>by Techmasters</span>
            </span>
          </a>

          {/* desktop links with sliding pill */}
          <nav aria-label="Sections" className="relative mx-auto hidden md:block">
            <ul className="relative flex items-center gap-1 rounded-2xl bg-well p-1">
              <span
                aria-hidden
                className="absolute inset-y-1 rounded-xl bg-ink shadow-[0_4px_0_#000] transition-[transform,width,opacity] duration-500 [transition-timing-function:cubic-bezier(.3,1.5,.5,1)]"
                style={{ width: pill.w, transform: `translateX(${pill.x}px)`, left: 0, opacity: pill.show ? 1 : 0 }}
              />
              {ITEMS.map((it) => {
                const on = active === it.id;
                return (
                  <li key={it.id} className="relative">
                    <a
                      ref={(el) => { linkRefs.current[it.id] = el; }}
                      href={`#${it.id}`}
                      aria-current={on ? "location" : undefined}
                      className={`group flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-[15px] font-semibold transition-colors duration-200 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-gold ${on ? "text-white" : "text-sub hover:bg-white hover:text-ink"}`}
                    >
                      <span className={`transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110 ${on ? "text-gold" : "text-faint group-hover:text-gold-deep"}`}>{it.icon}</span>
                      {it.label}
                      <span className={`tnum text-[11px] font-bold ${on ? "text-white/50" : "text-faint"}`}>{it.n}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* live stat chip */}
          <a href="#proof" className="ml-auto hidden items-center gap-2.5 rounded-2xl border border-line bg-white px-3 py-2 text-sm transition-transform duration-200 hover:-translate-y-0.5 lg:flex md:ml-0" title="Of every ₹100 in leaderboard fees, how much pays for luck">
            <span className="relative flex size-2.5">
              <span className="absolute inset-0 animate-ping rounded-full bg-red/60" />
              <span className="relative size-2.5 rounded-full bg-red" />
            </span>
            <span className="text-faint">Luck gets</span>
            <span className="tnum display text-lg font-extrabold leading-none">
              <span className="text-red line-through decoration-2">₹{luck}</span>
              <span className="mx-1 text-faint">→</span>
              <span className="text-gold-deep">₹{earnedLuck}</span>
            </span>
          </a>

          {/* CTA */}
          <a href="#game" className="btn btn-gold ml-auto hidden min-h-11 items-center gap-2 px-4 text-[15px] sm:flex md:ml-0">
            <IconGame /> Play
          </a>

          {/* phone menu button */}
          <button
            ref={menuBtn}
            onClick={() => setOpen(true)}
            aria-expanded={open}
            aria-controls="site-menu"
            className="btn btn-ink ml-auto grid size-11 place-items-center sm:ml-0 md:hidden"
          >
            <span className="sr-only">Open menu</span>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M3 6h14M3 10h14M3 14h9" /></svg>
          </button>

          {/* scroll progress */}
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-gold" style={{ transform: "scaleX(var(--progress, 0))" }} />
        </div>
      </div>

      {/* phone menu sheet */}
      {open && (
        <div id="site-menu" role="dialog" aria-modal="true" aria-label="Sections" className="fixed inset-0 z-50 md:hidden">
          <button aria-label="Close menu" onClick={() => { setOpen(false); menuBtn.current?.focus(); }} className="absolute inset-0 cursor-default bg-ink/40 backdrop-blur-sm" />
          <div className="rise absolute inset-x-3 top-3 rounded-[26px] bg-white p-3 shadow-2xl">
            <div className="flex items-center justify-between p-2">
              <span className="display text-2xl font-extrabold">Jump to</span>
              <button onClick={() => { setOpen(false); menuBtn.current?.focus(); }} className="btn btn-plain grid size-11 place-items-center text-xl" aria-label="Close menu">×</button>
            </div>
            <ul className="mt-1 grid gap-2">
              {ITEMS.map((it, i) => (
                <li key={it.id} className="rise" style={{ animationDelay: `${60 + i * 50}ms` }}>
                  <a
                    ref={i === 0 ? firstMenuLink : undefined}
                    href={`#${it.id}`}
                    onClick={() => setOpen(false)}
                    aria-current={active === it.id ? "location" : undefined}
                    className={`flex min-h-16 items-center gap-4 rounded-2xl px-4 transition-transform active:scale-[0.97] ${active === it.id ? "bg-ink text-white" : "bg-well"}`}
                  >
                    <span className={`grid size-10 place-items-center rounded-full ${active === it.id ? "bg-gold text-ink" : "bg-white text-gold-deep"}`}>{it.icon}</span>
                    <span className="display flex-1 text-2xl font-extrabold">{it.label}</span>
                    <span className="tnum text-sm font-bold opacity-50">{it.n}</span>
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-well px-4 py-3 text-sm">
              <span className="text-sub">Of ₹100 in fees, luck gets</span>
              <span className="display tnum text-xl font-extrabold"><span className="text-red line-through">₹{luck}</span> → <span className="text-gold-deep">₹{earnedLuck}</span></span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* icons: 18px, stroke = currentColor, decorative */
function Svg({ children }: { children: React.ReactNode }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>;
}
function IconBoard() { return <Svg><path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0V4Z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></Svg>; }
function IconGame() { return <Svg><rect x="3" y="3" width="18" height="18" rx="4" /><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" /><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" /><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" /></Svg>; }
function IconHow() { return <Svg><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" /></Svg>; }
function IconProof() { return <Svg><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Svg>; }
