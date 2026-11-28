import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const { outputFiles } = await build({
  stdin: { contents: 'export * from "./src/utils/CustomPalette.ts"; export * from "./src/components/Utils/QuoteVideoLayout.ts";', resolveDir: process.cwd() },
  bundle: true, write: false, format: "esm", platform: "node",
});
const { customPalette, normalizePaletteHex, paletteContrast, paletteHexToHsv, paletteHsvToHex, VIDEO_QUOTE_FRAMES, defaultVideoLayout, resolveVideoLayout } = await import(
  "data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64")
);

test("a single HEX produces deterministic, legible colors in both schemes", () => {
  assert.equal(normalizePaletteHex(" 82fA19 "), "#82FA19");
  assert.equal(normalizePaletteHex("#F02"), null);
  assert.equal(normalizePaletteHex("#123456;"), null);
  for (const hex of ["#010101", "#FEFEFE", "#0000FF", "#FF00FF", "#FF0000", "#00FF00", "#664B86", "#71A5F9"]) {
    for (const mode of ["dark", "light"]) {
      const palette = customPalette(hex, undefined, undefined, mode);
      assert.equal(palette.scheme, mode);
      assert.deepEqual(palette, customPalette(hex.toLowerCase(), undefined, undefined, mode));
      const r = palette.roles;
      for (const bg of [r.surface, r.container, r["container-high"], r.tonal]) {
        assert.ok(paletteContrast(r.text, bg) >= 4.5);
        assert.ok(paletteContrast(r.muted, bg) >= 4.5);
        assert.ok(paletteContrast(r.outline, bg) >= 3);
      }
      assert.ok(paletteContrast(r["on-primary"], r.primary) >= 4.5);
      assert.ok(paletteContrast(r.divider, r.container) < paletteContrast(r.outline, r.container));
    }
  }
  const { roles } = customPalette("#71A5F9");
  assert.ok(roles.tonal[2] - roles.tonal[0] > 20);
});

test("cover palettes retain the artwork hue on dark surfaces without sacrificing contrast", () => {
  const { roles } = customPalette("#4B5387", null);
  for (const role of ["surface", "container", "container-high", "tonal"]) {
    assert.ok(roles[role][2] - roles[role][0] >= 30, role);
    assert.ok(paletteContrast(roles.text, roles[role]) >= 4.5, role);
    assert.ok(paletteContrast(roles.muted, roles[role]) >= 4.5, role);
    assert.ok(paletteContrast(roles.primary, roles[role]) >= 4.5, role);
  }
  assert.ok(paletteContrast(roles["on-primary"], roles.primary) >= 4.5);
  assert.ok(roles.primary[2] - roles.primary[0] >= 60);
  const muted = customPalette("#4B5387", null, "muted").roles;
  for (const role of ["surface", "container", "container-high", "tonal"]) {
    assert.ok(muted[role][2] > muted[role][0], role);
    assert.ok(muted[role][2] - muted[role][0] < roles[role][2] - roles[role][0], role);
    assert.ok(paletteContrast(muted.primary, muted[role]) >= 4.5, role);
  }
  assert.ok(muted.primary[2] - muted.primary[0] < roles.primary[2] - roles.primary[0]);
  const mixed = customPalette("#4B5387", "#995524").roles.surface;
  assert.ok(mixed[2] > mixed[0]);
  const monochrome = customPalette("#FFFFFF", null).roles;
  assert.equal(new Set(monochrome.surface).size, 1);
  assert.ok(paletteContrast(monochrome.muted, monochrome.tonal) >= 4.5);
  const lightVivid = customPalette("#4B5387", null, "vivid", "light").roles;
  const lightMuted = customPalette("#4B5387", null, "muted", "light").roles;
  assert.ok(lightVivid.surface.every(channel => channel > 200));
  assert.ok(lightVivid.surface[2] - lightVivid.surface[0] > lightMuted.surface[2] - lightMuted.surface[0]);
  assert.ok(paletteContrast(lightVivid.primary, lightVivid.tonal) >= 4.5);
});

test("picker preserves a saved HEX across RGB and HSV and keeps the chosen hue on gray", () => {
  for (const hex of ["#611300", "#FA4937", "#71A5F9", "#804080", "#00FF42", "#A0A0A0", "#000000", "#FFFFFF"]) {
    assert.equal(paletteHsvToHex(paletteHexToHsv(hex)), hex);
  }
  assert.deepEqual(paletteHexToHsv("#000000", 177), { hue: 177, saturation: 0, value: 0 });
  assert.equal(paletteHsvToHex({ hue: 120, saturation: 1, value: 1 }), "#00FF00");
});

test("each video composition can be moved within its own export frame", () => {
  for (const [format, frame] of Object.entries(VIDEO_QUOTE_FRAMES)) {
    for (const template of ["classic", "cover-top", "poster", "type"]) {
      for (const art of [true, false]) {
        const base = defaultVideoLayout(format, template, art);
        assert.deepEqual(resolveVideoLayout(format, base, {}), base);
        const moved = resolveVideoLayout(format, base, {
          cover: { x: 9000, y: -9999 }, title: { x: -9999, y: 9999 }, lyrics: { x: -9999, y: -9999 },
        });
        for (const box of [moved.cover, moved.title, moved.lyrics]) {
          assert.ok(box.x >= 0 && box.x + box.width <= frame.width);
          assert.ok(box.y >= 0 && box.y + box.height <= frame.height);
        }
        assert.equal(moved.lyrics.focus - moved.lyrics.y, base.lyrics.focus - base.lyrics.y);
      }
    }
  }
});

test("video layout zoom scales each region and keeps the result inside the frame", () => {
  const base = defaultVideoLayout("9:16", "classic", true);
  const zoomed = resolveVideoLayout("9:16", base, {
    cover: { x: 0, y: 0, scale: 1.5 }, title: { x: 0, y: 0, scale: 1.5 },
    lyrics: { x: 0, y: 0, scale: .5 },
  });
  assert.equal(zoomed.cover.width, base.cover.width * 1.5);
  assert.equal(zoomed.cover.x + zoomed.cover.width / 2, base.cover.x + base.cover.width / 2);
  assert.equal(zoomed.title.scale, 1.5);
  assert.equal(zoomed.title.x + zoomed.title.width, VIDEO_QUOTE_FRAMES["9:16"].width);
  assert.equal(zoomed.fontSize, base.fontSize / 2);
  assert.equal(zoomed.lyrics.focus - zoomed.lyrics.y, (base.lyrics.focus - base.lyrics.y) / 2);
  const poster = defaultVideoLayout("16:9", "poster", true);
  const classic = defaultVideoLayout("16:9", "classic", true);
  assert.ok(poster.cover.height > classic.cover.height * 1.8);
  assert.ok(poster.title.scale > classic.title.scale);
  assert.ok(poster.lyrics.x + poster.lyrics.width < poster.cover.x);
  const clamped = resolveVideoLayout("16:9", poster, {
    cover: { x: 9000, y: -9999, scale: 100 },
  }).cover;
  assert.ok(Math.abs(clamped.width / clamped.height - poster.cover.width / poster.cover.height) < 1e-9);
  assert.equal(clamped.x + clamped.width, VIDEO_QUOTE_FRAMES["16:9"].width);
  assert.equal(clamped.y, 0);
});
