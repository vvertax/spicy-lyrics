import type { ReadableAtom } from "nanostores";
import { $settingsDesign } from "./stores.ts";

export function initSpotifyYouTheme(experiment: ReadableAtom<boolean>, doc = document): void {
  const sync = () => doc.documentElement.toggleAttribute(
    "data-sl-spotify-you", experiment.get() && $settingsDesign.get() === "vvertax-you"
  );
  experiment.subscribe(sync);
  $settingsDesign.listen(sync);
}
