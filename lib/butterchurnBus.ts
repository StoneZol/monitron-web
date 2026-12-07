import { AUDIO_BAND_COUNT, AUDIO_BAND_FMAX, AUDIO_BAND_FMIN, type VizBands } from "@/lib/audioBus";
import type { ButterchurnVisualizer } from "butterchurn";

/**
 * Butterchurn's renderer calls audio.sampleAudio() before every frame. Replace
 * that one input method with Monitron's already analysed spectrum. This avoids
 * creating an AudioContext or running Butterchurn's three waveform FFTs.
 *
 * MilkDrop wave shapes need PCM, which the bus intentionally does not carry.
 * We provide a small synthetic wave from the bands; it is a visual approximation
 * while the preset equations receive the real spectral levels.
 */
export function connectButterchurnBus(
  visualizer: ButterchurnVisualizer,
  vizRef: { current: VizBands },
): void {
  const audio = visualizer.audio;
  const count = audio.numSamps;
  const freq = new Float32Array(count);
  const waveL = new Int8Array(count);
  const waveR = new Int8Array(count);
  const bandIndex = new Uint8Array(count);
  const waveBass = new Float32Array(count);
  const waveMid = new Float32Array(count);
  const waveHigh = new Float32Array(count);
  const logRange = Math.log(AUDIO_BAND_FMAX / AUDIO_BAND_FMIN);
  const hzPerBin = 44100 / audio.fftSize; // Butterchurn's no-context default

  for (let i = 0; i < count; i++) {
    const hz = Math.max(AUDIO_BAND_FMIN, i * hzPerBin);
    bandIndex[i] = Math.max(
      0,
      Math.min(AUDIO_BAND_COUNT - 1, Math.floor(Math.log(hz / AUDIO_BAND_FMIN) / logRange * AUDIO_BAND_COUNT)),
    );
    const phase = i / count * Math.PI * 2;
    waveBass[i] = Math.sin(phase * 3) * 56;
    waveMid[i] = Math.sin(phase * 11) * 33;
    waveHigh[i] = Math.sin(phase * 29) * 17;
  }

  audio.freqArray = freq;
  audio.freqArrayL = freq;
  audio.freqArrayR = freq;
  audio.timeArrayL = waveL;
  audio.timeArrayR = waveR;
  audio.sampleAudio = () => {
    const viz = vizRef.current;
    if (!viz.enabled) {
      freq.fill(0);
      waveL.fill(0);
      waveR.fill(0);
      return;
    }

    for (let i = 0; i < count; i++) {
      // MilkDrop's native FFT yields magnitudes in roughly this range.
      freq[i] = Math.max(0, viz.bands[bandIndex[i]] ?? 0) * 18;
    }

    const bass = Math.min(1, viz.bass || viz.bands[3] || 0);
    const mid = Math.min(1, viz.mid || viz.bands[14] || 0);
    const high = Math.min(1, viz.high || viz.bands[25] || 0);
    for (let i = 0; i < count; i++) {
      const sample = waveBass[i] * bass + waveMid[i] * mid + waveHigh[i] * high;
      waveL[i] = Math.round(sample);
      waveR[i] = Math.round(-sample);
    }
  };
}
