import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const editor = ["locale.js", "editor.js"].map((file) =>
  readFileSync(new URL(`../editors/terraria_mod_page/${file}`, import.meta.url), "utf8"),
).join("\n");
const changed = "Page changed outside this editor. Click Reload to view it.";
const changedWithDraft = `${changed} Reloading will discard unsent changes.`;

function html(title, player = true) {
  const pageClass = player ? ' class="player-page"' : "";
  return `<body><main${pageClass}>${title}</main></body>`;
}

function setup(title, { player = true } = {}) {
  const elements = new Map();
  const messages = [];
  const intervals = new Map();
  let nextTimer = 0;
  let onMessage;
  const parent = { postMessage: (message) => messages.push(message) };
  const get = (id) => {
    if (!elements.has(id)) {
      const handlers = new Map();
      elements.set(id, {
        textContent: "",
        addEventListener: (event, handler) => handlers.set(event, handler),
        click: () => handlers.get("click")(),
        querySelector: () => null,
        querySelectorAll: () => [],
        replaceChildren() { this.textContent = ""; get("scroll").scrollTop = 0; },
        append(node) { this.textContent += node.textContent; },
      });
    }
    return elements.get(id);
  };
  const { addComment } = runInNewContext(`${editor}\n;({ addComment })`, {
    document: {
      addEventListener() {},
      body: { dataset: {} },
      documentElement: {},
      createTreeWalker: () => ({ nextNode: () => null }),
      getElementById: get,
      querySelectorAll: () => [],
    },
    DOMParser: class {
      parseFromString(markup) {
        const content = markup.match(/<main\b[^>]*>([^<]*)<\/main>/)?.[1] ?? "";
        const player = markup.includes('class="player-page"');
        return {
          head: { querySelectorAll: () => [] },
          body: {
            childNodes: [{ cloneNode: () => ({ textContent: content }) }],
            classList: { contains: () => false },
            querySelector: (selector) => player && selector.includes(".player-page") ? {} : null,
          },
          querySelector: () => null,
          querySelectorAll: () => [],
        };
      }
    },
    NodeFilter: { SHOW_TEXT: 4 },
    setInterval(callback, delay) {
      intervals.set(++nextTimer, { callback, delay });
      return nextTimer;
    },
    clearInterval: (id) => intervals.delete(id),
    window: {
      parent,
      addEventListener: (type, handler) => { if (type === "message") onMessage = handler; },
    },
  });
  const receive = (data) => onMessage({ data, source: parent });
  const take = (type) => {
    const message = messages.shift();
    assert.equal(message?.type, type);
    return message;
  };
  const file = (request, data, revision) => receive({
    type: "editor:fileContent", requestId: request.requestId, encoding: "utf8", data, revision,
  });
  receive({ type: "editor:init", writable: true, file: { path: "player.modpage.html" } });
  file(take("editor:readFile"), html(title, player), "initial");
  return {
    get, intervals, messages, receive, take, file,
    notify: () => receive({ type: "editor:fileChanged" }),
    addDraft: () => addComment("comment", title, "Unsent draft", 0),
  };
}

test("page feedback travels alone or with annotations in the same saved block", async () => {
  for (const annotated of [false, true]) {
    const app = setup("Iris");
    const value = "More torches.\nKeep <everything> else.";
    const field = { getAttribute: () => "playerFeedback", value, type: "textarea", closest: () => null };
    app.get("page").querySelectorAll = selector => selector.includes("textarea[name]") ? [field] : [];
    if (annotated) app.addDraft();
    const sending = app.get("save").click();
    const write = app.take("editor:save");
    const block = JSON.parse(write.data.match(/id="pi-page-feedback">([\s\S]+?)<\/script>/)[1]);
    assert.equal(block.controls.playerFeedback, value);
    assert.equal(block.comments.length, annotated ? 1 : 0);
    app.receive({ type: "editor:saved", requestId: write.requestId, revision: "saved" });
    await new Promise(setImmediate);
    const prompt = app.take("editor:sendPrompt");
    assert.equal(prompt.text, '/page-annotated "player.modpage.html"');
    app.receive({ type: "editor:sent", requestId: prompt.requestId });
    await sending;
  }
});

test("animation playback controls stay local when sending card feedback", async () => {
  const app = setup("Animation", { player: false });
  const fields = [
    { getAttribute: () => "feedback", value: "Hold pose 3", type: "textarea", closest: () => null },
    { getAttribute: () => "speed", value: "2", type: "radio", checked: true, closest: selector => selector === "[data-preview-only]" },
  ];
  app.get("page").querySelectorAll = selector => selector.includes("textarea[name]") ? fields : [];
  const sending = app.get("save").click();
  const write = app.take("editor:save");
  assert.match(write.data, /Hold pose 3/);
  assert.doesNotMatch(write.data, /"speed"/);
  app.receive({type: "editor:saved", requestId: write.requestId, revision: "saved"});
  await new Promise(setImmediate);
  const prompt = app.take("editor:sendPrompt");
  app.receive({type: "editor:sent", requestId: prompt.requestId});
  await sending;
});

