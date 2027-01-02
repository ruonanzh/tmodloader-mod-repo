import { createHash } from "node:crypto";
export function tmodString(value) {
  const bytes = Buffer.from(value);
  let length = bytes.length;
  const prefix = [];
  while (length >= 128) {
    prefix.push((length & 127) | 128);
    length >>>= 7;
  }
  prefix.push(length);
  return Buffer.concat([Buffer.from(prefix), bytes]);
}

export function tmodBytes(name, version = "1") {
  // Header-only fixture for readTmod. No compiler or game process.
  const body = Buffer.concat([tmodString(name), Buffer.from(version)]);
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
