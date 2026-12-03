import { atom, computed } from "nanostores";
import { getRemoteConfig, onRemoteConfigChange } from "../../../utils/remoteConfig.ts";
import { persistAtom } from "../../../utils/stores.ts";
import { $ttmlReviewer } from "../../../utils/ttmlReviewer.ts";

export const $snowAmount = persistAtom<number>("winterSnowAmount", 100);
export const $snowFrost = persistAtom<boolean>("winterSnowFrost", true);
export const $snowReactsToMusic = persistAtom<boolean>("winterSnowReactsToMusic", true);

export const $snowAlways = persistAtom<boolean>("winterSnowAlways", false);
export const $frostedLyrics = persistAtom<boolean>("winterFrostedLyrics", true);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
export const $winterReducedMotion = atom(reducedMotion.matches);
reducedMotion.addEventListener("change", (event) => $winterReducedMotion.set(event.matches));

export type SnowWhen = "winter" | "all" | "none";
export const SNOW_WHEN: readonly SnowWhen[] = ["winter", "all", "none"];
export const $snowWhen = persistAtom<SnowWhen>("winterSnowWhen", "winter");

const $remoteOn = atom(getRemoteConfig().pebbles.enabled);
onRemoteConfigChange((config) => $remoteOn.set(config.pebbles.enabled));

/** The Winter tab and everything on it exist only while the remote config turns them on, and never in TTML Reviewer mode. */
export const $winterAvailable = computed([$remoteOn, $ttmlReviewer], (remote, reviewer) => remote && !reviewer);

/** The user's choice, even while something else keeps the snow off. */
export const chosenSnowWhen = (when = $snowWhen.get()): SnowWhen => {
  return SNOW_WHEN.includes(when) ? when : "winter";
};

export function getSnowWhen(): SnowWhen {
  if (!$winterAvailable.get()) return "none";
  return chosenSnowWhen();
}
