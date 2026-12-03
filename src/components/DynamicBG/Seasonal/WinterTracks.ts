import { atom } from "nanostores";
import { toast } from "sonner";
import Global from "../../Global/Global.ts";
import { SpotifyPlayer } from "../../Global/SpotifyPlayer.ts";
import { GetExpireStore } from "../../../modules/Store.ts";
import { Query, type QueryObjectResult } from "../../../utils/API/Query.ts";
import { getRemoteConfig } from "../../../utils/remoteConfig.ts";
import { hasVisibleLyricsWindow, observeLyricsVisibility } from "../../../utils/WindowActivity.ts";
import { $winterAvailable, $snowWhen, getSnowWhen } from "./WinterSettings.ts";

// Keep winter-track lookups separate from lyrics so this optional service can fail independently.
const AnswerStore = GetExpireStore<boolean>("SpicyLyrics_Pebbles", 2, {
  Unit: "Days",
  get Duration() {
    return getRemoteConfig().pebbles.cacheDays;
  },
});

/** Answers known this session, by track id. */
export const $winterAnswers = atom<ReadonlyMap<string, boolean>>(new Map());

function remember(id: string, hit: boolean) {
  if ($winterAnswers.get().get(id) === hit) return;
  $winterAnswers.set(new Map($winterAnswers.get()).set(id, hit));
}

// "none" also covers the remote config being off.
const wanted = () => getSnowWhen() !== "none";

async function load(id: string): Promise<boolean | undefined> {
  const known = $winterAnswers.get().get(id);
  if (known !== undefined) return known;
  const stored = await AnswerStore.GetItem(id).catch(() => undefined);
  if (typeof stored === "boolean") remember(id, stored);
  return stored;
}

/** Whether the API said this track is on the list. */
export const IsOnWinterList = (id: string) => $winterAnswers.get().get(id) === true;

// Tracks already asked about this session, answered or not: a failed ask isn't repeated on its own.
const asked = new Set<string>();

export async function EnsureWinterTrack(uri: string) {
  if (!hasVisibleLyricsWindow() || !navigator.onLine || !uri.startsWith("spotify:track:")) return;
  const trackId = uri.slice("spotify:track:".length);
  if (!wanted() || asked.has(trackId) || (await load(trackId)) !== undefined || asked.has(trackId) || !wanted()) return;
  if (!hasVisibleLyricsWindow() || uri !== SpotifyPlayer.GetUri()) return;
  asked.add(trackId);
  try {
    TakeWinterTrack(trackId, (await Query([{ operation: "pebbles", variables: { id: trackId } }])).get("0"));
  } catch {
    // The name check remains available while the service is unreachable.
  }
}

/** Takes the answer to that query. A failed one is ignored and asked again next time. */
function TakeWinterTrack(trackId: string, result: QueryObjectResult | undefined) {
  const hit = result?.httpStatus === 200 ? result.data?.hit : undefined;
  if (typeof hit !== "boolean") return;
  remember(trackId, hit);
  AnswerStore.SetItem(trackId, hit).catch(() => undefined);
}

Global.Event.listen("playback:songchange", () => {
  refreshCurrentWinterTrack();
});

/** Forgets every kept answer, then asks again for the playing track. */
function refreshCurrentWinterTrack() {
  const uri = SpotifyPlayer.GetUri();
  if (uri && wanted()) void EnsureWinterTrack(uri);
}
Global.Event.listen("page:open", refreshCurrentWinterTrack);
observeLyricsVisibility(refreshCurrentWinterTrack);
$winterAvailable.listen(refreshCurrentWinterTrack);
$snowWhen.listen(refreshCurrentWinterTrack);

export async function ClearWinterTrackCache() {
  try {
    await AnswerStore.Destroy();
    $winterAnswers.set(new Map());
    asked.clear();
    toast.success("The winter song cache has been cleared");
    const uri = SpotifyPlayer.GetUri();
    if (uri) void EnsureWinterTrack(uri);
  } catch (error) {
    toast.error("The winter song cache couldn't be cleared. Check the console for more info.");
    console.error(error);
  }
}
