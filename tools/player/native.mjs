import assert from "node:assert/strict";
import { constants, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { requirePlain, sha } from "../../.pi/lib/mod-artifacts.ts";
import { buildTml, prepare } from "../../.pi/lib/tml-build.ts";

const sourceDir = fileURLToPath(new URL("./LabPlayer/", import.meta.url));
const helper = "LabPlayer";

export async function generate({ tmlDir, target, input, outputPath, signal, tempDir }) {
  assert.notEqual(target?.name, helper, "The target mod name conflicts with the player helper");
  const root = mkdtempSync(join(tempDir, "tml-player-"));
  try {
    tmlDir = resolve(tmlDir);
    const built = await buildTml({ tmlDir, sourceDir, root: join(root, "build"), signal });
    const ctx = prepare(tmlDir, join(root, "run"), signal);
    copyFileSync(built.artifact, join(ctx.mods, helper + ".tmod"), constants.COPYFILE_EXCL);
    const enabled = [helper];
    if (target) {
      const copied = join(ctx.mods, target.name + ".tmod");
      copyFileSync(target.artifact, copied, constants.COPYFILE_EXCL);
      assert.equal(sha(copied), target.artifactHash, "Target package changed");
      enabled.push(target.name);
    }
    const request = join(ctx.save, "player-request.json");
    const result = join(ctx.save, "player-result.json");
    const savePath = join(ctx.save, "player.plr");
    writeFileSync(join(ctx.mods, "enabled.json"), JSON.stringify(enabled));
    writeFileSync(request, JSON.stringify({ ...input, outputPath: savePath, targetMod: target?.name }));
    Object.assign(ctx.env, {
      TML_PLAYER_ROOT: ctx.save,
      TML_PLAYER_REQUEST: request,
      TML_PLAYER_RESULT: result,
    });
    let runError;
    try {
      await ctx.run(["-nosteam", "-skipselect"], undefined, 30_000);
    } catch (error) {
      runError = error;
    }
    signal?.throwIfAborted();
    let report;
    try {
      report = JSON.parse(readFileSync(result, "utf8"));
    } catch (error) {
      throw runError ?? new Error("Player helper did not return a result", { cause: error });
    }
    assert.ok(report.ok === true, report.error || "Player helper failed");
    if (runError) throw runError;
    assert.ok(report.observed && typeof report.observed === "object", "Missing verified player summary");
    for (const name of ["player.plr", "player.tplr"]) {
      const path = join(ctx.save, name);
      const stat = requirePlain(path);
      assert.ok(stat?.isFile() && stat.size > 0, "Missing or empty " + name);
      copyFileSync(path, join(dirname(outputPath), name), constants.COPYFILE_EXCL);
    }
    return report.observed;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
