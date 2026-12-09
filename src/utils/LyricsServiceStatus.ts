export const LYRICS_STATUS_URL = "https://status.vvrtx.lol";
export const LYRICS_INCIDENT_TITLE = "Lyrics loading is temporarily unavailable";
export const LYRICS_INCIDENT_SUMMARY = "Online lyrics may fail to load in vvertax Edition. Check the status page for updates.";

export function openLyricsStatus(): void {
  window.open(LYRICS_STATUS_URL, "_blank", "noopener,noreferrer");
}
