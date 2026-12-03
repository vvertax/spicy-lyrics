import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

test("snow keeps its canvases and particle positions across window visibility changes", async () => {
  const frames = new Set();
  const visibility = new Set();
  const observers = [];
  const draws = [];
  const doc = { hidden: false, createElement: () => element() };
  const win = { document: doc, closed: false, devicePixelRatio: 1 };
  doc.defaultView = win;

  function element() {
    const classes = new Set();
    const gradient = () => ({ addColorStop() {} });
    const ctx = {
      createRadialGradient: gradient, fillRect() {}, setTransform() {}, clearRect() {},
      drawImage(_sprite, x, y) { draws.push([x, y]); },
    };
    return {
      ownerDocument: doc, isConnected: true, parentElement: null, children: [],
      setAttribute() {},
      classList: {
        add: value => classes.add(value),
        remove: value => classes.delete(value),
        contains: value => classes.has(value),
        toggle(value, on) { if (on) classes.add(value); else classes.delete(value); },
      },
      getContext: type => type === "2d" ? ctx : null,
      getBoundingClientRect: () => ({ left: 0, top: 0 }),
      querySelectorAll: () => [],
      prepend(child) { this.children.unshift(child); child.parentElement = this; },
      append(...children) { for (const child of children) this.prepend(child); },
      remove() {
        const siblings = this.parentElement.children;
        siblings.splice(siblings.indexOf(this), 1);
        this.parentElement = null;
        this.isConnected = false;
      },
    };
  }

  const page = element();
  const content = element();
  const sidebar = element();
  doc.body = element();
  doc.createRange = () => ({});
  doc.querySelector = () => sidebar;
  page.querySelector = () => content;
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  globalThis.ResizeObserver = class {
    constructor(resize) { this.resize = resize; observers.push(this); }
    observe() {}
    disconnect() {}
  };
  globalThis.__winterVisibility = { page, frames, visibility };

  const atom = value => ({ get: () => value, listen() {} });
  globalThis.__winterVisibility.atom = atom;
  const stubs = {
    "Global.ts": "export default { Event: { listen() {} } };",
    "SpotifyPlayer.ts": `
      export const SpotifyPlayer = {
        GetContentType: () => "track", GetName: () => "Winter Wonderland",
        GetUri: () => "spotify:track:winter", GetId: () => "winter", GetAlbumName: () => "",
      };
    `,
    "PageView.ts": "export const PageContainer = globalThis.__winterVisibility.page;",
    "Fullscreen.ts": "export default { IsOpen: false };",
    "WindowActivity.ts": `
      export const isWindowVisible = win => !win.closed && !win.document.hidden;
      export const observeLyricsVisibility = listener => globalThis.__winterVisibility.visibility.add(listener);
    `,
    "AnimationFrameLoop.ts": `
      export function onAnimationFrame(callback) {
        const frames = globalThis.__winterVisibility.frames;
        frames.add(callback);
        return () => frames.delete(callback);
      }
    `,
    "stores.ts": `
      const { atom } = globalThis.__winterVisibility;
      export const $backgroundStyle = atom("dynamic"), $showNpvDynamicBg = atom(true);
    `,
    "dynamicBackground.ts": 'export const getBackgroundStyle = () => "dynamic", getAudioAnalysisForTrack = async () => null;',
    "WinterTracks.ts": "export const $winterAnswers = { listen() {} }, IsOnWinterList = () => false;",
    "WinterSettings.ts": `
      const { atom } = globalThis.__winterVisibility;
      export const getSnowWhen = () => "winter";
      export const $winterAvailable = atom(true), $snowWhen = atom("winter");
      export const $snowAlways = atom(false), $snowAmount = atom(100), $snowFrost = atom(false);
      export const $snowReactsToMusic = atom(false), $winterReducedMotion = atom(false), $frostedLyrics = atom(true);
    `,
  };
  const { outputFiles } = await build({
    stdin: {
      contents: "export * from './src/components/DynamicBG/Seasonal/WinterSnow.ts'; export * from './src/components/DynamicBG/Seasonal/WinterPage.ts';",
      resolveDir: process.cwd(),
    },
    bundle: true, write: false, format: "esm", platform: "node",
    plugins: [{
      name: "winter-visibility-fixtures",
      setup(plugin) {
        plugin.onResolve({ filter: /\.ts$/ }, args => {
          const name = args.path.split("/").pop();
          if (stubs[name]) return { path: name, namespace: "fixture" };
        });
        plugin.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ contents: stubs[args.path] }));
      },
    }],
  });
  const api = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString("base64")}`);
  const setHidden = hidden => {
    doc.hidden = hidden;
    for (const listener of visibility) listener();
  };
  const paint = timestamp => {
    draws.length = 0;
    for (const callback of frames) callback(timestamp);
    return [...draws];
  };

  try {
    api.UpdateWinterSnow();
    api.UpdateWinterPage();
    const [pageLayer] = content.children;
    const [sidebarLayer] = sidebar.children;
    const size = { contentRect: { width: 400, height: 300 } };
    for (const observer of observers) observer.resize([size]);
    const first = paint(16);
    assert.ok(first.length > 0);

    setHidden(true);
    assert.equal(frames.size, 0);
    assert.equal(content.children[0], pageLayer);
    assert.equal(sidebar.children[0], sidebarLayer);
    assert.equal(pageLayer.classList.contains("Visible"), true);
    assert.equal(page.classList.contains("WinterFrostedLyrics"), true);
    assert.deepEqual(paint(30_000), []);

    setHidden(false);
    assert.equal(frames.size, 1);
    assert.equal(content.children[0], pageLayer);
    assert.equal(sidebar.children[0], sidebarLayer);
    assert.equal(observers.length, 2);
    assert.deepEqual(paint(30_016), first);
    assert.notDeepEqual(paint(30_032), first);
  } finally {
    setHidden(true);
  }
});
