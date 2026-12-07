declare module "butterchurn" {
  type AudioProcessor = {
    numSamps: number;
    fftSize: number;
    freqArray: Float32Array;
    freqArrayL: Float32Array;
    freqArrayR: Float32Array;
    timeArrayL: Int8Array;
    timeArrayR: Int8Array;
    sampleAudio: () => void;
  };

  export type ButterchurnVisualizer = {
    audio: AudioProcessor;
    renderer: {
      blending: boolean;
      blendDuration: number;
      blendStartTime: number;
      time: number;
      fps: number;
      preset: unknown;
      prevPreset: unknown;
      presetEquationRunner: { mdVSRegs: Record<string, number> };
      prevPresetEquationRunner: { mdVSRegs: Record<string, number> };
      warpShader: unknown;
      prevWarpShader: unknown;
      compShader: unknown;
      prevCompShader: unknown;
      customShapes: unknown[];
      prevCustomShapes: unknown[];
      customWaveforms: unknown[];
      prevCustomWaveforms: unknown[];
      regVars: Record<string, number>;
      aspectx: number;
      aspecty: number;
      invAspectx: number;
      invAspecty: number;
      audioLevels: {
        val: Float32Array;
        att: Float32Array;
        updateAudioLevels: (fps: number, frame: number) => void;
      };
    };
    loadPreset: (preset: unknown, blendTime: number) => void;
    setRendererSize: (width: number, height: number, options?: { pixelRatio?: number }) => void;
    render: () => void;
    loseGLContext: () => void;
  };

  const butterchurn: {
    createVisualizer: (
      audioContext: AudioContext | null,
      canvas: HTMLCanvasElement,
      options: { width: number; height: number; pixelRatio?: number },
    ) => ButterchurnVisualizer;
  };
  export default butterchurn;
}

declare module "butterchurn-presets" {
  const presets: { getPresets: () => Record<string, unknown> };
  export default presets;
}
