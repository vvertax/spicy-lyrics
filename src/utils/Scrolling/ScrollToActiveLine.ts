import { setEarlySungBefore } from "../Lyrics/lyrics.ts";
import { setBloomScrollDuration } from "../Lyrics/LyricsVirtualizer.ts";
import { $staticAutoScroll } from "../stores.ts";
import { GetStaticPace, type StaticPace } from "./StaticPace.ts";
import { lyricsCenterScrollTopAt, setLyricsScrollPosition, clearLyricsScrollFraction } from "../Lyrics/LyricsVirtualizer.ts";
let staticReturning = false;
import {
  $currentLyricsType,
  $lyricsContainerExists,
  $lyricsRendererPaused,
  $showScrollToActiveButton,
  $scrollLeadEnabled,
  $scrollLeadMs,
  $smoothScrolling,
} from "../../utils/stores.ts";
import Global from "../../components/Global/Global.ts";
import { SpotifyPlayer } from "../../components/Global/SpotifyPlayer.ts";
import { PageContainer } from "../../components/Pages/PageView.ts";
import { IsCompactMode } from "../../components/Utils/CompactMode.ts";
import { IsPIP } from "../../components/Utils/PopupLyrics.ts";
import {
  type LyricsLine,
  LyricsObject,
  type LyricsSyllable,
  type LyricsType,
} from "../Lyrics/lyrics.ts";
import { ScrollIntoCenterViewCSS } from "../ScrollIntoView/Center.ts";
import { ScrollIntoTopViewCSS } from "../ScrollIntoView/Top.ts";
import {
  getLyricsVirtualizer,
  lyricsUseRefreshedLayout,
  scrollLyricsToIndex,
} from "../Lyrics/LyricsVirtualizer.ts";
import { IsScrollbarDragging } from "./Simplebar/ScrollSimplebar.ts";

// Define intersection types that include _LineIndex
type LyricsLineWithIndex = LyricsLine & { _LineIndex: number };
type LyricsSyllableWithIndex = LyricsSyllable & { _LineIndex: number };
type EnhancedLyricsItem = LyricsLineWithIndex | LyricsSyllableWithIndex;

// Define proper types for variables
let lastLine: HTMLElement | null = null;
let isUserScrolling = false;
let manualResumeEligible = false;
let lastUserScrollTime = 0;
let lastPosition: number = 0;
const USER_SCROLL_COOLDOWN = 750; // 0.75 second cooldown
// const POSITION_THRESHOLD = 500; // 500ms threshold for start/end detection

// Force scroll queue mechanism
let forceScrollQueued = false;
let smoothForceScrollQueued = false;

// --- NEW: Module variables for cleanup ---
let currentSimpleBarInstance: any | null = null;
let wheelHandler: ((event: WheelEvent) => void) | null = null;
let touchMoveHandler: (() => void) | null = null;
let scrollHandler: (() => void) | null = null;
let holdScrollToActiveButton = false;
// --- END NEW ---

type ActiveLineDirection = "above" | "below" | null;

let scrollButtonObserver: IntersectionObserver | null = null;
let scrollButtonRoot: HTMLElement | null = null;
let scrollButtonLine: HTMLElement | null = null;
let scrollButtonDocument: Document | null = null;
let scrollButtonRefreshFrame: number | null = null;

function getScrollToActiveButton(): HTMLButtonElement | null {
  return PageContainer?.querySelector<HTMLButtonElement>("#ScrollToActiveLyric") ?? null;
}

function hideScrollToActiveButton(): void {
  const button = getScrollToActiveButton();
  if (!button) return;
  if (button.classList.contains("Visible")) button.classList.remove("Visible");
  if (button.classList.contains("ActiveAbove")) button.classList.remove("ActiveAbove");
}

function renderScrollToActiveButton(direction: ActiveLineDirection): void {
  const button = getScrollToActiveButton();
  if (!button) return;
  button.classList.toggle("Visible", direction !== null);
  button.classList.toggle("ActiveAbove", direction === "above");
  const label = direction === "above" ? "Scroll up to active lyric" : "Scroll down to active lyric";
  if (button.getAttribute("aria-label") !== label) button.setAttribute("aria-label", label);
}

function cleanupScrollButtonObserver(): void {
  if (scrollButtonRefreshFrame !== null) {
    (scrollButtonDocument?.defaultView ?? window).cancelAnimationFrame(scrollButtonRefreshFrame);
    scrollButtonRefreshFrame = null;
  }
  scrollButtonObserver?.disconnect();
  scrollButtonObserver = null;
  scrollButtonRoot = null;
  scrollButtonLine = null;
  scrollButtonDocument = null;
}

function refreshScrollButtonObservation(): void {
  if (!scrollButtonObserver || scrollButtonRefreshFrame !== null) return;
  const targetWindow = scrollButtonDocument?.defaultView ?? window;
  scrollButtonRefreshFrame = targetWindow.requestAnimationFrame(() => {
    scrollButtonRefreshFrame = null;
    if (!scrollButtonObserver || !scrollButtonLine?.isConnected) return;
    // A scroll can jump from above to below without crossing an intersection
    // threshold. Request a fresh entry without synchronously measuring layout.
    scrollButtonObserver.takeRecords();
    scrollButtonObserver.unobserve(scrollButtonLine);
    scrollButtonObserver.observe(scrollButtonLine);
  });
}

