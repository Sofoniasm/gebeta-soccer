"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

export interface Slide {
  key: string;
  /** small green line above the headline */
  kicker: string;
  /** huge yellow headline */
  title: string;
  /** big white line under it */
  sub: string;
  /** small print: the real rule behind the offer */
  note: string;
  cta: string;
  href: string;
  image: string;
  imagePosition?: string;
  /** a smaller picture shown on the right half, so it stays sharp */
  art?: string;
  /** the box on the right (wide screens) */
  box?: { label: string; value: string; text: string };
}

const SECONDS = 6;

/** The sportsbook banner: big photo slides with arrows and dots. Moves by itself, stops while the player touches it. */
export function PromoSlider({ slides, labels }: { slides: Slide[]; labels: { prev: string; next: string } }) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const go = useCallback((n: number) => setAt((n + slides.length) % slides.length), [slides.length]);

  useEffect(() => {
    if (paused || slides.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => {
      go(at + 1);
    }, SECONDS * 1000);
    return () => {
      clearTimeout(t);
    };
  }, [at, paused, go, slides.length]);

  return (
    <section
      className="relative overflow-hidden rounded-2xl border border-lilac/30 bg-ink"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
        setPaused(true);
      }}
      onTouchEnd={(e) => {
        const from = touchX.current;
        touchX.current = null;
        setPaused(false);
        if (from === null) return;
        const moved = e.changedTouches[0].clientX - from;
        if (Math.abs(moved) > 50) go(at + (moved < 0 ? 1 : -1));
      }}
    >
      <div className="flex transition-transform duration-500 ease-out" style={{ transform: `translateX(-${at * 100}%)` }}>
        {slides.map((s, i) => (
          <div key={s.key} className="relative isolate w-full shrink-0" aria-hidden={i !== at} inert={i !== at}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.image} alt="" loading={i === 0 ? "eager" : "lazy"} className={`absolute inset-0 -z-20 h-full w-full object-cover ${s.imagePosition ?? "object-center"}`} />
            {/* dark on the left for the words, bright green swoosh on the right, like a sportsbook ad */}
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,rgba(10,11,12,0.95)_0%,rgba(10,11,12,0.78)_36%,rgba(10,11,12,0.05)_64%,rgba(126,242,59,0.28)_100%)]" />
            <div className="absolute -bottom-1/2 -right-24 -z-10 h-[190%] w-40 rotate-[24deg] bg-lilac/80 mix-blend-multiply sm:w-64" />
            {s.art && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={s.art}
                alt=""
                loading={i === 0 ? "eager" : "lazy"}
                className="absolute inset-y-0 right-0 -z-10 h-full w-full object-cover opacity-35 sm:w-[62%] sm:opacity-100 sm:[mask-image:linear-gradient(90deg,transparent,#000_28%)] xl:w-[52%]"
              />
            )}
            <div className="grid min-h-[360px] items-center gap-6 px-5 pb-12 pt-8 sm:min-h-[420px] sm:px-16 xl:grid-cols-[1.7fr_1fr]">
              <div className="text-left">
                <p className="inline-block border-b-2 border-white/40 pb-1 text-xs font-black uppercase tracking-[0.2em] text-lilac sm:text-sm">{s.kicker}</p>
                <p className="font-ethiopic mt-3 text-4xl font-black leading-[1.08] text-gold sm:text-6xl 2xl:text-7xl">{s.title}</p>
                <p className="font-ethiopic mt-3 max-w-3xl text-lg font-extrabold leading-snug text-white sm:text-3xl">{s.sub}</p>
                <Link href={s.href} className="mt-5 inline-block rounded-md bg-gold px-10 py-3.5 text-sm font-black uppercase tracking-wider text-ink shadow-lg hover:bg-gold-soft sm:text-base">
                  {s.cta}
                </Link>
                <p className="mt-4 max-w-2xl text-[11px] leading-snug text-white/70 sm:text-xs">{s.note}</p>
              </div>
              {s.box && !s.art && (
                <div className="hidden justify-self-center rounded-2xl border border-white/10 bg-black/70 p-6 text-center backdrop-blur xl:block">
                  <p className="text-xs font-extrabold uppercase tracking-widest text-lilac">{s.box.label}</p>
                  <p className="mt-2 text-5xl font-black tabular-nums text-white">{s.box.value}</p>
                  <p className="mt-3 max-w-xs rounded-xl bg-lilac/15 px-3 py-2 text-sm font-bold text-lilac-soft">{s.box.text}</p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {slides.length > 1 && (
        <>
          {([-1, 1] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => go(at + d)}
              aria-label={d < 0 ? labels.prev : labels.next}
              className={`absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-2xl font-black text-white hover:bg-lilac hover:text-ink sm:flex ${d < 0 ? "left-3" : "right-3"}`}
            >
              {d < 0 ? "‹" : "›"}
            </button>
          ))}
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2.5">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                onClick={() => go(i)}
                aria-label={`${i + 1} / ${slides.length}`}
                aria-current={i === at}
                className={`h-3 rounded-full border-2 border-white transition-all ${i === at ? "w-8 bg-white" : "w-3"}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
