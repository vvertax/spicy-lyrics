import { $subtitlesEnabled, persistAtom } from "./stores.ts";
import { SpotifyPlayer } from "../components/Global/SpotifyPlayer.ts";
import { PageContainer, IsCardMode } from "../components/Pages/PageView.ts";
import { repeatCurrentLyric } from "../components/Utils/LineActions.ts";
import { quoteCard } from "../components/Utils/CreativeTools.ts";
import { getDisplayedLyrics } from "./Lyrics/DisplayedLyrics.ts";
import { loadLyricsForSeekPreview } from "./Lyrics/fetchLyrics.ts";
import { toast } from "sonner";

export const shortcutLabels = {
  lyrics: "Open or close lyrics",
  subtitles: "Toggle subtitles",
  repeat: "Repeat current line",
  quote: "Quote current line",
} as const;
export type ShortcutAction = keyof typeof shortcutLabels;
export const $lyricsShortcuts = persistAtom<Partial<Record<ShortcutAction, string>>>("lyricsShortcuts", {});

export function shortcutFromEvent(event: KeyboardEvent): string | null {
  if (event.isComposing || event.getModifierState("AltGraph")) return null;
  if (!(event.ctrlKey || event.altKey || event.metaKey) || !/^(Key[A-Z]|Digit[0-9])$/.test(event.code)) return null;
  return [
    event.ctrlKey && "Ctrl", event.altKey && "Alt", event.shiftKey && "Shift",
    event.metaKey && "Meta", event.code.replace(/^(Key|Digit)/, ""),
  ].filter(Boolean).join("+");
}

const reserved = new Set([
  "Alt+Shift+K", "Alt+Shift+R", "Alt+Shift+T", "Alt+Shift+L",
  ...["A","C","F","L","N","O","P","Q","R","S","T","V","W","X","Y","Z","1","2","3","4","5","6","7","8","9"]
    .flatMap(key => ["Ctrl+" + key, "Meta+" + key]),
  "Ctrl+Shift+N", "Meta+Shift+N", "Ctrl+Shift+V", "Meta+Shift+V",
]);

export function shortcutConflict(action: ShortcutAction, combo: string): string | null {
  if (reserved.has(combo)) return "This shortcut is already used by Spotify or Spicy Lyrics.";
  const bindings = $lyricsShortcuts.get();
  if (Object.keys(shortcutLabels).some(key => key !== action && bindings[key as ShortcutAction] === combo)) {
    return "This shortcut is already assigned to another action.";
  }
  return null;
}

const registered = new WeakSet<Document>();
export function bindLyricsShortcuts(doc: Document, toggleLyrics: () => boolean): void {
  if (registered.has(doc)) return;
  registered.add(doc);
  const win = doc.defaultView!;
  let pendingQuote: AbortController | null = null;
  const handle = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.isComposing) return;
    const focus = event.target as Element | null;
    if (focus?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) return;
    if (doc.querySelector('sl-generic-modal.SpicyLyricsModal, dialog[open]')) return;
    const combo = shortcutFromEvent(event);
    if (!combo) return;
    const bindings = $lyricsShortcuts.get();
    const action = (Object.keys(shortcutLabels) as ShortcutAction[]).find(key => bindings[key] === combo);
    if (!action || shortcutConflict(action, combo)) return;
    if (action === "lyrics" && !toggleLyrics()) return;
    if (action === "subtitles") $subtitlesEnabled.set(!$subtitlesEnabled.get());
    if (action === "repeat" && (!PageContainer || IsCardMode || !repeatCurrentLyric(PageContainer))) return;
    if (action === "quote") {
      const uri = SpotifyPlayer.GetUri();
      if (!uri || !/^(spotify:track:|spotify:local:)/.test(uri) || pendingQuote) return;
      const controller = new AbortController();
      pendingQuote = controller;
      void (async () => {
        const data = getDisplayedLyrics(uri) ?? await loadLyricsForSeekPreview(uri, controller.signal);
        if (data && !controller.signal.aborted && SpotifyPlayer.GetUri() === uri) await quoteCard(doc, undefined, data);
      })().catch(error => { if (!controller.signal.aborted) toast.error(String(error)); })
        .finally(() => { if (pendingQuote === controller) pendingQuote = null; });
    }
    event.preventDefault();
    event.stopPropagation();
  };
  win.addEventListener("keydown", handle, true);
  win.addEventListener("pagehide", () => {
    pendingQuote?.abort();
    win.removeEventListener("keydown", handle, true);
    registered.delete(doc);
  }, { once: true });
}
