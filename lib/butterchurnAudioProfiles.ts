/**
 * MilkDrop audio values are normally centred around 1, not 0. Keep the
 * common mapping here; individual presets can override only the fields they
 * need while we tune them. A silenceLevel of 0 may break presets that divide
 * by bass/mid/treb, so use it only after checking that specific preset.
 */
export type ButterchurnAudioProfile = {
  silenceLevel: number;
  signalThreshold: number;
  spectrumGain: number;
  bassGain: number;
  midGain: number;
  highGain: number;
  bassBeatGain: number;
  midBeatGain: number;
  highBeatGain: number;
  levelSmoothing: number;
  waveBassGain: number;
  waveMidGain: number;
  waveHighGain: number;
};

export const DEFAULT_BUTTERCHURN_AUDIO_PROFILE: Readonly<ButterchurnAudioProfile> = {
  silenceLevel: 1,
  signalThreshold: 0.005,
  spectrumGain: 18,
  bassGain: 1.6,
  midGain: 1.25,
  highGain: 1.2,
  bassBeatGain: 0.4,
  midBeatGain: 0.2,
  highBeatGain: 0.2,
  levelSmoothing: 0.16,
  waveBassGain: 56,
  waveMidGain: 33,
  waveHighGain: 17,
};

/** Use the exact name from butterchurn-presets; unspecified fields use defaults. */
export const BUTTERCHURN_AUDIO_OVERRIDES: Record<string, Partial<ButterchurnAudioProfile>> = {
  // "Preset name": { silenceLevel: 0, bassGain: 2 },
};

const resolvedProfiles = new Map<string, Readonly<ButterchurnAudioProfile>>();

export function butterchurnAudioProfile(presetName: string): Readonly<ButterchurnAudioProfile> {
  const override = BUTTERCHURN_AUDIO_OVERRIDES[presetName];
  if (!override) return DEFAULT_BUTTERCHURN_AUDIO_PROFILE;
  const cached = resolvedProfiles.get(presetName);
  if (cached) return cached;
  const profile = { ...DEFAULT_BUTTERCHURN_AUDIO_PROFILE, ...override };
  resolvedProfiles.set(presetName, profile);
  return profile;
}
