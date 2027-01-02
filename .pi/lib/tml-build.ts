import { loaderDotnet } from "./desktop-dotnet.ts";
import assert from "node:assert/strict";
import {
  spawn,
  type ChildProcess,
  type SpawnOptions,
} from "node:child_process";
import { basename, dirname, join, resolve } from "node:path";
import {
  appendFileSync,
  openSync,
  readSync,
  fstatSync,
  closeSync,
  constants,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";

// .NET BinaryWriter prefixes strings with a 7-bit encoded UTF-8 byte count.
function stringAt(bytes: Buffer, position: number, extend?: (end: number) => Buffer) {
  if (extend && position + 5 > bytes.length) bytes = extend(position + 5);
  let length = 0;
  for (let shift = 0; shift <= 28; shift += 7) {
    assert.ok(position < bytes.length, "Invalid tmod string length");
    const byte = bytes[position++];
    length += (byte & 127) * 2 ** shift;
    if (byte & 128) continue;
    const end = position + length;
    assert.ok(length <= 0x7fffffff, "Invalid tmod string length");
    if (extend && end > bytes.length) bytes = extend(end);
    assert.ok(end <= bytes.length, "Invalid tmod string length");
    return { value: bytes.toString("utf8", position, end), end };
  }
  assert.fail("Invalid tmod string length");
}

function tmodHeader(b: Buffer, extend?: (end: number) => Buffer) {
  assert.equal(b.toString("ascii", 0, 4), "TMOD");
  const { value: version, end } = stringAt(b, 4, extend);
  assert.match(version, /^\d+(\.\d+){2,3}$/);
  const start = end + 20 + 256 + 4;
  const { value: name, end: entries } = stringAt(b, start, extend);
  assert.ok(name.length > 0);
  return { name, version, start, end, entries };
}

// Workshop discovery needs only the identity, never the payload.
export function readTmodName(path: string) {
  const fd = openSync(path, "r");
  try {
    function prefix(size: number) {
      const bytes = Buffer.alloc(size);
      return bytes.subarray(0, readSync(fd, bytes, 0, size, 0));
    }
    return tmodHeader(prefix(512), end => prefix(Math.min(end, fstatSync(fd).size))).name;
  } catch (e) {
    if (e instanceof assert.AssertionError) return undefined;
    throw e;
  } finally {
    closeSync(fd);
  }
}

export function readTmod(
  artifact: string,
  expectedPresets?: ReadonlyMap<string, string>,
  textureKeys?: Set<string>,
) {
  const b = readFileSync(artifact);
  const { name, version, start, end, entries } = tmodHeader(b);
  assert.equal(b.readUInt32LE(start - 4), b.length - start);
  assert.ok(
    createHash("sha1")
      .update(b.subarray(start))
      .digest()
      .equals(b.subarray(end, end + 20)),
  );
  if (expectedPresets?.size || textureKeys)
    readEntries(b, entries, expectedPresets, textureKeys);
  return { name, version };
}

export function verifyPackagedPresets(
  artifact: string,
  expected: ReadonlyMap<string, string>,
) {
  if (expected.size) readTmod(artifact, expected);
}

function readEntries(
  bytes: Buffer,
  position: number,
  expected?: ReadonlyMap<string, string>,
  textureKeys?: Set<string>,
) {
  function readString() {
    const field = stringAt(bytes, position);
    position = field.end;
    return field.value;
  }

  readString(); // Mod version. The header version is the loader version.
  const count = bytes.readInt32LE(position);
  position += 4;
  assert.ok(
    count >= 0 && count <= (bytes.length - position) / 9,
    "Invalid tmod file count",
  );
  const entries = new Map<
    string,
    { offset: number; length: number; storedLength: number }
  >();
  let dataLength = 0;
  for (let i = 0; i < count; i++) {
    const name = readString();
    const length = bytes.readInt32LE(position);
    const storedLength = bytes.readInt32LE(position + 4);
    position += 8;
    assert.ok(
      length >= 0 && storedLength >= 0 && storedLength <= length,
      "Invalid tmod entry length",
    );
    if (textureKeys && /\.(png|rawimg|xnb)$/i.test(name))
      textureKeys.add(name.slice(0, name.lastIndexOf(".")));
    if (expected?.has(name)) {
      assert.ok(!entries.has(name), "Duplicate packaged preset: " + name);
      entries.set(name, { offset: dataLength, length, storedLength });
    } else if (expected?.size && /^Presets\/(?:Players|Worlds)(?:\/|$)/i.test(name)) {
      throw Error("Unexpected packaged preset: " + name);
    }
    dataLength += storedLength;
  }
  assert.equal(
    position + dataLength,
    bytes.length,
    "Invalid tmod file table length",
  );

  if (!expected) return;
  for (const [name, hash] of expected) {
    const entry = entries.get(name);
    if (!entry) throw Error("Missing packaged preset: " + name);
    const { offset, length, storedLength } = entry;
    const stored = bytes.subarray(
      position + offset,
      position + offset + storedLength,
    );
    const contents =
      storedLength === length
        ? stored
        : inflateRawSync(stored, { maxOutputLength: length });
    if (
      contents.length !== length ||
      createHash("sha256").update(contents).digest("hex") !== hash
    )
      throw Error("Packaged preset bytes differ: " + name);
  }
}

type Monitor = (p: ChildProcess, signal: AbortSignal) => Promise<void> | void;
export async function managed(
  file: string,
  args: string[],
  options: SpawnOptions,
  ms: number,
  monitor?: Monitor,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const child = spawn(file, args, { ...options, windowsHide: true });
  const stop = new AbortController();
  let error: unknown;
  const closed = new Promise<void>((done) => {
    child.once("error", (e) => {
      error = e;
    });
    child.once("close", () => done());
  });
  const cancel = () => stop.abort(signal?.reason);
  signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(
    () =>
      stop.abort(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" })),
    ms,
  );
  try {
    const aborted = new Promise<never>((_, reject) =>
      stop.signal.addEventListener("abort", () => reject(stop.signal.reason)),
    );
    await Promise.race([
      Promise.all([closed, monitor?.(child, stop.signal)]),
      aborted,
    ]);
    if (error) throw error;
    if (child.exitCode !== 0)
      throw new Error("exit " + (child.exitCode ?? child.signalCode));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
    stop.abort();
    if (child.exitCode === null && child.signalCode === null)
      child.kill("SIGKILL");
    await closed;
  }
}

export function prepare(tmlDir: string, root: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  root = resolve(root);
  mkdirSync(root, { recursive: true });
  assert.ok(
    !lstatSync(root).isSymbolicLink() && !readdirSync(root).length,
    "Expected fresh build root",
  );
  const cwd = join(root, "loader"),
    save = join(root, "save"),
    mods = join(save, "Mods"),
    workshop = join(root, "workshop");
  for (const dir of [
    cwd,
    mods,
    workshop,
    ...["temp", "home", "vanilla", "local", "roaming"].map((x) =>
      join(root, x),
    ),
  ])
    mkdirSync(dir, { recursive: true });
  for (const entry of [
    "Libraries",
    "Content",
    "tModLoader.dll",
    "tModLoader.deps.json",
    "tModLoader.runtimeconfig.json",
    "tModLoader.runtimeconfig.dev.json",
    "tMLMod.targets",
  ]) {
    if (
      entry === "tModLoader.runtimeconfig.dev.json" &&
      !existsSync(join(tmlDir, entry))
    )
      continue;
    cpSync(join(tmlDir, entry), join(cwd, entry), {
      recursive: true,
      filter(path, dest) {
        signal?.throwIfAborted();
        if (!lstatSync(path).isSymbolicLink()) return true;
        // Steam's LaunchUtils/EnvironmentFix.sh creates this alias on macOS.
        // Materialize it without copying a link back into the player's installation.
        const sdl = join(dirname(path), "libSDL2-2.0.0.dylib");
        assert.ok(
          process.platform === "darwin" &&
            path === join(tmlDir, "Libraries", "Native", "OSX", "libSDL2.dylib") &&
            resolve(dirname(path), readlinkSync(path)) === sdl &&
            lstatSync(sdl).isFile(),
          "Loader link: " + path,
        );
        copyFileSync(sdl, dest, constants.COPYFILE_EXCL);
        return false;
      },
    });
  }
  const env: NodeJS.ProcessEnv = Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      /^(PATH|SystemRoot|WINDIR|COMSPEC|PATHEXT|ProgramFiles|ProgramFiles\(x86\)|ProgramW6432|SystemDrive|LANG|LC_ALL)$/i.test(
        key,
      ),
    ),
  );
  for (const key of ["HOME", "USERPROFILE", "DOTNET_CLI_HOME"])
    env[key] = join(root, "home");
  for (const key of ["TMP", "TEMP", "TMPDIR"]) env[key] = join(root, "temp");
  const dotnet = loaderDotnet(resolve(tmlDir));
  Object.assign(env, {
    DOTNET_ROOT: dirname(dotnet),
    DOTNET_ADD_GLOBAL_TOOLS_TO_PATH: "false",
    APPDATA: join(root, "roaming"),
    LOCALAPPDATA: join(root, "local"),
    DOTNET_CLI_TELEMETRY_OPTOUT: "1",
    DOTNET_PROCESSOR_COUNT: "4",
  });
  if (process.platform === "darwin")
    env.DYLD_LIBRARY_PATH = join(cwd, "Libraries", "Native", "OSX");
  const log = join(root, "out.log");
  async function run(extra: string[], monitor?: Monitor, timeoutMs = 180_000) {
    const args = [
      "tModLoader.dll",
      "-server",
      "-savedirectory",
      join(root, "vanilla"),
      "-tmlsavedirectory",
      save,
      "-steamworkshopfolder",
      workshop,
      ...extra,
    ];
    let processHandle: ChildProcess | undefined;
    try {
      await managed(
        dotnet,
        args,
        { cwd, env },
        timeoutMs,
        (p, s) => {
          processHandle = p;
          p.stdout!.on("data", (data) => appendFileSync(log, data));
          p.stderr!.on("data", (data) =>
            appendFileSync(join(root, "err.log"), data),
          );
          return monitor?.(p, s);
        },
        signal,
      );
    } catch (error) {
      const detail = [log, join(root, "err.log")]
        .filter(existsSync)
        .map((f) => readFileSync(f, "utf8").slice(-2048))
        .join("\n");
      throw new Error(String(error) + " " + log + "\n" + detail, {
        cause: error,
      });
    } finally {
      writeFileSync(
        join(root, "status.json"),
        JSON.stringify({
          args,
          pid: processHandle?.pid,
          exit: processHandle?.exitCode,
          signal: processHandle?.signalCode,
        }),
      );
    }
  }
  return { root, cwd, save, mods, workshop, env, log, run };
}

