"use client";

import { ScreensOverlay } from "@/components/ScreensOverlay";
import { VisualizerSection } from "@/components/VisualizerSection";
import {
  ColorTable,
  ControlPanel,
  ControlSection,
  ControlSubSection,
  Select,
  Slider,
  TwinkleControls,
} from "@/components/ControlPanel";
import useMatrixHook from "./Matrix.hooks";
import type { ReactiveChannel } from "./Matrix.types";

const REACTIVE_CHANNEL_OPTIONS: { value: ReactiveChannel; label: string }[] = [
    { value: "off", label: "off" },
    { value: "bass", label: "bass (30–180 Hz)" },
    { value: "mid", label: "mid (200 Hz–2 kHz)" },
    { value: "high", label: "high (2–10 kHz)" },
    { value: "beat", label: "beat (peak punches)" },
];

const INFO = {
    look: "Glyph look — color and how the rain falls.",
    color: "Fixed tint or HSL twinkle hue walk.",
    twinkle: "Hue cycles 0…360 in hsl(H S% L%). Off: fixed rain color.",
    twinkleSpeed: "How fast hue runs a full lap (1 ≈ 6s).",
    twinkleS: "Saturation % for the twinkle hsl().",
    twinkleL: "Lightness % for the twinkle hsl().",
    palette: "Idle = resting glyph color. Peak = audio target (available with mic or plugin while Twinkle is off).",
    rain: "Column drop speed.",
    fallSpeed: "Base column drop speed (higher = faster rain).",
    colorChannel: "Band that punches glyph / twinkle color.",
    speedChannel: "Band that lifts cruise fall speed (smooth).",
    accelChannel: "Band that kicks fall acceleration + column dumps.",
    speedDrive: "Cruise fall lift strength (0…8).",
    drive: "Kick / acceleration strength for fall when reactive (0…8).",
    colorDrive: "Color / twinkle pulse boost (0…2).",
    visualizer: {
        section: "Audio in → bus meters → peak gain for reactive screens.",
        source:
            "off disables audio. mic needs a gesture. plugin needs the Monitron extension online.",
        noiseGate: "Ignore mic levels below this floor (room hiss).",
        peakGain:
            "Multiplies bus peak (and the peak meter). Soft-clipped so ×3 still moves.",
    },
} as const;

const Matrix = ({ showOverlay = true }: { showOverlay?: boolean }) => {
    const { canvasRef, controls, visualizer } = useMatrixHook();
    const peakLocked = !visualizer.reactive;
    const peakStamp = peakLocked ? ({ peak: "audio" } as const) : undefined;

    return (
        <div className="relative h-screen w-screen overflow-hidden bg-black select-none">
            {/* shell > measure > canvas — PiP adopts shell only; overlay stays home */}
            <div className="absolute inset-0 h-full w-full overflow-hidden bg-black">
                <div className="relative h-full w-full">
                    <canvas
                        ref={canvasRef}
                        className="absolute inset-0 block h-full w-full bg-black"
                    />
                </div>
            </div>

            {showOverlay && (
                <ScreensOverlay screenId="matrix">
                    <ControlPanel
                        title="matrix"
                        onReset={controls.reset}
                        onFullscreen={controls.fullscreen}
                    >
                        <ControlSection label="look" info={INFO.look}>
                            <ControlSubSection label="color" info={INFO.color}>
                                <TwinkleControls
                                    title="twinkle"
                                    checked={controls.twinkle}
                                    onCheckedChange={controls.setTwinkle}
                                    speed={controls.twinkleSpeed}
                                    onSpeedChange={controls.setTwinkleSpeed}
                                    s={controls.twinkleS}
                                    onSChange={controls.setTwinkleS}
                                    l={controls.twinkleL}
                                    onLChange={controls.setTwinkleL}
                                    info={INFO.twinkle}
                                    speedInfo={INFO.twinkleSpeed}
                                    sInfo={INFO.twinkleS}
                                    lInfo={INFO.twinkleL}
                                />
                                {!controls.twinkle ? (
                                    <ColorTable
                                        label="glyph palette"
                                        info={INFO.palette}
                                        columns={["idle", "peak"]}
                                        lockedColumns={peakLocked ? ["peak"] : []}
                                        columnStamps={peakStamp}
                                        rows={[{
                                            label: "glyph",
                                            cells: [
                                                { value: controls.color, onChange: controls.setColor },
                                                { value: controls.peakColor, onChange: controls.setPeakColor },
                                            ],
                                        }]}
                                    />
                                ) : null}
                            </ControlSubSection>

                            <ControlSubSection label="rain" info={INFO.rain}>
                                <Slider
                                    label="Fall speed"
                                    value={controls.fallSpeed}
                                    min={1}
                                    max={60}
                                    step={1}
                                    onChange={controls.setFallSpeed}
                                    info={INFO.fallSpeed}
                                />
                            </ControlSubSection>
                        </ControlSection>

                        <VisualizerSection
                            visualizer={visualizer}
                            info={INFO.visualizer}
                        >
                            {visualizer.reactive && (
                                <>
                                    <ControlSubSection label="channels">
                                        <Select
                                            label="Color"
                                            value={controls.colorChannel}
                                            options={REACTIVE_CHANNEL_OPTIONS}
                                            onChange={controls.setColorChannel}
                                            info={INFO.colorChannel}
                                        />
                                        <Select
                                            label="Speed"
                                            value={controls.speedChannel}
                                            options={REACTIVE_CHANNEL_OPTIONS}
                                            onChange={controls.setSpeedChannel}
                                            info={INFO.speedChannel}
                                        />
                                        <Select
                                            label="Accel"
                                            value={controls.accelChannel}
                                            options={REACTIVE_CHANNEL_OPTIONS}
                                            onChange={controls.setAccelChannel}
                                            info={INFO.accelChannel}
                                        />
                                    </ControlSubSection>
                                    <ControlSubSection label="drive">
                                        <Slider
                                            label="Color"
                                            value={controls.colorDrive}
                                            min={0}
                                            max={controls.colorDriveMax}
                                            step={0.05}
                                            onChange={controls.setColorDrive}
                                            format={(v) => `×${v.toFixed(2)}`}
                                            info={INFO.colorDrive}
                                        />
                                        <Slider
                                            label="Speed"
                                            value={controls.speedDrive}
                                            min={0}
                                            max={controls.speedDriveMax}
                                            step={0.5}
                                            onChange={controls.setSpeedDrive}
                                            format={(v) => `×${v.toFixed(1)}`}
                                            info={INFO.speedDrive}
                                        />
                                        <Slider
                                            label="Accel"
                                            value={controls.drive}
                                            min={0}
                                            max={controls.driveMax}
                                            step={0.5}
                                            onChange={controls.setDrive}
                                            format={(v) => `×${v.toFixed(1)}`}
                                            info={INFO.drive}
                                        />
                                    </ControlSubSection>
                                </>
                            )}
                        </VisualizerSection>
                    </ControlPanel>
                </ScreensOverlay>
            )}
        </div>
    );
};

export default Matrix;
