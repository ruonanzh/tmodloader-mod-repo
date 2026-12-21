let language = "en-US";
// English source, Simplified Chinese, Traditional Chinese.
const translations = new Map([
  ["Terraria mod page", ["\u6cf0\u62c9\u745e\u4e9a\u6a21\u7ec4\u9875\u9762", "\u6cf0\u62c9\u745e\u4e9e\u6a21\u7d44\u9801\u9762"]],
  ["Loading page\u2026", ["\u6b63\u5728\u52a0\u8f7d\u9875\u9762\u2026", "\u6b63\u5728\u8f09\u5165\u9801\u9762\u2026"]],
  ["Reload", ["\u91cd\u65b0\u52a0\u8f7d", "\u91cd\u65b0\u8f09\u5165"]],
  ["Remove comment", ["\u79fb\u9664\u6279\u6ce8", "\u79fb\u9664\u8a3b\u89e3"]],
  ["Send to agent", ["\u53d1\u9001\u7ed9\u52a9\u624b", "\u50b3\u9001\u7d66\u52a9\u624b"]],
  ["Comment", ["\u6279\u6ce8", "\u8a3b\u89e3"]],
  ["Delete", ["\u5220\u9664", "\u522a\u9664"]],
  ["Replace", ["\u66ff\u6362", "\u53d6\u4ee3"]],
  ["Comment text", ["\u6279\u6ce8\u5185\u5bb9", "\u8a3b\u89e3\u5167\u5bb9"]],
  ["Replace with", ["\u66ff\u6362\u4e3a", "\u53d6\u4ee3\u70ba"]],
  ["Add comment", ["\u6dfb\u52a0\u6279\u6ce8", "\u65b0\u589e\u8a3b\u89e3"]],
  ["Cancel", ["\u53d6\u6d88", "\u53d6\u6d88"]],
  ["comment", ["\u6761\u6279\u6ce8", "\u5247\u8a3b\u89e3"]],
  ["comments", ["\u6761\u6279\u6ce8", "\u5247\u8a3b\u89e3"]],
  ["Page saved. Wait for the agent to finish, then click Send to agent again.", ["\u9875\u9762\u5df2\u4fdd\u5b58\u3002\u8bf7\u7b49\u52a9\u624b\u5b8c\u6210\u540e\u518d\u70b9\u201c\u53d1\u9001\u7ed9\u52a9\u624b\u201d\u3002", "\u9801\u9762\u5df2\u5132\u5b58\u3002\u8acb\u7b49\u52a9\u624b\u5b8c\u6210\u5f8c\u518d\u9ede\u300c\u50b3\u9001\u7d66\u52a9\u624b\u300d\u3002"]],
  ["Page saved. No session is connected. Send /page-annotated in chat.", ["\u9875\u9762\u5df2\u4fdd\u5b58\u3002\u672a\u8fde\u63a5\u4f1a\u8bdd\uff0c\u8bf7\u5728\u804a\u5929\u4e2d\u53d1\u9001 /page-annotated\u3002", "\u9801\u9762\u5df2\u5132\u5b58\u3002\u5c1a\u672a\u9023\u7dda\u81f3\u5c0d\u8a71\uff0c\u8acb\u5728\u804a\u5929\u4e2d\u50b3\u9001 /page-annotated\u3002"]],
  ["Page saved. This panel cannot notify the agent. Send /page-annotated in chat.", ["\u9875\u9762\u5df2\u4fdd\u5b58\u3002\u6b64\u9762\u677f\u65e0\u6cd5\u901a\u77e5\u52a9\u624b\uff0c\u8bf7\u5728\u804a\u5929\u4e2d\u53d1\u9001 /page-annotated\u3002", "\u9801\u9762\u5df2\u5132\u5b58\u3002\u6b64\u9762\u677f\u7121\u6cd5\u901a\u77e5\u52a9\u624b\uff0c\u8acb\u5728\u804a\u5929\u4e2d\u50b3\u9001 /page-annotated\u3002"]],
  ["Page saved. The message failed. Send /page-annotated in chat.", ["\u9875\u9762\u5df2\u4fdd\u5b58\u3002\u6d88\u606f\u53d1\u9001\u5931\u8d25\uff0c\u8bf7\u5728\u804a\u5929\u4e2d\u53d1\u9001 /page-annotated\u3002", "\u9801\u9762\u5df2\u5132\u5b58\u3002\u8a0a\u606f\u50b3\u9001\u5931\u6557\uff0c\u8acb\u5728\u804a\u5929\u4e2d\u50b3\u9001 /page-annotated\u3002"]],
  ["Files outside the mod are read-only.", ["\u6a21\u7ec4\u76ee\u5f55\u5916\u7684\u6587\u4ef6\u53ea\u53ef\u67e5\u770b\u3002", "\u6a21\u7d44\u76ee\u9304\u5916\u7684\u6a94\u6848\u50c5\u4f9b\u6aa2\u8996\u3002"]],
  ["You can only edit files under your_mods/.", ["\u53ea\u80fd\u7f16\u8f91 your_mods/ \u4e0b\u7684\u6587\u4ef6\u3002", "\u53ea\u80fd\u7de8\u8f2f your_mods/ \u4e0b\u7684\u6a94\u6848\u3002"]],
  ["The page changed. Reopen it and add your comments again.", ["\u9875\u9762\u5df2\u66f4\u6539\u3002\u8bf7\u91cd\u65b0\u6253\u5f00\u5e76\u518d\u6b21\u6dfb\u52a0\u6279\u6ce8\u3002", "\u9801\u9762\u5df2\u8b8a\u66f4\u3002\u8acb\u91cd\u65b0\u958b\u555f\u4e26\u518d\u6b21\u65b0\u589e\u8a3b\u89e3\u3002"]],
  ["The page is too large to save.", ["\u9875\u9762\u8fc7\u5927\uff0c\u65e0\u6cd5\u4fdd\u5b58\u3002", "\u9801\u9762\u904e\u5927\uff0c\u7121\u6cd5\u5132\u5b58\u3002"]],
  ["Comment added. Click Send to agent when you finish.", ["\u5df2\u6dfb\u52a0\u6279\u6ce8\u3002\u5b8c\u6210\u540e\u70b9\u201c\u53d1\u9001\u7ed9\u52a9\u624b\u201d\u3002", "\u5df2\u65b0\u589e\u8a3b\u89e3\u3002\u5b8c\u6210\u5f8c\u9ede\u300c\u50b3\u9001\u7d66\u52a9\u624b\u300d\u3002"]],
  ["Options changed. Click Send to agent to share them.", ["\u9009\u9879\u5df2\u4fee\u6539\u3002\u70b9\u201c\u53d1\u9001\u7ed9\u52a9\u624b\u201d\u5206\u4eab\u4fee\u6539\u3002", "\u9078\u9805\u5df2\u4fee\u6539\u3002\u9ede\u300c\u50b3\u9001\u7d66\u52a9\u624b\u300d\u5206\u4eab\u4fee\u6539\u3002"]],
  ["Comment removed.", ["\u5df2\u79fb\u9664\u6279\u6ce8\u3002", "\u5df2\u79fb\u9664\u8a3b\u89e3\u3002"]],
  ["Add a comment or change an option before sending.", ["\u8bf7\u5148\u6dfb\u52a0\u6279\u6ce8\u6216\u4fee\u6539\u9009\u9879\u518d\u53d1\u9001\u3002", "\u8acb\u5148\u65b0\u589e\u8a3b\u89e3\u6216\u4fee\u6539\u9078\u9805\u518d\u50b3\u9001\u3002"]],
  ["Sending\u2026", ["\u6b63\u5728\u53d1\u9001\u2026", "\u6b63\u5728\u50b3\u9001\u2026"]],
  ["Page saved. Notifying the agent\u2026", ["\u9875\u9762\u5df2\u4fdd\u5b58\uff0c\u6b63\u5728\u901a\u77e5\u52a9\u624b\u2026", "\u9801\u9762\u5df2\u5132\u5b58\uff0c\u6b63\u5728\u901a\u77e5\u52a9\u624b\u2026"]],
  ["Feedback sent. The agent will review your changes.", ["\u53cd\u9988\u5df2\u53d1\u9001\uff0c\u52a9\u624b\u4f1a\u67e5\u770b\u4f60\u7684\u4fee\u6539\u3002", "\u610f\u898b\u5df2\u50b3\u9001\uff0c\u52a9\u624b\u6703\u67e5\u770b\u4f60\u7684\u4fee\u6539\u3002"]],
  ["Page saved. Delivery failed ({code}). Send /page-annotated in chat.", ["\u9875\u9762\u5df2\u4fdd\u5b58\u3002\u53d1\u9001\u5931\u8d25\uff08{code}\uff09\uff0c\u8bf7\u5728\u804a\u5929\u4e2d\u53d1\u9001 /page-annotated\u3002", "\u9801\u9762\u5df2\u5132\u5b58\u3002\u50b3\u9001\u5931\u6557\uff08{code}\uff09\uff0c\u8acb\u5728\u804a\u5929\u4e2d\u50b3\u9001 /page-annotated\u3002"]],
  ["Could not save the page ({code}).", ["\u65e0\u6cd5\u4fdd\u5b58\u9875\u9762\uff08{code}\uff09\u3002", "\u7121\u6cd5\u5132\u5b58\u9801\u9762\uff08{code}\uff09\u3002"]],
  ["Page updated", ["\u9875\u9762\u5df2\u66f4\u65b0", "\u9801\u9762\u5df2\u66f4\u65b0"]],
  ["Page reloaded", ["\u9875\u9762\u5df2\u91cd\u65b0\u52a0\u8f7d", "\u9801\u9762\u5df2\u91cd\u65b0\u8f09\u5165"]],
  [". Unsent comments were discarded.", ["\u3002\u5df2\u4e22\u5f03\u672a\u53d1\u9001\u7684\u6279\u6ce8\u3002", "\u3002\u5df2\u6368\u68c4\u672a\u50b3\u9001\u7684\u8a3b\u89e3\u3002"]],
  [". You have the latest version.", ["\u3002\u5f53\u524d\u4e3a\u6700\u65b0\u7248\u672c\u3002", "\u3002\u76ee\u524d\u70ba\u6700\u65b0\u7248\u672c\u3002"]],
  ["Showing previous comments.", ["\u6b63\u5728\u663e\u793a\u4e4b\u524d\u7684\u6279\u6ce8\u3002", "\u6b63\u5728\u986f\u793a\u5148\u524d\u7684\u8a3b\u89e3\u3002"]],
  ["Select text to add a comment.", ["\u9009\u4e2d\u6587\u5b57\u6dfb\u52a0\u6279\u6ce8\u3002", "\u9078\u53d6\u6587\u5b57\u65b0\u589e\u8a3b\u89e3\u3002"]],
  ["Item preview", ["\u7269\u54c1\u9884\u89c8", "\u7269\u54c1\u9810\u89bd"]],
  ["Offline simulation. Appearance in Terraria may differ.", ["\u79bb\u7ebf\u6a21\u62df\uff0c\u6e38\u620f\u5185\u7684\u663e\u793a\u6548\u679c\u53ef\u80fd\u4e0d\u540c\u3002", "\u96e2\u7dda\u6a21\u64ec\uff0c\u904a\u6232\u5167\u7684\u986f\u793a\u6548\u679c\u53ef\u80fd\u4e0d\u540c\u3002"]],
  ["Original", ["\u539f\u56fe", "\u539f\u5716"]],
  ["Proposal", ["\u8bbe\u8ba1\u7a3f", "\u8a2d\u8a08\u7a3f"]],
  ["Finished", ["\u6210\u54c1", "\u6210\u54c1"]],
  ["Inventory slot", ["\u7269\u54c1\u680f\u69fd\u4f4d", "\u7269\u54c1\u6b04\u69fd\u4f4d"]],
  ["World drop", ["\u5730\u9762\u6389\u843d\u7269", "\u5730\u9762\u6389\u843d\u7269"]],
  ["Held item \u00b7 Facing right", ["\u624b\u6301\u7269\u54c1 \u00b7 \u671d\u53f3", "\u624b\u6301\u7269\u54c1 \u00b7 \u671d\u53f3"]],
  ["Held item \u00b7 Facing left", ["\u624b\u6301\u7269\u54c1 \u00b7 \u671d\u5de6", "\u624b\u6301\u7269\u54c1 \u00b7 \u671d\u5de6"]],
  ["This item is hidden while in use.", ["\u4f7f\u7528\u65f6\u4e0d\u663e\u793a\u6b64\u7269\u54c1\u3002", "\u4f7f\u7528\u6642\u4e0d\u986f\u793a\u6b64\u7269\u54c1\u3002"]],
  ["Held preview pending. Check the pose in Terraria.", ["\u6682\u65e0\u624b\u6301\u9884\u89c8\uff0c\u8bf7\u5728\u6e38\u620f\u4e2d\u68c0\u67e5\u59ff\u52bf\u3002", "\u5c1a\u7121\u624b\u6301\u9810\u89bd\uff0c\u8acb\u5728\u904a\u6232\u4e2d\u6aa2\u67e5\u59ff\u52e2\u3002"]],
  ["Some pixels fall outside the preview. Check the item in Terraria.", ["\u90e8\u5206\u50cf\u7d20\u8d85\u51fa\u9884\u89c8\u8303\u56f4\uff0c\u8bf7\u5728\u6e38\u620f\u4e2d\u68c0\u67e5\u3002", "\u90e8\u5206\u50cf\u7d20\u8d85\u51fa\u9810\u89bd\u7bc4\u570d\uff0c\u8acb\u5728\u904a\u6232\u4e2d\u6aa2\u67e5\u3002"]],
  ["Game textures unavailable. Only the sprite comparison is shown.", ["\u65e0\u6cd5\u8bfb\u53d6\u6e38\u620f\u8d34\u56fe\uff0c\u4ec5\u663e\u793a\u56fe\u7247\u5bf9\u6bd4\u3002", "\u7121\u6cd5\u8b80\u53d6\u904a\u6232\u8cbc\u5716\uff0c\u50c5\u986f\u793a\u5716\u7247\u6bd4\u8f03\u3002"]],
  ["Game textures unavailable.", ["\u65e0\u6cd5\u8bfb\u53d6\u6e38\u620f\u8d34\u56fe\u3002", "\u7121\u6cd5\u8b80\u53d6\u904a\u6232\u8cbc\u5716\u3002"]],
  ["State previews", ["\u72b6\u6001\u9884\u89c8", "\u72c0\u614b\u9810\u89bd"]],
  ["Try-on", ["\u8bd5\u7a7f", "\u8a66\u7a7f"]],
  ["Sprite comparison", ["\u8d34\u56fe\u5bf9\u6bd4", "\u8cbc\u5716\u6bd4\u8f03"]],
  ["Complete sheets", ["\u5b8c\u6574\u56fe\u96c6", "\u5b8c\u6574\u5716\u96c6"]],
  ["What should change?", ["\u60f3\u4fee\u6539\u54ea\u4e9b\u5730\u65b9\uff1f", "\u60f3\u4fee\u6539\u54ea\u4e9b\u5730\u65b9\uff1f"]],
  ["Custom", ["\u81ea\u5b9a\u4e49", "\u81ea\u8a02"]],
  ["glow", ["\u53d1\u5149", "\u767c\u5149"]],
  ["twinkle", ["\u95ea\u70c1", "\u9583\u720d"]],
  ["pulse", ["\u8109\u52a8", "\u8108\u52d5"]],
  ["shine", ["\u95ea\u5149", "\u9583\u5149"]],
  ["inventory", ["\u7269\u54c1\u680f", "\u7269\u54c1\u6b04"]],
  ["world", ["\u4e16\u754c\u6389\u843d", "\u4e16\u754c\u6389\u843d"]],
  ["held", ["\u624b\u6301", "\u624b\u6301"]],
  ["plate", ["\u88c5\u76d8", "\u88dd\u76e4"]],
  ["idle", ["\u5f85\u673a", "\u5f85\u6a5f"]],
  ["moving", ["\u79fb\u52a8", "\u79fb\u52d5"]],
  ["special", ["\u7279\u6b8a\u52a8\u4f5c", "\u7279\u6b8a\u52d5\u4f5c"]],
  ["run", ["\u5954\u8dd1", "\u5954\u8dd1"]],
  ["rise", ["\u4e0a\u5347", "\u4e0a\u5347"]],
  ["fall", ["\u4e0b\u843d", "\u4e0b\u843d"]],
  ["follow", ["\u8ddf\u968f", "\u8ddf\u96a8"]],
  ["standing", ["\u7ad9\u7acb", "\u7ad9\u7acb"]],
  ["air", ["\u7a7a\u4e2d", "\u7a7a\u4e2d"]],
  ["walk", ["\u884c\u8d70", "\u884c\u8d70"]],
  ["interaction samples", ["\u4ea4\u4e92\u793a\u4f8b", "\u4e92\u52d5\u7bc4\u4f8b"]],
  ["direction samples", ["\u65b9\u5411\u793a\u4f8b", "\u65b9\u5411\u7bc4\u4f8b"]],
  ["body frames", ["\u8eab\u4f53\u52a8\u753b\u5e27", "\u8eab\u9ad4\u52d5\u756b\u5e40"]],
  ["male torso", ["\u7537\u6027\u8eaf\u5e72", "\u7537\u6027\u8ec0\u5e79"]],
  ["male shoulders", ["\u7537\u6027\u80a9\u90e8", "\u7537\u6027\u80a9\u90e8"]],
  ["female torso", ["\u5973\u6027\u8eaf\u5e72", "\u5973\u6027\u8ec0\u5e79"]],
  ["female shoulders", ["\u5973\u6027\u80a9\u90e8", "\u5973\u6027\u80a9\u90e8"]],
  ["front arm by body frame", ["\u524d\u81c2\u968f\u8eab\u4f53\u52a8\u4f5c", "\u524d\u81c2\u96a8\u8eab\u9ad4\u52d5\u4f5c"]],
  ["back arm by body frame", ["\u540e\u81c2\u968f\u8eab\u4f53\u52a8\u4f5c", "\u5f8c\u81c2\u96a8\u8eab\u9ad4\u52d5\u4f5c"]],
  ["front stretch", ["\u524d\u81c2\u4f38\u5c55", "\u524d\u81c2\u4f38\u5c55"]],
  ["back stretch", ["\u540e\u81c2\u4f38\u5c55", "\u5f8c\u81c2\u4f38\u5c55"]],
  ["legFrame", ["\u817f\u90e8\u52a8\u753b\u5e27", "\u817f\u90e8\u52d5\u756b\u5e40"]],
  ["bodyFrame", ["\u8eab\u4f53\u52a8\u753b\u5e27", "\u8eab\u9ad4\u52d5\u756b\u5e40"]],
  ["samples", ["\u793a\u4f8b", "\u7bc4\u4f8b"]],
  ["frames", ["\u5e27", "\u5e40"]],
  ["loop", ["\u5faa\u73af", "\u5faa\u74b0"]],
]);