function observeScrollButtonLine(container: HTMLElement, line: HTMLElement): void {
  if (scrollButtonRoot !== container || scrollButtonDocument !== container.ownerDocument) {
    cleanupScrollButtonObserver();
    scrollButtonRoot = container;
    scrollButtonDocument = container.ownerDocument;
    const targetWindow = scrollButtonDocument.defaultView ?? window;
    scrollButtonObserver = new targetWindow.IntersectionObserver((entries) => {
      if (holdScrollToActiveButton || !$showScrollToActiveButton.get()) return;
      if (scrollButtonRoot !== container || scrollButtonDocument !== container.ownerDocument) return;
      // The browser supplies these rectangles after layout. Reading them does
      // not flush the lyric animation's pending styles on every playback tick.
      const entry = entries[entries.length - 1];
      if (!entry || entry.target !== scrollButtonLine || !scrollButtonLine?.isConnected || !entry.rootBounds) return;
      const { boundingClientRect: lineRect, rootBounds } = entry;
      renderScrollToActiveButton(
        lineRect.bottom <= rootBounds.top ? "above" : lineRect.top >= rootBounds.bottom ? "below" : null
      );
    }, { root: container, threshold: 0 });
  }
  if (scrollButtonLine === line) return;
  if (scrollButtonLine) scrollButtonObserver?.unobserve(scrollButtonLine);
  scrollButtonObserver?.takeRecords();
  scrollButtonLine = line;
  hideScrollToActiveButton();
  scrollButtonObserver?.observe(line);
}

function getActiveLineDirection(
  container: HTMLElement,
  line: EnhancedLyricsItem
): ActiveLineDirection {
  const lineElement = line.HTMLElement as HTMLElement | undefined;
  if (lineElement?.isConnected) {
    const lineRect = lineElement.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    if (lineRect.bottom <= containerRect.top) return "above";
    if (lineRect.top >= containerRect.bottom) return "below";
    return null;
  }

  const virtualItems = getLyricsVirtualizer()?.getVirtualItems() ?? [];
  const firstIndex = virtualItems[0]?.index;
  const lastIndex = virtualItems[virtualItems.length - 1]?.index;
  if (firstIndex === undefined || lastIndex === undefined) return null;
  if (line._LineIndex < firstIndex) return "above";
  if (line._LineIndex > lastIndex) return "below";
  return null;
}

function getPlaybackTargetLine(
  lines: LyricsLine[] | LyricsSyllable[],
  position: number
): EnhancedLyricsItem | null {
  const activeLine = GetScrollLine(lines, position) as EnhancedLyricsItem | null;
  if (activeLine) return activeLine;

  const nextLineIndex = lines.findIndex(
    (line) => typeof line.StartTime === "number" && line.StartTime > position
  );
  if (nextLineIndex !== -1) {
    const nextStartTime = lines[nextLineIndex].StartTime;
    const foregroundLineIndex = lines.findIndex(
      (line) =>
        line.StartTime === nextStartTime &&
        (!("BGLine" in line) || line.BGLine !== true)
    );
    const lineIndex = foregroundLineIndex !== -1 ? foregroundLineIndex : nextLineIndex;
    return { ...lines[lineIndex], _LineIndex: lineIndex } as EnhancedLyricsItem;
  }

  const lastLineIndex = lines.length - 1;
  return lastLineIndex >= 0
    ? ({ ...lines[lastLineIndex], _LineIndex: lastLineIndex } as EnhancedLyricsItem)
    : null;
}

function getCurrentPlaybackTargetLine(): {
  line: EnhancedLyricsItem;
} | null {
  const currentType = $currentLyricsType.get() as LyricsType | "None";
  if (currentType === "Static" || currentType === "None") return null;
  const lines = LyricsObject.Types[currentType]?.Lines as LyricsLine[] | LyricsSyllable[] | undefined;
  if (!lines) return null;
  const line = getPlaybackTargetLine(lines, SpotifyPlayer.GetPosition());
  return line ? { line } : null;
}

export function UpdateScrollToActiveButton(): void {
  if (holdScrollToActiveButton) {
    cleanupScrollButtonObserver();
    hideScrollToActiveButton();
    return;
  }
  const button = getScrollToActiveButton();
  const container = currentSimpleBarInstance?.getScrollElement() as HTMLElement | undefined;
  const targetLine = getCurrentPlaybackTargetLine();
  if (!$showScrollToActiveButton.get() || !button || !container || !targetLine) {
    cleanupScrollButtonObserver();
    hideScrollToActiveButton();
    return;
  }

  const lineElement = targetLine.line.HTMLElement as HTMLElement | undefined;
  if (lineElement?.isConnected) {
    observeScrollButtonLine(container, lineElement);
  } else {
    cleanupScrollButtonObserver();
    // Detached virtual rows have no DOM geometry; use the mounted index range.
    renderScrollToActiveButton(getActiveLineDirection(container, targetLine.line));
  }
}

/** Keep the affordance hidden while a newly mounted virtualizer converges. */
export function HoldScrollToActiveButtonUntilVisible(): void {
  holdScrollToActiveButton = true;
  cleanupScrollButtonObserver();
  hideScrollToActiveButton();
  let remainingFrames = 30;
  const settle = () => {
    const container = currentSimpleBarInstance?.getScrollElement() as HTMLElement | undefined;
    const targetLine = getCurrentPlaybackTargetLine();
    const visible = container && targetLine && getActiveLineDirection(container, targetLine.line) === null;
    if (visible || --remainingFrames <= 0) {
      holdScrollToActiveButton = false;
      UpdateScrollToActiveButton();
      return;
    }
    requestAnimationFrame(settle);
  };
  requestAnimationFrame(settle);
}

export function ScrollToCurrentActiveLine(): void {
  if (PageContainer?.classList.contains("SpaceGravityMode")) return;
  const container = currentSimpleBarInstance?.getScrollElement() as HTMLElement | undefined;
  const targetLine = getCurrentPlaybackTargetLine();
  if (!container || !targetLine) return;

  isUserScrolling = false;
  lastUserScrollTime = 0;
  lastLine = targetLine.line.HTMLElement as HTMLElement;
  PageContainer?.querySelector(".LyricsContainer .LyricsContent")?.classList.remove("HideLineBlur");
  ScrollTo(container, lastLine, false, GetScrollType(), targetLine.line._LineIndex);
  hideScrollToActiveButton();
}

