import { settingInSection } from "./hiddenSettings.ts";
import { useContext as useRevealedContext } from "react";
import { FavoriteSettingsContext, RevealedSettingContext } from "./components.tsx";
import { $romanizationBelow } from "../../../utils/stores.ts";
import { $showScrollResumeIndicator } from "../../../utils/stores.ts";
import { $duetColorsEnabled,$duetLeadColor,$duetOtherColor } from "../../../utils/stores.ts";
import { useCurrentUri } from "../LyricsManager/hooks/useCurrentUri.ts";
import { songOffset } from "../../../utils/Lyrics/PlaybackOffsets.ts";
import { $songPlaybackOffsets } from "../../../utils/stores.ts";
import { useStore } from "@nanostores/react";
import React, { useState } from "react";
import { OFFSET_LIMIT_MS } from "../../../utils/songOffsets.ts";
import { $ttmlReviewer, REVIEWER_LOCK_REASON } from "../../../utils/ttmlReviewer.ts";
import {
  $lineHoverBackground,
  $joinSplitWords,
  $splitWordMotion,
  $duetLinePadding,
  $creditsFollowLastLine,
  $allowHidingSettings,
  $favoriteSettings,
  $hiddenSettingIds,
  $minimalLyricsMode,
  $playbackOffset,
  $seekFadeCompensation,
  $scrollLeadEnabled,
  $scrollLeadMs,
  $smoothScrolling,
  $rightAlignLyrics,
  $showScrollToActiveButton,
} from "../../../utils/stores.ts";
import { matches, Row, SectionTitle, Slider, Toggle } from "./components.tsx";
import { ExperimentSettings } from "./ExperimentsPanel.tsx";

const SECTION_NAME = "Lyrics Display";
const OFFSET_LABEL = "Playback Offset";
const SONG_OFFSET_LABEL = "Timing for This Song";
const OFFSET_DESCRIPTION = "Negative values show lyrics earlier, positive values later. A saved offset for this song overrides the global offset.";
const OFFSET_NUDGES = [10, 100];
const simpleLyricsOptions = ["Off", "calculate", "animate"];
const simpleLyricsLabels = ["Off", "Calculate", "Animate"];
const uniqueWordFilterOptions = ["Off", "Gibberish", "all lowercase", "ALL UPPERCASE"];
interface Props { query: string; sectionFilter: string; showHidden?: boolean; }

