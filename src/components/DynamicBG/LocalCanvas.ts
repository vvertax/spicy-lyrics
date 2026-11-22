import { openDB } from "idb";
import Global from "../Global/Global.ts";
import { SpotifyPlayer } from "../Global/SpotifyPlayer.ts";
import Fullscreen from "../Utils/Fullscreen.ts";
import { IsPIP } from "../Utils/PopupLyrics.ts";
import { translateUi } from "../../utils/i18n/translate.ts";
import { $uiLanguage } from "../../utils/stores.ts";

type CanvasEntry = {
  file: File; duration: number; frames?: number[];
  start: number; from: number; to: number;
};
type GifDecoder = {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
  completed: Promise<void>;
  decode(options: { frameIndex: number }): Promise<{ image: VideoFrame }>;
  close(): void;
};

let connection: ReturnType<typeof openDB> | undefined;
function database() {
  return connection ??= openDB("vvertax-local-canvas", 1, {
    upgrade(db) { db.createObjectStore("tracks"); },
  }).catch(error => { connection = undefined; throw error; });
}

function openGif(file: File) {
  const Gif = (globalThis as unknown as {
    ImageDecoder?: new (options: { type: string; data: ReadableStream<Uint8Array> }) => GifDecoder;
  }).ImageDecoder;
  if (!Gif) throw new Error("GIF playback is unavailable in this Spotify client.");
  return new Gif({ type: "image/gif", data: file.stream() });
}

async function openVideo(doc: Document, file: File) {
  const video = doc.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const url = URL.createObjectURL(file);
  const close = () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  };
  try {
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        video.onloadedmetadata = video.onerror = null;
        if (error) reject(error); else resolve();
      };
      const timeout = setTimeout(() => finish(new Error("Could not open this video.")), 8000);
      video.onloadedmetadata = () => finish();
      video.onerror = () => finish(new Error("Could not open this video."));
      video.src = url;
    });
    return { video, close };
  } catch (error) {
    close();
    throw error;
  }
}

async function inspect(doc: Document, file: File) {
  if (file.size > 100 * 1024 * 1024) throw new Error("Choose a file under 100 MB.");
  if (!/\.gif$/i.test(file.name)) {
    const { video, close } = await openVideo(doc, file);
    try {
      if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0) throw new Error("Could not open this video.");
      return { duration: video.duration };
    } finally { close(); }
  }
  const decoder = openGif(file);
  try {
    await decoder.completed;
    await decoder.tracks.ready;
    const count = decoder.tracks.selectedTrack?.frameCount ?? 0;
    if (count < 2 || count > 600) throw new Error("Choose an animated GIF with 2 to 600 frames.");
    const frames: number[] = [];
    let duration = 0;
    for (let frameIndex = 0; frameIndex < count; frameIndex++) {
      const { image } = await decoder.decode({ frameIndex });
      duration += Math.max(.02, (image.duration ?? 100_000) / 1_000_000);
      image.close();
      frames.push(duration);
    }
    return { duration, frames };
  } finally { decoder.close(); }
}

async function createMedia(doc: Document, entry: CanvasEntry) {
  if (!entry.frames) {
    const { video, close } = await openVideo(doc, entry.file);
    return {
      node: video, close,
      update(time: number, playing: boolean, wrapped: boolean) {
        if (wrapped || Math.abs(video.currentTime - time) > (playing ? .14 : .02)) video.currentTime = time;
        if (playing && video.paused) void video.play().catch(() => {});
        else if (!playing && !video.paused) video.pause();
      },
    };
  }
  const frames = entry.frames;
  const decoder = openGif(entry.file);
  const canvas = doc.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  let request = -1, shown = -1, decoding = false, disposed = false;
  const paint = async () => {
    if (decoding || request === shown || disposed) return;
    decoding = true;
    const frameIndex = request;
    try {
      const { image } = await decoder.decode({ frameIndex });
      if (!disposed) {
        if (canvas.width !== image.displayWidth || canvas.height !== image.displayHeight) {
          canvas.width = image.displayWidth;
          canvas.height = image.displayHeight;
        }
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0);
      }
      image.close();
    } catch { /* Closing the decoder cancels an in-flight frame. */ }
    finally { shown = frameIndex; decoding = false; }
  };
  return {
    node: canvas, close() { disposed = true; decoder.close(); },
    update(time: number) {
      const index = frames.findIndex(end => end > time);
      request = index < 0 ? frames.length - 1 : index;
      void paint();
    },
  };
}

