import { isWindowVisible, observeLyricsVisibility } from "../../../utils/WindowActivity.ts";
import Global from "../../Global/Global.ts";
import { PageContainer } from "../../Pages/PageView.ts";
import { IsWinterTrack } from "./WinterSnow.ts";
import { $winterAnswers } from "./WinterTracks.ts";
import { $winterAvailable, $frostedLyrics, $snowWhen, getSnowWhen } from "./WinterSettings.ts";

export function UpdateWinterPage() {
  if (!PageContainer) return;
  const on = getSnowWhen() !== "none" && $frostedLyrics.get() && IsWinterTrack();
  const visible = isWindowVisible(PageContainer.ownerDocument.defaultView ?? window);
  PageContainer.classList.toggle("WinterFrostedLyrics", on);
  watchFinishedLines(on && visible ? PageContainer : null);
}

const FADING_CLASS = "FrostFading";
const FADE_MS = 900;
const ACTIVE = /(^|\s)Active(\s|$)/;

const fadeTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

const finishedLines = new MutationObserver((records) => {
  for (const { target, oldValue } of records) {
    if (!(target instanceof Element || target.nodeType === 1)) continue;
    const line = target as Element;
    if (!line.classList.contains("line")) continue;
    if (!oldValue || !ACTIVE.test(oldValue) || line.classList.contains("Active")) continue;
    line.classList.add(FADING_CLASS);
    clearTimeout(fadeTimers.get(line));
    fadeTimers.set(line, setTimeout(() => line.classList.remove(FADING_CLASS), FADE_MS));
  }
});
let watched: HTMLElement | null = null;

function watchFinishedLines(page: HTMLElement | null) {
  if (page === watched) return;
  finishedLines.disconnect();
  watched = page;
  if (page) finishedLines.observe(page, { subtree: true, attributeFilter: ["class"], attributeOldValue: true });
}

observeLyricsVisibility(UpdateWinterPage);
Global.Event.listen("page:open", UpdateWinterPage);
Global.Event.listen("page:destroy", () => watchFinishedLines(null));
Global.Event.listen("playback:songchange", UpdateWinterPage);
$frostedLyrics.listen(UpdateWinterPage);
$winterAvailable.listen(UpdateWinterPage);
$snowWhen.listen(UpdateWinterPage);
$winterAnswers.listen(UpdateWinterPage);
