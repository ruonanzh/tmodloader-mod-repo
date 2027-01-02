import { readFileSync } from "node:fs";
import { join } from "node:path";
import { requirePlain } from "./mod-project.ts";

// tML BuildProperties uses the last nonempty value and case-insensitive masks.
export function buildSettings(root: string) {
  const file = join(root, "build.txt");
  const text = requirePlain(file) ? readFileSync(file, "utf8") : "";
  let ignored = "";
  let noCompile = false;
  for (const line of text.split(/\r?\n/)) {
    const i = line.indexOf("=");
    if (i < 0) continue;
    const key = line.slice(0, i).trim(), value = line.slice(i + 1).trim();
    if (!value) continue;
    if (key === "noCompile") noCompile = value.toLowerCase() === "true";
    if (key === "buildIgnore") ignored = value;
  }
  const masks = ignored.split(",").map(s => s.trim().replaceAll("\\", "/")).filter(Boolean).map(mask => {
    const pattern = mask.split(/([*?])/).map(part =>
      part === "*" ? ".*" : part === "?" ? "." : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    ).join("");
    return new RegExp("^" + pattern + "$", "i");
  });
  return { text, noCompile, ignores: (path: string) => masks.some(mask => mask.test(path)) };
}

export function buildInputs(root: string, files: string[]) {
  const { text, ignores } = buildSettings(root);
  const list = files.map(f => f.replaceAll("\\", "/")).filter(f =>
    f === "build.txt" || (!f.startsWith(".") && !f.startsWith("bin/") && !f.startsWith("obj/") && !ignores(f))
  );
  return { text, list };
}
