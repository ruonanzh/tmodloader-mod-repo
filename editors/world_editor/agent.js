(() => {
  function invalid(code) {
    return Object.assign(new Error(code), { code });
  }

  function relativeManifestPath(path) {
    if (typeof path !== "string") throw invalid("INVALID_WORLD");
    const parts = path.replace(/\\/g, "/").split("/");
    const named = parts.at(-3) === "worlds" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(parts.at(-2));
    const relative = parts.slice(named ? -5 : -4);
    const [root, project] = relative;
    if (root !== "your_mods" || (!named && parts.at(-2) !== "world") || parts.at(-1) !== "project.world.json" ||
        !project || project === "." || project === ".." || /[\u0000-\u001f\u007f]/.test(project)) {
      throw invalid("INVALID_WORLD");
    }
    return relative.join("/");
  }

  function worldDirectory(path) {
    return relativeManifestPath(path).split("/").slice(2, -1).join("/");
  }

  function buildPrompt({ draft, worldPath, selection }) {
    if (typeof draft !== "string" || !draft.trim()) throw invalid("EMPTY_MESSAGE");
    const path = relativeManifestPath(worldPath);
    const { x, y, width, height } = selection ?? {};
    if (![x, y, width, height].every(Number.isSafeInteger) || x < 0 || y < 0 || width < 1 || height < 1 ||
        !Number.isSafeInteger(x + width) || !Number.isSafeInteger(y + height)) {
      throw invalid("INVALID_SELECTION");
    }
    return `${draft}\n\nWorld: ${path}\nSelection: x=${x}, y=${y}, width=${width}, height=${height} (0 based tiles)`;
  }

  function create({ sendMessage, onState }) {
    let state = { status: "idle" };
    let pending;
    let sequence = 0;

    function setState(next) {
      state = next;
      onState?.(state);
    }

    function send(input) {
      if (pending) return false;
      let text;
      try {
        text = buildPrompt(input);
      } catch (error) {
        setState({ status: "error", code: error.code ?? "SEND_FAILED" });
        return false;
      }
      const requestId = `world-agent-${++sequence}`;
      pending = { requestId, draft: input.draft };
      setState({ status: "pending" });
      try {
        sendMessage({ type: "editor:sendPrompt", requestId, text });
        return true;
      } catch {
        pending = undefined;
        setState({ status: "error", code: "SEND_FAILED" });
        return false;
      }
    }

    function receive(message) {
      if (!pending || message?.requestId !== pending.requestId) return false;
      if (message.type !== "editor:sent" && message.type !== "editor:error") return false;
      const { draft } = pending;
      pending = undefined;
      setState(message.type === "editor:sent"
        ? { status: "sent", draft }
        : { status: "error", code: message.code ?? "SEND_FAILED" });
      return true;
    }

    return { send, receive, getState: () => state };
  }

  globalThis.WorldAgent = { buildPrompt, create, worldDirectory };
})();
