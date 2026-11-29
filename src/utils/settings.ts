import { settingDestination } from "../components/ReactComponents/SettingsPanel/SettingNavigation.ts";
import { settingsHistory } from "./SettingsHistory.ts";
import React from "react";
import ReactDOM from "react-dom/client";
import { flushSync } from "react-dom";
import { PopupModal } from "../components/Modal.ts";
import SettingsPanel from "../components/ReactComponents/SettingsPanel/index.tsx";
import HiddenSettingsPanel from "../components/ReactComponents/SettingsPanel/HiddenSettingsPanel.tsx";
import AnimatorBehaviorPanel from "../components/ReactComponents/SettingsPanel/AnimatorBehaviorPanel.tsx";
import Fullscreen from "../components/Utils/Fullscreen.ts";
import type { SettingsPanelState } from "../components/ReactComponents/SettingsPanel/index.tsx";
import { $settingsMenuLocation } from "./uiState.ts";
import { $rememberSettingsMenuLocation } from "./stores.ts";
import { $experiment } from "./experiments.ts";

const MODAL_ID = "settingsPanel";
const settingsReturns = new WeakMap<Document, () => () => void>();

/** Capture the current settings location before a subpanel replaces its React root. */
export function getSettingsReturn(targetDocument: Document = PopupModal.ownerDocument): () => void {
  return settingsReturns.get(targetDocument)?.() ?? (() => openSettingsPanel(targetDocument));
}
$experiment("newSettingsDesign").subscribe((enabled) => {
  PopupModal.classList.toggle("Exp_NewSettingsDesign", enabled);
});
type Direction = "forward" | "back";

function renderPanel(targetDocument: Document, element: React.ReactElement, direction?: Direction) {
  const container = targetDocument.createElement("div");
  container.className = direction ? `sl-sp-page sl-sp-page--${direction}` : "sl-sp-page";
  const root = ReactDOM.createRoot(container);
  flushSync(() => root.render(element));
  return { container, root };
}

