"use client";

import Lenis from "lenis";
import { MotionConfig } from "motion/react";
import { useEffect, type ReactNode } from "react";

let activeLenis: Lenis | null = null;

export function smoothScrollTo(target: string | HTMLElement, offset = -72) {
  if (activeLenis) {
    activeLenis.scrollTo(target, { offset, duration: 1.05 });
    return;
  }
  const el =
    typeof target === "string"
      ? document.querySelector<HTMLElement>(target)
      : target;
  el?.scrollIntoView({ behavior: "smooth" });
}

export function SmoothScroll({ children }: { children: ReactNode }) {
  useEffect(() => {
    const lenis = new Lenis({
      autoRaf: true,
      lerp: 0.08,
      wheelMultiplier: 0.95,
      smoothWheel: true,
      smoothKeyboard: true,
      respectReducedMotion: false,
      stopInertiaOnNavigate: true,
      anchors: false,
      allowNestedScroll: true,
      prevent: (node) =>
        node.tagName === "DIALOG" || Boolean(node.closest("dialog")),
    });
    activeLenis = lenis;

    const onAnchorClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const anchor =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('a[href^="#"]')
          : null;
      const hash = anchor?.getAttribute("href");
      if (!hash || hash === "#") return;
      let id = hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        /* Keep raw hash id. */
      }
      const target = document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      window.history.replaceState(null, "", hash);
      lenis.scrollTo(target, { offset: -72, duration: 1.05 });
    };

    document.addEventListener("click", onAnchorClick);

    return () => {
      document.removeEventListener("click", onAnchorClick);
      if (activeLenis === lenis) activeLenis = null;
      lenis.destroy();
    };
  }, []);

  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