export const isExcludedInput = (file: string) =>
  /^(?:\.preview|\.pi-mod\.json|\.git|bin|obj|compile_temp|workshop\.json)$|\.tmod$/i.test(
    file,
  );
type PrepareSource = (src: string) => void;
type BuildSource =
  | { sourceDir: string; name?: never; prepareSource?: PrepareSource }
  | { sourceDir?: never; name: string; prepareSource: PrepareSource };

export async function buildTml({
  tmlDir,
  sourceDir,
  name: virtualName,
  prepareSource,
  expectedPresets,
  textureKeys,
  root,
  signal,
}: {
  tmlDir: string;
  expectedPresets?: ReadonlyMap<string, string>;
  textureKeys?: Set<string>;
  root: string;
  signal?: AbortSignal;
} & BuildSource) {
  const ctx = prepare(tmlDir, root, signal);
  const name =
    sourceDir === undefined ? virtualName : basename(resolve(sourceDir));
  assert.ok(name);
  const src = join(ctx.root, "src", name);
  function copy(dir: string, dst: string) {
    assert.ok(!lstatSync(dir).isSymbolicLink());
    mkdirSync(dst, { recursive: true });
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      signal?.throwIfAborted();
      if (isExcludedInput(f.name)) continue;
      const path = join(dir, f.name);
      if (f.isDirectory()) copy(path, join(dst, f.name));
      else {
        assert.ok(f.isFile(), "Unexpected source entry: " + path);
        cpSync(path, join(dst, f.name));
      }
    }
  }
  if (sourceDir === undefined) {
    assert.match(name, /^[A-Za-z][A-Za-z0-9_]*$/, "Invalid staged mod name");
    mkdirSync(src, { recursive: true });
  } else {
    copy(sourceDir, src);
  }
  prepareSource?.(src);
  await ctx.run(["-build", src]);
  const artifact = join(ctx.mods, name + ".tmod");
  const meta = readTmod(artifact, expectedPresets, textureKeys);
  assert.equal(meta.name, name);
  assert.deepEqual(
    JSON.parse(readFileSync(join(ctx.mods, "enabled.json"), "utf8")),
    [name],
  );
  return { artifact, version: meta.version, log: ctx.log };
}
