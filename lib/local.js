async function writeClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch {}
    document.body.removeChild(ta);
  }
}

async function readClipboard() {
  try {
    return await navigator.clipboard.readText();
  } catch {
    const ta = document.createElement("textarea");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    document.body.appendChild(ta);
    ta.focus();
    try {
      if (document.execCommand("paste")) {
        const text = ta.value;
        document.body.removeChild(ta);
        if (text) return text;
      }
    } catch {}
    document.body.removeChild(ta);
    showToast("Clipboard access denied by site");
    return "";
  }
}

const LocalCommands = {
  async cp(text) {
    await writeClipboard(text);
    return text;
  },
  async ct(text) {
    await writeClipboard(text);
    return "";
  },
  async pt() {
    return await readClipboard();
  },
  del() {
    return "";
  },
  upper(text) {
    return text.toUpperCase();
  },
  lower(text) {
    return text.toLowerCase();
  },
  title(text) {
    return text.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(" ");
  },
  date() {
    const d = new Date();
    return d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0") + " " +
      String(d.getHours()).padStart(2, "0") + ":" +
      String(d.getMinutes()).padStart(2, "0");
  },
  time() {
    const d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" +
      String(d.getMinutes()).padStart(2, "0");
  },
  count(text) {
    if (!text) return "";
    const words = text.split(/\s+/).filter(Boolean).length;
    return `[${words} words | ${text.length} chars]`;
  },
  trim(text) {
    return text.replace(/\s+/g, " ").trim();
  },
  join(text) {
    return text.replace(/\n+/g, " ");
  },
  split(text) {
    return text.match(/.{1,80}/g)?.join("\n") || text;
  },
  sort(text) {
    return text.split("\n").sort().join("\n");
  },
  dedupe(text) {
    return [...new Set(text.split("\n"))].join("\n");
  },
  upside(text) {
    const map = {
      'a':'ɐ','b':'q','c':'ɔ','d':'p','e':'ǝ','f':'ɟ','g':'ƃ','h':'ɥ','i':'ᴉ','j':'ɾ',
      'k':'ʞ','l':'l','m':'ɯ','n':'u','o':'o','p':'d','q':'b','r':'ɹ','s':'s','t':'ʇ',
      'u':'n','v':'ʌ','w':'ʍ','x':'x','y':'ʎ','z':'z'
    };
    return text.split("").reverse().map(c => map[c.toLowerCase()] || c).join("");
  },
  mirror(text) {
    return text.split("").reverse().join("");
  },
  bold(text) {
    const offsets = { lower: 0x1D41A, upper: 0x1D400 };
    return text.split("").map(c => {
      const code = c.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(offsets.upper + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(offsets.lower + (code - 97));
      return c;
    }).join("");
  },
  italic(text) {
    const offsets = { lower: 0x1D44E, upper: 0x1D434 };
    return text.split("").map(c => {
      const code = c.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(offsets.upper + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(offsets.lower + (code - 97));
      return c;
    }).join("");
  },
  rot13(text) {
    return text.replace(/[a-zA-Z]/g, c => {
      const base = c <= "Z" ? 65 : 97;
      return String.fromCharCode(base + (c.charCodeAt(0) - base + 13) % 26);
    });
  },
  async md5(text) {
    const msgBuffer = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest("MD5", msgBuffer).catch(() => null);
    if (!hashBuffer) {
      let hash = 0;
      for (let i = 0; i < text.length; i++) {
        const char = text.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash |= 0;
      }
      return Math.abs(hash).toString(16).padStart(8, "0");
    }
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
  },
  reverse(text) {
    return text.split(" ").reverse().join(" ");
  }
};

async function executeLocalCommand(command, cleanText, mode, prefix) {
  let p = typeof prefix === 'string' ? prefix : '';
  if (!p && typeof prefix === 'object') {
    p = [prefix.replace, prefix.append, prefix.prepend].find(p => p && command.trigger.startsWith(p)) || '';
  }
  if (!p) return cleanText;
  const cmdName = extractCmdName(command.trigger, p);
  const fn = LocalCommands[cmdName];
  if (!fn) return cleanText;

  const result = await fn(cleanText);
  return result;
}
