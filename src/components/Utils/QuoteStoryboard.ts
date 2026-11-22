import type { QuoteCardOptions, QuoteTemplate } from "./QuoteCardRenderer.ts";
import type { QuoteVideoClip, QuoteVideoTiming } from "./QuoteVideo.ts";
import { VIDEO_QUOTE_FRAMES, type QuoteVideoLayout, type VideoQuoteFormat } from "./QuoteVideoLayout.ts";
import { prepareQuoteVideo } from "./QuoteVideoScene.ts";

type Background = "inherit" | "cover" | "palette";
type Shot = { at: number; template: QuoteTemplate; background: Background };
const crossfadeMs = 300;
const shotLimit = 5;

export function prepareQuoteStoryboard(
  ctx: CanvasRenderingContext2D, clip: QuoteVideoClip, range: QuoteVideoTiming, options: QuoteCardOptions,
  ratio: VideoQuoteFormat, layout: (template?: QuoteTemplate) => QuoteVideoLayout, scale: number, shots: readonly Shot[],
) {
  if (!shots.length) return prepareQuoteVideo(ctx, clip, options, ratio, layout(), scale);
  const doc = ctx.canvas.ownerDocument;
  const frames = new Map<string, { canvas: HTMLCanvasElement; scene: NonNullable<ReturnType<typeof prepareQuoteVideo>> }>();
  const { width, height } = VIDEO_QUOTE_FRAMES[ratio];
  const frameFor = (shot: Shot) => {
    const key = shot.template + "/" + shot.background;
    const previous = frames.get(key);
    if (previous) return previous;
    const canvas = doc.createElement("canvas");
    const renderer = canvas.getContext("2d");
    if (!renderer) return null;
    const scene = prepareQuoteVideo(renderer, clip, {
      ...options, template: shot.template,
      artworkBackground: shot.background === "inherit" ? options.artworkBackground : shot.background === "cover",
    }, ratio, layout(shot.template), scale);
    if (!scene) return null;
    const frame = { canvas, scene };
    frames.set(key, frame);
    return frame;
  };
  const timeline = [{ at: 0, template: options.template, background: "inherit" as const }, ...shots].map(shot => ({
    ...shot, frame: frameFor(shot),
  }));
  const destroy = () => {
    for (const frame of frames.values()) {
      frame.scene.destroy();
      frame.canvas.width = frame.canvas.height = 0;
    }
    frames.clear();
  };
  if (timeline.some(shot => !shot.frame)) { destroy(); return null; }
  ctx.canvas.width = width * scale;
  ctx.canvas.height = height * scale;
  return {
    draw(time: number) {
      const elapsed = time - range.start;
      let index = 0;
      while (index + 1 < timeline.length && timeline[index + 1].at <= elapsed) index++;
      const shot = timeline[index];
      const source = timeline[Math.max(0, index - 1)].frame!;
      const target = shot.frame!;
      const duration = Math.min(crossfadeMs,
        (timeline[index + 1]?.at ?? range.end - range.start) - shot.at);
      const progress = index && source !== target ? Math.min(1, (elapsed - shot.at) / Math.max(1, duration)) : 1;
      if (progress < 1) {
        source.scene.draw(time);
        ctx.drawImage(source.canvas, 0, 0);
      }
      target.scene.draw(time);
      ctx.save();
      ctx.globalAlpha = progress;
      ctx.drawImage(target.canvas, 0, 0);
      ctx.restore();
    },
    destroy,
  };
}

