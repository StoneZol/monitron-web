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
  // Geiss compares bass_att against a moving threshold near 1.3–2.13.
  "_Geiss - Desert Rose 2": { bassGain: 3.2, bassBeatGain: 1.1, levelSmoothing: 0.3 },
  "_Geiss - untitled": { bassGain: 2.8, highGain: 2, bassBeatGain: 0.9, levelSmoothing: 0.28 },

  // These presets damp the input before using it to position the scene.
  "Flexi - area 51": { bassGain: 3, midGain: 2, highGain: 2.5, bassBeatGain: 3 },
  "Flexi - mindblob [shiny mix]": { bassGain: 3.5, highGain: 3.5, bassBeatGain: 2.5 },
  "Flexi - mindblob mix": { bassGain: 3.5, highGain: 3.5, bassBeatGain: 2.5 },
  "Flexi - predator-prey-spirals": { bassGain: 3.5, highGain: 3.5, bassBeatGain: 2.5 },
  "Flexi - smashing fractals [acid etching mix]": { bassGain: 3.5, highGain: 3.5, bassBeatGain: 2.5 },
  "flexi - swing out on the spiral": { bassGain: 3, midGain: 2, highGain: 3, bassBeatGain: 2.5 },
  "Flexi + Martin - cascading decay swing": { bassGain: 3, midGain: 2, highGain: 3, bassBeatGain: 2.5 },
  "Flexi + stahlregen - jelly showoff parade": { bassGain: 3.5, highGain: 3.5, bassBeatGain: 2.5 },
  "flexi - mom, why the sky looks different today": {
    bassGain: 3.5, highGain: 2.5, bassBeatGain: 2.5,
  },

  // Their beat gates use a sum or maximum of the MilkDrop audio channels.
  "cope + martin - mother-of-pearl": { bassGain: 2.5, midGain: 1.8, highGain: 2 },
  "flexi - bouncing balls [double mindblob neon mix]": {
    bassGain: 2.8, midGain: 2, highGain: 1.8, bassBeatGain: 2.5,
  },
  "Geiss + Flexi + Martin - disconnected": {
    bassGain: 2.5, midGain: 1.8, highGain: 2, bassBeatGain: 1.1,
  },
  "martin - ghost city": { bassGain: 3.2, midGain: 1.8, highGain: 2, bassBeatGain: 1.5 },
  "Martin - liquid arrows": { bassGain: 3.4, midGain: 1.8, highGain: 2, bassBeatGain: 1.7 },
  "shifter - dark tides bdrv mix 2": { bassGain: 3, midGain: 2, highGain: 2.5 },
  "yin - 191 - Temporal singularities": {
    silenceLevel: 0.6, bassGain: 3.2, midGain: 2, highGain: 2,
    bassBeatGain: 1.2, levelSmoothing: 0.3,
  },

  // These equations accumulate audio every frame; a baseline of 1 moves them
  // even when the bus is silent. Neither divides by the audio channels.
  "high-altitude basket unraveling - singh grooves nitrogen argon nz+": {
    silenceLevel: 0, bassGain: 1.8, midGain: 1.4, highGain: 1.4,
  },
  "suksma - uninitialized variabowl (hydroponic chronic)": {
    silenceLevel: 0, bassGain: 2, midGain: 1.7, highGain: 1.7,
  },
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

const mixedProfiles = new Map<string, Readonly<ButterchurnAudioProfile>>();

/** One Butterchurn renderer feeds both live presets from the same audio levels. */
export function butterchurnMixedAudioProfile(
  mainName: string,
  mixName: string,
  mixAmount: number,
): Readonly<ButterchurnAudioProfile> {
  if (mixAmount <= 0) return butterchurnAudioProfile(mainName);
  if (mixAmount >= 1) return butterchurnAudioProfile(mixName);
  const key = `${mainName}\0${mixName}\0${mixAmount}`;
  const cached = mixedProfiles.get(key);
  if (cached) return cached;
  const main = butterchurnAudioProfile(mainName);
  const mix = butterchurnAudioProfile(mixName);
  const profile = { ...main };
  for (const field of Object.keys(profile) as (keyof ButterchurnAudioProfile)[]) {
    profile[field] = main[field] * (1 - mixAmount) + mix[field] * mixAmount;
  }
  if (mixedProfiles.size >= 256) mixedProfiles.clear();
  mixedProfiles.set(key, profile);
  return profile;
}
