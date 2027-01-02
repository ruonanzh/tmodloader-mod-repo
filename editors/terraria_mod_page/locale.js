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
  ["Page changed outside this editor. Click Reload to view it.", ["\u9875\u9762\u5df2\u5728\u5916\u90e8\u4fee\u6539\uff0c\u70b9\u51fb\u91cd\u65b0\u52a0\u8f7d\u67e5\u770b\u3002", "\u9801\u9762\u5df2\u5728\u5916\u90e8\u4fee\u6539\uff0c\u9ede\u64ca\u91cd\u65b0\u8f09\u5165\u67e5\u770b\u3002"]],
  ["Page changed outside this editor. Click Reload to view it. Reloading will discard unsent changes.", ["\u9875\u9762\u5df2\u5728\u5916\u90e8\u4fee\u6539\uff0c\u70b9\u51fb\u91cd\u65b0\u52a0\u8f7d\u67e5\u770b\u3002\u91cd\u65b0\u52a0\u8f7d\u4f1a\u4e22\u5f03\u672a\u53d1\u9001\u7684\u4fee\u6539\u3002", "\u9801\u9762\u5df2\u5728\u5916\u90e8\u4fee\u6539\uff0c\u9ede\u64ca\u91cd\u65b0\u8f09\u5165\u67e5\u770b\u3002\u91cd\u65b0\u8f09\u5165\u6703\u6368\u68c4\u672a\u50b3\u9001\u7684\u4fee\u6539\u3002"]],
  ["Could not read the page. Click Reload to try again.", ["\u65e0\u6cd5\u8bfb\u53d6\u9875\u9762\u3002\u70b9\u51fb\u91cd\u65b0\u52a0\u8f7d\u91cd\u8bd5\u3002", "\u7121\u6cd5\u8b80\u53d6\u9801\u9762\u3002\u9ede\u64ca\u91cd\u65b0\u8f09\u5165\u518d\u8a66\u4e00\u6b21\u3002"]],
  ["Page reloaded. Unsent changes were discarded.", ["\u9875\u9762\u5df2\u91cd\u65b0\u52a0\u8f7d\u3002\u5df2\u4e22\u5f03\u672a\u53d1\u9001\u7684\u4fee\u6539\u3002", "\u9801\u9762\u5df2\u91cd\u65b0\u8f09\u5165\u3002\u5df2\u6368\u68c4\u672a\u50b3\u9001\u7684\u4fee\u6539\u3002"]],
  [". Unsent comments were discarded.", ["\u3002\u5df2\u4e22\u5f03\u672a\u53d1\u9001\u7684\u6279\u6ce8\u3002", "\u3002\u5df2\u6368\u68c4\u672a\u50b3\u9001\u7684\u8a3b\u89e3\u3002"]],
  [". You have the latest version.", ["\u3002\u5f53\u524d\u4e3a\u6700\u65b0\u7248\u672c\u3002", "\u3002\u76ee\u524d\u70ba\u6700\u65b0\u7248\u672c\u3002"]],
  ["Showing previous comments.", ["\u6b63\u5728\u663e\u793a\u4e4b\u524d\u7684\u6279\u6ce8\u3002", "\u6b63\u5728\u986f\u793a\u5148\u524d\u7684\u8a3b\u89e3\u3002"]],
  ["Select text to add a comment.", ["\u9009\u4e2d\u6587\u5b57\u6dfb\u52a0\u6279\u6ce8\u3002", "\u9078\u53d6\u6587\u5b57\u65b0\u589e\u8a3b\u89e3\u3002"]],
  ["Food platter", ["\u98df\u7269\u76d8", "\u98df\u7269\u76e4"]],
  ["Inventory and world", ["\u7269\u54c1\u680f\u4e0e\u4e16\u754c\u6389\u843d", "\u7269\u54c1\u6b04\u8207\u4e16\u754c\u6389\u843d"]],
  ["Held", ["\u624b\u6301", "\u624b\u6301"]],
  ["Plated", ["\u6446\u76d8", "\u64fa\u76e4"]],
  ["Inventory icon", ["\u7269\u54c1\u680f\u56fe\u6807", "\u7269\u54c1\u6b04\u5716\u793a"]],
  ["Inventory icon at native size", ["\u539f\u5c3a\u5bf8\u7269\u54c1\u680f\u56fe\u6807", "\u539f\u5c3a\u5bf8\u7269\u54c1\u6b04\u5716\u793a"]],
  ["Original artwork", ["\u539f\u56fe", "\u539f\u5716"]],
  ["Finished tile sheet", ["\u6210\u54c1\u56fe\u96c6", "\u6210\u54c1\u5716\u96c6"]],
  ["Tile connections", ["\u65b9\u5757\u8fde\u63a5", "\u65b9\u584a\u9023\u63a5"]],
  ["Wall connections", ["\u80cc\u666f\u5899\u8fde\u63a5", "\u80cc\u666f\u7246\u9023\u63a5"]],
  ["Continuous surface", ["\u8fde\u7eed\u94fa\u8bbe", "\u9023\u7e8c\u92ea\u8a2d"]],
  ["Tile sheet", ["\u65b9\u5757\u56fe\u96c6", "\u65b9\u584a\u5716\u96c6"]],
  ["Stone transition", ["\u4e0e\u77f3\u5934\u7684\u8854\u63a5", "\u8207\u77f3\u982d\u7684\u929c\u63a5"]],
  ["Gray Brick transition", ["\u4e0e\u7070\u7816\u7684\u8854\u63a5", "\u8207\u7070\u78da\u7684\u929c\u63a5"]],
  ["Mud transition", ["\u4e0e\u6ce5\u5757\u7684\u8854\u63a5", "\u8207\u6ce5\u584a\u7684\u929c\u63a5"]],
  ["Ash transition", ["\u4e0e\u7070\u70ec\u7684\u8854\u63a5", "\u8207\u7070\u71fc\u7684\u929c\u63a5"]],
  ["Dirt transition", ["\u4e0e\u6ce5\u571f\u7684\u8854\u63a5", "\u8207\u6ce5\u571f\u7684\u929c\u63a5"]],
  ["Window opening", ["\u7a97\u6d1e\u8fb9\u7f18", "\u7a97\u6d1e\u908a\u7de3"]],
  ["Reference", ["\u53c2\u8003\u56fe", "\u53c3\u8003\u5716"]],
  ["Generated texture", ["\u751f\u6210\u7684\u8d34\u56fe", "\u7522\u751f\u7684\u8cbc\u5716"]],
  ["Tile sheet \u00b7 page 1 of 16", ["\u65b9\u5757\u56fe\u96c6 \u00b7 \u7b2c 1 \u9875\uff0c\u5171 16 \u9875", "\u65b9\u584a\u5716\u96c6 \u00b7 \u7b2c 1 \u9801\uff0c\u5171 16 \u9801"]],
  ["Single block / Row / Corner / Cluster", ["\u5355\u5757 / \u6a2a\u6392 / \u8f6c\u89d2 / \u6210\u7247", "\u55ae\u584a / \u6a6b\u6392 / \u8f49\u89d2 / \u6210\u7247"]],
  ["First Frame", ["\u9996\u5e27", "\u9996\u5e40"]],
  ["Source", ["\u539f\u56fe", "\u539f\u5716"]],
  ["Character", ["\u89d2\u8272", "\u89d2\u8272"]],
  ["Player", ["\u73a9\u5bb6", "\u73a9\u5bb6"]],
  ["Game PNG", ["\u6e38\u620f PNG", "\u904a\u6232 PNG"]],
  ["Game size", ["\u6e38\u620f\u5185\u5c3a\u5bf8", "\u904a\u6232\u5167\u5c3a\u5bf8"]],
  ["Video first frame", ["\u89c6\u9891\u9996\u5e27", "\u5f71\u7247\u9996\u5e40"]],
  ["Raw PNG", ["\u539f\u59cb PNG", "\u539f\u59cb PNG"]],
  ["First Frame PNG", ["\u9996\u5e27 PNG", "\u9996\u5e40 PNG"]],
  ["Source video", ["\u539f\u89c6\u9891", "\u539f\u59cb\u5f71\u7247"]],
  ["Selected source poses", ["\u9009\u4e2d\u7684\u539f\u59cb\u59ff\u52bf", "\u9078\u53d6\u7684\u539f\u59cb\u59ff\u52e2"]],
  ["Attack", ["\u653b\u51fb", "\u653b\u64ca"]],
  ["Mirrored", ["\u6c34\u5e73\u7ffb\u8f6c", "\u6c34\u5e73\u7ffb\u8f49"]],
  ["Guide", ["\u5411\u5bfc", "\u56ae\u5c0e"]],
  ["Original sprite sheet", ["\u539f\u59cb\u56fe\u96c6", "\u539f\u59cb\u5716\u96c6"]],
  ["Animation", ["\u52a8\u753b", "\u52d5\u756b"]],
  ["Play", ["\u64ad\u653e", "\u64ad\u653e"]],
  ["Pause", ["\u6682\u505c", "\u66ab\u505c"]],
  ["Light", ["\u6d45\u8272\u80cc\u666f", "\u6dfa\u8272\u80cc\u666f"]],
  ["Selected frames", ["\u9009\u4e2d\u7684\u5e27", "\u9078\u53d6\u7684\u5e40"]],
  ["Game frame \u00b7 #Source frame", ["\u6e38\u620f\u5e27 \u00b7 #\u539f\u89c6\u9891\u5e27", "\u904a\u6232\u5e40 \u00b7 #\u539f\u59cb\u5f71\u7247\u5e40"]],
  ["Sprite sheet", ["\u7cbe\u7075\u56fe\u96c6", "\u7cbe\u9748\u5716\u96c6"]],
  ["Equipment \u00b7 Offline preview", ["\u88c5\u5907 \u00b7 \u79bb\u7ebf\u9884\u89c8", "\u88dd\u5099 \u00b7 \u96e2\u7dda\u9810\u89bd"]],
  ["Equipment", ["\u88c5\u5907", "\u88dd\u5099"]],
  ["Idle", ["\u7ad9\u7acb", "\u7ad9\u7acb"]],
  ["Walk", ["\u884c\u8d70", "\u884c\u8d70"]],
  ["Use item", ["\u4f7f\u7528\u7269\u54c1", "\u4f7f\u7528\u7269\u54c1"]],
  ["Swing", ["\u6325\u5251", "\u63ee\u528d"]],
  ["Jump", ["\u8df3\u8dc3", "\u8df3\u8e8d"]],
  ["HandsOn", ["\u524d\u624b", "\u524d\u624b"]],
  ["HandsOff", ["\u540e\u624b", "\u5f8c\u624b"]],
  ["Shoes", ["\u978b\u5b50", "\u978b\u5b50"]],
  ["Waist", ["\u8170\u9970", "\u8170\u98fe"]],
  ["Shield", ["\u76fe\u724c", "\u76fe\u724c"]],
  ["Neck", ["\u9888\u9970", "\u9838\u98fe"]],
  ["Face", ["\u9762\u9970", "\u9762\u98fe"]],
  ["Balloon", ["\u6c14\u7403", "\u6c23\u7403"]],
  ["Beard", ["\u80e1\u987b", "\u9b0d\u9b1a"]],
  ["Hair", ["\u53d1\u578b", "\u9aee\u578b"]],
  ["HairAlt", ["\u5e3d\u4e0b\u53d1\u578b", "\u5e3d\u4e0b\u9aee\u578b"]],
  ["Wings", ["\u7fc5\u8180", "\u7fc5\u8180"]],
  ["Mount \u00b7 Offline preview", ["\u5750\u9a91 \u00b7 \u79bb\u7ebf\u9884\u89c8", "\u5750\u9a0e \u00b7 \u96e2\u7dda\u9810\u89bd"]],
  ["Mount", ["\u5750\u9a91", "\u5750\u9a0e"]],
  ["Mount layers", ["\u5750\u9a91\u56fe\u5c42", "\u5750\u9a0e\u5716\u5c64"]],
  ["Unmounted", ["\u672a\u9a91\u4e58", "\u672a\u9a0e\u4e58"]],
  ["BackExtra", ["\u540e\u65b9\u9644\u52a0\u5c42", "\u5f8c\u65b9\u9644\u52a0\u5c64"]],
  ["FrontExtra", ["\u524d\u65b9\u9644\u52a0\u5c42", "\u524d\u65b9\u9644\u52a0\u5c64"]],
  ["Front", ["\u524d\u65b9", "\u524d\u65b9"]],
  ["Flight", ["\u98de\u884c", "\u98db\u884c"]],
  ["Run", ["\u5954\u8dd1", "\u5954\u8dd1"]],
  ["Unequipped", ["\u672a\u7a7f\u6234", "\u672a\u7a7f\u6234"]],
  ["Right", ["\u671d\u53f3", "\u671d\u53f3"]],
  ["Left", ["\u671d\u5de6", "\u671d\u5de6"]],
  ["Frame", ["\u5e27", "\u5e40"]],
  ["Head", ["\u5934\u90e8", "\u982d\u90e8"]],
  ["Body", ["\u4e0a\u8eab", "\u4e0a\u8eab"]],
  ["Legs", ["\u817f\u90e8", "\u817f\u90e8"]],
  ["Back", ["\u80cc\u90e8", "\u80cc\u90e8"]],
  ["Original PNG", ["\u539f\u59cb PNG", "\u539f\u59cb PNG"]],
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
  const wallSheet = /^Wall sheet \u00b7 (\d+ \u00d7 \d+)$/.exec(text);
  if (wallSheet) return (tw ? "\u80cc\u666f\u7246\u5716\u96c6 \u00b7 " : "\u80cc\u666f\u5899\u56fe\u96c6 \u00b7 ") + wallSheet[1];
  const terrain = /^(?:(\d+ \u00d7 \d+) repeat \u00b7 )?16 \u00d7 16 px per (tile|wall cell) \u00b7 Offline preview$/.exec(text);
  if (terrain) {
    const repeat = terrain[1] ? terrain[1] + (tw ? " \u5faa\u74b0\u92ea\u8a2d \u00b7 " : " \u5faa\u73af\u94fa\u8bbe \u00b7 ") : "";
    const cell = terrain[2] === "tile" ? "\u6bcf\u683c" : (tw ? "\u6bcf\u683c\u80cc\u666f\u7246" : "\u6bcf\u683c\u80cc\u666f\u5899");
    return repeat + cell + " 16 \u00d7 16 " + (tw ? "\u50cf\u7d20 \u00b7 \u96e2\u7dda\u9810\u89bd" : "\u50cf\u7d20 \u00b7 \u79bb\u7ebf\u9884\u89c8");
  }
  const placed = /^Placed furniture \u00b7 (\d+ \u00d7 \d+) tiles$/.exec(text);
  if (placed) return `${tw ? "\u5bb6\u5177\u64fa\u653e" : "\u5bb6\u5177\u6446\u653e"} \u00b7 ${placed[1]} \u683c`;
  const state = /^State (\d+)$/.exec(text);
  if (state) return (tw ? "\u72c0\u614b " : "\u72b6\u6001 ") + state[1];
  const canvas = /^Character (\d+ \u00d7 \d+) px\s*\u00b7\s*Animation canvas (\d+ \u00d7 \d+) px$/.exec(text);
  if (canvas) return `\u89d2\u8272 ${canvas[1]} px \u00b7 ${tw ? "\u52d5\u756b\u756b\u5e03" : "\u52a8\u753b\u753b\u5e03"} ${canvas[2]} px`;
  if (text === "Animation canvas \u00b7 Untrimmed")
    return tw ? "\u52d5\u756b\u756b\u5e03 \u00b7 \u672a\u88c1\u5207" : "\u52a8\u753b\u753b\u5e03 \u00b7 \u672a\u88c1\u5207";
  const bottom = /^Bottom margin (\d+(?:\u2013\d+)? px)$/.exec(text);
  if (bottom) return "\u5e95\u90e8\u7559\u767d " + bottom[1];
  const size = /^Character (\d+ \u00d7 \d+) px\s*\u00b7\s*Game frame (\d+ \u00d7 \d+) px$/.exec(text);
  if (size) return `\u89d2\u8272 ${size[1]} px \u00b7 ${tw ? "\u904a\u6232\u5e40" : "\u6e38\u620f\u5e27"} ${size[2]} px`;
  const blocks = /^Offline comparison \u00b7 (\d+ \u00d7 \d+) px blocks$/.exec(text);
  if (blocks) return (tw ? "\u96e2\u7dda\u6bd4\u8f03 \u00b7 \u50cf\u7d20\u584a " : "\u79bb\u7ebf\u5bf9\u6bd4 \u00b7 \u50cf\u7d20\u5757 ") + blocks[1] + " px";
  const key = /^Show background (#[\da-f]+)$/i.exec(text);
  if (key) return (tw ? "\u986f\u793a\u80cc\u666f " : "\u663e\u793a\u80cc\u666f ") + key[1];
  const count = /^(\d+) frames \u00b7 (\d+ \u00d7 \d+ px)$/.exec(text);
  if (count) return `${count[1]} ${frame} \u00b7 ${count[2]}`;
  const sheet = /^Sheet (\d+ \u00d7 \d+ px)$/.exec(text);
  if (sheet) return (tw ? "\u5716\u96c6 " : "\u56fe\u96c6 ") + sheet[1];
  const speed = /^([\d.]+) s \u00b7 ([\d.]+) FPS(?: \u00b7 (\d+) ticks\/frame)?$/.exec(text);
  if (speed) return `${speed[1]} \u79d2 \u00b7 \u6bcf\u79d2 ${speed[2]} ${frame}` +
    (speed[3] ? ` \u00b7 \u6bcf${frame} ${speed[3]} \u523b` : "");
  const ticks = /^\u00b7 (\d+) ticks\/frame$/.exec(text);
  if (ticks) return `\u00b7 \u6bcf${frame} ${ticks[1]} \u523b`;
  const label = /^(Game PNG|Game size|Video first frame|Animation|Source video|Original PNG)( \u00b7 .+)$/.exec(text);
  if (label) return t(label[1]) + label[2];
  if (text.endsWith(" \u2193")) return t(text.slice(0, -2)) + " \u2193";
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
  const suffix = /^(.*?)( native)? (loop|frames)$/.exec(text);
  if (suffix) {
    const size = suffix[2] ? " \u00b7 \u539f\u5c3a\u5bf8" : "";
    return cardLabel(suffix[1]) + size + " \u00b7 " + translate(suffix[3]);
  }
  const pair = /^(.*) \u00b7 (Original|Proposal|Finished)$/.exec(text);
  return pair ? cardLabel(pair[1]) + " \u00b7 " + translate(pair[2]) : cardLabel(text);
}
