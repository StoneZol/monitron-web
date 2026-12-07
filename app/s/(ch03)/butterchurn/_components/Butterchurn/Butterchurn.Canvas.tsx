"use client";

import { useEffect, useRef, useState } from "react";
import type { VizBands } from "@/lib/audioBus";
import { butterchurnAudioProfile, butterchurnMixedAudioProfile } from "@/lib/butterchurnAudioProfiles";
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

function holdNativeMix(visualizer: ButterchurnVisualizer, amount: number) {
  const renderer = visualizer.renderer;
  renderer.blending = true;
  renderer.blendDuration = 1;
  // calcTimeAndFPS advances time before it calculates blendProgress.
  renderer.blendStartTime = renderer.time + 1 / renderer.fps - amount / 100;
}

type MixPair = { preset: string; mixPreset: string; enabled: boolean; mainCurrent: boolean };
type SlotTransition = {
  slot: "main" | "mix";
  nextPreset: string;
  startedAt: number;
  durationMs: number;
  fromAmount: number;
  loaded: boolean;
};

function currentSlotAmount(pair: MixPair, mixAmount: number) {
  return pair.mainCurrent ? 100 - mixAmount : mixAmount;
}

function swapNativeSlots(visualizer: ButterchurnVisualizer) {
  const renderer = visualizer.renderer;
  [renderer.preset, renderer.prevPreset] = [renderer.prevPreset, renderer.preset];
  [renderer.presetEquationRunner, renderer.prevPresetEquationRunner] =
    [renderer.prevPresetEquationRunner, renderer.presetEquationRunner];
  [renderer.warpShader, renderer.prevWarpShader] = [renderer.prevWarpShader, renderer.warpShader];
  [renderer.compShader, renderer.prevCompShader] = [renderer.prevCompShader, renderer.compShader];
  [renderer.customShapes, renderer.prevCustomShapes] = [renderer.prevCustomShapes, renderer.customShapes];
  [renderer.customWaveforms, renderer.prevCustomWaveforms] =
    [renderer.prevCustomWaveforms, renderer.customWaveforms];
  renderer.regVars = renderer.presetEquationRunner.mdVSRegs;
}

function replaceNativeSlot(
  visualizer: ButterchurnVisualizer,
  pair: MixPair,
  presets: Record<string, unknown>,
  slot: "main" | "mix",
  name: string,
) {
  if (slot === "main") {
    if (pair.mainCurrent) swapNativeSlots(visualizer);
    visualizer.loadPreset(presets[name], 0);
    pair.preset = name;
    pair.mainCurrent = true;
  } else {
    if (!pair.mainCurrent) swapNativeSlots(visualizer);
    visualizer.loadPreset(presets[name], 0);
    pair.mixPreset = name;
    pair.mainCurrent = false;
  }
}

function fadeToNext(
  visualizer: ButterchurnVisualizer,
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  fadeRef: { current: Animation | null },
  loadNext: () => void,
  blendSeconds: number,
) {
  if (blendSeconds > 0) {
    // Flatten the current frame before replacing either preset. This also
    // preserves a transition that was already in progress.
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
    loadNext();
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
    loadNext();
  }
}

function switchPreset(
  visualizer: ButterchurnVisualizer,
  canvas: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  fadeRef: { current: Animation | null },
  nextPreset: unknown,
  blendSeconds: number,
) {
  if (visualizer.renderer.blending || fadeRef.current) {
    fadeToNext(visualizer, canvas, overlay, fadeRef, () => visualizer.loadPreset(nextPreset, 0), blendSeconds);
  } else {
    visualizer.loadPreset(nextPreset, blendSeconds);
  }
}

