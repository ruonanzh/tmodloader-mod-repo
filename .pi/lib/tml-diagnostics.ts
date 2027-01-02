import { desktopDotnet, desktopEnv } from "./desktop-dotnet.ts";
import {
  bundledDiagnostics,
  diagnosticDependencies,
} from "./desktop-helpers.ts";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { buildInputs } from "./build-settings.ts";
import { mkdtemp, rm, writeFile } from "node:fs/promises";

export function checkManifest(text: string) {
  const warnings: string[] = [];
  const refs = new Map<string, string>();
  const version = /^\d+\.\d+(?:\.\d+){0,2}$/;
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const match = line.match(
      /^\s*(version|modReferences|weakReferences|dllReferences)\s*=\s*(.*?)\s*$/,
    );
    if (!match) continue;
    const [, field, value] = match;
    const at = "build.txt:" + (i + 1) + " ";
    if (field === "version") {
      if (!version.test(value)) warnings.push(at + "check version " + value);
      continue;
    }
    for (const item of value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)) {
      const [name, v, ...extra] = item.split("@");
      if (!name || extra.length || (v !== undefined && !version.test(v)))
        warnings.push(at + "check reference version " + item);
      if (refs.has(name))
        warnings.push(
          at +
            "duplicate reference " +
            name +
            " in " +
            refs.get(name) +
            " and " +
            field,
        );
      refs.set(name, field);
      if (field === "modReferences")
        warnings.push(
          at +
            "required dependency " +
            item +
            " must be available to the isolated build",
        );
    }
  }
  return warnings;
}

const run = promisify(execFile);

export type ItemBinding = { key: string } & (
  | { kind: "static" | "food" }
  | { kind: "animation"; ticksPerFrame: number; frames: number; world: boolean }
);

export type RequiredTexture = { at: string; kind: string; key: string };

export async function diagnose(
  root: string,
  inputs: string[] | ReturnType<typeof buildInputs>,
  tmlDir: string,
): Promise<{
  warnings: string[];
  errors: string[];
  itemBindings: ItemBinding[];
  requiredTextures: RequiredTexture[];
}> {
  const { text, list } = Array.isArray(inputs) ? buildInputs(root, inputs) : inputs;
  const warnings = checkManifest(text);
  if (!list.some((f) => /\.(cs|hjson)$/i.test(f)))
    return { warnings, errors: [], itemBindings: [], requiredTextures: [] };
  const dotnet = desktopDotnet();
  const helper = bundledDiagnostics(
    fileURLToPath(new URL("../../", import.meta.url)),
  );
  const dependencies = await diagnosticDependencies(tmlDir);
  const cwd = await mkdtemp(join(tmpdir(), "tml-files-"));
  try {
    await writeFile(
      join(cwd, "files.json"),
      JSON.stringify(list),
    );
    const { stdout } = await run(
      dotnet,
      [helper, resolve(root), ...dependencies],
      {
        cwd,
        env: desktopEnv(dotnet),
        windowsHide: true,
      },
    );
    const result = JSON.parse(stdout);
    return {
      warnings: warnings.concat(result.warnings),
      errors: result.errors,
      itemBindings: result.itemBindings,
      requiredTextures: result.requiredTextures,
    };
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
