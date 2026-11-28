import { customPalette, DEFAULT_CUSTOM_COLOR, normalizePaletteHex, type CoverPaletteSaturation, type VvertaxYouMode } from "./CustomPalette.ts";

export const INTERFACE_DESIGNS = { ruytha: "Ruytha Fork", original: "Original Spicy Lyrics", "vvertax-you": "vvertax You" } as const;
export const VVERTAX_YOU_PALETTES = { gray: "Gray", lavender: "Lavender", green: "Green", cover: "From cover art", custom: "Custom palette" } as const;
const lightPaletteSeeds = { lavender: "#7953A8", green: "#487746" };
export type InterfaceDesign = keyof typeof INTERFACE_DESIGNS;
export type VvertaxYouPalette = keyof typeof VVERTAX_YOU_PALETTES;
export type SavedCoverPalette = { accent: string; shade: string | null; saturation?: CoverPaletteSaturation };
let current: InterfaceDesign = "ruytha";
let palette: VvertaxYouPalette = "gray";
let mode: VvertaxYouMode = "dark";
let customColor = DEFAULT_CUSTOM_COLOR;
let coverColor: string | null = null;
let coverShade: string | null = null;
let coverSaturation: CoverPaletteSaturation = "vivid";
let savedCover: SavedCoverPalette | null = null;
const documents = new Map<Document, number>();
const customDocuments = new WeakSet<Document>();
const roles = Object.keys(customPalette(DEFAULT_CUSTOM_COLOR).roles);

export function normalizeVvertaxYouPalette(value: unknown): VvertaxYouPalette {
  return typeof value === "string" && Object.hasOwn(VVERTAX_YOU_PALETTES, value) ? value as VvertaxYouPalette : "gray";
}

function applyDesign(doc: Document) {
  doc.documentElement?.setAttribute("data-sl-design", current);
  if (current === "vvertax-you") {
    doc.documentElement?.setAttribute("data-sl-palette", palette);
    doc.documentElement?.setAttribute("data-sl-you-mode", mode);
  } else {
    doc.documentElement?.removeAttribute("data-sl-palette");
    doc.documentElement?.removeAttribute("data-sl-you-mode");
  }
  const seed = palette === "cover" ? coverColor : palette === "custom" ? customColor : null;
  const lightSeed = mode === "light" && (palette === "lavender" || palette === "green") ? lightPaletteSeeds[palette] : null;
  const generatedSeed = seed ?? lightSeed;
  if (current === "vvertax-you" && generatedSeed) {
    const cover = palette === "cover" ? { shade: coverShade, saturation: coverSaturation } : palette === "custom" && savedCover?.accent === seed ? savedCover : null;
    const { roles: colors } = customPalette(generatedSeed, cover?.shade, cover?.saturation, mode);
    for (const [role, rgb] of Object.entries(colors)) doc.documentElement.style.setProperty("--you-" + role, `rgb(${rgb.join(" ")})`);
    customDocuments.add(doc);
  } else if (customDocuments.delete(doc)) {
    for (const role of roles) doc.documentElement.style.removeProperty("--you-" + role);
  }
}

export function setVvertaxYouCoverColor(color: string | null, shade?: string | null): void {
  coverColor = normalizePaletteHex(color);
  coverShade = normalizePaletteHex(shade);
  if (current === "vvertax-you" && palette === "cover") documents.forEach((_, doc) => applyDesign(doc));
}

export function setCoverPaletteSaturation(value: CoverPaletteSaturation): void {
  coverSaturation = value === "muted" ? "muted" : "vivid";
  if (current === "vvertax-you" && palette === "cover") documents.forEach((_, doc) => applyDesign(doc));
}

export function setVvertaxYouCustomColor(value: unknown, cover?: SavedCoverPalette | null): void {
  const accent = normalizePaletteHex(cover?.accent);
  savedCover = accent ? { accent, shade: normalizePaletteHex(cover?.shade), saturation: cover?.saturation } : null;
  customColor = normalizePaletteHex(value) ?? DEFAULT_CUSTOM_COLOR;
  if (current === "vvertax-you" && palette === "custom") documents.forEach((_, doc) => applyDesign(doc));
}

/** All extension windows share one persisted design; Spotify's own UI is untouched. */
export function setInterfaceDesign(value: unknown): void {
  current = value === "original" || value === "vvertax-you" ? value : "ruytha";
  documents.forEach((_, doc) => applyDesign(doc));
}

export function setVvertaxYouPalette(value: unknown): void {
  palette = normalizeVvertaxYouPalette(value);
  if (current === "vvertax-you") documents.forEach((_, doc) => applyDesign(doc));
}

export function setVvertaxYouMode(value: unknown): void {
  mode = value === "light" ? "light" : "dark";
  if (current === "vvertax-you") documents.forEach((_, doc) => applyDesign(doc));
}

export function registerDesignDocument(doc: Document): () => void {
  documents.set(doc, (documents.get(doc) ?? 0) + 1);
  applyDesign(doc);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const count = (documents.get(doc) ?? 1) - 1;
    if (count) documents.set(doc, count);
    else documents.delete(doc);
  };
}
