"use client";

import { useEffect, useRef } from "react";

/** Silent decorative footage, confined to the selected nature panel. */
export default function AuroraNatureVideo({kind="landscape"}:{kind?:"landscape"|"hummingbird"}) {
  const src=kind==="hummingbird"?"/aurora-rh/hummingbird-loop-5min.mp4":"/aurora-rh/nature-loop-5min.mp4";
  const poster=kind==="hummingbird"?"/aurora-rh/hummingbird-poster.jpg":"/aurora-rh/nature-poster.jpg";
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
      if (element.getAttribute("src") !== src) element.src = src;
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
  }, [src]);
  return <video ref={video} className={"aur-nature-video"+(kind==="hummingbird"?" aur-entry-video":"")} poster={poster}
    muted autoPlay loop playsInline preload="none" disablePictureInPicture
    aria-hidden="true" tabIndex={-1} />;
}