export function openSettingsPanel(targetDocument: Document = document) {
  settingsHistory.start();
  const rememberedLocation = $rememberSettingsMenuLocation.get()
    ? $settingsMenuLocation.get()
    : { route: "settings" as const, query: "", sectionFilter: "Appearance", scrollTop: 0 };
  let currentState: SettingsPanelState = {
    query: rememberedLocation.query,
    sectionFilter: rememberedLocation.sectionFilter,
    scrollTop: rememberedLocation.scrollTop,
    expandedGroup: "expandedGroup" in rememberedLocation ? rememberedLocation.expandedGroup : undefined,
  };
  let currentRoute = rememberedLocation.route;
  const updateState = (state: SettingsPanelState) => {
    currentState = { ...state, scrollTop: currentState.scrollTop };
  };
  const captureScrollPosition = () => {
    const mainSection = targetDocument.querySelector<HTMLElement>(".slmodal-settingsPanel .sl-modal-main-section");
    const scrollElement = mainSection?.querySelector<HTMLElement>(".sl-sp-settings-scroll");
    if (scrollElement) currentState.scrollTop = scrollElement.scrollTop;
  };
  const saveLocation = () => {
    captureScrollPosition();
    if ($rememberSettingsMenuLocation.get()) {
      $settingsMenuLocation.set({ ...currentState, route: currentRoute });
    }
  };
  let previewEnteredFullscreen = false;
  let removePreviewPositioning: (() => void) | null = null;
  const restorePreview = () => {
    removePreviewPositioning?.();
    removePreviewPositioning = null;
    if (!previewEnteredFullscreen) return;
    previewEnteredFullscreen = false;
    if (Fullscreen.IsOpen) Fullscreen.Toggle(false);
  };
  const closePanel = (root: ReactDOM.Root) => {
    saveLocation();
    root.unmount();
  };
  const createSettingsPanel = () => React.createElement(SettingsPanel, {
    onOpenHiddenSettings: openHiddenSettingsPanel,
    onManageAnimator: openAnimatorBehaviorPanel,
    initialState: currentState,
    onStateChange: updateState,
  });
  const openAnimatorBehaviorPanel = (state: SettingsPanelState = currentState) => {
    currentState = state;
    currentRoute = "animator";
    if (!Fullscreen.IsOpen) { previewEnteredFullscreen = true; Fullscreen.Toggle(false); }
    const { container, root } = renderPanel(targetDocument, React.createElement(AnimatorBehaviorPanel, { onBack: backToSettings, onClose: () => PopupModal.hide(), eventDocument: targetDocument }), "forward");
    PopupModal.transition({ title: "Animator Behavior", content: container, modalId: "animatorPreview", isLarge: false, onClose: () => { saveLocation(); root.unmount(); restorePreview(); } });
    const positionPreview = () => {
      const modal = targetDocument.querySelector<HTMLElement>(".slmodal-animatorPreview");
      const artwork = targetDocument.querySelector<HTMLElement>("#SpicyLyricsPage .NowBar .MediaImageContainer");
      if (!modal || !artwork) return;
      const bounds = artwork.getBoundingClientRect();
      modal.style.setProperty("--animator-preview-center", `${bounds.left + bounds.width / 2}px`);
    };
    const targetWindow = targetDocument.defaultView ?? window;
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(positionPreview);
    let observedArtwork: HTMLElement | null = null;
    const observeArtwork = () => {
      const artwork = targetDocument.querySelector<HTMLElement>("#SpicyLyricsPage .NowBar .MediaImageContainer");
      if (!artwork || artwork === observedArtwork) return;
      resizeObserver?.disconnect();
      resizeObserver?.observe(artwork);
      observedArtwork = artwork;
    };
    const layoutObserver = new MutationObserver(() => { observeArtwork(); positionPreview(); });
    layoutObserver.observe(targetDocument.body, { childList: true, subtree: true });
    observeArtwork();
    targetWindow.addEventListener("resize", positionPreview);
    const timers = [0, 50, 150, 350].map((delay) => targetWindow.setTimeout(() => { observeArtwork(); positionPreview(); }, delay));
    targetWindow.requestAnimationFrame(() => { observeArtwork(); positionPreview(); targetWindow.requestAnimationFrame(positionPreview); });
    removePreviewPositioning = () => { resizeObserver?.disconnect(); layoutObserver.disconnect(); timers.forEach((timer) => targetWindow.clearTimeout(timer)); targetWindow.removeEventListener("resize", positionPreview); };
  };
  const openHiddenSettingsPanel = (animate = true) => {
    captureScrollPosition();
    currentRoute = "hidden";
    const { container, root } = renderPanel(targetDocument, React.createElement(HiddenSettingsPanel, { onBack: backToSettings, onNavigate: (id: string) => { const destination = settingDestination(id); if (!destination) return; currentState = { query: "", sectionFilter: destination.section, scrollTop: 0, targetSettingId: id }; backToSettings(); } }), animate ? "forward" : undefined);
    PopupModal.transition({ title: "Hidden Settings", content: container, modalId: MODAL_ID, onClose: () => closePanel(root) });
  };
  const backToSettings = () => {
    currentRoute = "settings";
    restorePreview();
    const { container, root } = renderPanel(
      targetDocument,
      createSettingsPanel(),
      "back"
    );
    PopupModal.transition({ title: "Settings", content: container, modalId: MODAL_ID, contentScrollTop: currentState.scrollTop, onClose: () => closePanel(root) });
  };

  settingsReturns.set(targetDocument, () => {
    captureScrollPosition();
    const state = { ...currentState };
    return () => { currentState = state; backToSettings(); };
  });

  const { container, root } = renderPanel(
    targetDocument,
    createSettingsPanel()
  );
  PopupModal.display({
    title: "Settings",
    content: container,
    isLarge: true,
    animateOpen: false,
    modalId: MODAL_ID,
    targetDocument,
    onClose: () => closePanel(root),
  });

  if (rememberedLocation.route === "hidden") openHiddenSettingsPanel(false);
  else if (rememberedLocation.route === "animator") openAnimatorBehaviorPanel(currentState);
}

let settingsMenuRegistered = false;

