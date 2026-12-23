import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildTml, prepare } from "../../.pi/lib/tml-build.ts";
import {
  project,
  requirePlain,
  verified,
} from "../../.pi/lib/mod-artifacts.ts";

export async function collect(
  tmlDir: string,
  root: string,
  target?: { name: string; artifact: string },
) {
  const src = join(import.meta.dirname, "../../scripts/GameTables");
  const probe = await buildTml({
    tmlDir,
    sourceDir: src,
    prepareSource(stage) {
      copyFileSync(
        join(import.meta.dirname, "LabEdit", "FurnitureRecords.cs"),
        join(stage, "FurnitureRecords.cs"),
      );
    },
    root: join(root, "build"),
  });
  const ctx = prepare(tmlDir, join(root, "read"));
  copyFileSync(probe.artifact, join(ctx.mods, "GameTables.tmod"));
  const enabled = ["GameTables"];
  if (target) {
    copyFileSync(target.artifact, join(ctx.mods, target.name + ".tmod"));
    enabled.push(target.name);
  }
  ctx.env.TERRA_TABLE_MOD = target?.name ?? "";
  writeFileSync(join(ctx.mods, "enabled.json"), JSON.stringify(enabled));
  ctx.env.TERRA_TABLE_ROOT = ctx.save;
  await ctx.run(["-modpath", ctx.mods, "-ip", "127.0.0.1", "-noupnp"]);
  return {
    ...JSON.parse(readFileSync(join(ctx.save, "tables.json"), "utf8")),
    loader: probe.version,
  };
}

export function renderObjects(objects: Record<string, { styles: unknown[] }>) {
  const entries = Object.entries(objects);
  const blocks = entries.map(([key, { styles, ...fields }]) => {
    const lines = Object.entries(fields).map(
      ([name, value]) =>
        `    ${JSON.stringify(name)}: ${JSON.stringify(value)},`,
    );
    return [
      `  ${JSON.stringify(key)}: {`,
      ...lines,
      '    "styles": [',
      styles.map((style) => "      " + JSON.stringify(style)).join(",\n"),
      "    ]",
      "  }",
    ].join("\n");
  });
  return "{\n" + blocks.join(",\n") + "\n}\n";
}

if (import.meta.main) {
  const dir = project(process.cwd(), process.argv[2]);
  const target = await verified(dir);
  const preview = join(dir, ".preview");
  const file = join(preview, "tile-objects.json");
  requirePlain(preview);
  requirePlain(file);
  const root = realpathSync(mkdtempSync(join(tmpdir(), "tile-objects-")));
  try {
    const { tileObjects } = await collect(target.tmlDir, root, target);
    mkdirSync(preview, { recursive: true });
    writeFileSync(file, renderObjects(tileObjects));
    console.log(file);
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  }
}
