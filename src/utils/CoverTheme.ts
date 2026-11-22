import { atom } from "nanostores";
import Global from "../components/Global/Global.ts";
import { COVER_PLACEHOLDER_URL, SpotifyPlayer } from "../components/Global/SpotifyPlayer.ts";
import { coverAccent, secondaryCoverAccent } from "../components/Utils/QuotePalette.ts";
import BlobURLMaker from "./BlobURLMaker.ts";
import { normalizePaletteHex } from "./CustomPalette.ts";
import { setVvertaxYouCoverColor } from "./InterfaceDesign.ts";
import { $settingsDesign, $vvertaxYouPalette } from "./stores.ts";

export const $coverThemeColor = atom<{ accent: string; shade: string | null } | null>(null);
let started = false;

const hex = (rgb: number[]) => "#" + rgb.map(channel => Math.round(channel).toString(16).padStart(2, "0")).join("");

async function readCoverColor(cover: string): Promise<{ accent: string; shade: string | null } | null> {
  try {
    const url = await BlobURLMaker(cover);
    if (url) {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 48;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(image, 0, 0, 48, 48);
        const pixels = ctx.getImageData(0, 0, 48, 48).data;
        const accent = coverAccent(pixels);
        const secondary = secondaryCoverAccent(pixels, accent);
        return { accent: hex(accent), shade: secondary ? hex(secondary) : null };
      }
    }
  } catch {
    // Spotify can still supply a color when the cover pixels are unavailable.
  }
  try {
    const [preset] = await Spicetify.extractColorPreset?.(cover) ?? [];
    if (preset && !preset.isFallback) {
      const { r, g, b } = preset.colorRaw.rgb;
      const accent = normalizePaletteHex(hex([r, g, b]));
      if (accent) return { accent, shade: null };
    }
  } catch {
    // Some local covers do not have a Spotify palette.
  }
  return null;
}

export function initCoverTheme(): void {
  if (started) return;
  started = true;
  let requested: string | undefined;
  let generation = 0;
  const refresh = () => {
    const cover = $settingsDesign.get() === "vvertax-you" && $vvertaxYouPalette.get() === "cover"
      ? SpotifyPlayer.GetCover("small") : undefined;
    const url = cover === COVER_PLACEHOLDER_URL ? undefined : cover;
    if (url === requested) return;
    requested = url;
    const request = ++generation;
    // Keep the applied colors while the next image loads. Only the Save action waits.
    $coverThemeColor.set(null);
    if (!url) return;

    void readCoverColor(url).then(color => {
      if (request !== generation) return;
      if (color) {
        setVvertaxYouCoverColor(color.accent, color.shade);
        $coverThemeColor.set(color);
      } else {
        requested = undefined;
      }
    });
  };
  $settingsDesign.listen(refresh);
  $vvertaxYouPalette.listen(refresh);
  Global.Event.listen("playback:songchange", refresh);
  refresh();
}
