import { createHash, randomBytes } from "node:crypto";
import { parseRaccoonSeed, RANDOM_PART_COUNTS } from "@lootden/shared";

// Kawaii soft-shaded raccoon avatars on an 80x80 canvas, built from a seed: fur, palette,
// eyes, mouth, accessory and style (Gamer Girl vs. Gamer Boy Builder) are each picked from
// the seed's hash or a built seed ("b-<fur>-<palette>-<eyes>-<mouth>-<accessory>[-<style>]").

interface FurTheme {
  main: string;
  hi: string;
  shade: string;
  mask: string;
  light: string;
  ear: string;
}

const FURS: FurTheme[] = [
  // Classic
  { main: "#8a8e9e", hi: "#a9aebf", shade: "#585c6b", mask: "#1b1e28", light: "#f1f3f7", ear: "#eabec8" },
  // Cocoa
  { main: "#9e8270", hi: "#bda08d", shade: "#6b5243", mask: "#241915", light: "#f7efe8", ear: "#f0c2be" },
  // Silver
  { main: "#b4b9c4", hi: "#d2d7e2", shade: "#7c818e", mask: "#242730", light: "#ffffff", ear: "#f2c8d2" },
  // Ginger
  { main: "#c47d56", hi: "#de9b76", shade: "#8c4f2e", mask: "#2b170e", light: "#fcf0e6", ear: "#f2c2b8" },
  // Shadow
  { main: "#585e72", hi: "#747b91", shade: "#363a4a", mask: "#11131a", light: "#e7eaf0", ear: "#d9a9b6" },
  // Lavender
  { main: "#8b8ab8", hi: "#a8a7d4", shade: "#5e5d8a", mask: "#181d2b", light: "#eef4f8", ear: "#eabec8" },
  // Mint
  { main: "#72a89c", hi: "#95cbbd", shade: "#47756b", mask: "#142622", light: "#eefaf6", ear: "#f2c6cf" },
  // Sakura
  { main: "#d99ab5", hi: "#f0b9d0", shade: "#a86684", mask: "#2d1a28", light: "#fff2f7", ear: "#ffd6e6" },
  // Unlocked with levels: Frost, Golden, Cosmic, Neon.
  { main: "#cde0f2", hi: "#e6f2fc", shade: "#8da9c4", mask: "#253447", light: "#ffffff", ear: "#f5ccd6" },
  { main: "#e0b44a", hi: "#f7d47c", shade: "#a67b1c", mask: "#3d2906", light: "#fff7db", ear: "#f7c7be" },
  { main: "#5b4bd1", hi: "#8274eb", shade: "#32258f", mask: "#140e38", light: "#dcd6ff", ear: "#e6b8e0" },
  { main: "#22d3ee", hi: "#73ebfc", shade: "#0c8ca3", mask: "#062a33", light: "#e0fbff", ear: "#f7c1da" },
];

/** [top bg, bottom bg, accent] */
const PALETTES: Array<[string, string, string]> = [
  ["#141824", "#1e2538", "#45f0df"], // Midnight
  ["#231036", "#3b1757", "#ff6bd6"], // Grape
  ["#0f291d", "#18422f", "#59ff8a"], // Forest
  ["#33160a", "#522510", "#ffb347"], // Ember
  ["#0d213d", "#163866", "#ffd447"], // Blueprint
  ["#2b0d17", "#4a1627", "#ff5c82"], // Ruby
  ["#14213d", "#233661", "#a3a8ff"], // Twilight
  ["#0b2422", "#133d39", "#3bf5c0"], // Cyber Mint
  // Unlocked with levels: Sunset, Laser grid, Nuclear, Holo gold.
  ["#2e1328", "#54223c", "#ff9b54"],
  ["#14062b", "#2a0c52", "#ff3df2"],
  ["#071a07", "#113611", "#7dff3a"],
  ["#2a2108", "#4a3a0d", "#ffe27a"],
];

