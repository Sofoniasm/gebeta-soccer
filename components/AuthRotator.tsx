"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { nextPictureIndex, type AuthPicture as Picture } from "@/lib/auth-pictures";
import type { AuthMessage as Message } from "@/lib/auth-messages";

const KEY = "gs_last_stage";
const EVERY_MS = 8000;
const Stage = createContext(0);

// One choice per page load, shared by every part of the page so the picture and the message always go together.
let chosenThisLoad: number | null = null;

function choose(count: number, fromServer: number): number {
  if (chosenThisLoad !== null) return chosenThisLoad;
  let last: number | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    const v = Number(raw);
    last = raw !== null && Number.isInteger(v) ? v : null;
  } catch {
    /* private window: no memory, the server's pick stands */
  }
  chosenThisLoad = nextPictureIndex(count, fromServer, last);
  try {
    localStorage.setItem(KEY, String(chosenThisLoad));
  } catch {
    /* ignore */
  }
  return chosenThisLoad;
}

/**
 * Holds which "slide" of the login page is showing. The server picks one (no flash); in the browser it never
 * repeats the last visit's, and while the page stays open it moves to the next one every few seconds.
 */
export function AuthRotator({ count, initial, children }: { count: number; initial: number; children: React.ReactNode }) {
  const [index, setIndex] = useState(initial);

  useEffect(() => {
    setIndex(choose(count, initial));
  }, [count, initial]);

  useEffect(() => {
    if (count < 2) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % count);
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [count]);

  return <Stage.Provider value={index}>{children}</Stage.Provider>;
}

/** The picture of the current slide, fading to the next. The box gets its size from `className`. */
export function AuthPicture({ pictures, className = "" }: { pictures: Picture[]; className?: string }) {
  const shown = useContext(Stage) % pictures.length;
  return (
    <div className={`relative overflow-hidden ${className}`}>
      {pictures.map((p, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={p.src}
          src={p.src}
          alt=""
          width={520}
          height={325}
          loading={i === shown ? "eager" : "lazy"}
          style={{ objectPosition: p.position }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${i === shown ? "opacity-100" : "opacity-0"}`}
        />
      ))}
    </div>
  );
}

/** The headline and the three points of the current slide. All slides share one grid cell, so the box never jumps in height. */
export function AuthMessage({ messages }: { messages: Message[] }) {
  const shown = useContext(Stage) % messages.length;
  return (
    <div className="grid">
      {messages.map((m, i) => (
        <div
          key={i}
          aria-hidden={i !== shown}
          className={`[grid-area:1/1] transition-opacity duration-700 ${i === shown ? "opacity-100" : "pointer-events-none opacity-0"}`}
        >
          <h2 className="text-4xl font-extrabold leading-tight 2xl:text-5xl 2xl:leading-tight">
            <span className="text-lilac">{m.a}</span>
            {m.b}
            <br />
            {m.c}
            <span className="text-lilac">{m.d}</span>
          </h2>
          <ul className="mt-8 space-y-3 text-sm text-mist 2xl:text-base">
            {m.points.map((p) => (
              <li key={p} className="flex items-center gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-lilac/20 text-lilac">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
