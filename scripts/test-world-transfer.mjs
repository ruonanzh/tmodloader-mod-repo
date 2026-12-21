import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import "../editors/world_editor/transfer.js";

const bytes = Buffer.from("example data");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const manifest = { hashes: { wld: sha256 } };
const part = gzipSync(bytes).toString("base64");
function reader(meta = {}, data = part) {
  return async (path) => {
    assert.ok(["world/view/meta.json", "world/view/0.txt"].includes(path));
    return { encoding: "utf8", data: path.endsWith(".txt") ? data :
      JSON.stringify({version:1,bytes:bytes.length,parts:1,sha256,...meta}) };
  };
}
test("viewer reads only fixed paths and checks bytes against the working cache", async () => {
  const buffer = await globalThis.readWorldBytes(reader(),manifest);
  assert.deepEqual(Buffer.from(buffer),bytes);
  for (const info of [{parts:0},{parts:30},{bytes:bytes.length-1},{bytes:67108865},{version:2},{sha256:"0".repeat(64)}])
    await assert.rejects(globalThis.readWorldBytes(reader(info),manifest), {code:"VIEW_CACHE_INVALID"});
  await assert.rejects(globalThis.readWorldBytes(reader({},gzipSync("example datA").toString("base64")),manifest),{code:"VIEW_CACHE_INVALID"});
  await assert.rejects(globalThis.readWorldBytes(async()=>{throw Error("missing")},manifest),{code:"VIEW_CACHE_MISSING"});
});
test("working preview hashes can differ from the immutable original", async () => {
  const original = { hashes: { wld: "1".repeat(64) } };
  assert.deepEqual(Buffer.from(await globalThis.readWorldBytes(reader(), original)), bytes);
});