/** Extra layers behind the raccoon for some unlocked backgrounds. */
const BACKDROPS: Record<number, string> = {
  8: `<circle cx="40" cy="70" r="28" fill="#ff7a59" opacity=".5"/>`,
  9: `<path d="M0 58 H80 M0 65 H80 M0 72 H80 M10 50 L0 80 M30 50 L25 80 M50 50 L55 80 M70 50 L80 80" stroke="#ff3df2" stroke-opacity=".42" stroke-width=".9"/>`,
  10: `<circle cx="40" cy="42" r="33" fill="none" stroke="#7dff3a" stroke-opacity=".35" stroke-width="2"/><circle cx="40" cy="42" r="25" fill="none" stroke="#7dff3a" stroke-opacity=".22" stroke-width="1.5"/>`,
  11: `<path d="M0 0 L80 80 M20 0 L80 60 M0 20 L60 80" stroke="#fff6c9" stroke-opacity=".18" stroke-width="6"/>`,
};

type EyeKind = "kawaii" | "big" | "happy" | "sleepy" | "nervous";

const EYES: Array<[EyeKind, EyeKind]> = [
  ["kawaii", "kawaii"],
  ["big", "big"],
  ["happy", "happy"],
  ["kawaii", "happy"],
  ["nervous", "nervous"],
  ["big", "kawaii"],
];

function drawEye(cx: number, kind: EyeKind, isLeft: boolean, light: string, lashes: boolean, irisId: string): string {
  if (kind === "happy") {
    return `<path d="M${cx - 4.2} 41.5 Q${cx} 36.8 ${cx + 4.2} 41.5" fill="none" stroke="${light}" stroke-width="2.2" stroke-linecap="round"/>`;
  }
  if (kind === "sleepy") {
    return `<path d="M${cx - 4} 40.5 Q${cx} 43.5 ${cx + 4} 40.5" fill="none" stroke="${light}" stroke-width="2" stroke-linecap="round"/>`;
  }
  const r = kind === "big" ? 5.1 : 4.6;
  const lash = lashes
    ? `<path d="M${isLeft ? cx - r : cx + r} 38.2 L${isLeft ? cx - r - 2.1 : cx + r + 2.1} 36.4 M${isLeft ? cx - r + 0.9 : cx + r - 0.9} 37.2 L${isLeft ? cx - r - 0.7 : cx + r + 0.7} 35.2" stroke="${light}" stroke-width="1.3" stroke-linecap="round"/>`
    : "";
  const brow =
    kind === "nervous"
      ? `<path d="M${isLeft ? cx - 5.5 : cx + 5.5} 34.5 Q${cx} 32.5 ${isLeft ? cx + 4.2 : cx - 4.2} 31.8" fill="none" stroke="${light}" stroke-width="1.5" stroke-linecap="round"/>`
      : `<path d="M${cx - 4.2} 33.2 Q${cx} 31.6 ${cx + 4.2} 33.2" fill="none" stroke="${light}" stroke-width="1.3" stroke-linecap="round" opacity=".85"/>`;
  return [
    brow,
    lash,
    `<circle cx="${cx}" cy="40.5" r="${r}" fill="#ffffff"/>`,
    `<circle cx="${cx}" cy="40.8" r="${(r * 0.74).toFixed(2)}" fill="url(#${irisId})"/>`,
    `<circle cx="${cx}" cy="41.1" r="${(r * 0.41).toFixed(2)}" fill="#131126"/>`,
    `<circle cx="${cx - 1.3}" cy="39.1" r="1.3" fill="#ffffff"/>`,
    `<circle cx="${cx + 1.3}" cy="42.1" r="0.65" fill="#ffffff" opacity=".85"/>`,
  ].join("");
}