export function bindLocalCanvas(page: HTMLElement) {
  const doc = page.ownerDocument;
  const win = doc.defaultView!;
  const stage = doc.createElement("div");
  stage.className = "sl-local-canvas-stage";
  stage.setAttribute("aria-hidden", "true");
  stage.hidden = true;
  let generation = 0, frame = 0, media: Awaited<ReturnType<typeof createMedia>> | undefined;
  let editor: HTMLDialogElement | undefined;
  const hide = () => {
    generation++;
    win.cancelAnimationFrame(frame);
    media?.close();
    media = undefined;
    stage.replaceChildren();
    stage.remove();
    stage.hidden = true;
  };
  const eligible = () => page.isConnected && page.classList.contains("Fullscreen") && Fullscreen.CinemaViewOpen && !IsPIP;
  async function refresh() {
    hide();
    const uri = SpotifyPlayer.GetUri();
    const content = page.querySelector(":scope > .ContentBox");
    if (!eligible() || !content || !uri) return;
    const request = generation;
    try {
      const entry: CanvasEntry | undefined = await (await database()).get("tracks", uri);
      if (!entry || request !== generation) return;
      const result = await createMedia(doc, entry);
      if (request !== generation || !eligible() || uri !== SpotifyPlayer.GetUri()) { result.close(); return; }
      media = result;
      stage.append(result.node);
      const lyrics = content.querySelector(":scope > .LyricsContainer");
      content.insertBefore(stage, lyrics);
      let previousTime: number | undefined;
      const tick = () => {
        const position = Spicetify.Player.getProgress() / 1000;
        const elapsed = position - entry.start;
        stage.hidden = elapsed < 0 || !Number.isFinite(elapsed);
        if (stage.hidden) {
          result.update(entry.from, false, false);
          previousTime = undefined;
        } else {
          const time = entry.from + elapsed % (entry.to - entry.from);
          result.update(time, Spicetify.Player.isPlaying(), previousTime !== undefined && time < previousTime);
          previousTime = time;
        }
        frame = win.requestAnimationFrame(tick);
      };
      tick();
    } catch { /* Fall back to the current background if the local file cannot play. */ }
  }
  const changed = Global.Event.listen("playback:songchange", () => { void refresh(); });
  const observer = new MutationObserver(() => {
    const next = eligible();
    if (next !== inCinema) { inCinema = next; void refresh(); }
  });
  let inCinema = eligible();
  observer.observe(page, { attributes: true, attributeFilter: ["class"] });
  if (inCinema) void refresh();
  return {
    async open() {
      const uri = SpotifyPlayer.GetUri();
      if (!uri || editor?.open) return;
      editor = editCanvas(doc, uri, () => { editor = undefined; }, () => { void refresh(); });
    },
    destroy() {
      observer.disconnect();
      Global.Event.unListen(changed);
      editor?.close();
      hide();
    },
  };
}

function editCanvas(doc: Document, uri: string, onClose: () => void, refresh: () => void) {
  const t = (text: string) => translateUi(text, $uiLanguage.get());
  const previous = doc.activeElement as HTMLElement | null;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
    const el = doc.createElement(tag);
    if (text) el.textContent = t(text);
    return el;
  };
  const root = make("dialog");
  root.className = "vv-review-dialog sl-local-canvas-editor";
  root.dataset.i18nIgnore = "";
  const header = make("header");
  const title = make("h2", "Custom Canvas");
  title.id = "sl-local-canvas-title";
  root.setAttribute("aria-labelledby", title.id);
  const close = make("button", "Close");
  close.onclick = () => root.close();
  header.append(title, close);
  const track = make("p");
  track.textContent = SpotifyPlayer.GetName() ?? uri;
  const form = make("form");
  const file = make("input");
  file.type = "file";
  file.accept = ".mp4,.webm,.gif";
  const fileLabel = make("label", "Video or animated GIF");
  fileLabel.append(file);
  const timings = make("div");
  timings.className = "sl-local-canvas-times";
  const trackSeconds = SpotifyPlayer.GetDuration() / 1000;
  const number = (label: string, max?: number) => {
    const input = make("input");
    input.type = "number";
    input.min = "0";
    input.step = "any";
    input.required = true;
    if (max && Number.isFinite(max)) input.max = String(max);
    const field = make("label", label);
    field.append(input);
    timings.append(field);
    return input;
  };
  const start = number("Start in song (s)", trackSeconds);
  const from = number("Loop from (s)");
  const to = number("Loop to (s)");
  start.value = from.value = "0";
  const status = make("p");
  status.role = "status";
  const actions = make("footer");
  const remove = make("button", "Remove Canvas");
  remove.type = "button";
  const save = make("button", "Save Canvas");
  save.type = "submit";
  actions.append(remove, save);
  form.append(fileLabel, timings, status, actions);
  root.append(header, track, form);
  doc.body.append(root);
  root.showModal();
  root.addEventListener("close", () => { root.remove(); onClose(); previous?.focus(); }, { once: true });

  let stored: CanvasEntry | undefined;
  let selected: Pick<CanvasEntry, "file" | "duration" | "frames"> | undefined;
  const busy = (value: boolean) => {
    file.disabled = value;
    save.disabled = value || !selected;
    remove.disabled = value || !stored;
  };
  busy(true);
  void database().then(db => db.get("tracks", uri)).then((entry?: CanvasEntry) => {
    stored = entry;
    selected = entry;
    if (!entry) return;
    start.value = String(entry.start);
    from.value = String(entry.from);
    to.value = String(entry.to);
    status.textContent = entry.file.name;
  }).catch(() => { status.textContent = t("Canvas storage is unavailable."); }).finally(() => busy(false));
  file.onchange = async () => {
    const candidate = file.files?.[0];
    if (!candidate) return;
    busy(true);
    try {
      selected = { file: candidate, ...await inspect(doc, candidate) };
      from.value = "0";
      to.value = String(selected.duration);
      status.textContent = candidate.name;
    } catch (error) {
      file.value = "";
      status.textContent = t((error as Error).message);
    } finally { busy(false); }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (!selected) return;
    const bounds = { start: start.valueAsNumber, from: from.valueAsNumber, to: to.valueAsNumber };
    if (bounds.from >= bounds.to || bounds.to > selected.duration) {
      status.textContent = t("Set loop points within the file, with the end after the start.");
      return;
    }
    busy(true);
    try {
      await (await database()).put("tracks", { ...selected, ...bounds }, uri);
      refresh();
      root.close();
    } catch { status.textContent = t("Could not save the Canvas."); }
    finally { busy(false); }
  };
  remove.onclick = async () => {
    busy(true);
    try {
      await (await database()).delete("tracks", uri);
      refresh();
      root.close();
    } catch { status.textContent = t("Could not remove the Canvas."); }
    finally { busy(false); }
  };
  return root;
}
