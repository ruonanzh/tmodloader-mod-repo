(() => {
  const invalid = () => Object.assign(new Error("Invalid map preview"), { code: "VIEW_CACHE_INVALID" });
  // The host reads unknown file types as text. Keep each transport part under its preview limit.
  globalThis.readWorldBytes = async (read, directory) => {
    let header;
    try {
      header = await read(directory + "/view/meta.json");
    } catch (error) {
      if (error.name === "AbortError") throw error;
      throw Object.assign(new Error("Missing map preview"), { code: "VIEW_CACHE_MISSING" });
    }
    try {
      const { version, bytes, parts, sha256 } = JSON.parse(header.data);
      if (version !== 1 || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > 64 * 1024 * 1024 ||
          !Number.isSafeInteger(parts) || parts < 1 || parts > 29 ||
          typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256)) throw invalid();

      let index = 0;
      const stream = new ReadableStream({
        async pull(controller) {
          if (index === parts) return controller.close();
          const { data } = await read(directory + "/view/" + index++ + ".txt");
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
    } catch (error) {
      if (error.name === "AbortError") throw error;
      throw invalid();
    }
  };
})();