function translate(text, locale = language) {
  const pair = translations.get(text);
  return pair && locale === "zh-CN" ? pair[0] : pair && locale === "zh-TW" ? pair[1] : text;
}

// Only the art renderer's labels use these patterns. Names and feedback are player text.
function cardLabel(text, locale = language) {
  if (locale !== "zh-CN" && locale !== "zh-TW") return text;
  const t = key => translate(key, locale);
  const tw = locale === "zh-TW";
  const frame = t("frames");
  const facts = /^(.+?) \u00b7 (\d+) frames \u00b7 (\d+ \u00d7 \d+) px \u00b7 (\d+) px gap after each frame \u00b7 (\d+) ticks per frame \u00b7 ([\d.]+) s per loop \u00b7 World drop: (animated|static image)$/.exec(text);
  if (facts) {
    const [, effect, count, size, gap, ticks, seconds, drop] = facts;
    const mode = drop === "animated" ? (tw ? "\u52d5\u756b" : "\u52a8\u753b") : (tw ? "\u975c\u614b\u5716" : "\u9759\u6001\u56fe");
    return `${t(effect)} \u00b7 ${count} ${frame} \u00b7 ${size} px \u00b7 ${frame}${tw ? "\u9593\u8ddd" : "\u95f4\u8ddd"} ${gap} px \u00b7 \u6bcf${frame} ${ticks} \u523b \u00b7 \u6bcf\u6b21${t("loop")} ${seconds} \u79d2 \u00b7 ${t("World drop")}\uff1a${mode}`;
  }
  const rate = /^Illustrative: ([\d.]+) fps$/.exec(text);
  if (rate) return `\u793a\u610f\uff1a\u6bcf\u79d2 ${rate[1]} ${frame}`;
  const timing = /^(Illustrative: )?(\d+) (ticks|updates) per frame at 60 \3\/s$/.exec(text);
  if (timing) {
    const unit = timing[3] === "ticks" ? "\u523b" : "\u6b21\u66f4\u65b0";
    return `${timing[1] ? "\u793a\u610f\uff1a" : ""}\u6bcf${frame} ${timing[2]} ${unit}\uff08\u6bcf\u79d2 60 ${unit}\uff09`;
  }
  return t(text);
}

function cardAlt(text) {
  if (language === "en-US") return text;
  const suffix = /^(.*) (loop|frames)$/.exec(text);
  if (suffix) return cardLabel(suffix[1]) + " \u00b7 " + translate(suffix[2]);
  const pair = /^(.*) \u00b7 (Original|Proposal|Finished)$/.exec(text);
  return pair ? cardLabel(pair[1]) + " \u00b7 " + translate(pair[2]) : cardLabel(text);
}
