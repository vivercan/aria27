"use client";

import { useEffect, useRef } from "react";

/** Decorative, silent nature footage, confined to the home hero. */
export default function AuroraNatureVideo() {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    let enabled = true;
    const synchronize = () => {
      enabled = !reducedMotion.matches && !connection?.saveData && document.visibilityState === "visible";
      if (!enabled) { element.pause(); return; }
      if (!element.getAttribute("src")) element.src = "/aurora-rh/nature-loop-5min.mp4";
      void element.play().then(() => { if (!enabled) element.pause(); }).catch(() => {});
    };
    synchronize();
    reducedMotion.addEventListener("change", synchronize);
    document.addEventListener("visibilitychange", synchronize);
    return () => {
      enabled = false;
      element.pause();
      reducedMotion.removeEventListener("change", synchronize);
      document.removeEventListener("visibilitychange", synchronize);
    };
  }, []);
  return <video ref={video} className="aur-nature-video" poster="/aurora-rh/nature-poster.jpg"
    muted autoPlay loop playsInline preload="none" disablePictureInPicture
    aria-hidden="true" tabIndex={-1} />;
}
