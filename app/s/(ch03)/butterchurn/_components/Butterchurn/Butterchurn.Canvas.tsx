"use client";

import { useEffect, useRef, useState } from "react";
import type { VizBands } from "@/lib/audioBus";
import { connectButterchurnBus } from "@/lib/butterchurnBus";
import { scaledPixelRatio } from "@/lib/renderScale";
import type { ButterchurnVisualizer } from "butterchurn";
import { DISABLED_PRESETS } from "./Butterchurn.presets";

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
      visualizer.loadPreset(presets[preset], blendSeconds);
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
      const dpr = scaledPixelRatio(2, "butterchurn");
      visualizer.setRendererSize(Math.max(1, Math.round(width * dpr)), Math.max(1, Math.round(height * dpr)));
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
          .filter((name) => !DISABLED_PRESETS.has(name))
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
        visualizer = engine.createVisualizer(null, canvas, { width, height });
        visualizerRef.current = visualizer;
        connectButterchurnBus(visualizer, vizRef, () => busLiveRef.current);
        const chosen = presets[currentRef.current.preset] ? currentRef.current.preset : names[0];
        if (chosen !== currentRef.current.preset) currentRef.current.onPresetFallback(chosen);
        visualizer.loadPreset(presets[chosen], 0);
        loadedRef.current = chosen;

        observer = new ResizeObserver(resize);
        if (canvas.parentElement) observer.observe(canvas.parentElement);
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
      visualizerRef.current = null;
      presetsRef.current = null;
      loadedRef.current = "";
      // React may replay effects in development on the same canvas. Let the
      // detached canvas release its WebGL context naturally on route exit.
    };
  }, [vizRef]);

  return (
    <>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="MilkDrop visualization" />
      {error ? <p className="absolute inset-x-4 bottom-4 z-20 bg-screen/90 p-3 font-mono text-xs text-warn">Butterchurn: {error}</p> : null}
    </>
  );
}
