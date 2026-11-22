import { persistAtom } from "../../utils/stores.ts";
import { getDisplayedLyrics } from "../../utils/Lyrics/DisplayedLyrics.ts";
import { SpotifyPlayer } from "../Global/SpotifyPlayer.ts";
import { quoteLineText } from "./QuoteText.ts";

const regions = {
  cover: { label: "Cover", selector: ".MediaImageContainer" },
  lyrics: { label: "Lyrics", selector: ".ContentBox > .LyricsContainer" },
  timeline: { label: "Timeline", selector: ".NowBar .Timeline" },
  controls: { label: "Quick lyrics controls", selector: ".sl-fork-controls" },
} as const;

type Region = keyof typeof regions;
type Offset = { x: number; y: number };
type Offsets = Partial<Record<Region, Offset>>;
type Mode = "page" | "cinema";
type Preset = { id: string; name: string; offsets: Offsets };
const entries = Object.keys(regions) as Region[];
const $scenes = persistAtom<{ presets: Preset[]; active: Partial<Record<Mode, string>> }>("sceneLayouts", { presets: [], active: {} });
const sceneMode = (page: HTMLElement): Mode => page.classList.contains("Fullscreen") ? "cinema" : "page";
const bounded = (value: number) => Number.isFinite(value) ? Math.max(-.5, Math.min(.5, value)) : 0;
const keepInside = (offset: number, start: number, size: number, extent: number) =>
  size >= extent ? 0 : Math.max(-start, Math.min(extent - start - size, offset));
const findRegion = (page: HTMLElement, region: Region) => page.querySelector<HTMLElement>(regions[region].selector);

export function bindSceneLayouts(page: HTMLElement) {
  const view = page.ownerDocument.defaultView!;
  const effect = new Map<HTMLElement, Animation | null>();
  let pending = 0;
  let editor: HTMLDialogElement | undefined;
  function clear() {
    for (const [element, animation] of effect) {
      animation?.cancel();
      element.style.removeProperty("--sl-scene-controls-transform");
    }
    effect.clear();
  }
  function apply() {
    clear();
    const scenes = $scenes.get();
    const offsets = scenes.presets.find(preset => preset.id === scenes.active[sceneMode(page)])?.offsets;
    if (!offsets || !page.isConnected) return;
    const bounds = page.getBoundingClientRect();
    for (const region of entries) {
      const offset = offsets[region];
      const element = findRegion(page, region);
      if (!element || !offset || (!offset.x && !offset.y)) continue;
      let x = bounded(offset.x) * bounds.width;
      let y = bounded(offset.y) * bounds.height;
      if (region === "controls") {
        const rect = element.getBoundingClientRect();
        x = keepInside(x, rect.left - bounds.left, rect.width, bounds.width);
        y = keepInside(y, rect.top - bounds.top, rect.height, bounds.height);
      }
      const transform = `translate(${x}px, ${y}px)`;
      if (region === "controls") {
        element.style.setProperty("--sl-scene-controls-transform", transform);
        effect.set(element, null);
      } else {
        const motion = element.animate([{ transform }, { transform }], { duration: 1, fill: "both", composite: "add" });
        motion.pause();
        motion.currentTime = 0;
        effect.set(element, motion);
      }
    }
  }
  const schedule = () => {
    if (pending) return;
    pending = view.requestAnimationFrame(() => { pending = 0; apply(); });
  };
  const resize = new ResizeObserver(schedule);
  const layout = new MutationObserver(schedule);
  resize.observe(page);
  layout.observe(page, { attributes: true, attributeFilter: ["class"] });
  const stop = $scenes.subscribe(schedule);
  return {
    open() {
      if (editor?.open) return;
      const previous = page.ownerDocument.activeElement as HTMLElement | null;
      clear();
      const bounds = page.getBoundingClientRect();
      const positions = new Map(entries.flatMap(region => {
        const rect = findRegion(page, region)?.getBoundingClientRect();
        if (!rect?.width || !rect.height) return [];
        return [[region, {
          x: (rect.left - bounds.left) / bounds.width, y: (rect.top - bounds.top) / bounds.height,
          width: rect.width / bounds.width, height: rect.height / bounds.height,
        }]] as const;
      }));
      apply();
      editor = openSceneEditor(page, positions, () => { editor = undefined; if (previous?.isConnected) previous.focus(); });
    },
    destroy() {
      editor?.close();
      resize.disconnect();
      layout.disconnect();
      stop();
      view.cancelAnimationFrame(pending);
      clear();
    },
  };
}

