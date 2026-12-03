import { useContext as useRevealedContext } from "react";
import { RevealedSettingContext } from "./components.tsx";
import { useContext } from "react";
import { FavoriteSettingsContext } from "./components.tsx";
import { QUICK_CONTROLS, normalizeQuickControls } from "../../Utils/ControlLayout.ts";
import { $quickControlIds, $quickControlOrder } from "../../../utils/stores.ts";
import { useStore } from "@nanostores/react";
import {
  $alwaysShowInFullscreen,
  $allowHidingSettings,
  $animateFullscreenClose,
  $disableNpvLyrics,
  $escapeKeyFunction,
  $hideNpvLyricsWhenUnavailable,
  $hiddenSettingIds,
  $lockedMediaBox,
  $openProfilesInBrowser,
  $popupLyricsAllowed,
  $releaseYearPosition,
  $showVolumeSliderFullscreen,
  $removeSpotifyLyricsButton,
  $viewControlsPosition,
  $showNoLyricsNotice,
  $showQueueWhenNoLyrics,
  $subtitlesEnabled, $seekLyricsPreview,
  $motionArtwork, $motionArtworkBackground,
} from "../../../utils/stores.ts";
import { $isGlobalNav } from "../../../utils/uiState.ts";
import { matches, Row, Select, SectionTitle, Toggle } from "./components.tsx";

const SECTION_NAME = "Interface";
const vcPositionOptions = ["Top", "Bottom"];
const fullscreenOptions = ["None", "Controls", "Time", "Both"];
const volumeOptions = ["Off", "Left", "Right", "Below"];
const releaseYearOptions = ["Off", "Left", "Right"];
const escapeOptions = ["Default", "Exit Fullscreen", "Exit Fully"];

interface Props { query: string; sectionFilter: string; showHidden?: boolean; }