test("an external change keeps the displayed player page and draft until Reload", () => {
  const app = setup("Iris");
  app.addDraft();
  app.get("scroll").scrollTop = 417;
  app.notify();
  app.file(app.take("editor:readFile"), html("Aster"), "external");

  assert.equal(app.get("page").textContent, "Iris");
  assert.equal(app.get("count").textContent, "1 comment");
  assert.equal(app.get("state").textContent, changedWithDraft);
  assert.equal(app.get("save").disabled, true);
  app.get("save").click();
  assert.equal(app.messages.length, 0);

  app.get("reload").click();
  app.file(app.take("editor:readFile"), html("Aster"), "external");
  assert.equal(app.get("page").textContent, "Aster");
  assert.equal(app.get("count").textContent, "");
  assert.equal(app.get("state").textContent, "Page reloaded. Unsent changes were discarded.");
  assert.equal(app.get("scroll").scrollTop, 417);
  assert.equal(app.get("save").disabled, false);
});

test("a low-frequency check detects a rewrite without a watcher event and matches replies by ID", () => {
  const app = setup("Iris");
  assert.equal(app.intervals.size, 1);
  const [{ callback: check, delay }] = app.intervals.values();
  assert.ok(delay >= 5000);

  check();
  const probe = app.take("editor:readFile");
  check();
  app.notify();
  app.get("reload").click();
  assert.equal(app.messages.length, 0);
  app.file({ requestId: "unrelated" }, html("Wrong reply"), "wrong");
  assert.equal(app.get("state").textContent, "Select text to add a comment.");
  app.file(probe, html("Aster"), "external");
  assert.equal(app.get("state").textContent, changed);
  assert.equal(app.get("page").textContent, "Iris");
  assert.equal(app.messages.length, 0);
});

test("a transient read error leaves the player page usable and the next check can detect a change", () => {
  const app = setup("Iris");
  const [{ callback: check }] = app.intervals.values();
  check();
  const read = app.take("editor:readFile");
  app.receive({ type: "editor:error", requestId: read.requestId, code: "READ_FAILED" });
  assert.equal(app.get("state").textContent, "Select text to add a comment.");
  assert.equal(app.get("save").disabled, false);

  check();
  app.file(app.take("editor:readFile"), html("Aster"), "external");
  assert.equal(app.get("state").textContent, changed);
  assert.equal(app.get("page").textContent, "Iris");
});

test("watcher notifications during a save are compared with the saved revision after delivery", async () => {
  const app = setup("Iris");
  app.addDraft();
  const send = app.get("save").click();
  const write = app.take("editor:save");
  app.notify();
  app.get("reload").click();
  assert.equal(app.messages.length, 0);
  app.receive({ type: "editor:saved", requestId: write.requestId, revision: "saved" });
  await new Promise(setImmediate);
  const prompt = app.take("editor:sendPrompt");
  app.notify();
  assert.equal(app.messages.length, 0);
  app.receive({ type: "editor:sent", requestId: prompt.requestId });
  await send;

  app.file(app.take("editor:readFile"), write.data, "saved");
  assert.equal(app.get("state").textContent, "Feedback sent. The agent will review your changes.");
  assert.equal(app.get("save").disabled, false);
  app.notify();
  app.file(app.take("editor:readFile"), html("Aster"), "external");
  assert.equal(app.get("state").textContent, changed);
});

test("a save conflict keeps the draft and a failed manual reload can be retried", async () => {
  const app = setup("Iris");
  app.addDraft();
  const send = app.get("save").click();
  const write = app.take("editor:save");
  app.receive({ type: "editor:error", requestId: write.requestId, code: "CONFLICT" });
  await send;
  assert.equal(app.get("state").textContent, changedWithDraft);
  assert.equal(app.get("save").disabled, true);

  app.get("reload").click();
  const read = app.take("editor:readFile");
  app.receive({ type: "editor:error", requestId: read.requestId, code: "READ_FAILED" });
  assert.equal(app.get("reload").disabled, false);
  assert.equal(app.get("count").textContent, "1 comment");
  app.get("reload").click();
  app.file(app.take("editor:readFile"), html("Aster"), "external");
  assert.equal(app.get("page").textContent, "Aster");
});

test("a watcher event during Reload checks for another rewrite once the reload finishes", () => {
  const app = setup("Iris");
  app.get("reload").click();
  const read = app.take("editor:readFile");
  app.notify();
  assert.equal(app.messages.length, 0);
  app.file(read, html("Aster"), "second");
  app.file(app.take("editor:readFile"), html("Violet"), "third");
  assert.equal(app.get("page").textContent, "Aster");
  assert.equal(app.get("state").textContent, changed);

  app.get("reload").click();
  app.file(app.take("editor:readFile"), html("Violet"), "third");
  assert.equal(app.get("page").textContent, "Violet");
  assert.equal(app.get("state").textContent, "Page reloaded. You have the latest version.");
});

test("other mod pages automatically reload after a watcher event", () => {
  const app = setup("Original", { player: false });
  app.addDraft();
  app.notify();
  app.file(app.take("editor:readFile"), html("Updated", false), "external");
  assert.equal(app.get("page").textContent, "Updated");
  assert.equal(app.get("count").textContent, "");
  assert.equal(app.get("state").textContent, "Page updated. Unsent comments were discarded.");
  assert.equal(app.intervals.size, 0);
});