const MOUTHS: Array<(dark: string) => string> = [
  // Wavy
  (d) => `<path d="M35.5 53.5 Q37.8 55 40 53.5 Q42.2 55 44.5 53.5" fill="none" stroke="${d}" stroke-width="1.6" stroke-linecap="round"/>`,
  // Cat :3
  (d) => `<path d="M35.5 52.8 Q37.8 55.6 40 52.8 Q42.2 55.6 44.5 52.8" fill="none" stroke="${d}" stroke-width="1.6" stroke-linecap="round"/>`,
  // Laugh
  (d) => `<path d="M35.5 52.5 Q40 58.5 44.5 52.5 Z" fill="${d}"/><ellipse cx="40" cy="55.3" rx="2.3" ry="1.3" fill="#ff7d9c"/>`,
  // Smirk
  (d) => `<path d="M36.5 54 Q41 55.2 44.5 52.2" fill="none" stroke="${d}" stroke-width="1.6" stroke-linecap="round"/>`,
  // Smile
  (d) => `<path d="M35.5 53 Q40 56.5 44.5 53" fill="none" stroke="${d}" stroke-width="1.6" stroke-linecap="round"/>`,
];

/** Accessories: [drawn behind the head, drawn in front of it]. */
const ACCESSORIES: Array<(accent: string, dark: string) => [string, string]> = [
  () => ["", ""],
  () => ["", ""],
  // Cat-Ear Headset
  (a) => [
    "",
    `<path d="M13 38 Q13 10 40 10 Q67 10 67 38" fill="none" stroke="${a}" stroke-width="3.6" stroke-linecap="round"/><path d="M19 19 L23 6 L31 15 Z M61 19 L57 6 L49 15 Z" fill="${a}"/><path d="M21.5 16.5 L23.5 9.5 L28 14.5 Z M58.5 16.5 L56.5 9.5 L52 14.5 Z" fill="#ffd1e3"/><rect x="9" y="34" width="7.5" height="14" rx="3.7" fill="#232738" stroke="${a}" stroke-width="1.4"/><rect x="63.5" y="34" width="7.5" height="14" rx="3.7" fill="#232738" stroke="${a}" stroke-width="1.4"/>`,
  ],
  // Gaming Headset + Mic
  (a) => [
    "",
    `<path d="M13 38 Q13 10 40 10 Q67 10 67 38" fill="none" stroke="#25293a" stroke-width="4"/><path d="M15 36 Q15 12 40 12 Q65 12 65 36" fill="none" stroke="${a}" stroke-width="1.4"/><rect x="9" y="34" width="7.5" height="14" rx="3.5" fill="#25293a" stroke="${a}" stroke-width="1.3"/><rect x="63.5" y="34" width="7.5" height="14" rx="3.5" fill="#25293a" stroke="${a}" stroke-width="1.3"/><path d="M13 46 Q16 58 29 58" fill="none" stroke="#25293a" stroke-width="2" stroke-linecap="round"/><circle cx="30" cy="58" r="2.3" fill="${a}"/>`,
  ],
  // Builder Hard Hat
  () => [
    "",
    `<path d="M15 26 Q16 8 40 8 Q64 8 65 26 Z" fill="#ffb82e" stroke="#cc8400" stroke-width="1"/><path d="M35 8.5 L45 8.5 L44 24 L36 24 Z" fill="#ffd970" opacity=".7"/><rect x="11" y="23.5" width="58" height="4.2" rx="2.1" fill="#ffa31a" stroke="#cc8400" stroke-width="0.8"/><rect x="35" y="14" width="10" height="6.5" rx="2" fill="#232738"/><circle cx="40" cy="17.2" r="2" fill="#45f0df"/>`,
  ],
  // Crown
  (a) => [
    "",
    `<path d="M26 21 L28 9 L34 15 L40 6 L46 15 L52 9 L54 21 Z" fill="#ffd84d" stroke="#b8860b" stroke-width="1"/><circle cx="40" cy="15.5" r="2" fill="${a}"/>`,
  ],
  // Builder Goggles
  (a) => [
    "",
    `<path d="M17 24 Q40 20 63 24" fill="none" stroke="#25293a" stroke-width="3.2"/><rect x="21" y="18" width="16" height="10.5" rx="4.5" fill="#25293a" stroke="${a}" stroke-width="1.4"/><rect x="43" y="18" width="16" height="10.5" rx="4.5" fill="#25293a" stroke="${a}" stroke-width="1.4"/><rect x="23.5" y="20.2" width="11" height="6" rx="2.8" fill="${a}" opacity=".55"/><rect x="45.5" y="20.2" width="11" height="6" rx="2.8" fill="${a}" opacity=".55"/>`,
  ],
  // Pastel Bow
  (a) => [
    "",
    `<path d="M56 21 L47 15 L48.5 26 Z M56 21 L65 15 L63.5 26 Z" fill="${a}" stroke="#fff" stroke-opacity=".4" stroke-width="0.8"/><circle cx="56" cy="21" r="2.8" fill="${a}" stroke="#fff" stroke-opacity=".5" stroke-width="0.8"/>`,
  ],
  // Heart Glasses
  (a) => [
    "",
    `<path d="M29.5 38 C27 35 22.5 36.5 22.5 40.5 C22.5 44 29.5 47.5 29.5 47.5 C29.5 47.5 36.5 44 36.5 40.5 C36.5 36.5 32 35 29.5 38 Z" fill="${a}" fill-opacity=".28" stroke="${a}" stroke-width="1.6"/><path d="M50.5 38 C48 35 43.5 36.5 43.5 40.5 C43.5 44 50.5 47.5 50.5 47.5 C50.5 47.5 57.5 44 57.5 40.5 C57.5 36.5 53 35 50.5 38 Z" fill="${a}" fill-opacity=".28" stroke="${a}" stroke-width="1.6"/><path d="M36.5 40 H43.5" stroke="${a}" stroke-width="1.6"/>`,
  ],
  // Backwards Cap
  (a) => [
    "",
    `<path d="M16 26 Q18 10 40 10 Q62 10 64 26 Z" fill="${a}"/><path d="M58 23 Q69 22 73 27 L60 27.5 Z" fill="#232738"/><rect x="31" y="19.5" width="18" height="4.5" rx="2.2" fill="#232738" opacity=".65"/>`,
  ],
  // Unlocked with levels from here on.
  // Neon visor
  (a) => [
    "",
    `<rect x="16" y="34" width="48" height="12" rx="6" fill="${a}" opacity=".82"/><rect x="20" y="36.5" width="40" height="2.4" rx="1.2" fill="#ffffff" opacity=".75"/>`,
  ],
  // Party hat
  (a) => [
    "",
    `<path d="M30 20 L40 2 L50 20 Z" fill="${a}"/><path d="M33.5 13.5 L46.5 13.5 M32 17 L48 17" stroke="#fff" stroke-width="1.6" opacity=".85"/><circle cx="40" cy="3" r="2.6" fill="#ffd84d"/>`,
  ],
  // Wizard hat
  (a, d) => [
    "",
    `<path d="M18 25 Q40 30 62 25 L51 20 L41 2 L30 20 Z" fill="${d}"/><path d="M18 25 Q40 30 62 25 L58 22 Q40 26.5 22 22 Z" fill="${a}"/><path d="M38 11 l1.2 2.5 2.8.4-2 1.9.5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-1.9 2.8-.4z" fill="#ffd84d"/>`,
  ],
  // Pirate hat
  (_a, d) => [
    "",
    `<path d="M12 24 Q40 3 68 24 Q40 17 12 24 Z" fill="${d}"/><circle cx="40" cy="14" r="3.4" fill="#fff"/><path d="M37 18.5 L43 18.5" stroke="#fff" stroke-width="1.4"/>`,
  ],
  // Cat ears
  (a) => [
    "",
    `<path d="M18 27 L23 7 L34 21 Z M62 27 L57 7 L46 21 Z" fill="${a}"/><path d="M21.5 23 L24 12.5 L30 20 Z M58.5 23 L56 12.5 L50 20 Z" fill="#ffc2d6"/>`,
  ],
  // Astronaut helmet
  (a) => [
    `<circle cx="40" cy="43" r="36" fill="#dfe8f5" opacity=".88"/>`,
    `<circle cx="40" cy="43" r="31.5" fill="${a}" fill-opacity=".12" stroke="#ffffff" stroke-width="2.8"/><path d="M20 28 Q27 18 37 17" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" opacity=".8"/>`,
  ],
  // VR headset
  (a, d) => [
    "",
    `<rect x="13" y="32" width="54" height="18" rx="6" fill="${d}"/><rect x="17" y="35.5" width="46" height="11" rx="4" fill="${a}" opacity=".9"/><path d="M10 40 H13 M67 40 H70" stroke="${d}" stroke-width="3.2"/>`,
  ],
  // Halo
  () => [`<ellipse cx="40" cy="9" rx="17" ry="4.2" fill="none" stroke="#ffe27a" stroke-width="2.8"/>`, ""],
  // Flame crown
  () => [
    "",
    `<path d="M23 23 Q22 13 28 7 Q28 14 33 15 Q32 6 40 1 Q40 10 46 13 Q50 7 52 7 Q58 14 57 23 Z" fill="#ff7a1a"/><path d="M28 23 Q28 16 32 13 Q33 17 36.5 17 Q36.5 10 40 7 Q42.5 14 46 16 Q48.5 14 50 14 Q53.5 18 52 23 Z" fill="#ffd84d"/>`,
  ],
];

