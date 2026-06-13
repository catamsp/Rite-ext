const SCREEN_CONTEXT_UI_LABELS = new Set([
  "Back", "Home", "Recents", "Send", "Attach", "Search",
  "Copy", "Paste", "Cut", "Select All", "Undo", "Redo",
  "Done", "Cancel", "OK", "Yes", "No", "Menu", "More",
  "Settings", "Close", "Open", "Next", "Previous", "Submit"
]);

function collectScreenContext(mode) {
  mode = mode || "FULL";
  const texts = [];

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest("script, style, noscript, svg")) return NodeFilter.FILTER_REJECT;
      if (parent.tagName === "INPUT" || parent.tagName === "TEXTAREA") return NodeFilter.FILTER_REJECT;
      if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;

      const text = node.textContent.trim();
      if (text.length < 3) return NodeFilter.FILTER_REJECT;
      if (SCREEN_CONTEXT_UI_LABELS.has(text)) return NodeFilter.FILTER_REJECT;
      if (parent.closest("button, [role=button], [role=checkbox], [role=switch], [role=tab]")) return NodeFilter.FILTER_REJECT;

      return NodeFilter.FILTER_ACCEPT;
    }
  });

  let node;
  while (node = walker.nextNode()) {
    texts.push(node.textContent.trim());
  }

  const deduped = texts.filter((t, i) => i === 0 || t !== texts[i - 1]);

  if (mode === "QUICK") return deduped.slice(-5).join("\n");
  return deduped.join("\n");
}
