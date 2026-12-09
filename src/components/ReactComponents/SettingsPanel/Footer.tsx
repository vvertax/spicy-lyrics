import { selectedChannel } from "../../../utils/version/SelectedChannel.ts";
import { CheckForUpdates } from "../../../utils/version/CheckForUpdates.tsx";
import { toast } from "sonner";
import { useStore } from "@nanostores/react";
import React, { useEffect, useState } from "react";
import Session from "../../Global/Session.ts";
import { $spicyLyricsVersion } from "../../../utils/stores.ts";
import { LYRICS_INCIDENT_TITLE, openLyricsStatus } from "../../../utils/LyricsServiceStatus.ts";

const LINKS = [
  { label: "Website", url: "https://spicylyrics.org" },
  { label: "Discord", url: "https://discord.com/invite/uqgXU5wh8j", brand: "88, 101, 242" },
  { label: "Ko-fi", url: "https://ko-fi.com/spikerko", brand: "255, 94, 138" },
];

type UpdateStatus = "checking" | "latest" | "outdated" | "unknown";

function ExternalArrow() {
  return <svg className="sl-sp-about-arrow" width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M2.5 7.5L7.5 2.5M7.5 2.5H3.5M7.5 2.5V6.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export default function Footer() {
  const version = useStore($spicyLyricsVersion);
  const hotfix = Session.SpicyLyrics.GetCurrentVersion()?.Hotfix ?? 0;
  const [status, setStatus] = useState<UpdateStatus>("checking");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const latest = await Session.SpicyLyrics.GetLatestVersion();
        const current = Session.SpicyLyrics.GetCurrentVersion();
        if (!cancelled) setStatus(latest && current ? (Session.SpicyLyrics.IsBehind(current, latest) ? "outdated" : "latest") : "unknown");
      } catch {
        if (!cancelled) setStatus("unknown");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return <div className="sl-sp-about">
    <div className="sl-sp-about-hero">
      <span className="sl-sp-about-wordmark">Spicy Lyrics</span>
      <div className="sl-sp-about-status-row"><span className="sl-sp-about-version">v{version}</span>
        {hotfix > 0 && <>
          <span className="sl-sp-about-sep" aria-hidden="true">·</span>
          <span className="sl-sp-about-version">{`Hotfix ${hotfix}`}</span>
        </>}
        {(status === "latest" || status === "outdated") && <><span className="sl-sp-about-sep">·</span><span className={`sl-sp-about-status sl-sp-about-status--${status}`}>{status === "latest" ? "Latest" : "Outdated"}</span>{status === "outdated" && <button type="button" className="sl-sp-about-update" onClick={() => { void CheckForUpdates(true).catch(() => toast.error("Could not check for updates.")); }}>Update</button>}</>}
      </div>
      <span className="sl-sp-about-build"><span>Update channel</span> · <span className="sl-sp-about-build-value" data-i18n-ignore>{selectedChannel().name}</span></span>
    </div>
    <button type="button" className="sl-sp-about-link sl-sp-about-incident" onClick={openLyricsStatus}>
      <span className="sl-sp-about-status--outdated" aria-hidden="true">●</span>
      <span>Service status</span><span aria-hidden="true">·</span><span>{LYRICS_INCIDENT_TITLE}</span><ExternalArrow />
    </button>
    <div className="sl-sp-about-links">
      {LINKS.map(({ label, url, brand }) => <button key={label} type="button" className={`sl-sp-about-link${brand ? " sl-sp-about-link--brand" : ""}`} style={brand ? ({ "--brand": brand } as React.CSSProperties) : undefined} onClick={() => window.open(url, "_blank")}><span>{label}</span><ExternalArrow /></button>)}
    </div>
  </div>;
}
