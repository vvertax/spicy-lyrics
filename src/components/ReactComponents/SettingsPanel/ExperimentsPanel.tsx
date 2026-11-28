import { $ttmlReviewer } from "../../../utils/ttmlReviewer.ts";
import { useStore } from "@nanostores/react";
import { $experiment, $experimentOverrides, $experimentsSyncing, EXPERIMENT_CATEGORIES, forcedExperimentState, getAdvancedExperiments, getVisibleExperiments, RefreshExperimentOverrides, setExperiment, type ExperimentCategory, type ExperimentId, type ResolvedExperiment } from "../../../utils/experiments.ts";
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
    <ExperimentSettings experimentIds={experimentIds} advancedOnly={advancedOnly} showBuiltIn={showBuiltIn} grouped={!experimentIds} />
  </div>;
}

export function ExperimentSettings({ grouped = false, experimentIds, advancedOnly = false, showBuiltIn = true, query = "" }: { query?: string; grouped?: boolean; experimentIds?: readonly ExperimentId[]; advancedOnly?: boolean; showBuiltIn?: boolean }) {
  useStore($experimentOverrides);
  useEffect(() => { void RefreshExperimentOverrides(); }, []);
  const experimentalWordSync = useStore($enableExperimentalWordSync);
  const externalCinemaLyricsAllowed = useStore($externalCinemaLyricsAllowed);
  const experiments = advancedOnly ? getAdvancedExperiments() : getVisibleExperiments();

  const matchesExperiment = (category: ExperimentCategory, label: string, description: string) => {
    const categoryTitle = EXPERIMENT_CATEGORIES.find(group => group.id === category)?.title;
    return matches(query, label, description) || (grouped && Boolean(categoryTitle && matches(query, categoryTitle)));
  };
  const rows = experiments.filter(exp => (!experimentIds || experimentIds.includes(exp.id)) &&
    matchesExperiment(exp.category ?? "lyrics", exp.label, exp.description)).map(exp => ({
      category: exp.category ?? "lyrics",
      element: <ExperimentRow key={exp.id} experiment={exp} />,
    }));
  const cinemaLabel = "Enable Cinema Lyrics Window";
  const cinemaDescription = "Show or hide the Cinema Lyrics button in the playback bar.";
  const wordSyncLabel = "Experimental Word Sync";
  const wordSyncDescription = "Estimate word sync for line or static lyrics.";
  if (showBuiltIn && matchesExperiment("player", cinemaLabel, cinemaDescription)) {
    rows.push({ category: "player", element: (
      <Row
        key="cinema"
        label={cinemaLabel}
        description={cinemaDescription}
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
      </Row>
    ) });
  }
  if (showBuiltIn && matchesExperiment("lyrics", wordSyncLabel, wordSyncDescription)) {
    rows.push({ category: "lyrics", element: (
      <Row key="word-sync" label={wordSyncLabel} description={wordSyncDescription}>
        <Toggle checked={experimentalWordSync} onChange={(v) => $enableExperimentalWordSync.set(v)} />
      </Row>
    ) });
  }

  if (!grouped) return <>{rows.map(row => row.element)}</>;
  return <>{EXPERIMENT_CATEGORIES.map(({ id, title }) => {
    const categoryRows = rows.filter(row => row.category === id);
    if (!categoryRows.length) return null;
    return <section className="sl-sp-card" key={id} aria-label={title}>
      <SectionTitle>{title}</SectionTitle>
      {categoryRows.map(row => row.element)}
    </section>;
  })}</>;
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