const wasDrasticPositionChange = (lastPosition: number, newPosition: number) => {
  const positionChange = Math.abs(newPosition - lastPosition);
  return positionChange > 1000;
};

// Add focus event listener to reset state when window is focused
window.addEventListener("focus", ResetLastLine);
document.addEventListener("visibilitychange", () => { if (!document.hidden) ResetLastLine(); });
// Add resize event listener to reset state when window is resized
window.addEventListener("resize", ResetLastLine);

// Create ResizeObserver to monitor LyricsContent container dimensions
const lyricsContentObserver = new ResizeObserver(() => {
  ResetLastLine();
});

// Function to setup the observer
function setupLyricsContentObserver() {
  const lyricsContent = PageContainer?.querySelector(".LyricsContainer .LyricsContent");
  if (lyricsContent) {
    // Ensure we don't observe multiple times if called again
    lyricsContentObserver.disconnect();
    lyricsContentObserver.observe(lyricsContent);
  }
}

function handleUserScroll(ScrollSimplebar: any | null) {
  // Allow null
  if (!ScrollSimplebar) return; // Add null check
  if (!isUserScrolling) {
    isUserScrolling = true;
    // Add HideLineBlur class when user starts scrolling
    const lyricsContent = PageContainer?.querySelector(
      ".LyricsContainer .LyricsContent"
    );
    if (lyricsContent) {
      lyricsContent.classList.add("HideLineBlur");
    } else {
      // --- NEW: Add warning if element not found ---
      console.warn(
        "SpicyLyrics: Could not find .LyricsContent in handleUserScroll to add HideLineBlur."
      );
      // --- END NEW ---
    }
  }
  lastUserScrollTime = performance.now();
  requestAnimationFrame(UpdateScrollToActiveButton);
}

// Initialization function for scroll events and observers
export function InitializeScrollEvents(ScrollSimplebar: any) {
  if (!$lyricsContainerExists.get()) return;
  // --- NEW: Store instance and define handlers ---
  currentSimpleBarInstance = ScrollSimplebar;
  wheelHandler = event => { if (!event.ctrlKey) handleUserScroll(currentSimpleBarInstance); };
  touchMoveHandler = () => handleUserScroll(currentSimpleBarInstance);
  scrollHandler = () => {
    UpdateScrollToActiveButton();
    refreshScrollButtonObservation();
  };
  // --- END NEW ---

  // Setup the observer
  setupLyricsContentObserver();

  // Add scroll event listener
  const scrollElement = ScrollSimplebar?.getScrollElement();
  if (scrollElement && wheelHandler && touchMoveHandler && scrollHandler) {
    // Check handlers exist
    // Remove potential old listeners first (optional, but safer if called multiple times)
    scrollElement.removeEventListener("wheel", wheelHandler);
    scrollElement.removeEventListener("touchmove", touchMoveHandler);
    scrollElement.removeEventListener("scroll", scrollHandler);
    // Add new listeners
    scrollElement.addEventListener("wheel", wheelHandler);
    scrollElement.addEventListener("touchmove", touchMoveHandler);
    scrollElement.addEventListener("scroll", scrollHandler, { passive: true });
  }
}

const GetScrollLine = (Lines: LyricsLine[] | LyricsSyllable[], ProcessedPosition: number) => {
  if ($currentLyricsType.get() === "Static" || $currentLyricsType.get() === "None" || !Lines)
    return;
  // 1) gather all active lines
  const activeLines = Lines.map((line, idx) => ({ line, idx }))
    .filter(
      ({ line }) =>
        typeof line.StartTime === "number" &&
        typeof line.EndTime === "number" &&
        line.StartTime <= ProcessedPosition &&
        line.EndTime >= ProcessedPosition
    )
    .map(({ line, idx }) => ({ ...line, _LineIndex: idx }) as EnhancedLyricsItem); // Cast here

  const lastAutoScrolledLineIndex =
    lastLine == null
      ? -1
      : Lines.findIndex((line) => line.HTMLElement === lastLine);
  const isBackgroundLine = (line: EnhancedLyricsItem) =>
    "BGLine" in line && line.BGLine === true;
  const foregroundActiveLines = activeLines.filter((line) => !isBackgroundLine(line));
  const selectableLines =
    foregroundActiveLines.length > 0 ? foregroundActiveLines : activeLines;

  if (
    foregroundActiveLines.length === 0 &&
    lastAutoScrolledLineIndex !== -1 &&
    selectableLines[selectableLines.length - 1]?._LineIndex < lastAutoScrolledLineIndex
  ) {
    return null;
  }

  // 3) if zero or one, just return it (or undefined if none)
  if (selectableLines.length <= 1) {
    return selectableLines[0] || null;
  }

  // more than one → check the span between first and last
  const firstIdx = selectableLines[0]._LineIndex;
  const lastIdx = selectableLines[selectableLines.length - 1]._LineIndex;

  // 1) contiguous or off by only 1 → pick the first
  if (lastIdx - firstIdx <= 1) {
    return selectableLines[0];
  }

  // 2) "gap" bigger than 1 → pick the last
  return selectableLines[selectableLines.length - 1];
};

// Gap above the active line in "Top" scrolling. A resized popup can leave only
// a sliver of lyrics, where a fixed 50px pushed the line into the bottom fade,
// so in PiP it shrinks with the viewport, staying just inside the mask's top
// fade, which scales too (.spicy-pip-wrapper in Lyrics/main.css).
const GetTopScrollOffset = (container: HTMLElement) =>
  IsPIP ? Math.min(50, Math.round(container.clientHeight * 0.2)) : 85;

