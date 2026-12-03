import { test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

test("Quick Check releases the current song and opens its card on the next song", async () => {
  const ui = { required: false, panes: 0, shown: 0, placed: 0 };
  globalThis.quickCheckFixture = ui;
  globalThis.document = {};
  const first = "spotify:track:first";
  const next = "spotify:track:next";
  globalThis.Spicetify = { Player: { data: { item: { uri: first } } } };
  const stubs = {
    "Global.ts": "export default { Event: { evoke() {} } };",
    "PageView.ts": "const host = { clientWidth: 480 }; export const PageContainer = { querySelector: () => host };",
    "EdgeService.ts": "export function EdgeIntake() { throw Error('Unexpected request'); }",
    "Query.ts": "export function Query() { throw Error('Unexpected request'); }",
    "Logger.ts": "export default class { info() {} warn() {} debug() {} }",
    "remoteConfig.ts": "export const getRemoteConfig = () => ({ client_requirements: { bt: quickCheckFixture.required }, clientChecks: { noticeDelayMs: 1, silentWaitMs: 250, runTimeoutMs: 2500 } });",
    "SessionManager/index.ts": "export const sessionManager = {};",
    "SessionManager/state.ts": "export const getTk = () => 'fixture-session';",
    "card.ts": "export class CheckCard { connected = true; constructor(host) { this.host = host; } notice() { quickCheckFixture.shown++; } show() { quickCheckFixture.shown++; } sizeSlot() {} destroy() {} }",
    "pane.ts": "export const PaneOp = { Hold: 5 }; export const paneSize = () => ({}); export class Pane { constructor(_, handle) { quickCheckFixture.panes++; quickCheckFixture.handle = handle; } home() {} setCompact() {} keepVisible() {} show() { quickCheckFixture.placed++; } destroy() {} }",
  };
  const { outputFiles } = await build({
    entryPoints: ["src/utils/ClientCheck/index.ts"], bundle: true, write: false, format: "esm", platform: "node",
    plugins: [{
      name: "quick-check-fixtures",
      setup(builder) {
        builder.onResolve({ filter: /\.ts$/ }, ({ path }) => {
          const key = path.includes("SessionManager/") ? path.split("/").slice(-2).join("/") : path.split("/").at(-1);
          if (stubs[key]) return { path: key, namespace: "fixture" };
        });
        builder.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: stubs[path] }));
      },
    }],
  });
  const url = "data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64");
  const { ClientCheckNudge, ClientCheckYield, WaitForClientCheck, ClientCheckClose, DescribeClientCheck } = await import(url);
  ClientCheckNudge();
  assert.equal(DescribeClientCheck(), "not required, no pass");
  ui.required = true;
  ClientCheckNudge();
  for (let i = 0; i < 80 && ui.panes === 0; i++) await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(ui.panes, 1);
  assert.equal(ui.shown, 0);
  const pending = WaitForClientCheck(first);
  try {
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(ui.panes, 1);
    assert.equal(ui.shown, 0);
    assert.equal(ui.placed, 0);
    ui.handle(5);
    assert.deepEqual(await pending, {});
    assert.equal(ui.shown, 0);
    assert.match(DescribeClientCheck(), /last: needs a click/);
    ClientCheckYield(first);
    assert.equal(ui.panes, 1);
    Spicetify.Player.data.item.uri = next;
    ClientCheckYield(next);
    for (let i = 0; i < 80 && ui.panes < 2; i++) await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(ui.panes, 2);
    ui.handle(5);
    assert.equal(ui.shown, 1);
    assert.equal(ui.placed, 1);
  } finally {
    ClientCheckClose();
    await pending;
  }
});
