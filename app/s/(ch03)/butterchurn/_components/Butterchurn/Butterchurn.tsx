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

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black select-none">
      <ButterchurnCanvas
        preset={prefs.preset}
        blendSeconds={prefs.blendSeconds}
        busLive={controls.visualizer.busLive}
        vizRef={controls.visualizer.vizRef}
        onNames={controls.setNames}
        onPresetFallback={controls.setPreset}
      />
      <ScreensOverlay screenId="butterchurn">
        <ControlPanel title="butterchurn" onReset={controls.reset} onFullscreen={controls.fullscreen}>
          <ControlSection label="scenes" info="MilkDrop 2 presets rendered by Butterchurn. Choose a scene or let the playlist advance.">
            <Select
              label="preset"
              value={prefs.preset}
              options={names.length ? names.map((name) => ({ value: name, label: name })) : [{ value: prefs.preset, label: "loading presets…" }]}
              onChange={controls.setPreset}
              className="w-full max-w-full sm:max-w-none"
            />
            <div className="flex w-full basis-full flex-wrap gap-2">
              <PanelButton onClick={() => controls.step(-1)} disabled={names.length < 2}>← prev</PanelButton>
              <PanelButton onClick={() => controls.step(1)} disabled={names.length < 2}>next →</PanelButton>
              <PanelButton onClick={controls.toggleExcluded} disabled={!names.length} aria-pressed={skipped}>
                {skipped ? "include scene" : "skip scene"}
              </PanelButton>
            </div>
            <p className="w-full basis-full text-[10px] uppercase tracking-[0.12em] text-muted">
              {names.length ? `${names.length - prefs.excluded.length} scenes in rotation` : "loading engine…"}
              {skipped ? " · skipped on next / auto" : ""}
            </p>
          </ControlSection>

          <ControlSection label="transitions" info="Auto changes presets inside this screen. Turn it off to stay with one scene.">
            <Toggle label="Auto advance" checked={prefs.autoAdvance} onChange={controls.setAutoAdvance} />
            {prefs.autoAdvance ? (
              <Slider label="Every" value={prefs.intervalSeconds} min={15} max={180} step={5} onChange={controls.setIntervalSeconds} format={(v) => `${v}s`} />
            ) : null}
            <Slider label="Blend" value={prefs.blendSeconds} min={0} max={8} step={0.5} onChange={controls.setBlendSeconds} format={(v) => `${v.toFixed(1)}s`} />
          </ControlSection>

          <VisualizerSection visualizer={controls.visualizer} info={{ source: "Use the Monitron extension, microphone, or no audio. The page consumes the existing 32-band bus without another FFT." }} />
        </ControlPanel>
      </ScreensOverlay>
    </div>
  );
}