const GetCenterScrollOffset = (container: HTMLElement) => {
  const page = container.closest("#SpicyLyricsPage")?.classList;
  if (IsPIP) return Math.min(50, Math.round(container.clientHeight * 0.15));
  return page?.contains("Fullscreen") && !page.contains("CanvasImmersive") &&
    (lyricsUseRefreshedLayout() || page.contains("Exp_PlayerBelowCover")) ? 85 : 60;
};

const ScrollTo = (
  container: HTMLElement,
  element: HTMLElement,
  instantScroll: boolean = false,
  type: "Center" | "Top" = "Center",
  lineIndex?: number
) => {
  if (lineIndex !== undefined && getLyricsVirtualizer()) {
    // instantScroll is effectively always true in the virtualizer path
    // (we set scrollTop directly), but passing the flag keeps the intent
    // explicit and allows a future smooth-scroll path if needed.
    scrollLyricsToIndex(lineIndex, type === "Top" ? "start" : "center", instantScroll, type === "Top" ? -GetTopScrollOffset(container) : GetCenterScrollOffset(container));
    return;
  }
  if (type === "Center") {
    ScrollIntoCenterViewCSS(container, element, -GetCenterScrollOffset(container), instantScroll);
  } else if (type === "Top") {
    ScrollIntoTopViewCSS(container, element, GetTopScrollOffset(container), instantScroll);
  }
};

let scrolledToLastLine = false;
let scrolledToFirstLine = false;

// Throttle layout-dependent viewport checks to avoid forced sync layouts on every tick
const VIEWPORT_CHECK_INTERVAL = 350; // milliseconds
let lastViewportCheckTime = 0;
let lastViewportLine: HTMLElement | null = null;
let lastViewportContainer: HTMLElement | null = null;
let lastIsLineInViewport = false;

const GetScrollType = (): "Center" | "Top" => {
  return IsCompactMode() ? "Top" : "Center";
};

const getLineIndex = (Lines: LyricsLine[] | LyricsSyllable[], line: HTMLElement | null) => {
  if (!line) return -1;
  return Lines.findIndex((candidate) => candidate.HTMLElement === line);
};

const canAutoScrollToIndex = (
  Lines: LyricsLine[] | LyricsSyllable[],
  targetIndex: number | undefined,
  allowScrollUp: boolean = false
) => {
  if (allowScrollUp) return true;
  if (targetIndex === undefined || targetIndex < 0) return true;
  const lastAutoScrolledLineIndex = getLineIndex(Lines, lastLine);
  return lastAutoScrolledLineIndex === -1 || targetIndex >= lastAutoScrolledLineIndex;
};

const policyEventPreset = "policy:";

let allowForceScrolling = true;

export const SetForceScrollingPolicy = (value: boolean) => {
  allowForceScrolling = value; // true = allow force scrolling, false = disallow force scrolling
  Global.Event.evoke(`${policyEventPreset}force-scrolling`, value);
};
export const GetForceScrollingPolicy = () => {
  return allowForceScrolling;
};

// Unsynced lyrics with auto-scroll on follow the song's pace from StaticPace.ts.
let staticPace: { key: string; pace: StaticPace | null } = { key: "", pace: null };
let lastStaticFrame = 0;
let lastStaticPosition = 0;
let staticScrollY: number | null = null;

function ScrollStaticLyrics(ScrollSimplebar: any) {
  const mode = $staticAutoScroll.get();
  const uri = SpotifyPlayer.GetUri();
  const lineCount = LyricsObject.Types.Static.Lines.length;
  if (mode === "off" || !uri || !lineCount) {
    hideScrollToActiveButton();
    ReleaseStaticScroll();
    return;
  }

  const key = `${mode}:${uri}`;
  if (staticPace.key !== key) {
    staticPace = { key, pace: null };
    staticReturning = false;
    GetStaticPace(uri, SpotifyPlayer.GetDuration(), mode).then((pace) => {
      if (staticPace.key === key) staticPace.pace = pace;
    });
  }
  const pace = staticPace.pace;
  const container = ScrollSimplebar?.getScrollElement() as HTMLElement | undefined;
  if (!pace || !container) {
    hideScrollToActiveButton();
    return;
  }

  const now = performance.now();
  const frameMs = lastStaticFrame ? Math.min(now - lastStaticFrame, 100) : 16;
  lastStaticFrame = now;
  const position = SpotifyPlayer.GetPosition();
  // A seek takes the list back from a hand scroll, as it does for synced lyrics.
  if (wasDrasticPositionChange(lastStaticPosition, position)) lastUserScrollTime = 0;
  lastStaticPosition = position;
  if (IsScrollbarDragging()) handleUserScroll(ScrollSimplebar);

  const target = lyricsCenterScrollTopAt(pace(position) * (lineCount - 1));
  if (target === null) return;
  // scrollTop only holds whole device pixels, so the list's own position is kept here.
  // Anything else moving it (a hand scroll, a relayout) takes over from where it put it.
  if (staticScrollY === null || Math.abs(staticScrollY - container.scrollTop) > 2) {
    staticScrollY = container.scrollTop;
  }
  const distance = target - staticScrollY;
  // A hand scroll that left the point being sung half a screen or more away holds auto-scroll off.
  const scrolledAway = lastUserScrollTime !== 0 && Math.abs(distance) > container.clientHeight / 2;
  renderScrollToActiveButton(scrolledAway ? (distance < 0 ? "above" : "below") : null);
  // After a hand scroll, take over again once it has settled with the point being sung in view.
  if (lastUserScrollTime) {
    // The hand has the list: let it sit on scrollTop, with no offset of ours left over.
    ReleaseStaticScroll();
    if (now - lastUserScrollTime <= USER_SCROLL_COOLDOWN) return;
    if (scrolledAway) return;
    lastUserScrollTime = 0;
  }
  if (Math.abs(distance) < 0.05) {
    staticReturning = false;
    return;
  }
  // Eased toward the target each frame; more than a screen away (new lyrics, a seek) it jumps.
  const next =
    Math.abs(distance) > container.clientHeight && !staticReturning
      ? target
      : staticScrollY + distance * (1 - Math.exp(-frameMs / 200));
  staticScrollY = setLyricsScrollPosition(next);
  // Without the virtualizer, whole steps only. "instant" because the container's CSS
  // smooth scrolling would queue up every step.
  if (staticScrollY === null) container.scrollTo({ top: next, behavior: "instant" });
}

