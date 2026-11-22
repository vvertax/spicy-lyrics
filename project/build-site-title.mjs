import { resolve } from "node:path";
import { build } from "esbuild";

export async function buildSiteTitle(root) {
  // Redirect Spotify-only dependencies to the same isolated environment as the website prototype.
  const boundaries = new Set([
    "src/utils/stores.ts",
    "src/utils/Lyrics/lyrics.ts",
    "src/utils/Lyrics/LyricsVirtualizer.ts",
    "src/utils/experiments.ts",
    "src/utils/Lyrics/Animator/Tuning.ts",
  ].map(path => resolve(root, path)));
  const result = await build({
    absWorkingDir: root,
    entryPoints: ["hosting/title-animation.ts"],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2022",
    minify: true,
    plugins: [{
      name: "site-title-environment",
      setup(builder) {
        builder.onResolve({ filter: /^\./ }, ({ resolveDir, path }) => {
          const source = resolve(resolveDir, path.endsWith(".ts") ? path : path + ".ts");
          if (boundaries.has(source)) return { path: resolve(root, "project/site-title-renderer-host.ts") };
        });
      },
    }],
  });
  return result.outputFiles[0].contents;
}