export function createQuoteStoryboard(
  doc: Document,
  templates: HTMLSelectElement,
  changed: (elapsed: number) => void,
  seek: (elapsed: number) => void,
) {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const option = (value: string, text: string) => {
    const node = make("option", text);
    node.value = value;
    return node;
  };
  const label = (text: string, control: HTMLElement) => {
    const node = make("label", text);
    node.append(control);
    return node;
  };
  const button = (text: string, action: () => void) => {
    const node = make("button", text);
    node.type = "button";
    node.onclick = action;
    return node;
  };
  const editor = make("details");
  editor.className = "vv-quote-storyboard";
  editor.append(make("summary", "Video storyboard"));
  const playhead = make("input");
  playhead.type = "range"; playhead.min = "0"; playhead.step = "1";
  playhead.value = "0";
  const position = make("output");
  position.dataset.i18nIgnore = "";
  const markers = make("div");
  markers.className = "vv-quote-shot-markers";
  const rows = make("div");
  const shots: Shot[] = [];
  let duration = 0;
  let cursor = 0;
  let art = false;
  const setCursor = (elapsed: number) => {
    cursor = Math.min(duration, Math.max(0, elapsed));
    playhead.value = String(cursor);
    position.value = (cursor / 1000).toFixed(2) + " s";
  };
  const activeShots = () => shots.filter(shot => shot.at < duration)
    .sort((left, right) => left.at - right.at)
    .map(shot => ({ ...shot, background: !art && shot.background === "cover" ? "inherit" as const : shot.background }));
  const notify = (elapsed: number) => {
    setCursor(elapsed);
    changed(cursor);
  };
  const add = button("Add scene change", () => {
    const end = duration - 1;
    const at = Math.min(end, Math.max(1, cursor || Math.round(duration / 2)));
    if (at < 1 || shots.length >= shotLimit) return;
    const preset = templates.value as QuoteTemplate;
    const existing = shots.find(shot => shot.at === at);
    if (!existing) {
      const next = Array.from(templates.options).find(entry => entry.value !== preset)?.value as QuoteTemplate | undefined;
      shots.push({ at, template: next ?? preset, background: "inherit" });
    }
    render();
    notify(at);
  });
  function render() {
    rows.replaceChildren();
    markers.replaceChildren();
    add.disabled = duration < 2 || shots.length >= shotLimit;
    const points = [...shots].sort((left, right) => left.at - right.at);
    for (const shot of points) {
      if (shot.at < duration) {
        const mark = button(String(markers.children.length + 1), () => { setCursor(shot.at); seek(cursor); });
        mark.title = (shot.at / 1000).toFixed(2) + " s";
        mark.style.left = 100 * shot.at / duration + "%";
        markers.append(mark);
      }
      const row = make("div");
      row.className = "vv-quote-shot";
      const at = make("input");
      at.type = "number"; at.min = ".001"; at.max = String((duration - 1) / 1000); at.step = ".001";
      at.value = String(shot.at / 1000);
      const template = make("select");
      for (const entry of templates.options) template.append(entry.cloneNode(true));
      template.value = shot.template;
      const background = make("select");
      background.append(option("inherit", "Use clip background"), option("cover", "Cover art as background"), option("palette", "Palette background"));
      background.value = shot.background;
      background.options[1].disabled = !art;
      at.onchange = () => {
        const time = Math.round(at.valueAsNumber * 1000);
        if (time > 0 && time < duration && !shots.some(other => other !== shot && other.at === time)) {
          shot.at = time;
          render();
        }
        at.value = String(shot.at / 1000);
        notify(shot.at);
      };
      template.onchange = () => { shot.template = template.value as QuoteTemplate; notify(shot.at); };
      background.onchange = () => { shot.background = background.value as Background; notify(shot.at); };
      const preview = button("Preview scene change", () => { setCursor(shot.at + crossfadeMs); seek(cursor); });
      const remove = button("Remove scene change", () => {
        shots.splice(shots.indexOf(shot), 1);
        render();
        notify(cursor);
      });
      row.append(label("Time in clip (seconds)", at), label("Composition", template), label("Background", background), preview, remove);
      if (shot.at >= duration) row.append(make("small", "Outside the selected clip"));
      rows.append(row);
    }
  }
  playhead.oninput = () => { setCursor(playhead.valueAsNumber); seek(cursor); };
  editor.append(label("Storyboard playhead", playhead), markers, position, add, rows);
  return {
    editor,
    position: () => cursor,
    setPosition: setCursor,
    configure(video: boolean, nextDuration: number, hasArt: boolean) {
      editor.hidden = !video || nextDuration < 2;
      if (duration === nextDuration && art === hasArt) return;
      duration = nextDuration;
      art = hasArt;
      playhead.max = String(duration);
      setCursor(cursor);
      render();
    },
    shots: activeShots,
  };
}
