import { AUDIO_BAND_COUNT, AUDIO_BAND_FMAX, AUDIO_BAND_FMIN, type VizBands } from "@/lib/audioBus";
import type { ButterchurnAudioProfile } from "@/lib/butterchurnAudioProfiles";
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
  isLive: () => boolean,
  getProfile: () => Readonly<ButterchurnAudioProfile>,
): void {
  const audio = visualizer.audio;
  const levels = visualizer.renderer.audioLevels;
  let hasAudio = false;
  const count = audio.numSamps;
  const freq = new Float32Array(count);
  const waveL = new Int8Array(count);
  const waveR = new Int8Array(count);
  const bandIndex = new Uint8Array(count);
  const waveBass = new Float32Array(count);
  const waveMid = new Float32Array(count);
  const waveHigh = new Float32Array(count);
  const waveBassR = new Float32Array(count);
  const waveMidR = new Float32Array(count);
  const waveHighR = new Float32Array(count);
  const logRange = Math.log(AUDIO_BAND_FMAX / AUDIO_BAND_FMIN);
  const hzPerBin = 44100 / audio.fftSize; // Butterchurn's no-context default

  for (let i = 0; i < count; i++) {
    const hz = Math.max(AUDIO_BAND_FMIN, i * hzPerBin);
    bandIndex[i] = Math.max(
      0,
      Math.min(AUDIO_BAND_COUNT - 1, Math.floor(Math.log(hz / AUDIO_BAND_FMIN) / logRange * AUDIO_BAND_COUNT)),
    );
    const phase = i / count * Math.PI * 2;
    waveBass[i] = Math.sin(phase * 3);
    waveMid[i] = Math.sin(phase * 11);
    waveHigh[i] = Math.sin(phase * 29);
    // Keep the synthetic channels correlated, but not identical. Exact
    // inversion cancels presets that combine value1 and value2.
    waveBassR[i] = Math.sin(phase * 3 + 0.35);
    waveMidR[i] = Math.sin(phase * 11 + 0.55);
    waveHighR[i] = Math.sin(phase * 29 + 0.8);
  }

  audio.freqArray = freq;
  audio.freqArrayL = freq;
  audio.freqArrayR = freq;
  audio.timeArrayL = waveL;
  audio.timeArrayR = waveR;
  audio.sampleAudio = () => {
    const viz = vizRef.current;
    const profile = getProfile();
    hasAudio = viz.enabled && isLive() &&
      (viz.peak > profile.signalThreshold || viz.rms > profile.signalThreshold);
    if (!hasAudio) {
      freq.fill(0);
      waveL.fill(0);
      waveR.fill(0);
      return;
    }

    for (let i = 0; i < count; i++) {
      // MilkDrop's native FFT yields magnitudes in roughly this range.
      freq[i] = Math.max(0, viz.bands[bandIndex[i]] ?? 0) * profile.spectrumGain;
    }

    const bass = Math.min(1, viz.bass || viz.bands[3] || 0);
    const mid = Math.min(1, viz.mid || viz.bands[14] || 0);
    const high = Math.min(1, viz.high || viz.bands[25] || 0);
    for (let i = 0; i < count; i++) {
      const sample = waveBass[i] * bass * profile.waveBassGain +
        waveMid[i] * mid * profile.waveMidGain +
        waveHigh[i] * high * profile.waveHighGain;
      const sampleR = waveBassR[i] * bass * profile.waveBassGain +
        waveMidR[i] * mid * profile.waveMidGain +
        waveHighR[i] * high * profile.waveHighGain;
      waveL[i] = Math.max(-127, Math.min(127, Math.round(sample)));
      waveR[i] = Math.max(-127, Math.min(127, Math.round(sampleR)));
    }
  };

  // MilkDrop presets are authored around 1 as the neutral level. Zero can
  // make preset equations divide by zero and permanently poison feedback.
  // Monitron has already derived the musical channels, so use them directly
  // instead of making Butterchurn reanalyse our expanded 32-band spectrum.
  levels.updateAudioLevels = () => {
    const profile = getProfile();
    if (!hasAudio) {
      levels.val.fill(profile.silenceLevel);
      levels.att.fill(profile.silenceLevel);
      return;
    }
    const viz = vizRef.current;
    const beat = Math.max(0, Math.min(1, viz.beat));
    for (let i = 0; i < 3; i++) {
      const raw = i === 0 ? viz.bass : i === 1 ? viz.mid : viz.high;
      const gain = i === 0 ? profile.bassGain : i === 1 ? profile.midGain : profile.highGain;
      const beatGain = i === 0 ? profile.bassBeatGain : i === 1 ? profile.midBeatGain : profile.highBeatGain;
      const channel = Math.max(0, Math.min(1, raw || 0));
      const target = profile.silenceLevel + channel * gain + beat * beatGain;
      levels.val[i] = target;
      levels.att[i] += (target - levels.att[i]) * profile.levelSmoothing;
    }
  };
}