export default function InterfaceSection({ query, sectionFilter, showHidden = false }: Props) {
  const revealedSetting = useRevealedContext(RevealedSettingContext);
  const favoritesOnly = useContext(FavoriteSettingsContext);
  const quickIds = normalizeQuickControls(useStore($quickControlIds));
  const seekLyricsPreview = useStore($seekLyricsPreview);
  const motionArtwork = useStore($motionArtwork);
  const motionBackground = useStore($motionArtworkBackground);
  const subtitles = useStore($subtitlesEnabled);
  const lockedMediaBox = useStore($lockedMediaBox);
  const allowHidingSettings = useStore($allowHidingSettings);
  const popupLyricsAllowed = useStore($popupLyricsAllowed);
  const openProfilesInBrowser = useStore($openProfilesInBrowser);
  const viewControlsPosition = useStore($viewControlsPosition);
  const alwaysShowInFullscreen = useStore($alwaysShowInFullscreen);
  const showVolumeSliderFullscreen = useStore($showVolumeSliderFullscreen);
  const releaseYearPosition = useStore($releaseYearPosition);
  const escapeKeyFunction = useStore($escapeKeyFunction);
  const animateFullscreenClose = useStore($animateFullscreenClose);
  const hideNpvLyricsWhenUnavailable = useStore($hideNpvLyricsWhenUnavailable);
  const disableNpvLyrics = useStore($disableNpvLyrics);
  const removeSpotifyLyricsButton = useStore($removeSpotifyLyricsButton);
  const showNoLyricsNotice = useStore($showNoLyricsNotice);
  const showQueueWhenNoLyrics = useStore($showQueueWhenNoLyrics);
  const isGlobalNav = useStore($isGlobalNav);
  const hiddenSettingIds = useStore($hiddenSettingIds);
  if (sectionFilter !== "All" && sectionFilter !== SECTION_NAME) return null;

  const ids = ["interface-lock-media-box", "interface-disable-popup", "interface-view-controls", "interface-always-fullscreen", "interface-fullscreen-volume", "interface-release-year", "interface-animate-close", "interface-escape-key", "interface-disable-npv", "interface-hide-empty-npv", "interface-open-profiles-browser", "interface-remove-spotify-lyrics", "interface-auto-queue"];
  const rows = [
    matches(query, "Lock Media Box Size in Compact Mode", "Prevent the media box from resizing when Forced Compact Mode is active."), matches(query, "Disable Popup Lyrics Window", "Show or hide the Popup Lyrics button in the playback bar."), matches(query, "Lyrics Controls Position", "Where the lyrics view controls (play, scroll, etc.) appear."), matches(query, "Always Show In Fullscreen", "Keep fullscreen time or controls visible."), matches(query, "Fullscreen Volume Slider", "Show a volume slider in fullscreen."), matches(query, "Release Year Position", "Show release year near track metadata."), matches(query, "Animate closing fullscreen", "Slide the lyrics page away when closing fullscreen."), matches(query, "Escape Key Function", "Choose how Escape behaves in lyrics fullscreen."), matches(query, "Disable NPV Lyrics", "Never show the lyrics card in the Now Playing sidebar."), matches(query, "Hide NPV Lyrics When No Lyrics Are Available", "Remove the lyrics card from the Now Playing sidebar while the current song has no lyrics, instead of showing a notice. It comes back on the next song that has them."), matches(query, "Open Profiles in Browser", "Open contributor profiles in your browser instead of inside Spotify."),
    matches(query, "Remove Spotify's Lyrics Button", "Hide Spotify's built-in lyrics button from the playback bar."),
    matches(query, "Show Queue When a Song Has No Lyrics", "In Fullscreen and Cinema View, open the queue in place of the lyrics. It closes again on the next song with lyrics."),
  ].map((matched, index) => matched && (showHidden ? hiddenSettingIds.includes(ids[index]) : !allowHidingSettings || (ids[index] === revealedSetting || !hiddenSettingIds.includes(ids[index])) || Boolean(query.trim())));
  const notice = matches(query, "Detailed No Lyrics Notice", "Show the explanation and actions when lyrics are unavailable. Turn off for a minimal message. Loading errors always show full details.") && (showHidden ? hiddenSettingIds.includes("interface-no-lyrics-notice") : !allowHidingSettings || !hiddenSettingIds.includes("interface-no-lyrics-notice") || Boolean(query.trim()));
  const quick = !showHidden && matches(query, "Quick Controls", "Pin actions outside the lyrics menu " + QUICK_CONTROLS.map(([,label])=>label).join(" "));
  const subtitleDescription = "Show the current and next lyric above the Spotify player while browsing.";
  const showSubtitles = !showHidden && matches(query, "Bottom Lyrics Subtitles", subtitleDescription);
  const showSeekPreview = !showHidden && matches(query, "Lyrics while seeking", "Preview the lyric at the selected point on the playback timeline.");
  const motionDescription = "Use animated cover artwork as the source for the animated lyrics background while it plays.";
  const showMotionBackground = !showHidden && matches(query, "Motion Artwork Background", motionDescription);
  if (!rows.some(Boolean) && !notice && !quick && !showSubtitles && !showSeekPreview && !showMotionBackground) return null;
  const normalizedAlwaysShow = alwaysShowInFullscreen === "All" ? "Both" : alwaysShowInFullscreen;

  return <>
    <SectionTitle>Interface</SectionTitle>
    {quick && <details className="vv-quick-settings" open={query.trim() || favoritesOnly ? true : undefined}>
      <summary><span className="vv-quick-summary-text"><span>Quick Controls</span><span className="vv-quick-hint vv-quick-hint--closed">Click to configure</span><span className="vv-quick-hint vv-quick-hint--open">Click to collapse</span></span></summary><div className="vv-quick-body"><p>Enabled actions appear beside the menu button. Disabled actions stay inside the menu. Availability depends on the current view.</p>
      {QUICK_CONTROLS.map(([id, label]) => <Row key={id} label={label} featureId={id}><Toggle checked={quickIds.includes(id)} onChange={enabled => {
        const order = $quickControlOrder.get();
        if (!enabled && Array.isArray(order)) $quickControlOrder.set(order.filter(value => value !== id));
        $quickControlIds.set(enabled ? [...quickIds,id] : quickIds.filter(value=>value!==id));
      }} /></Row>)}
      <div className="vv-quick-footer"><button type="button" className="sl-sp-btn" onClick={() => { $quickControlIds.set([]); $quickControlOrder.set(null); }}>Move all to menu</button></div></div>
    </details>}
    {showSeekPreview && <Row label="Lyrics while seeking" description="Preview the lyric at the selected point on the playback timeline."><Toggle checked={seekLyricsPreview} onChange={value => $seekLyricsPreview.set(value)} /></Row>}
    {showSubtitles && <Row label="Bottom Lyrics Subtitles" description={subtitleDescription} featureId="subtitleBar"><Toggle checked={subtitles} onChange={value => $subtitlesEnabled.set(value)} /></Row>}
    {notice && <Row settingId="interface-no-lyrics-notice" label="Detailed No Lyrics Notice" description="Show the explanation and actions when lyrics are unavailable. Turn off for a minimal message. Loading errors always show full details."><Toggle checked={showNoLyricsNotice} onChange={(v) => $showNoLyricsNotice.set(v)} /></Row>}
    {rows[12] && <Row settingId="interface-auto-queue" label="Show Queue When a Song Has No Lyrics" description="In Fullscreen and Cinema View, open the queue in place of the lyrics. It closes again on the next song with lyrics."><Toggle checked={showQueueWhenNoLyrics} onChange={(v) => $showQueueWhenNoLyrics.set(v)} /></Row>}
    {rows[0] && <Row settingId="interface-lock-media-box" label="Lock Media Box Size in Compact Mode" description="Prevent the media box from resizing when Forced Compact Mode is active."><Toggle checked={lockedMediaBox} onChange={(v) => $lockedMediaBox.set(v)} /></Row>}
    {rows[1] && <Row settingId="interface-disable-popup" label="Disable Popup Lyrics Window" description="Show or hide the Popup Lyrics button in the playback bar."><Toggle checked={!popupLyricsAllowed} onChange={(v) => $popupLyricsAllowed.set(!v)} /></Row>}
    {rows[2] && <Row settingId="interface-view-controls" label="View Controls Position" description="Where the view controls (play, scroll, etc.) appear." disabled={!isGlobalNav} disabledReason="Only available in Spotify's new navigation layout"><Select value={viewControlsPosition} options={vcPositionOptions} onChange={(v) => $viewControlsPosition.set(v)} /></Row>}
    {rows[3] && <Row settingId="interface-always-fullscreen" label="Always Show In Fullscreen" description="Keep fullscreen time or controls visible."><Select value={normalizedAlwaysShow} options={fullscreenOptions} onChange={(v) => $alwaysShowInFullscreen.set(v)} /></Row>}
    {rows[4] && <Row settingId="interface-fullscreen-volume" label="Fullscreen Volume Slider" description="Show a volume slider in fullscreen and Cinema View."><Select value={showVolumeSliderFullscreen} options={volumeOptions} onChange={(v) => $showVolumeSliderFullscreen.set(v)} /></Row>}
    {rows[5] && <Row settingId="interface-release-year" label="Release Year Position" description="Show release year near track metadata."><Select value={releaseYearPosition} options={releaseYearOptions} onChange={(v) => $releaseYearPosition.set(v)} /></Row>}
    {rows[6] && <Row settingId="interface-animate-close" label="Animate closing fullscreen" description="Slide the lyrics page away when closing fullscreen."><Toggle checked={animateFullscreenClose} onChange={(v) => $animateFullscreenClose.set(v)} /></Row>}
    {rows[7] && <Row settingId="interface-escape-key" label="Escape Key Function" description="Choose how Escape behaves in lyrics fullscreen."><Select value={escapeKeyFunction} options={escapeOptions} onChange={(v) => $escapeKeyFunction.set(v)} /></Row>}
    {rows[8] && <Row settingId="interface-disable-npv" label="Disable NPV Lyrics" description="Never show the lyrics card in the Now Playing sidebar."><Toggle checked={disableNpvLyrics} onChange={(v) => $disableNpvLyrics.set(v)} /></Row>}
    {rows[9] && <Row settingId="interface-hide-empty-npv" label="Hide NPV Lyrics When No Lyrics Are Available" description="Remove the lyrics card when the current song has no lyrics." disabled={disableNpvLyrics} disabledReason="The NPV lyrics card is disabled"><Toggle checked={hideNpvLyricsWhenUnavailable} onChange={(v) => $hideNpvLyricsWhenUnavailable.set(v)} /></Row>}
    {rows[10] && <Row settingId="interface-open-profiles-browser" label="Open Profiles in Browser" description="Open contributor profiles in your browser instead of inside Spotify."><Toggle checked={openProfilesInBrowser} onChange={(v) => $openProfilesInBrowser.set(v)} /></Row>}
    {rows[11] && <Row settingId="interface-remove-spotify-lyrics" label="Remove Spotify's Lyrics Button" description="Hide Spotify's built-in lyrics button. The Spicy Lyrics buttons stay visible."><Toggle checked={removeSpotifyLyricsButton} onChange={(v) => $removeSpotifyLyricsButton.set(v)} /></Row>}
    {showMotionBackground && <>
      <SectionTitle>Album Artwork</SectionTitle>
      <Row label="Motion Artwork Background" description={motionDescription} disabled={!motionArtwork}
        disabledReason="Turn on Motion Artwork to use this setting.">
        <Toggle checked={motionBackground} onChange={value => $motionArtworkBackground.set(value)} />
      </Row>
    </>}
  </>;
}
