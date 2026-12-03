import { checkRequest, abortable } from "../RequestAbort.ts";
import Platform from "../../../components/Global/Platform.ts";
import { Query } from "../../API/Query.ts";
import { SLObjPack } from "../../objpack.ts";
import { resolveLyricsSourceLabel } from "../LyricsSourcePreferences.ts";
import { tryGetSongWriters } from "./Shared.ts";
import { rememberSpicyLyricsAvailability } from "../SyncedTrackAvailability.ts";
import { ClientCheckHeldMs, NoteClientCheckDenied, NoteClientCheckCleared, WaitForClientCheck } from "../../ClientCheck/index.ts";
import type { ExternalLyricsResult } from "./Types.ts";

const spicyLyricsPacker = new SLObjPack();

export async function fetchSpicyLyricsRaw(trackId: string, signal?: AbortSignal, verificationUri?: string): Promise<ExternalLyricsResult | null> {
  try {
    const checkFrom = performance.now();
    const checkHeaders = verificationUri
      ? await abortable(WaitForClientCheck(verificationUri), signal)
      : {};
    const startedAt = performance.now();
    const check = verificationUri
      ? { ms: startedAt - checkFrom, heldMs: ClientCheckHeldMs(checkFrom, startedAt) }
      : { ms: 0, heldMs: 0 };

    const queryLyrics = async (token: string) => {
      const queries = await Query(
        [
          {
            operation: "lyrics",
            variables: {
              id: trackId,
              auth: "SpicyLyrics-WebAuth",
            },
          },
        ],
        {
          ...checkHeaders,
          "SpicyLyrics-WebAuth": `Bearer ${token}`,
        },
        // This user-initiated fetch is the breaker's health probe while the API
        // is paused. Query still limits it to one probe at a time.
        { probe: true, signal }
      );
      return { result: queries.get("0"), stats: queries.stats };
    };

    checkRequest(signal);
    const token = await abortable(Platform.GetSpotifyAccessToken(), signal);
    let response = await queryLyrics(token);

    // A token can be rejected before Spotify updates its local authorization
    // state. Retire it and retry once with a fresh token.
    if (response.result?.httpStatus === 401) {
      Platform.InvalidateSpotifyAccessToken(token);
      const retryToken = await Platform.GetSpotifyAccessToken();
      if (retryToken !== token) response = await queryLyrics(retryToken);
    }

    checkRequest(signal);
    const lyricsQuery = response.result;
    if (lyricsQuery?.clientValidationState === 0) {
      if (verificationUri) NoteClientCheckDenied(verificationUri, checkHeaders);
      return { lyrics: null, status: 403, retryOnPlayback: true };
    }
    if (verificationUri && lyricsQuery) NoteClientCheckCleared(verificationUri);
    if (lyricsQuery?.httpStatus === 503) return { lyrics: null, status: 503 };

    if (lyricsQuery && (lyricsQuery.httpStatus === 429 || lyricsQuery.httpStatus >= 500)) {
      return { lyrics: null, status: lyricsQuery.httpStatus, retryOnPlayback: true };
    }
    if (!lyricsQuery || lyricsQuery.httpStatus !== 200) {
      return null;
    }

    const lyrics = Array.isArray(lyricsQuery.data)
      ? spicyLyricsPacker.unpack(lyricsQuery.data)
      : lyricsQuery.data;
    if (!lyrics) {
      return null;
    }

    void rememberSpicyLyricsAvailability(trackId, lyrics).catch(() => {});
    return {
      lyrics: {
        ...(lyrics as Record<string, any>),
        fetchProvider: "spicy",
        sourceDisplayName: resolveLyricsSourceLabel(
          (lyrics as Record<string, any>).source,
          (lyrics as Record<string, any>).sourceDisplayName,
          "spicy"
        ),
      },
      status: 200,
      stats: {
        startedAt,
        query: response.stats,
        get bytes() {
          return new TextEncoder().encode(typeof lyricsQuery.data === "string" ? lyricsQuery.data : JSON.stringify(lyricsQuery.data)).length;
        },
        check,
      },
    };
  } catch (error) {
    checkRequest(signal);
    console.error("Failed to fetch lyrics from Spicy Lyrics provider:", error);
    return { lyrics: null, status: 0, retryOnPlayback: true };
  }
}

export async function fetchSpicyLyrics(
  rawPromise: Promise<ExternalLyricsResult | null>
): Promise<ExternalLyricsResult | null> {
  const raw = await rawPromise;
  if (!raw) return null;
  if (raw.status === 503 || raw.retryOnPlayback) return raw;
  // Community-only: source must be "spl"
  if (raw.lyrics?.source !== "spl") return null;
  return raw;
}

export async function fetchAppleMusicLyrics(
  rawPromise: Promise<ExternalLyricsResult | null>
): Promise<ExternalLyricsResult | null> {
  const raw = await rawPromise;
  if (!raw) return null;
  if (raw.status === 503 || raw.retryOnPlayback) return raw;
  // Apple Music only: source must be "aml"
  if (raw.lyrics?.source !== "aml") return null;
  return raw;
}

export async function fetchSpicySongWriters(
  rawPromise: Promise<ExternalLyricsResult | null>
): Promise<string[] | null> {
  const spicyResult = await rawPromise;
  return tryGetSongWriters(spicyResult?.lyrics);
}
