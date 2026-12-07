"use client";

import { ControlPanel, ControlSection, PanelButton, Select, Slider, Toggle } from "@/components/ControlPanel";
import { ScreensOverlay } from "@/components/ScreensOverlay";
import { VisualizerSection } from "@/components/VisualizerSection";
import ButterchurnCanvas from "./Butterchurn.Canvas";
import useButterchurnHook from "./Butterchurn.hooks";

export default function ButterchurnScreen() {
  const controls = useButterchurnHook();
  const { prefs, names } = controls;
  const skipped = prefs.excluded.includes(prefs.preset);
  const favorite = prefs.favorites.includes(prefs.preset);
  const includedCount = names.filter((name) => !prefs.excluded.includes(name)).length;
  const favoriteCount = names.filter((name) => prefs.favorites.includes(name)).length;
  const mixSkipped = prefs.mixer.excluded.includes(prefs.mixer.preset);
  const mixFavorite = prefs.mixer.favorites.includes(prefs.mixer.preset);
  const mixIncludedCount = names.filter((name) => !prefs.mixer.excluded.includes(name)).length;
  const mixFavoriteCount = names.filter((name) => prefs.mixer.favorites.includes(name)).length;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black select-none">
      <ButterchurnCanvas
        preset={prefs.preset}
        blendSeconds={prefs.blendSeconds}
        mixer={prefs.mixer}
        busLive={controls.visualizer.busLive}
        vizRef={controls.visualizer.vizRef}
        onNames={controls.setNames}
        onPresetFallback={controls.setPreset}
        onMixPresetFallback={controls.setMixPreset}
      />
      <ScreensOverlay screenId="butterchurn">
        <ControlPanel title="butterchurn" onReset={controls.reset} onFullscreen={controls.fullscreen}>
          <ControlSection label="scenes" info="MilkDrop 2 presets rendered by Butterchurn. Choose a scene or let the playlist advance.">
            <Select
              label="preset"
              searchable
              value={prefs.preset}
              options={names.length ? names.map((name) => ({
                value: name,
                label: name,
                skipStep: prefs.excluded.includes(name),
                favorite: prefs.favorites.includes(name),
                indicator: prefs.excluded.includes(name)
                  ? { tone: "danger" as const, label: "Skipped in rotation" }
                  : { tone: "signal" as const, label: "Not skipped" },
              })) : [{ value: prefs.preset, label: "loading presets…" }]}
              onChange={controls.setPreset}
              className="w-full max-w-full sm:max-w-none"
            />
            <div className="flex w-full basis-full flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <p className="text-[10px] uppercase tracking-[0.12em] text-muted">
                {names.length ? (
                  <>
                    <span aria-hidden className="text-signal">●</span> {includedCount} included
                    <span aria-hidden className="ml-2 text-danger">●</span> {names.length - includedCount} skipped
                    <span aria-hidden className="ml-2 text-cyan">★</span> {favoriteCount} favorites
                  </>
                ) : "loading engine…"}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <PanelButton
                  onClick={controls.toggleFavorite}
                  disabled={!names.length}
                  aria-pressed={favorite}
                  aria-label={favorite ? "Remove scene from favorites" : "Add scene to favorites"}
                  className={favorite ? "border-cyan text-cyan hover:border-cyan hover:text-cyan" : undefined}
                >
                  {favorite ? "★ favorite" : "☆ favorite"}
                </PanelButton>
                <PanelButton
                  onClick={controls.toggleExcluded}
                  disabled={!names.length}
                  aria-pressed={skipped}
                  className={skipped ? "border-danger text-danger hover:border-danger hover:text-danger" : undefined}
                >
                  {skipped ? "include scene" : "skip scene"}
                </PanelButton>
              </div>
            </div>
          </ControlSection>

          <ControlSection label="transitions" info="Auto changes presets inside this screen. Turn it off to stay with one scene.">
            <div className="@container w-full min-w-0 basis-full">
              <div className="grid grid-cols-1 gap-1.5 @min-[26rem]:grid-cols-2">
                <div className="flex min-w-0 flex-col items-stretch justify-center gap-3 border border-line/30 p-2">
                  <Toggle label="Auto advance" checked={prefs.autoAdvance} onChange={controls.setAutoAdvance} className="max-w-none!" />
                  {prefs.autoAdvance ? (
                    <>
                      <Toggle
                        label="Only favorites"
                        checked={prefs.onlyFavorites}
                        onChange={controls.setOnlyFavorites}
                        info="Auto advance through starred scenes only. Skipped scenes stay excluded."
                        className="max-w-none!"
                      />
                      <Toggle
                        label="Random order"
                        checked={prefs.randomOrder}
                        onChange={controls.setRandomOrder}
                        info="Pick a random next scene without repeating the current one. Skip and favorites filters still apply."
                        className="max-w-none!"
                      />
                      <Slider label="Every" value={prefs.intervalSeconds} min={15} max={180} step={5} onChange={controls.setIntervalSeconds} format={(v) => `${v}s`} className="max-w-none!" />
                    </>
                  ) : null}
                </div>
                <div className="flex min-w-0 items-center border border-line/30 p-2 *:max-w-none!">
                  <Slider label="Blend" value={prefs.blendSeconds} min={0} max={8} step={0.5} onChange={controls.setBlendSeconds} format={(v) => `${v.toFixed(1)}s`} />
                </div>
              </div>
            </div>
          </ControlSection>

          <ControlSection label="mixer" info="Run two presets together in one Butterchurn feedback render, using the same audio bus.">
            <Toggle label="Enable mixer" checked={prefs.mixer.enabled} onChange={controls.setMixerEnabled} className="w-full max-w-none!" />
            {prefs.mixer.enabled ? (
              <>
                <Select
                  label="mix scene"
                  searchable
                  value={prefs.mixer.preset}
                  options={names.length ? names.map((name) => ({
                    value: name,
                    label: name,
                    skipStep: prefs.mixer.excluded.includes(name),
                    favorite: prefs.mixer.favorites.includes(name),
                    indicator: prefs.mixer.excluded.includes(name)
                      ? { tone: "danger" as const, label: "Skipped in mixer rotation" }
                      : { tone: "signal" as const, label: "Not skipped" },
                  })) : [{ value: prefs.mixer.preset, label: "loading presets…" }]}
                  onChange={controls.setMixPreset}
                  className="w-full max-w-full sm:max-w-none"
                />
                <div className="flex w-full basis-full flex-wrap items-center justify-between gap-x-6 gap-y-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-muted">
                    {names.length ? (
                      <>
                        <span aria-hidden className="text-signal">●</span> {mixIncludedCount} included
                        <span aria-hidden className="ml-2 text-danger">●</span> {names.length - mixIncludedCount} skipped
                        <span aria-hidden className="ml-2 text-cyan">★</span> {mixFavoriteCount} favorites
                      </>
                    ) : "loading engine…"}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <PanelButton onClick={controls.syncMixerLists} disabled={!names.length} title="Copy favorites and skipped scenes from Scenes into Mixer">
                      sync scenes
                    </PanelButton>
                    <PanelButton
                      onClick={controls.toggleMixFavorite}
                      disabled={!names.length}
                      aria-pressed={mixFavorite}
                      aria-label={mixFavorite ? "Remove mix scene from favorites" : "Add mix scene to favorites"}
                      className={mixFavorite ? "border-cyan text-cyan hover:border-cyan hover:text-cyan" : undefined}
                    >
                      {mixFavorite ? "★ favorite" : "☆ favorite"}
                    </PanelButton>
                    <PanelButton
                      onClick={controls.toggleMixExcluded}
                      disabled={!names.length}
                      aria-pressed={mixSkipped}
                      className={mixSkipped ? "border-danger text-danger hover:border-danger hover:text-danger" : undefined}
                    >
                      {mixSkipped ? "include scene" : "skip scene"}
                    </PanelButton>
                  </div>
                </div>
                <Slider label="Mix amount" value={prefs.mixer.amount} min={0} max={100} step={5} onChange={controls.setMixAmount} format={(v) => `${v}%`} className="w-full max-w-none!" />
                <div className="@container w-full min-w-0 basis-full">
                  <div className="grid grid-cols-1 gap-1.5 @min-[26rem]:grid-cols-2">
                    <div className="flex min-w-0 flex-col items-stretch justify-center gap-3 border border-line/30 p-2">
                      <Toggle label="Auto advance" checked={prefs.mixer.autoAdvance} onChange={controls.setMixAutoAdvance} className="max-w-none!" />
                      {prefs.mixer.autoAdvance ? (
                        <>
                          <Toggle label="Only favorites" checked={prefs.mixer.onlyFavorites} onChange={controls.setMixOnlyFavorites} className="max-w-none!" />
                          <Toggle label="Random order" checked={prefs.mixer.randomOrder} onChange={controls.setMixRandomOrder} className="max-w-none!" />
                          <Slider label="Every" value={prefs.mixer.intervalSeconds} min={15} max={180} step={5} onChange={controls.setMixIntervalSeconds} format={(v) => `${v}s`} className="max-w-none!" />
                        </>
                      ) : null}
                    </div>
                    <div className="flex min-w-0 items-center border border-line/30 p-2 *:max-w-none!">
                      <Slider label="Blend" value={prefs.mixer.blendSeconds} min={0} max={8} step={0.5} onChange={controls.setMixBlendSeconds} format={(v) => `${v.toFixed(1)}s`} />
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </ControlSection>

          <VisualizerSection visualizer={controls.visualizer} info={{ source: "Use the Monitron extension, microphone, or no audio. The page consumes the existing 32-band bus without another FFT." }} />
        </ControlPanel>
      </ScreensOverlay>
    </div>
  );
}