function ReleaseStaticScroll() {
  if (staticScrollY === null) return;
  staticScrollY = null;
  clearLyricsScrollFraction();
}

const IsBGLine = (line: LyricsLine | LyricsSyllable) => "BGLine" in line && line.BGLine === true;
/**
 * Bloom's timed scroll: a move into a line takes longer the more room there is
 * before it, from MinMs when the line follows straight on to MaxMs after a
 * pause, and starts that long before the line so it arrives as it's sung.
 */
const BloomScroll = { MinMs: 480, MaxMs: 750, GapFromMs: 200, GapToMs: 750 };

// Where a line's own singing ends. Fade Away Previous Lines stretches EndTime
// to the next line; LeadEndTime keeps the real end.
const GetLeadEndTime = (line: LyricsLine | LyricsSyllable): number =>
  (line as { LeadEndTime?: number }).LeadEndTime ?? line.EndTime;

// How long the move into the next line takes (Ms), and how far ahead of it
// the scroll may start (LeadMs): never before the line above, with its
// background vocals, has finished singing, so nothing is cut off.
const GetBloomScroll = (
  Lines: LyricsLine[] | LyricsSyllable[],
  position: number
): { Ms: number; LeadMs: number } => {
  let next = -1;
  for (let i = 0; i < Lines.length; i++) {
    if (!IsBGLine(Lines[i]) && Lines[i].StartTime > position) {
      next = i;
      break;
    }
  }
  if (next < 0) return { Ms: BloomScroll.MaxMs, LeadMs: 0 };
  let prevEnd = -Infinity;
  for (let i = next - 1; i >= 0; i--) {
    const end = GetLeadEndTime(Lines[i]);
    if (end > prevEnd) prevEnd = end;
    if (!IsBGLine(Lines[i])) break;
  }
  const room = Lines[next].StartTime - prevEnd;
  const gap = Math.min(BloomScroll.GapToMs, Math.max(BloomScroll.GapFromMs, room));
  const share = (gap - BloomScroll.GapFromMs) / (BloomScroll.GapToMs - BloomScroll.GapFromMs);
  const ms = Math.round(BloomScroll.MinMs + (BloomScroll.MaxMs - BloomScroll.MinMs) * share);
  return { Ms: ms, LeadMs: Math.min(ms, Math.max(0, room)) };
};

// The line Bloom's timed scroll is bringing in. It grows to full size as it
// arrives, rather than when its first word is sung (Mixed.css).
let bloomFocus: HTMLElement | null = null;
const SetBloomFocus = (el: HTMLElement | null) => {
  if (el === bloomFocus) return;
  bloomFocus?.classList.remove("BloomFocus");
  bloomFocus = el;
  el?.classList.add("BloomFocus");
};


// Held while something hanging off the lyrics is being read (the Load Stats card), so the
// list doesn't scroll it away. Releasing it glides back to the line being sung.
let autoScrollHeld = false;

export function HoldAutoScroll(held: boolean) {
  if (autoScrollHeld === held) return;
  autoScrollHeld = held;
  if (!held) QueueSmoothForceScroll();
}