export default function ButterchurnCanvas({ preset, blendSeconds, mixer, busLive, vizRef, onNames, onPresetFallback, onMixPresetFallback }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const fadeRef = useRef<Animation | null>(null);
  const visualizerRef = useRef<ButterchurnVisualizer | null>(null);
  const mixLoadedRef = useRef("");
  const presetsRef = useRef<Record<string, unknown> | null>(null);
  const loadedRef = useRef("");
  const busLiveRef = useRef(busLive);
  const pairRef = useRef<MixPair>({ preset: "", mixPreset: "", enabled: false, mainCurrent: true });
  const transitionRef = useRef<SlotTransition | null>(null);
  const displayMixAmountRef = useRef(mixer.amount);
  const currentRef = useRef({ preset, blendSeconds, mixPreset: mixer.preset, mixBlendSeconds: mixer.blendSeconds, mixEnabled: mixer.enabled, mixAmount: mixer.amount, onNames, onPresetFallback, onMixPresetFallback });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    currentRef.current = { preset, blendSeconds, mixPreset: mixer.preset, mixBlendSeconds: mixer.blendSeconds, mixEnabled: mixer.enabled, mixAmount: mixer.amount, onNames, onPresetFallback, onMixPresetFallback };
  }, [preset, blendSeconds, mixer.preset, mixer.blendSeconds, mixer.enabled, mixer.amount, onNames, onPresetFallback, onMixPresetFallback]);

  useEffect(() => {
    busLiveRef.current = busLive;
  }, [busLive]);

  useEffect(() => {
    const visualizer = visualizerRef.current;
    const presets = presetsRef.current;
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    if (!visualizer || !presets || !presets[preset] || !canvas || !overlay) return;
    if (mixer.enabled && !presets[mixer.preset]) return;
    const previous = pairRef.current;
    // While mixing, the render loop fades and replaces one slot at a time.
    if (previous.enabled && mixer.enabled) return;
    if (previous.preset === preset && previous.enabled === mixer.enabled &&
      (!mixer.enabled || previous.mixPreset === mixer.preset)) return;
    try {
      if (previous.enabled) {
        holdNativeMix(visualizer, currentSlotAmount(previous, displayMixAmountRef.current));
      }
      transitionRef.current = null;
      const nextPair: MixPair = {
        preset,
        mixPreset: mixer.enabled ? mixer.preset : "",
        enabled: mixer.enabled,
        mainCurrent: true,
      };
      if (mixer.enabled) {
        fadeToNext(visualizer, canvas, overlay, fadeRef, () => {
          if (previous.preset !== preset) visualizer.loadPreset(presets[preset], 0);
          visualizer.loadPreset(presets[mixer.preset], 0);
          nextPair.mainCurrent = false;
          holdNativeMix(visualizer, currentSlotAmount(nextPair, currentRef.current.mixAmount));
        }, mixer.blendSeconds);
        mixLoadedRef.current = mixer.preset;
        displayMixAmountRef.current = currentRef.current.mixAmount;
      } else if (previous.enabled) {
        fadeToNext(visualizer, canvas, overlay, fadeRef,
          () => visualizer.loadPreset(presets[preset], 0), blendSeconds);
        mixLoadedRef.current = "";
      } else {
        switchPreset(visualizer, canvas, overlay, fadeRef, presets[preset], blendSeconds);
      }
      loadedRef.current = preset;
      pairRef.current = nextPair;
      queueMicrotask(() => setError(null));
    } catch (reason) {
      queueMicrotask(() => setError(reason instanceof Error ? reason.message : String(reason)));
    }
  }, [preset, mixer.enabled, mixer.preset, blendSeconds, mixer.blendSeconds]);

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
          () => pairRef.current.enabled
            ? butterchurnMixedAudioProfile(loadedRef.current, mixLoadedRef.current, displayMixAmountRef.current / 100)
            : butterchurnAudioProfile(loadedRef.current),
        );
        const chosen = presets[currentRef.current.preset] ? currentRef.current.preset : names[0];
        if (chosen !== currentRef.current.preset) currentRef.current.onPresetFallback(chosen);
        visualizer.loadPreset(presets[chosen], 0);
        loadedRef.current = chosen;
        if (currentRef.current.mixEnabled) {
          const requestedMix = currentRef.current.mixPreset;
          const chosenMix = presets[requestedMix] ? requestedMix : names.find((name) => name !== chosen) ?? names[0];
          if (chosenMix !== requestedMix) currentRef.current.onMixPresetFallback(chosenMix);
          visualizer.loadPreset(presets[chosenMix], 0);
          mixLoadedRef.current = chosenMix;
          pairRef.current = { preset: chosen, mixPreset: chosenMix, enabled: true, mainCurrent: false };
          displayMixAmountRef.current = currentRef.current.mixAmount;
          holdNativeMix(visualizer, currentSlotAmount(pairRef.current, currentRef.current.mixAmount));
        } else {
          pairRef.current = { preset: chosen, mixPreset: "", enabled: false, mainCurrent: true };
        }

        observer = new ResizeObserver(resize);
        // Observe the canvas itself: Document PiP moves it into another window.
        observer.observe(canvas);
        window.addEventListener("resize", resize);
        resize();

        const frame = () => {
          if (cancelled || !visualizer) return;
          try {
            const pair = pairRef.current;
            const desired = currentRef.current;
            if (pair.enabled) {
              let transition = transitionRef.current;
              if (!transition) {
                const slot = pair.preset !== desired.preset && presets[desired.preset]
                  ? "main"
                  : pair.mixPreset !== desired.mixPreset && presets[desired.mixPreset]
                    ? "mix" : null;
                if (slot) {
                  const nextPreset = slot === "main" ? desired.preset : desired.mixPreset;
                  const durationMs = (slot === "main" ? desired.blendSeconds : desired.mixBlendSeconds) * 1000;
                  if (durationMs <= 0) {
                    replaceNativeSlot(visualizer, pair, presets, slot, nextPreset);
                    if (slot === "main") loadedRef.current = nextPreset;
                    else mixLoadedRef.current = nextPreset;
                  } else {
                    transition = {
                      slot, nextPreset, startedAt: performance.now(), durationMs,
                      fromAmount: displayMixAmountRef.current, loaded: false,
                    };
                    transitionRef.current = transition;
                  }
                }
              }
              if (transition) {
                const latest = transition.slot === "main" ? desired.preset : desired.mixPreset;
                if (!transition.loaded && presets[latest]) transition.nextPreset = latest;
                const progress = Math.min(1, (performance.now() - transition.startedAt) / transition.durationMs);
                const hiddenAmount = transition.slot === "mix" ? 0 : 100;
                if (progress < 0.5) {
                  displayMixAmountRef.current = transition.fromAmount +
                    (hiddenAmount - transition.fromAmount) * progress * 2;
                } else {
                  if (!transition.loaded) {
                    replaceNativeSlot(visualizer, pair, presets, transition.slot, transition.nextPreset);
                    if (transition.slot === "main") loadedRef.current = transition.nextPreset;
                    else mixLoadedRef.current = transition.nextPreset;
                    transition.loaded = true;
                  }
                  displayMixAmountRef.current = hiddenAmount +
                    (desired.mixAmount - hiddenAmount) * (progress - 0.5) * 2;
                }
                if (progress >= 1) {
                  transitionRef.current = null;
                  displayMixAmountRef.current = desired.mixAmount;
                }
              } else {
                displayMixAmountRef.current = desired.mixAmount;
              }
              holdNativeMix(visualizer, currentSlotAmount(pair, displayMixAmountRef.current));
            }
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
      mixLoadedRef.current = "";
      pairRef.current = { preset: "", mixPreset: "", enabled: false, mainCurrent: true };
      transitionRef.current = null;
      // React may replay effects in development on the same canvas. Let the
      // detached canvas release its WebGL context naturally on route exit.
    };
  }, [vizRef]);

  return (
    <>
      <div data-visual-pip-root className="absolute inset-0 overflow-hidden bg-black">
        <div className="absolute inset-0">
          <canvas ref={canvasRef} data-visual-pip-self className="absolute inset-0 h-full w-full bg-black" aria-label="MilkDrop visualization" />
          <canvas ref={overlayRef} data-fx-pass aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full opacity-0" />
        </div>
      </div>
      {error ? <p className="absolute inset-x-4 bottom-4 z-20 bg-screen/90 p-3 font-mono text-xs text-warn">Butterchurn: {error}</p> : null}
    </>
  );
}