export function registerSettingsMenu(icon: string) {
  if (settingsMenuRegistered) return;
  settingsMenuRegistered = true;
  const name = "Spicy Lyrics Settings";
  const itemId = "SpicyLyricsSettingsMenuItem";
  const profileSelector = '[data-testid="user-widget-link"]';
  const menuSelector = '#context-menu [role="menu"]';
  const rowSelector = ':scope > li[role="presentation"], :scope > [role^="menuitem"]';
  const itemOf = (row: Element) => row.matches('[role^="menuitem"]') ? row : row.querySelector('[role="menuitem"]');

  const syncMenu = () => {
    const profile = document.querySelector<HTMLButtonElement>(profileSelector);
    const owned = document.getElementById(itemId);
    const menu = document.querySelector<HTMLElement>(menuSelector);
    if (profile?.getAttribute("aria-expanded") !== "true" || !menu) {
      owned?.remove();
      return;
    }

    const rows = [...menu.querySelectorAll<HTMLElement>(rowSelector)].filter(row => row !== owned);
    if (owned?.parentElement === menu) return;
    owned?.remove();

    const template = rows.find(row => {
      const item = itemOf(row);
      return item?.getAttribute("role") === "menuitem" && !item.hasAttribute("aria-haspopup");
    });
    const nativeButton = template && itemOf(template);
    if (!template || !nativeButton) return;

    const graphic = document.importNode(new DOMParser().parseFromString(icon, "image/svg+xml").documentElement, true);
    graphic.removeAttribute("id");
    graphic.removeAttribute("class");
    graphic.setAttribute("width", "16");
    graphic.setAttribute("height", "16");
    graphic.setAttribute("fill", "currentColor");
    graphic.setAttribute("aria-hidden", "true");
    let row: HTMLElement;
    let button: HTMLElement;
    if (template === nativeButton) {
      // Encore row: copy the slot wrappers and label classes so it lines up with the native rows.
      row = button = document.createElement("div");
      for (const attr of ["class", "data-encore-id", "data-row-size", "role"]) {
        const value = template.getAttribute(attr);
        if (value !== null) row.setAttribute(attr, value);
      }
      const iconRow = rows.find(candidate => candidate.firstElementChild?.querySelector("svg"));
      const iconSlot = document.createElement("div");
      iconSlot.className = (iconRow ?? template).firstElementChild?.className ?? "";
      iconSlot.append(graphic);
      const textSlot = document.createElement("div");
      textSlot.className = template.children[1]?.className ?? "";
      const label = document.createElement("span");
      const nativeLabel = template.querySelector("span");
      label.className = nativeLabel?.className ?? "encore-text-body-small ellipsis-one-line";
      label.dataset.encoreId = "text";
      label.dir = "auto";
      label.textContent = name;
      textSlot.append(label);
      row.append(iconSlot, textSlot);
    } else {
      row = document.createElement("li");
      row.className = template.className;
      row.setAttribute("role", "presentation");
      button = document.createElement("button");
      (button as HTMLButtonElement).type = "button";
      button.className = nativeButton.className;
      button.setAttribute("role", "menuitem");
      const label = document.createElement("span");
      label.className = "encore-text-body-small ellipsis-one-line";
      label.dir = "auto";
      label.style.flex = "1";
      label.textContent = name;
      button.append(graphic, label);
      row.append(button);
    }
    row.id = itemId;
    button.tabIndex = -1;
    // React Aria keeps the last native row [data-focused] (lit) while ours is hovered; dim it meanwhile.
    button.addEventListener("pointerenter", () => menu.classList.add("SpicyLyricsMenuHover"));
    button.addEventListener("pointerleave", () => menu.classList.remove("SpicyLyricsMenuHover"));
    button.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        button.click();
      }
    });
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      menu.classList.remove("SpicyLyricsMenuHover");
      openSettingsPanel();
      if (profile.getAttribute("aria-expanded") === "true") profile.click();
    });
    const firstNativeRow = rows.find(candidate => itemOf(candidate)?.matches('a[href]'));
    if (firstNativeRow) firstNativeRow.before(row);
    else menu.prepend(row);
  };

  // Spotify replaces menu contents after opening; ignore unrelated lyric mutations.
  new MutationObserver(records => {
    if (records.some(record => {
      const target = record.target;
      if (target instanceof Element && (target.matches(profileSelector) || target.closest("#context-menu"))) return true;
      return [...record.addedNodes, ...record.removedNodes].some(node =>
        node instanceof Element && (node.matches("#context-menu") || node.querySelector("#context-menu"))
      );
    })) syncMenu();
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-expanded"] });
  syncMenu();
}
