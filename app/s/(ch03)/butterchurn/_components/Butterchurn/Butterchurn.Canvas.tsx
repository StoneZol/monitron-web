"use client";

import { useEffect, useRef, useState } from "react";
import type { VizBands } from "@/lib/audioBus";
import { butterchurnAudioProfile } from "@/lib/butterchurnAudioProfiles";
import { connectButterchurnBus } from "@/lib/butterchurnBus";
import { scaledPixelRatio } from "@/lib/renderScale";
import type { ButterchurnVisualizer } from "butterchurn";

// These presets have no audio equations and no visible audio-driven wave.
const NONREACTIVE_PRESETS = new Set([
  "flexi - patternton, district of media, capitol of the united abstractions of fractopia",
  "Flexi - truly soft piece of software - this is generic texturing (Jelly) ",
  "martin - mandelbox explorer - high speed demo version",
]);

type Props = {
  preset: string;
  blendSeconds: number;
  busLive: boolean;
  vizRef: { current: VizBands };
  onNames: (names: string[]) => void;
  onPresetFallback: (name: string) => void;
};

export default function ButterchurnCanvas({ preset, blendSeconds, busLive, vizRef, onNames, onPresetFallback }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const fadeRef = useRef<Animation | null>(null);
  const visualizerRef = useRef<ButterchurnVisualizer | null>(null);
  const presetsRef = useRef<Record<string, unknown> | null>(null);
  const loadedRef = useRef("");
  const busLiveRef = useRef(busLive);
  const currentRef = useRef({ preset, blendSeconds, onNames, onPresetFallback });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    currentRef.current = { preset, blendSeconds, onNames, onPresetFallback };
  }, [preset, blendSeconds, onNames, onPresetFallback]);

  useEffect(() => {
    busLiveRef.current = busLive;
  }, [busLive]);

  useEffect(() => {
    const visualizer = visualizerRef.current;
    const presets = presetsRef.current;
    if (!visualizer || !presets || !presets[preset] || loadedRef.current === preset) return;
    try {
      const canvas = canvasRef.current;
      const overlay = overlayRef.current;
      const interrupted = visualizer.renderer.blending || fadeRef.current !== null;
      if (blendSeconds > 0 && interrupted && canvas && overlay) {
        // Butterchurn can blend only two presets. Loading another one now would
        // discard the visible mix, so flatten that mix into a temporary layer.
        visualizer.render();
        const snapshot = overlay.ownerDocument.createElement("canvas");
        snapshot.width = canvas.width;
        snapshot.height = canvas.height;
        const context = snapshot.getContext("2d");
        if (!context) throw new Error("Could not capture the current transition");
        context.drawImage(canvas, 0, 0, snapshot.width, snapshot.height);
        const opacity = Number.parseFloat(
          overlay.ownerDocument.defaultView?.getComputedStyle(overlay).opacity ?? "0",
        );
        if (opacity > 0) {
          context.globalAlpha = opacity;
          context.drawImage(overlay, 0, 0, snapshot.width, snapshot.height);
        }
        fadeRef.current?.cancel();
        overlay.width = snapshot.width;
        overlay.height = snapshot.height;
        overlay.getContext("2d")?.drawImage(snapshot, 0, 0);
        overlay.style.opacity = "1";
        visualizer.loadPreset(presets[preset], 0);
        const fade = overlay.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          { duration: blendSeconds * 1000, easing: "ease-in-out", fill: "forwards" },
        );
        fadeRef.current = fade;
        fade.onfinish = () => {
          overlay.style.opacity = "0";
          fade.cancel();
          if (fadeRef.current === fade) fadeRef.current = null;
        };
      } else {
        fadeRef.current?.cancel();
        fadeRef.current = null;
        if (overlay) overlay.style.opacity = "0";
        visualizer.loadPreset(presets[preset], blendSeconds);
      }
      loadedRef.current = preset;
      queueMicrotask(() => setError(null));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [preset, blendSeconds]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let raf = 0;
    let observer: ResizeObserver | null = null;
    let visualizer: ButterchurnVisualizer | null = null;

    const resize = () => {
      if (!canvas || !visualizer) return;
      const { width, height } = canvas.getBoundingClientRect();
      if (width < 1 || height < 1) return;
      const dpr = scaledPixelRatio(2, "butterchurn");
      const bufferWidth = Math.max(1, Math.round(width * dpr));
      const bufferHeight = Math.max(1, Math.round(height * dpr));
      if (canvas.width === bufferWidth && canvas.height === bufferHeight) return;
      canvas.width = bufferWidth;
      canvas.height = bufferHeight;
      visualizer.setRendererSize(bufferWidth, bufferHeight, { pixelRatio: 1 });
      // Butterchurn 2.6.7 updates aspectx/y here but leaves these inverse
      // values at their constructor size. Preset equations read the inverses.
      visualizer.renderer.invAspectx = 1 / visualizer.renderer.aspectx;
      visualizer.renderer.invAspecty = 1 / visualizer.renderer.aspecty;
    };

    const start = async () => {
      try {
        const [engineModule, presetModule] = await Promise.all([
          import("butterchurn"),
          import("butterchurn-presets"),
        ]);
        if (cancelled) return;
        const engine = engineModule.default;
        const allPresets = presetModule.default.getPresets();
        const names = Object.keys(allPresets)
          .filter((name) => !NONREACTIVE_PRESETS.has(name))
          .sort((a, b) => a.localeCompare(b));
        if (!names.length) throw new Error("No MilkDrop presets were loaded");
        const presets = Object.fromEntries(names.map((name) => [name, allPresets[name]]));
        presetsRef.current = presets;
        currentRef.current.onNames(names);

        const dpr = scaledPixelRatio(2, "butterchurn");
        const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
        canvas.width = width;
        canvas.height = height;
        visualizer = engine.createVisualizer(null, canvas, { width, height, pixelRatio: 1 });
        visualizerRef.current = visualizer;
        connectButterchurnBus(
          visualizer,
          vizRef,
          () => busLiveRef.current,
          () => butterchurnAudioProfile(loadedRef.current),
        );
        const chosen = presets[currentRef.current.preset] ? currentRef.current.preset : names[0];
        if (chosen !== currentRef.current.preset) currentRef.current.onPresetFallback(chosen);
        visualizer.loadPreset(presets[chosen], 0);
        loadedRef.current = chosen;

        observer = new ResizeObserver(resize);
        // Observe the canvas itself: Document PiP moves it into another window.
        observer.observe(canvas);
        window.addEventListener("resize", resize);
        resize();

        const frame = () => {
          if (cancelled || !visualizer) return;
          try {
            visualizer.render();
            raf = requestAnimationFrame(frame);
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : String(reason));
          }
        };
        raf = requestAnimationFrame(frame);
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
      }
    };

    void start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      fadeRef.current?.cancel();
      fadeRef.current = null;
      visualizerRef.current = null;
      presetsRef.current = null;
      loadedRef.current = "";
      // React may replay effects in development on the same canvas. Let the
      // detached canvas release its WebGL context naturally on route exit.
    };
  }, [vizRef]);

  return (
    <>
      <div data-visual-pip-root className="absolute inset-0 overflow-hidden bg-black">
        <canvas ref={canvasRef} data-visual-pip-self className="absolute inset-0 h-full w-full bg-black" aria-label="MilkDrop visualization" />
        <canvas ref={overlayRef} data-fx-pass aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />
      </div>
      {error ? <p className="absolute inset-x-4 bottom-4 z-20 bg-screen/90 p-3 font-mono text-xs text-warn">Butterchurn: {error}</p> : null}
    </>
  );
}
