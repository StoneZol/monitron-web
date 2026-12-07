"use client";

import { useEffect, useRef, useState } from "react";
import type { VizBands } from "@/lib/audioBus";
import { butterchurnAudioProfile } from "@/lib/butterchurnAudioProfiles";
import { connectButterchurnBus } from "@/lib/butterchurnBus";
import { scaledPixelRatio } from "@/lib/renderScale";
import type { ButterchurnVisualizer } from "butterchurn";
import type { ButterchurnMixerPrefs } from "./Butterchurn.types";

// Presets reported as passive, unstable, or falling to black. Keep their exact
// library names here so they stay out of both selectors and both rotations.
const DISABLED_PRESETS = new Set([
  "_Geiss - Desert Rose 2",
  "_Geiss - untitled",
  "cope + martin - mother-of-pearl",
  "Flexi - area 51",
  "flexi - bouncing balls [double mindblob neon mix]",
  "Flexi - mindblob [shiny mix]",
  "Flexi - mindblob mix",
  "flexi - mom, why the sky looks different today",
  "flexi - patternton, district of media, capitol of the united abstractions of fractopia",
  "Flexi - predator-prey-spirals",
  "Flexi - smashing fractals [acid etching mix]",
  "flexi - swing out on the spiral",
  "Flexi - truly soft piece of software - this is generic texturing (Jelly) ",
  "Geiss + Flexi + Martin - disconnected",
  "Geiss - Reaction Diffusion 2",
  "Geiss - Spiral Artifact",
  "high-altitude basket unraveling - singh grooves nitrogen argon nz+",
  "Idiot - Star Of Annon",
  "martin - ghost city",
  "Martin - liquid arrows",
  "martin - mandelbox explorer - high speed demo version",
  "shifter - dark tides bdrv mix 2",
  "suksma - uninitialized variabowl (hydroponic chronic)",
  "yin - 191 - Temporal singularities",
]);

type Props = {
  preset: string;
  blendSeconds: number;
  mixer: ButterchurnMixerPrefs;
  busLive: boolean;
  vizRef: { current: VizBands };
  onNames: (names: string[]) => void;
  onPresetFallback: (name: string) => void;
  onMixPresetFallback: (name: string) => void;
};

function resizeLayer(canvas: HTMLCanvasElement, visualizer: ButterchurnVisualizer) {
  const { width, height } = canvas.getBoundingClientRect();
  if (width < 1 || height < 1) return;
  const dpr = scaledPixelRatio(2, "butterchurn");
  const bufferWidth = Math.max(1, Math.round(width * dpr));
  const bufferHeight = Math.max(1, Math.round(height * dpr));
  if (canvas.width === bufferWidth && canvas.height === bufferHeight) return;
  canvas.width = bufferWidth;
  canvas.height = bufferHeight;
  visualizer.setRendererSize(bufferWidth, bufferHeight, { pixelRatio: 1 });
  // Butterchurn 2.6.7 does not update these inverses on resize.
  visualizer.renderer.invAspectx = 1 / visualizer.renderer.aspectx;
  visualizer.renderer.invAspecty = 1 / visualizer.renderer.aspecty;
}

function switchPreset(
  visualizer: ButterchurnVisualizer,
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  fadeRef: { current: Animation | null },
  nextPreset: unknown,
  blendSeconds: number,
) {
  const interrupted = visualizer.renderer.blending || fadeRef.current !== null;
  if (blendSeconds > 0 && interrupted) {
    // Butterchurn can blend only two presets. Flatten the visible mix before
    // replacing either one, then dissolve that frame over the new preset.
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
    visualizer.loadPreset(nextPreset, 0);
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
    overlay.style.opacity = "0";
    visualizer.loadPreset(nextPreset, blendSeconds);
  }
}

