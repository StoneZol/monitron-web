import type { AudioSource } from "@/hooks/useAudioReactive";

export const DEFAULT_PRESET = "Flexi + Martin - astral projection";
export const DEFAULT_MIX_PRESET = "Geiss - Thumb Drum";

export type ButterchurnMixerPrefs = {
  enabled: boolean;
  preset: string;
  amount: number;
  autoAdvance: boolean;
  onlyFavorites: boolean;
  randomOrder: boolean;
  intervalSeconds: number;
  blendSeconds: number;
  excluded: string[];
  favorites: string[];
};

export type ButterchurnPrefs = {
  preset: string;
  audioSource: AudioSource;
  autoAdvance: boolean;
  onlyFavorites: boolean;
  randomOrder: boolean;
  intervalSeconds: number;
  blendSeconds: number;
  excluded: string[];
  favorites: string[];
  mixer: ButterchurnMixerPrefs;
};

export const DEFAULT_PREFS: ButterchurnPrefs = {
  preset: DEFAULT_PRESET,
  audioSource: "off",
  autoAdvance: false,
  onlyFavorites: false,
  randomOrder: false,
  intervalSeconds: 45,
  blendSeconds: 2,
  excluded: [],
  favorites: [],
  mixer: {
    enabled: false,
    preset: DEFAULT_MIX_PRESET,
    amount: 50,
    autoAdvance: false,
    onlyFavorites: false,
    randomOrder: false,
    intervalSeconds: 45,
    blendSeconds: 2,
    excluded: [],
    favorites: [],
  },
};