export function ScrollToActiveLine(ScrollSimplebar: any) {
  if (autoScrollHeld) return;
  if ($currentLyricsType.get() === "Static" && $lyricsContainerExists.get() && !$lyricsRendererPaused.get()) { ScrollStaticLyrics(ScrollSimplebar); return; }

  manualResumeEligible = false;
  if (PageContainer?.classList.contains("SpaceGravityMode")) {
    cleanupScrollButtonObserver();
    hideScrollToActiveButton();
    return;
  }
  if ($currentLyricsType.get() === "Static" || $currentLyricsType.get() === "None") {
    cleanupScrollButtonObserver();
    hideScrollToActiveButton();
    return;
  }
  if (!$lyricsContainerExists.get() || $lyricsRendererPaused.get()) {
    cleanupScrollButtonObserver();
    hideScrollToActiveButton();
    return;
  }

  const currentType = $currentLyricsType.get() as LyricsType | "None";
  const Lines = LyricsObject.Types[currentType]?.Lines as LyricsLine[] | LyricsSyllable[];
  if (!Lines) {
    cleanupScrollButtonObserver();
    hideScrollToActiveButton();
    return;
  }

  // Check if a force scroll was queued
  const isForceScrollQueued = forceScrollQueued;
  const isSmoothForceScrollQueued = smoothForceScrollQueued;

  //if (Spicetify.Platform.History.location.pathname === "/SpicyLyrics") {
  const Position = SpotifyPlayer.GetPosition();
  // Early scroll: pick the scroll target as if the clock were this far ahead, so
  // the list starts moving before the line lights up instead of snapping to it
  // the moment it does. Only the target changes — line states (Status) still
  // follow the real position.
  const configuredLead = $scrollLeadMs.get();
  let PositionOffset = $scrollLeadEnabled.get()
    ? Math.max(0, Math.min(800, Number.isFinite(configuredLead) ? configuredLead : 250))
    : 0;
  const bloomTimed = !!PageContainer?.classList.contains("BloomRenderer") && !PageContainer.classList.contains("MinimalLyricsMode");
  const bloomEarly = bloomTimed && (IsPIP || !!PageContainer?.classList.contains("CardMode"));
  if (bloomTimed) {
    const scroll = GetBloomScroll(Lines, Position);
    setBloomScrollDuration(scroll.Ms);
    if (bloomEarly) PositionOffset = scroll.LeadMs;
  }
  const ProcessedPosition = Position + PositionOffset;
  const isPlaybackBacktrack = lastPosition !== 0 && Position < lastPosition - 250;
  const currentLine = GetScrollLine(Lines, ProcessedPosition) as EnhancedLyricsItem | null;
  SetBloomFocus(bloomTimed ? currentLine?.HTMLElement ?? null : null);
  setEarlySungBefore(bloomEarly && currentLine ? currentLine._LineIndex : -1);
  const playbackTargetLine = currentLine ?? getPlaybackTargetLine(Lines, ProcessedPosition);

  if (!currentLine) {
    UpdateScrollToActiveButton();
  }

  let notSungCount = 0;
  let activeCount = 0;
  let sungCount = 0;
  for (let i = 0; i < Lines.length; i++) {
    const status = Lines[i].Status;
    if (status === "NotSung") notSungCount++;
    else if (status === "Active") activeCount++;
    else if (status === "Sung") sungCount++;
  }
  const allLinesNotSung = notSungCount === Lines.length;
  const oneActiveNoSung = activeCount === 1 && sungCount === 0;
  const allLinesSung = sungCount === Lines.length;
  const shouldForceScroll = isForceScrollQueued || lastLine == null;

  if (
    shouldForceScroll ||
    (!SpotifyPlayer.IsPlaying && lastPosition !== Position) ||
    (lastPosition !== 0 && wasDrasticPositionChange(lastPosition ?? 0, Position))
  ) {
    hideScrollToActiveButton();
    if (!allowForceScrolling) return;
    const container = ScrollSimplebar?.getScrollElement() as HTMLElement;
    if (!container) return;
    isUserScrolling = false;
    const scrollToLine = allLinesSung
      ? Lines[Lines.length - 1]?.HTMLElement
      : playbackTargetLine?.HTMLElement;
    if (!scrollToLine) return;
    const forceScrollLineIndex = allLinesSung ? Lines.length - 1 : playbackTargetLine?._LineIndex;
    if (!canAutoScrollToIndex(Lines, forceScrollLineIndex, isPlaybackBacktrack)) return;
    lastLine = scrollToLine;
    ScrollTo(
      container,
      scrollToLine,
      shouldForceScroll || (lastPosition !== 0 && wasDrasticPositionChange(lastPosition ?? 0, Position)),
      GetScrollType(),
      forceScrollLineIndex
    );
    if (forceScrollQueued) {
      forceScrollQueued = false; // Reset the queue after using it
    }
    lastPosition = Position;
    return;
  }

  lastPosition = Position;

  // A held scrollbar thumb is user scrolling too; without this the list slid
  // out from under it on the next line change.
  if (IsScrollbarDragging()) handleUserScroll(ScrollSimplebar);

  if (isSmoothForceScrollQueued) {
    hideScrollToActiveButton();
    if (!allowForceScrolling) return;
    const container = ScrollSimplebar?.getScrollElement() as HTMLElement;
    if (!container) return;
    isUserScrolling = false;
    const scrollToLine = allLinesSung
      ? Lines[Lines.length - 1]?.HTMLElement
      : playbackTargetLine?.HTMLElement;
    if (!scrollToLine) return;
    const smoothScrollLineIndex = allLinesSung ? Lines.length - 1 : playbackTargetLine?._LineIndex;
    if (!canAutoScrollToIndex(Lines, smoothScrollLineIndex, isPlaybackBacktrack)) return;
    lastLine = scrollToLine;
    ScrollTo(container, scrollToLine, false, GetScrollType(), smoothScrollLineIndex);
    if (smoothForceScrollQueued) {
      smoothForceScrollQueued = false; // Reset the queue after using it
    }
    return;
  }

  if (!Lines) return;

  // --- NEW: Check conditions to scroll to top ---

  if (allLinesNotSung || oneActiveNoSung) {
    /*  const container = ScrollSimplebar?.getScrollElement() as HTMLElement;
            if (container) {
                const timeSinceLastScroll = performance.now() - lastUserScrollTime;
                // Only auto-scroll if user hasn't scrolled recently
                if (timeSinceLastScroll > USER_SCROLL_COOLDOWN && !isUserScrolling) {
                    isUserScrolling = false;
                    const lyricsContent = PageContainer?.querySelector(".LyricsContainer .LyricsContent");
                    if (lyricsContent) {
                        lyricsContent.classList.remove("HideLineBlur");
                    }
                    // Use smooth scrolling to top
                    container.scrollTop = 0;
                }
                return; // Exit early after handling scroll to top
            } */
    if (scrolledToFirstLine) return;
    QueueSmoothForceScroll();
    scrolledToFirstLine = true;
  }
  // --- END NEW ---

  // Check if all lines are sung

  if (allLinesSung) {
    /* const container = ScrollSimplebar?.getScrollElement() as HTMLElement;
            if (container) {
                const timeSinceLastScroll = performance.now() - lastUserScrollTime;

                // Only auto-scroll if user hasn't scrolled recently
                if (timeSinceLastScroll > USER_SCROLL_COOLDOWN && !isUserScrolling) {
                    isUserScrolling = false;
                    // Remove HideLineBlur class when auto-scroll resumes
                    const lyricsContent = PageContainer?.querySelector(".LyricsContainer .LyricsContent");
                    if (lyricsContent) {
                        lyricsContent.classList.remove("HideLineBlur");
                    }
                    // Get the last line element to scroll to
                    const lastLineElement = Lines[Lines.length - 1].HTMLElement as HTMLElement;
                    ScrollIntoCenterViewCSS(container, lastLineElement, true);
                }
                return;
            } */
    if (scrolledToLastLine) return;
    QueueSmoothForceScroll();
    scrolledToLastLine = true;
  }

  // Handle start of track
  //if (Position <= POSITION_THRESHOLD) {
  /* const container = ScrollSimplebar?.getScrollElement() as HTMLElement;
            if (container) {
                // Use smooth scrolling to top
                container.scrollTop = 0;
                return;
            } */
  /* QueueForceScroll();
        } */

  // Handle end of track
  /* if (ProcessedPosition >= TrackDuration - POSITION_THRESHOLD) {
            /* const container = ScrollSimplebar?.getScrollElement() as HTMLElement;
            if (container) {
                // Use smooth scrolling to bottom
                container.scrollTop = container.scrollHeight;
                return;
            }
            QueueForceScroll();
        } */

  Continue(currentLine);

  function Continue(currentLine: EnhancedLyricsItem | null) {
    if (currentLine) {
      const LineElem = currentLine?.HTMLElement as HTMLElement;
      if (!LineElem) return;
      const container = ScrollSimplebar?.getScrollElement() as HTMLElement;
      if (!container) return;
      UpdateScrollToActiveButton();
      const now = performance.now();
      const timeSinceLastScroll = now - lastUserScrollTime;

      const hasVirtualizer = getLyricsVirtualizer() !== null;

      // Throttled layout read for viewport visibility. Under the virtualizer
      // isConnected alone decides (below), so skip the forced layout.
      const shouldRecalculateViewport =
        !hasVirtualizer &&
        (now - lastViewportCheckTime > VIEWPORT_CHECK_INTERVAL ||
          lastViewportLine !== LineElem ||
          lastViewportContainer !== container);

      if (shouldRecalculateViewport) {
        // Check if the line is at least 5px visible within the scroll container
        const elementOffsetTop = LineElem.offsetTop;
        const elementBottom = elementOffsetTop + LineElem.clientHeight;
        const viewportTop = container.scrollTop;
        const viewportBottom = viewportTop + container.clientHeight;

        const visibleTop = Math.max(elementOffsetTop, viewportTop);
        const visibleBottom = Math.min(elementBottom, viewportBottom);
        const visibleHeight = Math.max(0, visibleBottom - visibleTop);

        // Consider the line "in viewport" if at least 5px is visible
        lastIsLineInViewport = visibleHeight >= 5;
        lastViewportCheckTime = now;
        lastViewportLine = LineElem;
        lastViewportContainer = container;
      }

      // When virtualizer is active, detached (off-screen) elements have offsetTop=0,
      // making the standard viewport check unreliable. Use isConnected as a proxy:
      // mounted elements are near the current scroll position (within overscan), so
      // treating them as "in viewport" is close enough. Detached elements mean the
      // user scrolled far away — preserve the original no-scroll behavior.
      const isLineInViewport = hasVirtualizer ? LineElem.isConnected : lastIsLineInViewport;

      const isSameLine = lastLine === LineElem;
      manualResumeEligible = !isSameLine && isLineInViewport && canAutoScrollToIndex(Lines, currentLine._LineIndex, isPlaybackBacktrack);

      /*
                for (let i = 0; i < Lines.length; i++) {
                    const line = Lines[i];
                    if (line.HTMLElement) {
                        const container = ScrollSimplebar?.getScrollElement() as HTMLElement;
                        if (!container) return;
                        const LineElem = line.HTMLElement;
                        const lineRect = LineElem.getBoundingClientRect();
                        const containerRect = container.getBoundingClientRect();
                        const isLineInViewport = lineRect.top >= containerRect.top && lineRect.bottom <= containerRect.bottom;

                        if (!isLineInViewport) {
                            if (!LineElem.classList.contains("NotInViewport")) LineElem.classList.add("NotInViewport")
                        } else {
                            if (LineElem.classList.contains("NotInViewport")) LineElem.classList.remove("NotInViewport")
                        }
                    }
                } */

      // If this is the first line (no previous line), force scroll without checks
      /* if (!shouldForceScroll) {
                    isUserScrolling = false;
                    lastLine = LineElem;
                    ScrollIntoCenterViewCSS(container, LineElem, true);
                    return;
                } */

      // Only auto-scroll if BOTH conditions are met:
      // 1. User hasn't scrolled in the last second (cooldown passed)
      // 2. AND the active line is in viewport
      if (timeSinceLastScroll > USER_SCROLL_COOLDOWN && isLineInViewport) {
        // --- REVISED LOGIC for resuming auto-scroll ---
        //const wasUserScrolling = isUserScrolling; // Capture state before changing
        isUserScrolling = false;
        // Remove HideLineBlur class ONLY if we were user scrolling
        //if (wasUserScrolling) {
        const lyricsContent = PageContainer?.querySelector(
          ".LyricsContainer .LyricsContent"
        );
        if (lyricsContent) {
          if (lyricsContent.classList.contains("HideLineBlur")) {
            lyricsContent.classList.remove("HideLineBlur");
          }
        } else {
          console.warn(
            "SpicyLyrics: Could not find .LyricsContent in ScrollToActiveLine to remove HideLineBlur."
          );
        }
        //}
        // Scroll if the line is different from the last auto-scrolled line
        if (manualResumeEligible) {
          if (!canAutoScrollToIndex(Lines, currentLine._LineIndex, isPlaybackBacktrack)) return;
          const Scroll = () => {
            if (!canAutoScrollToIndex(Lines, currentLine._LineIndex, isPlaybackBacktrack)) return;
            lastLine = LineElem;
            ScrollTo(container, LineElem, false, GetScrollType(), currentLine._LineIndex);
            scrolledToLastLine = false;
            scrolledToFirstLine = false;
          };
          // Leaving a "•••" interlude: normally wait for it to collapse first.
          // With Smooth Scrolling (or Refreshed Simple Lyrics) the rows glide as
          // it collapses, so scrolling at the same moment makes the two read as
          // one motion instead of two.
          if (
            !$smoothScrolling.get() &&
            !lyricsUseRefreshedLayout() &&
            Lines[currentLine._LineIndex - 1] &&
            Lines[currentLine._LineIndex - 1].DotLine === true
          ) {
            // Skip if a song change, seek or reset moved on in the meantime —
            // the captured index would scroll the new lyrics to a stale line.
            (LineElem.ownerDocument.defaultView ?? window).setTimeout(() => {
              if (lastLine === LineElem) Scroll();
            }, 240);
          } else {
            Scroll();
          }
        }
        // --- END REVISED LOGIC ---
      }
    }
  }
  //}
}

