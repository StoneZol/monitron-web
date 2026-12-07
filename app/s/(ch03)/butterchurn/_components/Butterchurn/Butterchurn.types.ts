import type { AudioSource } from "@/hooks/useAudioReactive";

export const DEFAULT_PRESET = "Flexi + Martin - astral projection";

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
};
