function crypt(text, salt) {
  if (!text || !salt) return text || "";
  return btoa(text.split('').map((char, i) => 
    String.fromCharCode(char.charCodeAt(0) ^ salt.charCodeAt(i % salt.length))
  ).join(''));
}

function decrypt(encoded, salt) {
  if (!encoded || !salt) return encoded || "";
  try {
    const decoded = atob(encoded);
    return decoded.split('').map((char, i) => 
      String.fromCharCode(char.charCodeAt(0) ^ salt.charCodeAt(i % salt.length))
    ).join('');
  } catch { return ""; }
}

const DEFAULT_PREFIX_REPLACE = "?";
const DEFAULT_PREFIX_APPEND = "!";
const DEFAULT_PREFIX_PREPEND = "+";

function getCommandMode(trigger, prefixes) {
  if (trigger.startsWith(prefixes.append)) return "APPEND";
  if (trigger.startsWith(prefixes.prepend)) return "PREPEND";
  return "REPLACE";
}

function applyMode(original, result, mode) {
  switch (mode) {
    case "REPLACE": return result;
    case "APPEND": return original ? original + "\n" + result : result;
    case "PREPEND": return original ? result + "\n" + original : result;
    default: return result;
  }
}

function extractCmdName(trigger, prefix) {
  if (trigger.startsWith(prefix)) return trigger.slice(prefix.length);
  return trigger;
}

function isPasswordField(el) {
  return el.type === "password" || el.autocomplete === "current-password";
}

function getActiveElement() {
  const el = document.activeElement;
  if (!el) return null;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return el;
  if (el.isContentEditable) return el;
  const editor = el.closest('[contenteditable="true"]');
  if (editor) return editor;
  return null;
}

function getElementText(el) {
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return el.value;
  if (el.isContentEditable) {
    const spans = el.querySelectorAll('[data-lexical-text]');
    if (spans.length > 0) {
      return Array.from(spans).map(s => s.textContent).join('');
    }
    return el.innerText || el.textContent || "";
  }
  return "";
}

function setElementText(el, text) {
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
    const nativeSetter = Object.getOwnPropertyDescriptor(proto.prototype, "value").set;
    nativeSetter.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (el.isContentEditable) {
    el.focus();
    document.execCommand("selectAll");
    if (text === "") {
      document.execCommand("delete");
    } else {
      document.execCommand("insertText", false, text);
    }
  }
}

async function getAllPrefixes() {
  try {
    const res = await chrome.storage.local.get(["prefixReplace", "prefixAppend", "prefixPrepend"]);
    return {
      replace: res.prefixReplace || DEFAULT_PREFIX_REPLACE,
      append: res.prefixAppend || DEFAULT_PREFIX_APPEND,
      prepend: res.prefixPrepend || DEFAULT_PREFIX_PREPEND
    };
  } catch {
    return { replace: DEFAULT_PREFIX_REPLACE, append: DEFAULT_PREFIX_APPEND, prepend: DEFAULT_PREFIX_PREPEND };
  }
}

function showToast(message) {
  if (!document.body) return;
  const existing = document.querySelector(".rite-toast");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.className = "rite-toast";
  toast.textContent = message;
  Object.assign(toast.style, {
    position: "fixed",
    bottom: "24px",
    left: "50%",
    transform: "translateX(-50%)",
    background: "#E6323232",
    color: "white",
    padding: "10px 20px",
    borderRadius: "24px",
    fontSize: "14px",
    fontFamily: "system-ui, sans-serif",
    zIndex: "2147483647",
    boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
    animation: "riteToastIn 0.3s ease-out"
  });
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = "riteToastOut 0.3s ease-in forwards";
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
