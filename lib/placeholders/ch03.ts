import type { PlaceholderMeta } from "./types";

/** Third catalog chapter. */
export const placeholdersCh03: PlaceholderMeta[] = [
    {
        id: "butterchurn",
        title: "Butterchurn",
        href: "/s/butterchurn",
        previewSrc: "/s/butterchurn.webp",
        ogSrc: "/og/butterchurn.png",
        tags: ["only reactive"],
        cost: "high",
        ai: { via: "Codex" },
        sources: [
            {
                author: "Jordan Berg and MilkDrop preset artists",
                title: "Butterchurn — MilkDrop 2 for WebGL",
                href: "https://github.com/jberg/butterchurn",
                portedBy: "StoneZol",
            },
        ],
    },
];

export const blurbsCh03: Record<string, string> = {
    butterchurn: "MilkDrop presets for idle monitors — live audio and optional automatic transitions.",
};