// Function to queue a force scroll for the next frame
export function QueueForceScroll() {
  forceScrollQueued = true;
}

export function QueueSmoothForceScroll() {
  smoothForceScrollQueued = true;
}

/** Position a newly mounted synced renderer before making it visible. */
export function PositionInitialLyrics(ScrollSimplebar: any): void {
  const lyricsContent = PageContainer?.querySelector<HTMLElement>(
    ".LyricsContainer .LyricsContent"
  );
  if (!lyricsContent) return;

  const lyricsWindow = lyricsContent.ownerDocument.defaultView ?? window;
  QueueForceScroll();
  if (lyricsContent.ownerDocument !== document) {
    try {
      ScrollToActiveLine(ScrollSimplebar);
    } catch (error) {
      console.warn("Failed to position initial lyrics in an auxiliary window", error);
    } finally {
      lyricsContent.classList.remove("InitialPositionPending");
    }
    return;
  }

  lyricsWindow.requestAnimationFrame(() => {
    ScrollToActiveLine(ScrollSimplebar);
    let remainingFrames = 30;
    const revealWhenVisible = () => {
      if (!lyricsContent.isConnected) return;
      const container = ScrollSimplebar?.getScrollElement() as HTMLElement | undefined;
      const target = getCurrentPlaybackTargetLine();
      if (
        !container ||
        !target ||
        getActiveLineDirection(container, target.line) === null ||
        --remainingFrames <= 0
      ) {
        lyricsContent.classList.remove("InitialPositionPending");
        return;
      }
      lyricsWindow.requestAnimationFrame(revealWhenVisible);
    };
    lyricsWindow.requestAnimationFrame(revealWhenVisible);
  });
}