export default function ButterchurnCanvas({ preset, blendSeconds, mixer, busLive, vizRef, onNames, onPresetFallback, onMixPresetFallback }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const fadeRef = useRef<Animation | null>(null);
  const visualizerRef = useRef<ButterchurnVisualizer | null>(null);
  const mixCanvasRef = useRef<HTMLCanvasElement>(null);
  const mixOverlayRef = useRef<HTMLCanvasElement>(null);
  const mixFadeRef = useRef<Animation | null>(null);
  const mixVisualizerRef = useRef<ButterchurnVisualizer | null>(null);
  const mixLoadedRef = useRef("");
  const engineRef = useRef<typeof import("butterchurn")["default"] | null>(null);
  const presetsRef = useRef<Record<string, unknown> | null>(null);
  const loadedRef = useRef("");
  const busLiveRef = useRef(busLive);
  const currentRef = useRef({ preset, blendSeconds, mixPreset: mixer.preset, onNames, onPresetFallback, onMixPresetFallback });
  const [engineEpoch, setEngineEpoch] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    currentRef.current = { preset, blendSeconds, mixPreset: mixer.preset, onNames, onPresetFallback, onMixPresetFallback };
  }, [preset, blendSeconds, mixer.preset, onNames, onPresetFallback, onMixPresetFallback]);

  useEffect(() => {
    busLiveRef.current = busLive;
  }, [busLive]);

  useEffect(() => {
    const visualizer = visualizerRef.current;
    const presets = presetsRef.current;
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    if (!visualizer || !presets || !presets[preset] || loadedRef.current === preset || !canvas || !overlay) return;
    try {
      switchPreset(visualizer, canvas, overlay, fadeRef, presets[preset], blendSeconds);
      loadedRef.current = preset;
      queueMicrotask(() => setError(null));
    } catch (reason) {
      queueMicrotask(() => setError(reason instanceof Error ? reason.message : String(reason)));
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
      if (visualizer) resizeLayer(canvas, visualizer);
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
        engineRef.current = engine;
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
        setEngineEpoch((epoch) => epoch + 1);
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
      engineRef.current = null;
      presetsRef.current = null;
      loadedRef.current = "";
      // React may replay effects in development on the same canvas. Let the
      // detached canvas release its WebGL context naturally on route exit.
    };
  }, [vizRef]);

  useEffect(() => {
    const visualizer = mixVisualizerRef.current;
    const presets = presetsRef.current;
    const canvas = mixCanvasRef.current;
    const overlay = mixOverlayRef.current;
    if (!mixer.enabled || !visualizer || !presets || !canvas || !overlay || !presets[mixer.preset] || mixLoadedRef.current === mixer.preset) return;
    try {
      switchPreset(visualizer, canvas, overlay, mixFadeRef, presets[mixer.preset], mixer.blendSeconds);
      mixLoadedRef.current = mixer.preset;
      queueMicrotask(() => setError(null));
    } catch (reason) {
      queueMicrotask(() => setError(reason instanceof Error ? reason.message : String(reason)));
    }
  }, [mixer.enabled, mixer.preset, mixer.blendSeconds]);

  useEffect(() => {
    if (!mixer.enabled || engineEpoch === 0) return;
    const canvas = mixCanvasRef.current;
    const engine = engineRef.current;
    const presets = presetsRef.current;
    if (!canvas || !engine || !presets) return;
    let cancelled = false;
    let raf = 0;
    let observer: ResizeObserver | null = null;
    let visualizer: ButterchurnVisualizer | null = null;
    const resize = () => {
      if (visualizer) resizeLayer(canvas, visualizer);
    };

    try {
      const dpr = scaledPixelRatio(2, "butterchurn");
      const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      canvas.width = width;
      canvas.height = height;
      visualizer = engine.createVisualizer(null, canvas, { width, height, pixelRatio: 1 });
      mixVisualizerRef.current = visualizer;
      connectButterchurnBus(
        visualizer,
        vizRef,
        () => busLiveRef.current,
        () => butterchurnAudioProfile(mixLoadedRef.current),
      );
      const requested = currentRef.current.mixPreset;
      const chosen = presets[requested] ? requested : Object.keys(presets)[0];
      if (chosen !== requested) currentRef.current.onMixPresetFallback(chosen);
      visualizer.loadPreset(presets[chosen], 0);
      mixLoadedRef.current = chosen;

      observer = new ResizeObserver(resize);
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
      queueMicrotask(() => setError(reason instanceof Error ? reason.message : String(reason)));
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      mixFadeRef.current?.cancel();
      mixFadeRef.current = null;
      mixVisualizerRef.current = null;
      mixLoadedRef.current = "";
    };
  }, [mixer.enabled, engineEpoch, vizRef]);

  return (
    <>
      <div data-visual-pip-root className="absolute inset-0 overflow-hidden bg-black">
        <div className="absolute inset-0">
          <canvas ref={canvasRef} data-visual-pip-self className="absolute inset-0 h-full w-full bg-black" aria-label="MilkDrop visualization" />
          <canvas ref={overlayRef} data-fx-pass aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />
        </div>
        {mixer.enabled ? (
          <div className="pointer-events-none absolute inset-0" style={{ opacity: mixer.amount / 100 }}>
            <canvas ref={mixCanvasRef} data-fx-pass aria-hidden="true" className="absolute inset-0 h-full w-full" />
            <canvas ref={mixOverlayRef} data-fx-pass aria-hidden="true" className="absolute inset-0 h-full w-full opacity-0" />
          </div>
        ) : null}
      </div>
      {error ? <p className="absolute inset-x-4 bottom-4 z-20 bg-screen/90 p-3 font-mono text-xs text-warn">Butterchurn: {error}</p> : null}
    </>
  );
}
