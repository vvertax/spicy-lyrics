import { useStore } from "@nanostores/react";
import { Row, SectionTitle, Select, Slider, Toggle, matches } from "./components.tsx";
import { $backgroundStyle } from "../../../utils/stores.ts";
import { getBackgroundStyle } from "../../DynamicBG/dynamicBackground.ts";
import {
  $frostedLyrics,
  $snowAlways,
  $snowAmount,
  $snowFrost,
  $snowReactsToMusic,
  $snowWhen,
  $winterReducedMotion,
  chosenSnowWhen,
  SNOW_WHEN,
  type SnowWhen,
} from "../../DynamicBG/Seasonal/WinterSettings.ts";
import { ClearWinterTrackCache } from "../../DynamicBG/Seasonal/WinterTracks.ts";

export default function WinterSection({ query }: { query: string }) {
  const when = chosenSnowWhen(useStore($snowWhen));
  const amount = useStore($snowAmount);
  const frost = useStore($snowFrost);
  const reacts = useStore($snowReactsToMusic);
  const always = useStore($snowAlways);
  const frostedLyrics = useStore($frostedLyrics);
  useStore($backgroundStyle);
  const reducedMotion = useStore($winterReducedMotion);
  const alwaysNeeded = getBackgroundStyle() !== "dynamic" || reducedMotion;
  const offReason = when === "none" ? "Off: When to Snow is set to No songs." : undefined;
  const alwaysReason = offReason ?? (alwaysNeeded ? undefined :
    "Not needed: snow already shows with the Animated background and without reduced motion.");

  const groups = [
    { title: "Snow", rows: [
      {
        label: "When to Snow",
        description: "Which songs it snows on. No songs turns off everything on this tab.",
        control: <Select label="When to Snow" value={when} options={[...SNOW_WHEN]}
          labels={["Winter Songs Only", "All songs", "No songs"]} onChange={(value) => $snowWhen.set(value as SnowWhen)} />,
      },
      {
        label: "Snow Amount",
        description: "How heavily it snows.",
        stacked: true,
        disabledReason: offReason,
        control: <Slider label="Snow Amount" value={amount} min={25} max={200} step={25}
          defaultValue={100} unit="%" onChange={(value) => $snowAmount.set(value)} />,
      },
      {
        label: "Snow Reacts to Music",
        description: "The snow falls faster and blows harder on loud parts, and eases off in quiet ones. Off, it falls at one steady pace.",
        disabledReason: offReason,
        control: <Toggle checked={reacts} onChange={(value) => $snowReactsToMusic.set(value)} />,
      },
      {
        label: "Frost",
        description: "Frost around the edges of the page and the Now Playing sidebar while it snows.",
        disabledReason: offReason,
        control: <Toggle checked={frost} onChange={(value) => $snowFrost.set(value)} />,
      },
      {
        label: "Always Show Snow",
        description: "Snow on the lyrics page whatever the background style, even when your system asks for reduced motion. Off, it only falls over the Animated background and stops for reduced motion.",
        disabledReason: alwaysReason,
        control: <Toggle checked={always && alwaysNeeded} onChange={(value) => $snowAlways.set(value)} />,
      },
    ] },
    { title: "Lyrics", rows: [
      {
        label: "Frosted Lyrics",
        description: "On winter songs, the glow on the words being sung turns icy. Off, it stays white.",
        disabledReason: offReason,
        control: <Toggle checked={frostedLyrics} onChange={(value) => $frostedLyrics.set(value)} />,
      },
    ] },
    { title: "Winter Songs", rows: [
      {
        label: "Clear Winter Song Cache",
        description: "Forget which songs are on the winter list, so each one is checked again when it plays.",
        control: <button className="sl-sp-btn" type="button" onClick={() => void ClearWinterTrackCache()}>Clear</button>,
      },
    ] },
  ];

  return groups.map(({ title, rows }) => {
    const visible = matches(query, title, "Winter") ? rows :
      rows.filter(({ label, description }) => matches(query, label, description));
    if (!visible.length) return null;
    return <div key={title} className="sl-sp-card">
      <SectionTitle>{title}</SectionTitle>
      {visible.map(({ label, description, control, stacked, disabledReason }) =>
        <Row key={label} label={label} description={description} stacked={stacked}
          disabled={Boolean(disabledReason)} disabledReason={disabledReason}>{control}</Row>
      )}
    </div>;
  });
}
