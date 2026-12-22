import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { desktopDotnet, desktopEnv } from "../../.pi/lib/desktop-dotnet.ts";
import { bundledReader } from "../../.pi/lib/desktop-helpers.ts";
import { straightAlpha } from "../asset-image.ts";

const repo = fileURLToPath(new URL("../..", import.meta.url));

// The helper emits a response for each path in the order it was sent.
export function openTextureReader() {
  const dotnet = desktopDotnet();
  const child = spawn(dotnet, [bundledReader(repo)], {
    env: desktopEnv(dotnet),
    stdio: ["pipe", "pipe", "ignore"],
    timeout: 30_000,
    windowsHide: true,
  });
  const closed = new Promise((done) => child.once("close", done));
  let readerError;
  child.on("error", (error) => {
    readerError = error;
  });
  child.stdin.on("error", (error) => {
    readerError ??= error;
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  return {
    async read(path, name) {
      if (/[\r\n]/.test(path)) throw Error("Invalid texture path.");
      child.stdin.write(path + "\n");
      const line = await lines.next();
      if (line.done)
        throw Error("Texture reader stopped at " + name + ".", { cause: readerError });
      const { width, height, rgba, error } = JSON.parse(line.value);
      if (error) throw Error("Cannot read texture " + name + ": " + error);
      const pixels = Buffer.from(rgba, "base64");
      return { width, height, rgba: pixels, clipped: straightAlpha(pixels) };
    },
    async close() {
      child.stdin.end();
      await closed;
    },
  };
}
