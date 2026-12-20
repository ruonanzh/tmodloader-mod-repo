import { createHash } from "node:crypto";
export function tmodBytes(name, version = "1") {
  const id = Buffer.from(name);
  if (id.length > 127) throw Error("Fixture requires a short name");
  // Header-only fixture for readTmod. No compiler or game process.
  const body = Buffer.concat([
    Buffer.from([id.length]),
    id,
    Buffer.from(version),
  ]);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(body.length);
  const bytes = Buffer.concat([
    Buffer.from("TMOD\x051.0.0"),
    createHash("sha1").update(body).digest(),
    Buffer.alloc(256),
    size,
    body,
  ]);
  return bytes;
}
