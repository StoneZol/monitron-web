# Monitron

Generative placeholders for idle monitors — techno abstractions you leave running on a screen.

**Stack:** Next.js (App Router) · React 19 · Tailwind CSS 4

The optional Chrome extension feeds live tab-audio bands into reactive screens.

---

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

| Route       | What                |
| ----------- | ------------------- |
| `/`         | Library of screens  |
| `/s/matrix` | Matrix rain example |

---

## Architecture

```
/                         catalog (static preview images)
/s/<id>                   fullscreen generative screen
  └─ canvas / WebGL
  └─ ScreensOverlay       idle-hide HUD (ControlPanel + back)
       └─ ControlPanel    per-screen knobs (bootleg AV chrome)
       └─ visualizer*     extension / reactive / ::audio-bus
```

\*Driven by `useAudioReactive` — only bands listed in the screen’s `bands` mask are shown.

### Data flow (audio → visualizer)

```
┌─────────────────────┐         window.postMessage            ┌──────────────────────┐
│  Chrome extension   │  hello / audio-frame / tab-title           │  Monitron page       │
│  tabCapture → FFT   │ ─────────────────────────────────────────► │  subscribeAudioBus   │
│  (raw spectrum)     │ ◄───────────────────────────────────────── │  visualizer-toggle   │
└─────────────────────┘                                            └──────────┬───────────┘
                                                                              │
                                                                              ▼
                                                                     useAudioReactive
                                                                     ├─ bus → AudioBusPanel
                                                                     └─ vizRef (rAF-safe raw)
                                                                         │
                                                                         ▼
                                                                screen draw loop
                                                                sliceBands / peak locally
```

**Not** `localStorage`. High-rate audio goes through `postMessage` → refs. Bus panel UI is throttled (~12fps); the screen reads `vizRef` every frame and derives EQ / onset itself.

Without the extension the site still works — visualizer UI stays dormant, screens run on their own ControlPanel knobs.

### Butterchurn (channel 25)