/**
 * Rebind automatic scrolling after a same-track renderer rebuild. The old
 * HTMLElement was destroyed, so without this the next renderer tick treats the
 * current line as new and scrolls away from the restored viewport anchor.
 */
export function AdoptReappliedScrollPosition() {
  const currentType = $currentLyricsType.get() as LyricsType | "None";
  if (currentType === "Static" || currentType === "None") return;
  const lines = LyricsObject.Types[currentType]?.Lines as
    | LyricsLine[]
    | LyricsSyllable[]
    | undefined;
  if (!lines) return;

  const position = SpotifyPlayer.GetPosition();
  const currentLine = GetScrollLine(lines, position);
  lastLine = currentLine?.HTMLElement ?? null;
  lastPosition = position;
  forceScrollQueued = false;
  smoothForceScrollQueued = false;
  scrolledToLastLine = false;
  scrolledToFirstLine = false;
  lastViewportLine = null;
  lastViewportContainer = null;
  lastIsLineInViewport = false;
  lastViewportCheckTime = 0;
}

export function ResetLastLine() {
  refreshScrollButtonObservation();
  lastLine = null;
  lastViewportLine = null;
  lastViewportContainer = null;
  lastIsLineInViewport = false;
  lastViewportCheckTime = 0;
  isUserScrolling = false;
  lastUserScrollTime = 0;
  lastPosition = 0;
  forceScrollQueued = false;
  smoothForceScrollQueued = false;
  scrolledToLastLine = false;
  scrolledToFirstLine = false;
  // Also disconnect observer on reset if needed, though setup handles disconnect now
  // lyricsContentObserver.disconnect();
}

// --- NEW: Cleanup Function ---
export function CleanupScrollEvents() {
  cleanupScrollButtonObserver();
  // Remove scroll listeners
  const scrollElement = currentSimpleBarInstance?.getScrollElement();
  if (scrollElement) {
    if (wheelHandler) {
      scrollElement.removeEventListener("wheel", wheelHandler);
    }
    if (touchMoveHandler) {
      scrollElement.removeEventListener("touchmove", touchMoveHandler);
    }
    if (scrollHandler) {
      scrollElement.removeEventListener("scroll", scrollHandler);
    }
  }

  // Disconnect observer
  lyricsContentObserver?.disconnect();

  // The window focus/resize listeners stay: they are added once at module load,
  // and this runs on every lyrics apply, so removing them here dropped them for
  // the rest of the session.

  // Reset module variables
  currentSimpleBarInstance = null;
  wheelHandler = null;
  touchMoveHandler = null;
  forceScrollQueued = false; // Reset force scroll queue
  smoothForceScrollQueued = false;
  scrolledToLastLine = false;
  scrolledToFirstLine = false;
  //console.log("SpicyLyrics scroll events cleaned up."); // Optional log
}
// --- END NEW ---

/** Report the real follow cooldown; zero may still wait for the active line to enter view. */
export function getScrollResumeState() {
  return { active: isUserScrolling, eligible: manualResumeEligible, remaining: Math.max(0, USER_SCROLL_COOLDOWN - (performance.now() - lastUserScrollTime)), duration: USER_SCROLL_COOLDOWN };
}
