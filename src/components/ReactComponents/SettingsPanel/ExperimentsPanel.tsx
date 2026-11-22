import { $ttmlReviewer } from "../../../utils/ttmlReviewer.ts";
import { useStore } from "@nanostores/react";
import { $experiment, $experimentOverrides, $experimentsSyncing, forcedExperimentState, getAdvancedExperiments, getVisibleExperiments, RefreshExperimentOverrides, setExperiment, type ExperimentId, type ResolvedExperiment } from "../../../utils/experiments.ts";
import { useEffect } from "react";
import { $enableExperimentalWordSync, $externalCinemaLyricsAllowed } from "../../../utils/stores.ts";
import { matches, Row, SectionTitle, Toggle } from "./components.tsx";
import NewFeatureBadge from "./NewFeatureBadge.tsx";

const experimentSettingIds: Partial<Record<ExperimentId, string>> = {
  newSettingsDesign: "appearance-settings-design",
  lyricsSkeleton: "lyrics-loading-skeleton",
};

/**
 * The Experiments sub-panel. Renders straight off the EXPERIMENTS registry, so a
 * new experiment shows up here the moment it's added to `utils/experiments.ts`.
 */
export default function ExperimentsPanel({ experimentIds, advancedOnly = false, showBuiltIn = true }: { experimentIds?: readonly ExperimentId[]; advancedOnly?: boolean; showBuiltIn?: boolean }) {
  return <div style={{ padding: "8px 0" }} className="slm w-40">
    <p className="sl-sp-experiments-note">These features are still being shaped. Toggle one off if you prefer how things worked before.</p>
    <ExperimentSettings experimentIds={experimentIds} advancedOnly={advancedOnly} showBuiltIn={showBuiltIn} />
  </div>;
}

export function ExperimentSettings({ title = false, experimentIds, advancedOnly = false, showBuiltIn = true, query = "" }: { query?:string; title?: boolean; experimentIds?: readonly ExperimentId[]; advancedOnly?: boolean; showBuiltIn?: boolean }) {
  useStore($experimentOverrides);
  useEffect(() => { void RefreshExperimentOverrides(); }, []);
  const experimentalWordSync = useStore($enableExperimentalWordSync);
  const externalCinemaLyricsAllowed = useStore($externalCinemaLyricsAllowed);
  const experiments = advancedOnly ? getAdvancedExperiments() : getVisibleExperiments();

  const filtered=experiments.filter(exp=>(!experimentIds||experimentIds.includes(exp.id))&&matches(query,exp.label,exp.description));
  if(!filtered.length&&(!showBuiltIn||(!matches(query,"Enable Cinema Lyrics Window","Show or hide the Cinema Lyrics button in the playback bar.")&&!matches(query,"Experimental Word Sync","Estimate word sync for line or static lyrics."))))return null;
  return (
    <>
      {title && <SectionTitle>Experiments</SectionTitle>}
      {filtered.map((exp) => (
        <ExperimentRow key={exp.id} experiment={exp} />
      ))}
      {showBuiltIn && <>{matches(query,"Enable Cinema Lyrics Window","Show or hide the Cinema Lyrics button in the playback bar.") && <Row
        label="Enable Cinema Lyrics Window"
        description="Show or hide the Cinema Lyrics button in the playback bar."
        labelAccessory={
          <a
            className="sl-sp-help-link"
            href="https://github.com/vvertax/spicy-lyrics/blob/main/DEVTOOLS.md"
            target="_blank"
            rel="noreferrer"
            onClick={(event) => event.stopPropagation()}
          >
            Help
          </a>
        }
      >
        <Toggle checked={externalCinemaLyricsAllowed} onChange={(v) => $externalCinemaLyricsAllowed.set(v)} />
      </Row>}
      {matches(query,"Experimental Word Sync","Estimate word sync for line or static lyrics.") && <Row label="Experimental Word Sync" description="Estimate word sync for line or static lyrics.">
        <Toggle checked={experimentalWordSync} onChange={(v) => $enableExperimentalWordSync.set(v)} />
      </Row>}</>}
    </>
  );
}

function ExperimentRow({ experiment }: { experiment: ResolvedExperiment }) {
  const reviewer = useStore($ttmlReviewer);
  const store = $experiment(experiment.id);
  const enabled = useStore(store);
  const forced = forcedExperimentState(experiment.id);
  const syncing = useStore($experimentsSyncing);

  return (
    <Row featureId={experiment.id} settingId={experimentSettingIds[experiment.id]} label={experiment.label} description={experiment.description}
      labelAccessory={experiment.id === "sceneDesigner" ? <NewFeatureBadge label="Alpha" /> : undefined}
      disabled={reviewer || syncing || forced !== undefined} disabledReason={syncing ? "Refreshing experiments" : forced ? "Forced on" : "Forced off"}>
      <Toggle checked={enabled} onChange={(v) => setExperiment(experiment.id, v)} />
    </Row>
  );
}
