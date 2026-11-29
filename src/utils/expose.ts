import { toast } from "sonner";
import { dbPromise } from "./db";
import { LocalLyricsManager } from "./Lyrics/manager";
import { openSettingsPanel } from "./settings";
import { OpenLyricsDBPanel } from "./openLyricsDBPanel";
import { DeepFreeze } from "./utils";
import { triggerSpicyLyricsFakeUpdate } from "./version/CheckForUpdates";
import { BreakerDebug } from "./API/CircuitBreaker";
import { RemoteConfigDebug } from "./remoteConfig";
import { showUpdatedDialog } from "../components/ReactComponents/UpdateDialog.tsx";
import GetProgress from "./Gets/GetProgress";
import ApplyLyrics from "./Lyrics/Global/Applyer.ts";
import { SpotifyPlayer } from "../components/Global/SpotifyPlayer.ts";
import { getBackgroundMotionState } from "../components/DynamicBG/dynamicBackground.ts";
import { $developerMode } from "./stores.ts";
import { CloseClientCheckPreview, ShowClientCheckPreview } from "./ClientCheck/index.ts";
import { ForceNextUp } from "../components/Utils/NextUp.ts";

export function exposeToWindow() {
    const api = {
        panels: {
            settings: {
                open: () => openSettingsPanel(),
            },
            lyricsDB: {
                open: () => OpenLyricsDBPanel(),
            },
        },
        db: {
            dbPromise: dbPromise,
            objectStores: {
                lyricsStore: {
                    manager: LocalLyricsManager,
                }
            }
        },
        constants: {
            toaster: toast,
        },
        testing: {
            toaster: toast,
            // Escape hatch: a bad persisted breaker state would otherwise mean
            // telling users to clear localStorage by hand.
            breaker: BreakerDebug,
            autoUpdate: {
                triggerFakeUpdate: triggerSpicyLyricsFakeUpdate,
                showUpdatedDialog: (fromVersion: string, toVersion: string) => showUpdatedDialog(fromVersion, toVersion),
            },
            quickCheck: (show = true) => {
                if (!$developerMode.get()) {
                    console.warn("[Spicy Lyrics] Enable Developer Mode to preview Quick Check.");
                    return false;
                }
                if (!show) {
                    CloseClientCheckPreview();
                    return true;
                }
                if (ShowClientCheckPreview()) return true;
                console.warn("[Spicy Lyrics] Open the lyrics page and wait for any active Quick Check to finish.");
                return false;
            },
            getProgress: () => GetProgress(),
            backgroundMotion: () => getBackgroundMotionState(),
            // Show Up Next now with a stand-in track, e.g. nextUp({ title, artist, image }); nextUp() undoes it.
            nextUp: (track?: { title?: string; artist?: string; image?: string | null } | null) => ForceNextUp(track),
            // Paint a notice over the current track, e.g. showLyricsNotice("status-not-200", 500).
            showLyricsNotice: (descriptor: string, status: number = 0) =>
                ApplyLyrics([descriptor, status]),
        },
        request: {
            QueryAPI: {
                breaker: BreakerDebug,
            },
            remoteConfig: RemoteConfigDebug,
        }
    };

    (window as any).SpicyLyrics = DeepFreeze(api);
}