`/s/butterchurn` runs the [Butterchurn](https://github.com/jberg/butterchurn) MilkDrop 2 renderer with its full base preset pack. The scene picker has built-in previous/next buttons and marks scenes included or skipped in rotation; favorite scenes have a star. Auto advance can use all included scenes or only favorites, in sequence or random order without immediate repeats. Skipped scenes stay out of either rotation. The shared visualizer source control selects off, mic, or plugin.

Butterchurn normally samples a Web Audio node and computes its own FFT. [`lib/butterchurnBus.ts`](lib/butterchurnBus.ts) instead feeds it Monitron's existing 32-band spectrum. Presets receive real spectral levels; waveform shapes use a synthetic wave because the Monitron bus carries no PCM. No second AudioContext or FFT runs on the page for this screen. The engine and preset packages are MIT licensed; the catalog credits their authors.

Tune the common audio mapping in [`lib/butterchurnAudioProfiles.ts`](lib/butterchurnAudioProfiles.ts). Add a preset's exact name to `BUTTERCHURN_AUDIO_OVERRIDES` to override only its exceptional coefficients; all other fields inherit the defaults. `silenceLevel` is 1 by default because some MilkDrop equations break at 0.

---

## Contributing a placeholder

### Screen id / URL slug

`id`, route folder `app/s/(chNN)/<id>`, `href`, and prefs key must match.
Public URL stays `/s/<id>` — `(chNN)` is a Next.js route group and is not in the path.

- **Spaces in the title → underscores in the slug.**  
  Example: title `Fairy Smoke` → id / path `/s/fairy_smoke` (not `fairysmoke`).
- Single-word titles stay one token (`matrix`, `synthwave`, `blackhole`).
- Component file names may stay PascalCase (`Fairysmoke.tsx`); only the **route folder** and **public id** need the `_` form.
- When renaming a slug, migrate prefs with `readScreenPrefsMigrating(newId, [oldId, …])` from [`lib/screenPrefs.ts`](lib/screenPrefs.ts).

### 1. Register in the catalog

[`lib/placeholders/ch0N.ts`](lib/placeholders/) (barrel merges chapters in [`index.ts`](lib/placeholders/index.ts)):

```ts
{
  id: "fairy_smoke", // underscores for multi-word titles
  title: "Fairy Smoke",
  href: "/s/fairy_smoke",
  previewSrc: "/s/fairy_smoke.webp", // home card — from npm run convert
}
```

Also add a one-line blurb in the same chapter’s `blurbsCh0N` map (used by SEO).

Card + Open Graph images: see **Preview + Open Graph** below (don’t hand-drop files into `public/s` / `public/og`).

### 2. Create the screen

```
app/s/(chNN)/<id>/          # route group + same underscore slug as placeholders.id
  page.tsx
  _components/<Name>/
    index.ts
    <Name>.tsx          # client UI: canvas + ScreensOverlay + ControlPanel
    <Name>.hooks.ts     # animation + state + visualizer
    <Name>.types.ts
```

Mirror [`app/s/matrix`](app/s/matrix) — keep logic in the hook, keep the page thin.

### 3. Wire shared chrome

```tsx
"use client";
import { ScreensOverlay } from "@/components/ScreensOverlay";
import {
  ControlPanel,
  ControlSection,
  PanelButton,
  Slider,
} from "@/components/ControlPanel";
import useWavesHook from "./Waves.hooks";

export default function Waves() {
  const { canvasRef, controls, visualizer } = useWavesHook();
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <ScreensOverlay>
        <ControlPanel title="waves">
          <ControlSection label="look">
            <Slider
              label="Speed"
              value={controls.speed}
              min={0.1}
              max={5}
              step={0.1}
              onChange={controls.setSpeed}
            />
          </ControlSection>
          <ControlSection label="actions">
            <PanelButton onClick={controls.reset}>reset</PanelButton>
          </ControlSection>
        </ControlPanel>
      </ScreensOverlay>
    </div>
  );
}
```

`ScreensOverlay` handles idle HUD hide + `NavBackButton` (`← library`).

### 4. Controls + visualizer (in the hook)

```ts
const [speed, setSpeed] = useState(1);
const visualizer = useAudioReactive({
  preferredSource: audioSource, // "off" | "mic" | "plugin"
  onSourceChange: setAudioSource,
});
const { vizRef } = visualizer;

// inside requestAnimationFrame / draw:
const viz = vizRef.current;
if (viz.enabled) {
  // viz.bands / viz.rms / viz.peak — derive meaning with sliceBands()
}
```

**Rules of thumb**

- Own ControlPanel knobs = your screen’s look.
- Visualizer `source` select routes mic or plugin into the same `vizRef`; screens stay source-agnostic.
- Never `setState` per audio frame — read `vizRef.current` in the render loop.
- Prefer `previewSrc` screenshots on the home page, not a live full-screen mount in the card.

### 5. Shared helpers

| Module                                                     | Role                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------- |
| [`lib/audioBus.ts`](lib/audioBus.ts)                       | Message protocol + subscribe / `postVisualizerToggle` |
| [`hooks/useAudioReactive.ts`](hooks/useAudioReactive.ts)   | Extension handshake + `vizRef` + bus panel state      |
| [`lib/audioDerive.ts`](lib/audioDerive.ts)                 | `sliceBands` / `bandAtColumn` / `risingEdge` helpers  |
| [`lib/visualAudio.ts`](lib/visualAudio.ts)                 | Default reactive channel + tint helpers (use these)   |
| [`lib/renderScale.ts`](lib/renderScale.ts)                 | Per-screen GPU buffer scale (R3F `dpr` / 2D canvas)   |
| [`lib/twinkleHsl.ts`](lib/twinkleHsl.ts)                   | Shared HSL twinkle: hue advance, resolve, audio pulse |
| [`lib/userMedia.ts`](lib/userMedia.ts)                     | URL library (≤20) + session local files (RAM, ≤20)    |
| [`lib/stockPlaceholders.ts`](lib/stockPlaceholders.ts)     | Bundled `/placeholders/*.webp` ids for durable restore |
| [`lib/fullscreen.ts`](lib/fullscreen.ts)                   | `toggleFullscreen()`                                  |
| [`lib/visualPip.ts`](lib/visualPip.ts)                     | Document PiP (+ video fallback) for the live canvas   |
| [`components/ControlPanel`](components/ControlPanel)       | Bootleg AV knobs / meters / buttons                   |
| [`components/AudioBusPanel`](components/AudioBusPanel)     | 1:1 plugin bus meters in ControlPanel                 |
| [`components/ScreensOverlay`](components/ScreensOverlay)   | Idle-hide HUD shell                                   |
| [`components/NavBackButton`](components/NavBackButton.tsx) | Back to library                                       |

**UI reference:** props and usage for every shared control → [`docs/ui.md`](docs/ui.md).

#### Default reactive helpers (`lib/visualAudio.ts`)

Do **not** copy `channelLevel` / `beatRaw` / `lerpHex` into a per-screen `*.audio.ts`. Import from `@/lib/visualAudio` (and re-export `ReactiveChannel` from your `*.types.ts` if the screen API needs it).

```ts
import type { ReactiveChannel } from "@/lib/visualAudio";
import {
  channelLevel,
  createMotionKickState,
  drivenLevel,
  hexToVec3,
  lerpHex,
  motionSpeedMul,
} from "@/lib/visualAudio";

const level = channelLevel(viz, live.colorChannel); // off | bass | mid | high | beat
const punch = drivenLevel(level, live.colorDrive);  // optional 3rd arg = ceiling (default 1.5)
lerpHex(live.color, live.colorPeak, punch, tint);

// Flight / scroll: cruise = avg + hit-density sustain; kick = in-time punches
const kick = createMotionKickState();
const { speedMul } = motionSpeedMul({
  cruiseRaw: speedRaw,
  cruiseDrive: live.speedDrive,
  cruiseArmed: reactive && live.speedChannel !== "off",
  kickRaw: accelRaw,
  kickDrive: live.accelDrive,
  kickArmed: reactive && live.accelChannel !== "off",
  kick,
  dt,
});
// rate = baseSpeed * speedMul
```

Cruise does **not** chase peaks — slow band average + sharpness inject on rising edges, soft sustain so dense hits (e.g. 5/s) plateau instead of gap-jerking. Accel/kick owns the rhythmic punches.

| Export            | Role |
| ----------------- | ---- |
| `ReactiveChannel` | `"off" \| "bass" \| "mid" \| "high" \| "beat"` |
| `channelLevel`    | Named band → `0…1` from `vizRef` |
| `beatRaw`         | Unclipped crest-aware beat (onset detectors) |
| `softPeak01`      | `tanh` soft-clip into ~0…1 |
| `drivenLevel`     | `level × drive`, ceiling default `1.5` (pass `1` for strict lerps) |
| `createMotionKickState` | Mutable cruise+kick state for `motionSpeedMul` |
| `motionSpeedMul`  | Unified cruise × kick → `speedMul` (base × mul = motion rate) |
| `hexToVec3`       | Hex → `THREE.Color` |
| `lerpHex`         | Idle→peak color lerp |
| `hueWalkHex`      | Legacy hue offset from a base hex |
| `pulseBrightness` | Idle-dim → peak brightness scale |

Low-level spectrum math stays in [`lib/audioDerive.ts`](lib/audioDerive.ts) (`sliceBands`, `risingEdge`, …). HSL twinkle runtime stays in [`lib/twinkleHsl.ts`](lib/twinkleHsl.ts) — see `TwinkleControls` in [`docs/ui.md`](docs/ui.md).

#### Render scale (`lib/renderScale.ts`)

Heavy screens burn GPU on full native buffers. **Render scale** shrinks the internal pixel budget. The slider is shared HUD chrome in [`ControlPanel`](components/ControlPanel) (fixed above the scroll); the value is saved **per screen** under `_renderScale` in `monitron:<screenId>:controls` (default `0.5`, floor `0.3`, max `1`).

Wire every canvas — do **not** hardcode `dpr={[1, 1.25]}` or raw `devicePixelRatio`.

**R3F** — pass the screen id (same as `ScreensOverlay screenId`) and keep the per-screen max:

```ts
import { useRenderDpr } from "@/lib/renderScale";

export default function WavesCanvas() {
  const dpr = useRenderDpr("waves", 1, 1.25);
  return <Canvas dpr={dpr} /* … */ />;
}
```

**2D canvas** — size the buffer from `scaledPixelRatio` on resize (scale changes dispatch `window` `resize`):

```ts
import { scaledPixelRatio } from "@/lib/renderScale";

const dpr = scaledPixelRatio(2, "waves");
canvas.width = Math.floor(cssW * dpr);
canvas.height = Math.floor(cssH * dpr);
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
```

| Export | Role |
| ------ | ---- |
| `useRenderDpr(screenId, min?, max?)` | Scaled R3F `dpr` tuple for this screen |
| `scaledPixelRatio(cap, screenId)` | `min(cap, devicePixelRatio) × scale` for 2D buffers |
| `useRenderScale(screenId)` | `{ scale, setScale, min, max, step }` (chrome / rare custom UI) |
| `getRenderScale` / `setRenderScale` | Imperative read/write + persist |

Also stamp a subjective `cost: "low" \| "mid" \| "high"` on the home catalog entry in [`lib/placeholders/`](lib/placeholders/) so users know which channels start hungry.

---

## Sensitive content API

Channels tagged `sensitive` stay censored / locked until the user opts in via **sensitive previews**. Tripwires kill the page if DevTools removes a hard gate.

Full surface (tag, gate wrap, prefs, confirm arm, lockdown): [`docs/sensitive.md`](docs/sensitive.md).

---

## Audio bus API

Authoritative types live in [`lib/audioBus.ts`](lib/audioBus.ts). Screens derive meaning with [`lib/audioDerive.ts`](lib/audioDerive.ts) helpers — the plugin only ships raw spectrum.

### Extension → page

**Presence**

```ts
{ source: "monitron-extension", type: "hello", version?: string }
```

Shows the ControlPanel visualizer section (sets **extension** = true).
`version` is the extension manifest build (plugin ≥1.6) — home / header show it live.

**Frame** (raw analyser dump)

```ts
{
  source: "monitron-extension",
  type: "audio-frame",
  t: number,            // ms since capture start
  sampleRate: number,
  bands: number[],      // length 32, log-spaced 20Hz→16kHz, each 0..1
  rms: number,          // time-domain RMS 0..1
  peak: number,         // time-domain peak 0..1
}
```

A frame also implies the extension is present. Screens slice `bands[]` (and use `rms` / `peak`) locally — no named EQ on the bus.

**Tab title** (low-rate, parallel to frames — plugin ≈1 Hz or on change; do **not** attach to `audio-frame`)

```ts
{
  source: "monitron-extension",
  type: "tab-title",
  title: string,   // chrome.tabs title / now-playing label
  t: number,       // capture timestamp ms
}
```

Page stores this in [`lib/pluginTabTitle.ts`](lib/pluginTabTitle.ts) / [`hooks/usePluginTabTitle.ts`](hooks/usePluginTabTitle.ts). Screens dedupe `title` vs previous for track/tab-change triggers (not wired yet).

### Page → extension

**Hello request** (page remount / missed initial hello):

```ts
{ source: "monitron-page", type: "hello-request" }
```

Content script must reply with `hello` again.

**Visualizer toggle**

```ts
{
  source: "monitron-page",
  type: "visualizer-toggle",
  enabled: boolean
}
```

Sent when the user flips **reactive** in the ControlPanel. Extension should start/stop analysis (capture can stay open).

### Dev console smoke test

```js
const bands = Array.from({ length: 32 }, (_, i) =>
  i < 8 ? 0.9 : i < 16 ? 0.4 : 0.15,
);

postMessage(
  { source: "monitron-extension", type: "hello" },
  "*",
);

postMessage(
  {
    source: "monitron-extension",
    type: "audio-frame",
    t: performance.now(),
    sampleRate: 48000,
    bands,
    rms: 0.4,
    peak: 0.7,
  },
  "*",
);

postMessage(
  {
    source: "monitron-extension",
    type: "tab-title",
    title: "Artist – Track · YouTube Music",
    t: performance.now(),
  },
  "*",
);
```

Then enable **reactive** under **visualizer** on `/s/matrix` — rain should react (columns follow spectrum left→lows / right→highs).

### `VizBands` (what screens read)

```ts
type VizBands = {
  enabled: boolean;
  bands: number[]; // live spectrum (same layout as AudioFrame)
  rms: number;
  peak: number;
};
```

---

## UX notes

- Idle ~6s without mouse → HUD fades (`ScreensOverlay`); move mouse to bring it back.
- System cursor is left alone (browser won’t redraw `cursor: none` without movement).
- Fullscreen = ControlPanel **fullscreen** button (`Fullscreen` API), not OS F11 injection.
- **Sync** (when another tab of the same screen is open) pushes prefs (incl. `audioSource`) and session-only local media Blobs over `BroadcastChannel`, then hot-applies at a shared deadline — no `location.reload`, so Page Fullscreen survives. Share **paste** still reloads. Details: [`docs/plan-hot-tab-sync.md`](docs/plan-hot-tab-sync.md).
- **PiP** = ControlPanel **pip** button ([`lib/visualPip.ts`](lib/visualPip.ts)). Prefers **Document Picture-in-Picture** (moves the live R3F / canvas shell into a floating window and keeps sizing via `_roots.setSize`). Falls back to classic video PiP via `captureStream` when Document PiP isn’t available. Unsupported browsers hide / no-op the control.

---

## Preview + Open Graph

Screenshots feed two outputs from one source file (config: [`image-converter.config.mjs`](image-converter.config.mjs)):

| Output | Path | Used for |
| ------ | ---- | -------- |
| WebP preview | `public/s/<id>.webp` | Home catalog card (`previewSrc`) |
| PNG Open Graph | `public/og/<id>.png` | Share / SEO (`screenMetadata` → `/og/<id>.png`) |

Both are **1200×630** (`cover` / center).

### Steps

1. Capture a still of the screen (fullscreen, HUD hidden if you can).
2. Drop it into [`public/original/`](public/original/) as **`<screenId>.png`** (or `.jpg` / `.jpeg` / `.tiff`) — same id as in `placeholders` / `/s/<id>` (e.g. `fairy_smoke.png`, `hexagons_place.png`).
3. Run:

```bash
npm run convert
```

4. Check outputs:
   - `public/s/<id>.webp` — site card
   - `public/og/<id>.png` — Open Graph
5. Point the catalog at the webp (`previewSrc: "/s/<id>.webp"`). SEO picks up `/og/<id>.png` automatically via [`screenMetadata`](lib/seo.ts).

`convert` **deletes** the file from `public/original/` after a successful run (`removeOriginal: true`). Keep a master elsewhere if you need to re-export.

Homepage OG is separate: `public/og/monitronOG.png` (wired in [`rootMetadata`](lib/seo.ts)).

---

## Scripts

```bash
npm run dev       # local
npm run build     # production build
npm run start     # serve build
npm run lint      # eslint
npm run convert   # original/ → s/*.webp + og/*.png (1200×630)
npm run resize    # resize only (see image-converter.config.mjs)
```

---

## Credits

Created by **StoneZol** and **Cursor** — for visual heads and burnt eyes chasing good vibes and chill atmosphere.
