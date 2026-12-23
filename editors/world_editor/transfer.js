(() => {
  const invalid = () => Object.assign(new Error("Invalid map preview"), { code: "VIEW_CACHE_INVALID" });
  // The host reads unknown file types as text. Keep each transport part under its preview limit.
  globalThis.readWorldPreview = async (read, directory, hashes) => {
    let header;
    try {
      header = await read(directory + "/view/meta.json");
    } catch (error) {
      if (error.name === "AbortError") throw error;
      throw Object.assign(new Error("Missing map preview"), { code: "VIEW_CACHE_MISSING" });
    }
    try {
      const meta = JSON.parse(header.data);
      if (meta.version !== 1 || (hashes?.wld && hashes.wld !== meta.sha256) ||
          (meta.twldSha256 && hashes?.twld && hashes.twld !== meta.twldSha256)) throw invalid();
      const bytes = await readParts(read, directory, meta, 0, 64);
      const mods = meta.mods ? await readParts(read, directory, meta.mods, meta.parts, 128) : undefined;
      return { bytes, mods };
    } catch (error) {
      if (error.name === "AbortError") throw error;
      throw invalid();
    }
  };
  globalThis.readWorldBytes = async (...args) => (await globalThis.readWorldPreview(...args)).bytes;

  async function readParts(read, directory, { bytes, parts, sha256 }, start, limit) {
    if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > limit * 1024 * 1024 ||
        !Number.isSafeInteger(parts) || parts < 1 || parts > Math.ceil(limit / 2.25) ||
        typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256)) throw invalid();
    let index = 0;
    const stream = new ReadableStream({
      async pull(controller) {
        if (index === parts) return controller.close();
        const { data } = await read(directory + "/view/" + (start + index++) + ".txt");
        if (typeof data !== "string" || !data.length || data.length > 3 * 1024 * 1024) throw invalid();
        const binary = atob(data);
        const chunk = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) chunk[i] = binary.charCodeAt(i);
        controller.enqueue(chunk);
      },
    });
    const output = new Uint8Array(bytes);
    let offset = 0;
    const reader = stream.pipeThrough(new DecompressionStream("gzip")).getReader();
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      if (offset + value.length > bytes) {
        await reader.cancel();
        throw invalid();
      }
      output.set(value, offset);
      offset += value.length;
    }
    if (offset !== bytes) throw invalid();
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", output));
    if (Array.from(hash, b => b.toString(16).padStart(2, "0")).join("") !== sha256) throw invalid();
    return output.buffer;
  }
})();