function openSceneEditor(page: HTMLElement, positions: Map<Region, { x: number; y: number; width: number; height: number }>, onClose: () => void) {
  const doc = page.ownerDocument;
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string) => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  const button = (label: string, action: () => void) => {
    const node = make("button", label);
    node.type = "button";
    node.onclick = action;
    return node;
  };
  const mode = sceneMode(page);
  const root = make("dialog");
  root.className = "vv-review-dialog vv-scene-editor";
  root.setAttribute("aria-label", "Scene designer");
  const header = make("header");
  header.append(make("h2", "Scene designer"), button("Close", () => root.close()));
  const viewLabel = make("p", mode === "cinema" ? "Editing Cinema View" : "Editing the lyrics page");
  const instructions = make("p", "Drag the regions in the preview or move them with the arrow keys.");
  const stage = make("div");
  stage.className = "vv-scene-preview";
  const ratio = Math.max(1, page.clientWidth) / Math.max(1, page.clientHeight);
  stage.style.setProperty("--scene-aspect", String(ratio));
  const state = $scenes.get();
  let selected = state.active[mode] ?? "";
  let draft: Offsets = { ...state.presets.find(preset => preset.id === selected)?.offsets };
  const select = make("select");
  select.setAttribute("aria-label", "Saved scene");
  const name = make("input");
  name.placeholder = "Scene name";
  name.setAttribute("aria-label", "Scene name");
  name.maxLength = 48;
  const status = make("p");
  status.role = "status";
  const content = getDisplayedLyrics(SpotifyPlayer.GetUri())?.Content;
  let sample = "";
  if (Array.isArray(content)) {
    for (const row of content) {
      if (!row || row.Type === "Interlude") continue;
      sample = quoteLineText(row);
      if (sample) break;
    }
  }
  const handles = new Map<Region, HTMLButtonElement>();
  for (const [region, box] of positions) {
    const handle = button(regions[region].label, () => {});
    handle.dataset.region = region;
    handle.style.width = Math.min(100, box.width * 100) + "%";
    handle.style.height = Math.min(100, box.height * 100) + "%";
    const move = (x: number, y: number) => {
      draft[region] = region === "controls"
        ? { x: keepInside(bounded(x), box.x, box.width, 1), y: keepInside(bounded(y), box.y, box.height, 1) }
        : { x: bounded(x), y: bounded(y) };
      render();
    };
    let drag: { id: number; x: number; y: number; offset: Offset } | undefined;
    const offset = () => draft[region] ?? { x: 0, y: 0 };
    handle.onpointerdown = event => {
      if (event.button !== 0 || drag) return;
      handle.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, offset: offset() };
    };
    handle.onpointermove = event => {
      if (drag?.id !== event.pointerId || !stage.clientWidth || !stage.clientHeight) return;
      move(drag.offset.x + (event.clientX - drag.x) / stage.clientWidth, drag.offset.y + (event.clientY - drag.y) / stage.clientHeight);
    };
    handle.onpointerup = event => { if (drag?.id === event.pointerId) drag = undefined; };
    handle.onpointercancel = handle.onlostpointercapture = event => {
      if (drag?.id !== event.pointerId) return;
      move(drag.offset.x, drag.offset.y);
      drag = undefined;
    };
    handle.onkeydown = event => {
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!delta) return;
      event.preventDefault(); event.stopPropagation();
      const step = event.shiftKey ? .05 : .01;
      move(offset().x + delta[0] * step, offset().y + delta[1] * step);
    };
    if (region === "cover") {
      const cover = SpotifyPlayer.GetCover("small")?.replace(/^spotify:image:/, "https://i.scdn.co/image/");
      if (cover) {
        const image = make("img");
        image.src = cover; image.alt = "";
        handle.prepend(image);
      }
    }
    if (region === "lyrics" && sample) {
      const text = make("span", sample.slice(0, 100));
      text.className = "vv-scene-sample";
      text.dataset.i18nIgnore = "";
      text.setAttribute("aria-hidden", "true");
      handle.append(text);
    }
    handles.set(region, handle);
    stage.append(handle);
  }
  function render() {
    for (const [region, handle] of handles) {
      const position = positions.get(region)!;
      handle.style.left = 100 * (position.x + (draft[region]?.x ?? 0)) + "%";
      handle.style.top = 100 * (position.y + (draft[region]?.y ?? 0)) + "%";
    }
  }
  function loadSelection() {
    const presets = $scenes.get().presets;
    select.replaceChildren(make("option", "Default scene"));
    select.options[0].value = "";
    for (const preset of presets) {
      const option = make("option", preset.name);
      option.value = preset.id;
      option.dataset.i18nIgnore = "";
      select.append(option);
    }
    select.value = selected;
    const preset = presets.find(item => item.id === selected);
    draft = { ...preset?.offsets };
    name.value = preset?.name ?? "";
    remove.disabled = !preset;
    render();
  }
  select.onchange = () => { selected = select.value; loadSelection(); };
  const save = (target: Mode) => {
    const current = $scenes.get();
    const title = name.value.trim();
    if (!title && Object.values(draft).some(offset => offset.x || offset.y)) {
      name.focus();
      status.textContent = "Enter a scene name to save this layout.";
      return;
    }
    let presets = current.presets;
    if (title) {
      const existing = presets.find(preset => preset.id === selected && preset.name === title);
      if (!existing && presets.length >= 32) { status.textContent = "Delete a saved scene before adding another."; return; }
      selected = existing?.id ?? crypto.randomUUID();
      presets = [...presets.filter(preset => preset.id !== selected), { id: selected, name: title, offsets: { ...draft } }];
    } else selected = "";
    $scenes.set({ presets, active: { ...current.active, [target]: selected || undefined } });
    loadSelection();
    status.textContent = target === "page" ? "Scene applied to the lyrics page." : "Scene applied to Cinema View.";
  };
  const remove = button("Delete saved scene", () => {
    const current = $scenes.get();
    const active = { ...current.active };
    for (const target of ["page", "cinema"] as const) if (active[target] === selected) delete active[target];
    $scenes.set({ presets: current.presets.filter(preset => preset.id !== selected), active });
    selected = "";
    loadSelection();
  });
  const actions = make("div");
  actions.className = "vv-review-actions";
  actions.append(name, button("Apply to lyrics page", () => save("page")), button("Apply to Cinema View", () => save("cinema")),
    button("Reset layout changes", () => { draft = {}; render(); }), remove);
  root.append(header, viewLabel, instructions, select, stage, actions, status);
  root.addEventListener("close", () => { root.remove(); onClose(); }, { once: true });
  doc.body.append(root);
  loadSelection();
  root.showModal();
  return root;
}