export default function LyricsSection({ query, sectionFilter, showHidden = false }: Props) {
  const revealedSetting = useRevealedContext(RevealedSettingContext);
  const romanizationBelow = useStore($romanizationBelow);
  const romanization = sectionFilter !== "Playback" && !showHidden && matches(query, "Romanization Under the Lyrics", "Keep the original lyrics and show synchronized romanization below. Turn off to replace the original text.");
  const duetColors=useStore($duetColorsEnabled);const leadColor=useStore($duetLeadColor);const otherColor=useStore($duetOtherColor);
  const minimalLyricsMode = useStore($minimalLyricsMode);
  const extraValue = useStore($showScrollResumeIndicator);
  const rightAlignLyrics = useStore($rightAlignLyrics);
  const showScrollToActiveButton = useStore($showScrollToActiveButton);
  const playbackOffset = useStore($playbackOffset);
  const [offsetScope, setOffsetScope] = useState<"all" | "song">();
  const reviewing = useStore($ttmlReviewer);
  const favoritesOnly = useRevealedContext(FavoriteSettingsContext);
  const favorites = useStore($favoriteSettings);
  const uri = useCurrentUri();
  const songOffsets = useStore($songPlaybackOffsets);
  const trackOffset = songOffset(songOffsets, uri);
  const setTrackOffset = (value?: number) => {
    if (!uri) return;
    const next = { ...$songPlaybackOffsets.get() };
    if (value === undefined) delete next[uri];
    else next[uri] = value;
    $songPlaybackOffsets.set(next);
  };
  const seekFadeCompensation = useStore($seekFadeCompensation);
  const scrollLeadEnabled = useStore($scrollLeadEnabled);
  const scrollLeadMs = useStore($scrollLeadMs);
  const smoothScrolling = useStore($smoothScrolling);
  const lineHoverBackground = useStore($lineHoverBackground);
  const splitWordMotion = useStore($splitWordMotion);
  const joinSplitWords = useStore($joinSplitWords);
  const duetLinePadding = useStore($duetLinePadding);
  const creditsFollowLastLine = useStore($creditsFollowLastLine);
  const allowHidingSettings = useStore($allowHidingSettings);
  const hiddenSettingIds = useStore($hiddenSettingIds);
  if (!["All", SECTION_NAME, "Playback"].includes(sectionFilter)) return null;

  const visible = (id: string) => settingInSection(id, sectionFilter) && (id === revealedSetting || (showHidden ? hiddenSettingIds.includes(id) : !allowHidingSettings || !hiddenSettingIds.includes(id) || Boolean(query.trim())));
  const extra = settingInSection("lyrics-resume-indicator", sectionFilter) && matches(query, "Autoscroll Resume Indicator", "Show the follow cooldown after manual scrolling. Click to return immediately.") && (!showHidden || hiddenSettingIds.includes("lyrics-resume-indicator"));
  const r3 = visible("lyrics-minimal-mode") && matches(query, "Minimal Lyrics Mode", "Hides sung lyrics lines in Fullscreen and Cinema Mode");
  const r4 = visible("lyrics-right-align") && matches(query, "Right Align Lyrics", "Flip duet/opposite lyric alignment.");
  const r5 = visible("lyrics-scroll-active") && matches(query, "Show Scroll to Active Button", "Show an arrow button when the active lyric is outside the viewport.");
  const songOffsetVisible = visible("lyrics-song-offset");
  const globalOffsetVisible = visible("lyrics-playback-offset");
  const songOffsetMatch = songOffsetVisible && matches(query, SONG_OFFSET_LABEL, "Save a timing offset for the current song instead of the global value.");
  const globalOffsetMatch = globalOffsetVisible && (
    matches(query, OFFSET_LABEL, OFFSET_DESCRIPTION) || matches(query, "Shift lyrics timing earlier or later, in milliseconds.")
  );
  const legacySongRow = revealedSetting === "lyrics-song-offset" || !globalOffsetMatch || (
    favoritesOnly && songOffsetVisible && Array.isArray(favorites) &&
    favorites.includes(`lyrics-song-offset:${SONG_OFFSET_LABEL}`) &&
    !favorites.includes(`lyrics-playback-offset:${OFFSET_LABEL}`)
  );
  const showOffset = globalOffsetMatch || songOffsetMatch;
  const canEditSong = Boolean(uri) && songOffsetVisible && !reviewing;
  const editingSong = canEditSong && (!globalOffsetVisible || (offsetScope ?? (legacySongRow ? "song" : "all")) === "song");
  const changeOffset = (value: number) => {
    const clamped = Math.max(-OFFSET_LIMIT_MS, Math.min(OFFSET_LIMIT_MS, Math.round(value)));
    if (editingSong) setTrackOffset(clamped);
    else $playbackOffset.set(clamped);
  };
  const r9 = visible("lyrics-line-hover") && matches(query, "Line Hover Background", "Shows a highlight box behind a lyrics line when you hover over it");
  const r10 = visible("lyrics-wide-duet-padding") && matches(query, "Wide duet line padding", "Separate duet voices into wider columns. Disable for compact padding.");
  const seek = visible("lyrics-seek-compensation") && matches(query, "Seek Fade-in Compensation", "Click lyrics 300ms early to compensate for Spotify's fade-in.");
  const early = visible("lyrics-early-scroll") && matches(query, "Early Scroll", "Start scrolling before the next lyric becomes active.");
  const lead = visible("lyrics-early-scroll-time") && matches(query, "Early Scroll Time", "How early the next line is scrolled to, in milliseconds.");
  const smooth = visible("lyrics-smooth-scrolling") && matches(query, "Smooth Scrolling", "Use spring motion for scrolling and interlude transitions.");
  const skeleton = visible("lyrics-loading-skeleton") && matches(query, "Lyrics Loading Skeleton", "Show placeholder lines while lyrics load; disable to restore the spinner.");
  const credits = visible("lyrics-credits-follow-singer") && matches(query, "Credits Follow the Last Singer", "Align credits with the last duet line.");
  const splitMotion = visible("lyrics-split-word-motion") && matches(query, "Split Word Motion", "Move neighbouring syllables as the singing part grows, keeping the word centred.");
  const joinSplit = sectionFilter !== "Playback" && matches(query, "Join Split Words", "Show a word that's sung in syllables as one word, when its parts line up evenly.");
  const colors=sectionFilter !== "Playback" && matches(query,"Duet Voice Colors","Customize the two duet voices.");
  if (![romanization, extra, showOffset, colors,r3, r4, r5, r9, r10, seek, early, lead, smooth, skeleton, credits, joinSplit, splitMotion].some(Boolean)) return null;

  return <>
    <SectionTitle>{sectionFilter === "Playback" ? "Timing" : "Lyrics Display"}</SectionTitle>
    {romanization && <Row label="Romanization Under the Lyrics" description="Keep the original lyrics and show synchronized romanization below. Turn off to replace the original text."><Toggle checked={romanizationBelow} onChange={value => $romanizationBelow.set(value)} /></Row>}
    {colors && <Row label="Duet Voice Colors" description="Customize the two duet voices."><Toggle checked={duetColors} onChange={v=>$duetColorsEnabled.set(v)} /></Row>}
    {colors && duetColors && <Row label="First voice"><input type="color" aria-label="First voice" value={leadColor} onChange={e=>$duetLeadColor.set(e.target.value)} /></Row>}
    {colors && duetColors && <Row label="Second voice"><input type="color" aria-label="Second voice" value={otherColor} onChange={e=>$duetOtherColor.set(e.target.value)} /></Row>}
    {r3 && <Row settingId="lyrics-minimal-mode" label="Minimal Lyrics Mode" description="Hides sung lyrics lines in Fullscreen and Cinema Mode"><Toggle checked={minimalLyricsMode} onChange={(v) => $minimalLyricsMode.set(v)} /></Row>}
    {r4 && <Row settingId="lyrics-right-align" label="Right Align Lyrics" description="Flip duet/opposite lyric alignment."><Toggle checked={rightAlignLyrics} onChange={(v) => $rightAlignLyrics.set(v)} /></Row>}
    {r5 && <Row settingId="lyrics-scroll-active" label="Show Scroll to Active Button" description="Show an arrow when the active lyric is outside the viewport."><Toggle checked={showScrollToActiveButton} onChange={(v) => $showScrollToActiveButton.set(v)} /></Row>}
    {showOffset && <Row settingId={legacySongRow ? "lyrics-song-offset" : "lyrics-playback-offset"}
      label={legacySongRow ? SONG_OFFSET_LABEL : OFFSET_LABEL} description={OFFSET_DESCRIPTION} stacked
      disabled={reviewing || (!globalOffsetVisible && !uri)}
      disabledReason={reviewing ? REVIEWER_LOCK_REASON : undefined}
      aside={<div className="sl-sp-offset-scope" role="group" aria-label="Offset applies to">
        <button type="button" aria-pressed={!editingSong} disabled={reviewing || !globalOffsetVisible} onClick={() => setOffsetScope("all")}>All songs</button>
        <button type="button" aria-pressed={editingSong} disabled={!canEditSong} onClick={() => setOffsetScope("song")}>This song</button>
      </div>}>
      <div className="sl-sp-offset-value">
        <Slider key={editingSong ? uri : "all"} label={editingSong ? SONG_OFFSET_LABEL : OFFSET_LABEL}
          value={editingSong ? trackOffset ?? playbackOffset : playbackOffset} min={-OFFSET_LIMIT_MS} max={OFFSET_LIMIT_MS}
          step={10} defaultValue={editingSong ? undefined : 0} unit="ms" nudges={OFFSET_NUDGES} editable onChange={changeOffset} />
        {editingSong && trackOffset !== undefined && <button type="button" className="sl-sp-btn" onClick={() => setTrackOffset()}>Use Global Offset</button>}
      </div>
    </Row>}
    {seek && <Row settingId="lyrics-seek-compensation" label="Seek Fade-in Compensation" description="Clicking a lyric seeks 300ms before it, so Spotify's fade-in does not cut off the start."><Toggle checked={seekFadeCompensation} onChange={(v) => $seekFadeCompensation.set(v)} /></Row>}
    {(extra || early || lead || smooth) && <SectionTitle>Scrolling</SectionTitle>}
    {extra && <Row settingId="lyrics-resume-indicator" label="Autoscroll Resume Indicator" description="Show the follow cooldown after manual scrolling. Click to return immediately."><Toggle checked={extraValue} onChange={v => $showScrollResumeIndicator.set(v)} /></Row>}
    {early && <Row settingId="lyrics-early-scroll" label="Early Scroll" description="Start scrolling to the next line before it becomes active."><Toggle checked={scrollLeadEnabled} onChange={(v) => $scrollLeadEnabled.set(v)} /></Row>}
    {lead && <Row settingId="lyrics-early-scroll-time" label="Early Scroll Time" description="How early to move to the next line." disabled={!scrollLeadEnabled} disabledReason="Enable Early Scroll to modify this setting" stacked><Slider value={scrollLeadMs} min={0} max={800} step={10} defaultValue={250} unit="ms" onChange={(v) => $scrollLeadMs.set(Math.max(0, Math.min(800, Math.round(v / 10) * 10)))} disabled={!scrollLeadEnabled} /></Row>}
    {smooth && <Row settingId="lyrics-smooth-scrolling" label="Smooth Scrolling" description="Use spring motion for scrolling and interlude transitions."><Toggle checked={smoothScrolling} onChange={(v) => $smoothScrolling.set(v)} /></Row>}
    {skeleton && <ExperimentSettings experimentIds={["lyricsSkeleton"]} showBuiltIn={false} />}
    {r9 && <Row settingId="lyrics-line-hover" label="Line Hover Background" description="Shows a highlight box behind a lyrics line when you hover over it"><Toggle checked={lineHoverBackground} onChange={(v) => $lineHoverBackground.set(v)} /></Row>}
    {r10 && <Row settingId="lyrics-wide-duet-padding" label="Wide duet line padding" description="Separate duet voices into wider columns. Disable for compact padding."><Toggle checked={duetLinePadding} onChange={(v) => $duetLinePadding.set(v)} /></Row>}
    {splitMotion && <Row settingId="lyrics-split-word-motion" label="Split Word Motion" description="Move neighbouring syllables as the singing part grows, keeping the word centred."><Toggle checked={splitWordMotion} onChange={v => $splitWordMotion.set(v)} /></Row>}
    {joinSplit && <Row label="Join Split Words" description="Show a word that's sung in syllables as one word, when its parts line up evenly."><Toggle checked={joinSplitWords} onChange={(value) => $joinSplitWords.set(value)} /></Row>}
    {credits && <Row settingId="lyrics-credits-follow-singer" label="Credits Follow the Last Singer" description="Align credits with the last duet line."><Toggle checked={creditsFollowLastLine} onChange={(v) => $creditsFollowLastLine.set(v)} /></Row>}
  </>;
}
