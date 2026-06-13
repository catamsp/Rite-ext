function showGhostText(el, suggestion) {
  removeGhostText();
  if (!document.body) return;

  const ghost = document.createElement("div");
  ghost.id = "rite-ghost";
  ghost.textContent = suggestion;

  const rect = el.getBoundingClientRect();
  const styles = window.getComputedStyle(el);

  Object.assign(ghost.style, {
    position: "fixed",
    left: (rect.left + parseFloat(styles.paddingLeft || 0)) + "px",
    top: (rect.top + parseFloat(styles.paddingTop || 0)) + "px",
    maxWidth: (rect.width - parseFloat(styles.paddingLeft || 0) - parseFloat(styles.paddingRight || 0)) + "px",
    color: "rgba(255,255,255,0.35)",
    fontFamily: styles.fontFamily,
    fontSize: styles.fontSize,
    fontStyle: "italic",
    pointerEvents: "none",
    whiteSpace: "pre-wrap",
    wordWrap: "break-word",
    zIndex: "2147483647",
    lineHeight: styles.lineHeight
  });

  document.body.appendChild(ghost);

  function handler(e) {
    if (e.key === "Tab") {
      e.preventDefault();
      const current = getElementText(el);
      setElementText(el, current + suggestion);
      removeGhostText();
      document.removeEventListener("keydown", handler, true);
    } else if (e.key === "Escape") {
      removeGhostText();
      document.removeEventListener("keydown", handler, true);
    }
  }
  document.addEventListener("keydown", handler, true);
}

function removeGhostText() {
  const existing = document.getElementById("rite-ghost");
  if (existing) existing.remove();
}
