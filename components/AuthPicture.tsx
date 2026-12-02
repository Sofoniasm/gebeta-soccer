"use client";

import { useEffect, useState } from "react";
import { nextPictureIndex, type AuthPicture as Picture } from "@/lib/auth-pictures";

const KEY = "gs_last_picture";
// One choice per page load, shared by the big and the small picture so they always match.
let chosenThisLoad: number | null = null;

function choose(count: number, fromServer: number): number {
  if (chosenThisLoad !== null) return chosenThisLoad;
  let last: number | null = null;
  try {
    const v = Number(localStorage.getItem(KEY));
    last = Number.isInteger(v) && localStorage.getItem(KEY) !== null ? v : null;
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
 * The login picture. The server picks one (no flash); in the browser it never repeats the
 * picture of the last visit, and while the page stays open it fades to the next one every few seconds.
 * The box gets its size from `className`; the pictures fill it.
 */
export function AuthPicture({ pictures, initial, className = "", rotate = true }: { pictures: Picture[]; initial: number; className?: string; rotate?: boolean }) {
  const [index, setIndex] = useState(initial);

  useEffect(() => {
    setIndex(choose(pictures.length, initial));
  }, [pictures.length, initial]);

  useEffect(() => {
    if (!rotate || pictures.length < 2) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % pictures.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [pictures.length, rotate]);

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
          loading={i === initial ? "eager" : "lazy"}
          style={{ objectPosition: p.position }}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${i === index ? "opacity-100" : "opacity-0"}`}
        />
      ))}
    </div>
  );
}
