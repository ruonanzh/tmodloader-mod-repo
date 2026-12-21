import { realpathSync } from "node:fs";
import { basename, dirname, relative, resolve } from "node:path";
import { project, requirePlain } from "../../.pi/lib/mod-artifacts.ts";

export const candidatePattern =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export function worldPaths(manifestPath: string, workspaceRoot?: string) {
  const file = resolve(workspaceRoot ?? process.cwd(), manifestPath);
  const world = dirname(file);
  const parent = dirname(world);
  const legacy = basename(world) === "world";
  if (
    basename(file) !== "project.world.json" ||
    (!legacy &&
      (basename(parent) !== "worlds" ||
        !candidatePattern.test(basename(world))))
  ) {
    throw new Error("Expected a world project manifest path");
  }
  const root = legacy ? parent : dirname(parent);
  const workspace = dirname(dirname(root));
  // macOS can report the same workspace through /var and /private/var.
  if (
    workspaceRoot &&
    relative(workspaceRoot, workspace) &&
    relative(realpathSync.native(workspaceRoot), realpathSync.native(workspace))
  ) {
    throw new Error("PROJECT: Expected your_mods/<project>");
  }
  project(workspace, root);
  if (!legacy && !requirePlain(parent)?.isDirectory())
    throw Error("Missing worlds directory");
  return { file, world, root, workspace };
}
