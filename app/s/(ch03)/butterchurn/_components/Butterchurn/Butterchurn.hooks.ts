"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { resetFxOverlay } from "@/components/FxOverlay";
import { useAudioReactive } from "@/hooks/useAudioReactive";
import { toggleFullscreen } from "@/lib/fullscreen";
import { loadScreenPrefs, saveScreenPrefs } from "@/lib/screenPrefs";
import { registerScreenLivePrefs } from "@/lib/screenLivePrefs";
import { onTabSyncApply } from "@/lib/tabSyncHotApply";
import { DEFAULT_PREFS, type ButterchurnPrefs } from "./Butterchurn.types";

const SCREEN_ID = "butterchurn";
const listeners = new Set<() => void>();
let cached: ButterchurnPrefs | null = null;

function sanitize(raw: ButterchurnPrefs): ButterchurnPrefs {
  return {
    preset: typeof raw.preset === "string" && raw.preset ? raw.preset : DEFAULT_PREFS.preset,
    audioSource: raw.audioSource === "mic" || raw.audioSource === "plugin" ? raw.audioSource : "off",
    autoAdvance: raw.autoAdvance === true,
    onlyFavorites: raw.onlyFavorites === true,
    randomOrder: raw.randomOrder === true,
    intervalSeconds: Number.isFinite(raw.intervalSeconds) ? Math.min(180, Math.max(15, raw.intervalSeconds)) : DEFAULT_PREFS.intervalSeconds,
    blendSeconds: Number.isFinite(raw.blendSeconds) ? Math.min(8, Math.max(0, raw.blendSeconds)) : DEFAULT_PREFS.blendSeconds,
    excluded: Array.isArray(raw.excluded) ? raw.excluded.filter((name): name is string => typeof name === "string") : [],
    favorites: Array.isArray(raw.favorites) ? [...new Set(raw.favorites.filter((name): name is string => typeof name === "string"))] : [],
  };
}

function readPrefs(): ButterchurnPrefs {
  if (!cached) cached = sanitize(loadScreenPrefs(SCREEN_ID, DEFAULT_PREFS));
  return cached;
}

function writePrefs(next: ButterchurnPrefs) {
  cached = sanitize(next);
  saveScreenPrefs(SCREEN_ID, cached);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function rehydrate() {
  cached = null;
  readPrefs();
  for (const listener of listeners) listener();
}

export default function useButterchurnHook() {
  const prefs = useSyncExternalStore(subscribe, readPrefs, () => DEFAULT_PREFS);
  const [names, setNames] = useState<string[]>([]);
  const visualizer = useAudioReactive({
    preferredSource: prefs.audioSource,
    onSourceChange: (audioSource) => writePrefs({ ...readPrefs(), audioSource }),
  });

  useEffect(() => onTabSyncApply(SCREEN_ID, rehydrate), []);
  useEffect(() => registerScreenLivePrefs(SCREEN_ID, () => ({ ...readPrefs() })), []);

  const patch = (change: Partial<ButterchurnPrefs>) => writePrefs({ ...readPrefs(), ...change });
  const available = names.filter((name) =>
    !prefs.excluded.includes(name) &&
    (!prefs.onlyFavorites || prefs.favorites.includes(name)),
  );
  useEffect(() => {
    if (!prefs.autoAdvance || available.length === 0) return;
    const timer = window.setInterval(() => {
      const current = readPrefs();
      const choices = names.filter((name) =>
        !current.excluded.includes(name) &&
        (!current.onlyFavorites || current.favorites.includes(name)),
      );
      if (!choices.length || (choices.length === 1 && choices[0] === current.preset)) return;
      let next: string;
      if (current.randomOrder) {
        const candidates = choices.filter((name) => name !== current.preset);
        next = candidates[Math.floor(Math.random() * candidates.length)];
      } else {
        const index = choices.indexOf(current.preset);
        next = choices[(index + 1 + choices.length) % choices.length];
      }
      writePrefs({ ...current, preset: next });
    }, prefs.intervalSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [prefs.autoAdvance, prefs.onlyFavorites, prefs.randomOrder, prefs.intervalSeconds, names, available.length]);

  return {
    prefs,
    names,
    setNames,
    visualizer,
    setPreset: (preset: string) => patch({ preset }),
    setAutoAdvance: (autoAdvance: boolean) => patch({ autoAdvance }),
    setOnlyFavorites: (onlyFavorites: boolean) => patch({ onlyFavorites }),
    setRandomOrder: (randomOrder: boolean) => patch({ randomOrder }),
    setIntervalSeconds: (intervalSeconds: number) => patch({ intervalSeconds }),
    setBlendSeconds: (blendSeconds: number) => patch({ blendSeconds }),
    toggleExcluded: () => {
      const excluded = prefs.excluded.includes(prefs.preset)
        ? prefs.excluded.filter((name) => name !== prefs.preset)
        : [...prefs.excluded, prefs.preset];
      // The active scene remains visible; next/auto skips it from then on.
      patch({ excluded });
    },
    toggleFavorite: () => {
      const favorites = prefs.favorites.includes(prefs.preset)
        ? prefs.favorites.filter((name) => name !== prefs.preset)
        : [...prefs.favorites, prefs.preset];
      patch({ favorites });
    },
    fullscreen: () => void toggleFullscreen(),
    reset: () => {
      writePrefs({ ...DEFAULT_PREFS });
      resetFxOverlay(SCREEN_ID);
    },
  };
}