export function randomAvatarSeed(): string {
  return randomBytes(6).toString("hex");
}

/** Deterministic kawaii SVG raccoon for a seed: same seed, same picture. */
export function avatarSvg(seed: string): string {
  const h = createHash("sha256").update(seed).digest();
  const id = `r${h.subarray(0, 4).toString("hex")}`;
  const built = parseRaccoonSeed(seed);
  const pick = {
    fur: built ? built.fur : h[0]! % RANDOM_PART_COUNTS.fur,
    palette: built ? built.palette : h[1]! % RANDOM_PART_COUNTS.palette,
    eyes: built ? built.eyes : h[2]! % RANDOM_PART_COUNTS.eyes,
    mouth: built ? built.mouth : h[3]! % RANDOM_PART_COUNTS.mouth,
    accessory: built ? built.accessory : h[4]! % RANDOM_PART_COUNTS.accessory,
    style: built?.style ?? (h[5]! % RANDOM_PART_COUNTS.style),
  };

  const f = FURS[pick.fur]!;
  const [bg1, bg2, accent] = PALETTES[pick.palette]!;
  const [left, right] = EYES[pick.eyes]!;
  const mouth = MOUTHS[pick.mouth]!(f.mask);
  const [behind, front] = ACCESSORIES[pick.accessory]!(accent, f.mask);
  const isGirl = pick.style === 0;
  const backdrop = BACKDROPS[pick.palette] ?? "";

  const bangs = isGirl
    ? `<path d="M23 23 Q30 18 36 25 Q40 18 45 25 Q51 18 57 23 Q50 14 40 14 Q30 14 23 23 Z" fill="${f.hi}" opacity=".65"/>`
    : "";

  const collar = isGirl
    ? `<path d="M26 60 Q40 66 54 60" fill="none" stroke="${accent}" stroke-width="2.6" stroke-linecap="round"/><circle cx="40" cy="63.2" r="3" fill="${accent}" stroke="#ffffff" stroke-width="0.7"/>`
    : `<path d="M25 60 Q40 66 55 60" fill="none" stroke="#2d3347" stroke-width="3.2" stroke-linecap="round"/><rect x="35.5" y="60.5" width="9" height="5.5" rx="1.6" fill="${accent}"/>`;

  const sweatDrop =
    left === "nervous" || right === "nervous"
      ? `<path d="M67 28 Q70.5 34 67 37.5 Q63.5 34 67 28 Z" fill="#45f0df" stroke="#aefcf4" stroke-width="0.6"/>`
      : "";

  const defs = [
    `<linearGradient id="${id}-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient>`,
    `<radialGradient id="${id}-fur" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="${f.hi}"/><stop offset="65%" stop-color="${f.main}"/><stop offset="100%" stop-color="${f.shade}"/></radialGradient>`,
    `<radialGradient id="${id}-iris" cx="50%" cy="40%" r="60%"><stop offset="0%" stop-color="#5a569e"/><stop offset="100%" stop-color="#221e4a"/></radialGradient>`,
    `<radialGradient id="${id}-blush" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ff8da8" stop-opacity=".75"/><stop offset="100%" stop-color="#ff8da8" stop-opacity="0"/></radialGradient>`,
  ].join("");

  const body = [
    behind,
    // Shoulders, chest patch, and collar
    `<path d="M18 80 C18 63 26 57 40 57 C54 57 62 63 62 80 Z" fill="url(#${id}-fur)"/>`,
    `<ellipse cx="40" cy="73" rx="14" ry="12" fill="${f.light}"/>`,
    collar,
    // Rounded ears with soft pink inner shading
    `<circle cx="21" cy="23" r="8.5" fill="url(#${id}-fur)"/><circle cx="59" cy="23" r="8.5" fill="url(#${id}-fur)"/>`,
    `<circle cx="21.5" cy="23.5" r="5" fill="${f.ear}"/><circle cx="58.5" cy="23.5" r="5" fill="${f.ear}"/>`,
    // Head & optional gamer-girl bangs
    `<ellipse cx="40" cy="40" rx="24.5" ry="20.5" fill="url(#${id}-fur)"/>`,
    bangs,
    // Forehead stripe
    `<path d="M40 21 Q42 26 40 31 Q38 26 40 21 Z" fill="${f.shade}" opacity=".8"/>`,
    // Bandit mask
    `<path d="M16 40 C16 32.5 24 31.5 32 33.5 C36 34.5 38 37 40 37 C42 37 44 34.5 48 33.5 C56 31.5 64 32.5 64 40 C64 46.5 56 48 48 46.5 C44 45.7 41.5 44 40 44 C38.5 44 36 45.7 32 46.5 C24 48 16 46.5 16 40 Z" fill="${f.mask}"/>`,
    // Muzzle & cheek blush
    `<ellipse cx="40" cy="50.5" rx="13.5" ry="9.5" fill="${f.light}"/>`,
    `<circle cx="24" cy="48.5" r="4.5" fill="url(#${id}-blush)"/><circle cx="56" cy="48.5" r="4.5" fill="url(#${id}-blush)"/>`,
    // Eyes
    drawEye(29.5, left, true, f.light, isGirl, `${id}-iris`),
    drawEye(50.5, right, false, f.light, isGirl, `${id}-iris`),
    // Glossy nose & philtrum
    `<ellipse cx="40" cy="47.2" rx="3.4" ry="2.3" fill="${f.mask}"/><ellipse cx="39" cy="46.4" rx="1.2" ry=".65" fill="#ffffff" opacity=".65"/>`,
    `<path d="M40 49.5 V53" stroke="${f.mask}" stroke-width="1.4" stroke-linecap="round"/>`,
    mouth,
    sweatDrop,
    front,
  ].join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" width="128" height="128"><defs>${defs}</defs><rect width="80" height="80" rx="16" fill="url(#${id}-bg)"/>${backdrop}${body}</svg>`;
}
