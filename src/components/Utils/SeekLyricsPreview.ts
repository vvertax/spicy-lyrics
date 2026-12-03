import { SpotifyPlayer } from "../Global/SpotifyPlayer.ts";
import Global from "../Global/Global.ts";
import { $playbackOffset, $seekLyricsPreview, $songPlaybackOffsets } from "../../utils/stores.ts";
import { getDisplayedLyrics } from "../../utils/Lyrics/DisplayedLyrics.ts";
import { loadLyricsForSeekPreview } from "../../utils/Lyrics/fetchLyrics.ts";
import { effectiveOffset } from "../../utils/Lyrics/PlaybackOffsets.ts";
import { subtitleLines, timedLineAt, type SubtitleLine } from "./SubtitleModel.ts";
import { $ttmlReviewer } from "../../utils/ttmlReviewer.ts";

const playbackSlider = '.playback-bar :is(.playback-progressbar, .playback-progressbar-container, [role="slider"], input[type="range"]), [data-testid="now-playing-bar"] :is([data-testid="playback-progressbar"], .cBGHFhO702FCP9WRLR3X [role="slider"], [data-testid="playback-position"] + div), #preview-player input[type="range"]';

export function seekLineAt(lines: SubtitleLine[], position: number, uri: string) {
  const offset = effectiveOffset($playbackOffset.get(), $ttmlReviewer.get() ? {} : $songPlaybackOffsets.get(), uri);
  return timedLineAt(lines, position - offset);
}

export function initSeekLyricsPreview(doc = document): void {
  const win = doc.defaultView!;
  const tooltip = doc.createElement("div");
  tooltip.className = "sl-seek-lyrics";
  tooltip.hidden = true;
  let drag: { pointerId: number; slider: HTMLElement; x: number; moved: boolean } | null = null;
  let cache: { uri: string; abort: AbortController; lines: SubtitleLine[] } | null = null;
  let lastData: unknown;
  let lastLines: SubtitleLine[] = [];

  const hide = () => { drag = null; tooltip.hidden = true; };
  const reset = () => {
    hide();
    cache?.abort.abort();
    cache = null;
    lastData = undefined;
    lastLines = [];
  };
  const paint = () => {
    const uri = SpotifyPlayer.GetUri();
    if (!drag?.moved || !uri || doc.hidden || !drag.slider.isConnected) { tooltip.hidden = true; return; }
    const bounds = drag.slider.getBoundingClientRect();
    const duration = SpotifyPlayer.GetDuration();
    const data = getDisplayedLyrics(uri);
    if (data !== lastData) { lastData = data; lastLines = subtitleLines(data); }
    const lines = lastLines.length ? lastLines : cache?.uri === uri ? cache.lines : [];
    const direction = win.getComputedStyle(drag.slider).direction;
    const relative = Math.min(1, Math.max(0, (drag.x - bounds.left) / bounds.width));
    const time = (direction === "rtl" ? 1 - relative : relative) * duration;
    const line = seekLineAt(lines, time, uri);
    if (!line || !bounds.width || !(duration > 0)) { tooltip.hidden = true; return; }
    tooltip.hidden = false;
    if (tooltip.textContent !== line.text) tooltip.textContent = line.text;
    const halfWidth = tooltip.offsetWidth / 2;
    tooltip.style.left = `${Math.max(halfWidth + 8, Math.min(win.innerWidth - halfWidth - 8, drag.x))}px`;
    tooltip.style.top = `${bounds.top - 8}px`;
  };
  const start = (event: PointerEvent) => {
    if (!$seekLyricsPreview.get() || event.button !== 0 || !event.isPrimary) return;
    const slider = (event.target as Element | null)?.closest?.<HTMLElement>(playbackSlider);
    const uri = SpotifyPlayer.GetUri();
    if (!slider || !uri || SpotifyPlayer.GetContentType() === "episode") return;
    drag = { pointerId: event.pointerId, slider, x: event.clientX, moved: false };
    if (getDisplayedLyrics(uri) || cache?.uri === uri) return;
    cache?.abort.abort();
    const entry = { uri, abort: new AbortController(), lines: [] as SubtitleLine[] };
    cache = entry;
    void loadLyricsForSeekPreview(uri, entry.abort.signal).then(data => {
      if (cache !== entry || SpotifyPlayer.GetUri() !== uri || entry.abort.signal.aborted) return;
      entry.lines = subtitleLines(data);
      if (!entry.lines.length) cache = null;
      paint();
    }).catch(() => { if (cache === entry) cache = null; });
  };
  const move = (event: PointerEvent) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.x = event.clientX;
    drag.moved = true;
    paint();
  };
  const end = (event: PointerEvent) => { if (drag?.pointerId === event.pointerId) hide(); };

  doc.body.append(tooltip);
  doc.addEventListener("pointerdown", start, true);
  win.addEventListener("pointermove", move, { capture: true, passive: true });
  win.addEventListener("pointerup", end, true);
  win.addEventListener("pointercancel", end, true);
  win.addEventListener("blur", hide);
  doc.addEventListener("visibilitychange", () => { if (doc.hidden) reset(); });
  Global.Event.listen("playback:songchange", reset);
  $seekLyricsPreview.listen(enabled => { if (!enabled) reset(); });
}
