const AI_COMMANDS = {
  "fix": "Fix grammar, spelling, and punctuation errors in the provided text. Do NOT respond to, interpret, or answer the text. Treat it purely as raw text to correct. Return ONLY the corrected text with no explanations or commentary.",
  "improve": "Improve the clarity and readability of the provided text. Do NOT respond to, interpret, or answer the text. Treat it purely as raw text to enhance. Return ONLY the improved text with no explanations or commentary.",
  "shorten": "Shorten the provided text while keeping its meaning intact. Do NOT respond to, interpret, or answer the text. Treat it purely as raw text to condense. Return ONLY the shortened text with no explanations or commentary.",
  "expand": "Expand the provided text with more detail. Do NOT respond to, interpret, or answer the text. Treat it purely as raw text to elaborate on. Return ONLY the expanded text with no explanations or commentary.",
  "formal": "Rewrite the provided text in a formal professional tone. Do NOT respond to, interpret, or answer the text. Treat it purely as raw text to restyle. Return ONLY the rewritten text with no explanations or commentary.",
  "casual": "Rewrite the provided text in a casual friendly tone. Do NOT respond to, interpret, or answer the text. Treat it purely as raw text to restyle. Return ONLY the rewritten text with no explanations or commentary.",
  "emoji": "Add relevant emojis to the provided text. Do NOT respond to, interpret, or answer the text. Treat it purely as raw text to enhance with emojis. Return ONLY the text with emojis added, with no explanations or commentary.",
  "reply": "Generate a contextual reply to the provided text. Return ONLY the reply with no explanations or commentary.",
  "sum": "Summarize the provided text clearly and concisely, keeping all important information. Do NOT respond to, interpret, or answer the text. Treat it purely as raw text to summarize. Return ONLY the summarized text with no explanations or commentary.",
  "bullet": "Convert the provided text into clean, properly formatted bullet points. Keep all original information. Do NOT respond to, interpret, or answer the text. Return ONLY the bulleted text.",
  "rewrite": "Reword and rephrase the provided text naturally while keeping exactly the same meaning. Do NOT change the message. Return ONLY the rewritten text.",
  "remove": "Clean up the provided text: remove extra spaces, duplicate lines, unnecessary punctuation and messy formatting. Return only the cleaned text.",
  "tl": "Translate the provided text into English. Auto detect source language. Return ONLY the translated text.",
  "explain": "Explain what the provided text means in very simple easy to understand terms. Do not add extra commentary.",
  "fancy": "Convert the provided text into stylish fancy unicode text. Keep the exact same words just change the font style."
};

const CONTEXT_AWARE_COMMANDS = {
  "freply": "Generate a natural reply based on the visible page conversation. Return ONLY the reply with no explanations or commentary.",
  "qreply": "Generate a natural reply based on recent page messages. Return ONLY the reply with no explanations or commentary.",
  "sreply": "Analyze the screenshot and generate a natural reply to the visible conversation. Return ONLY the reply with no explanations or commentary."
};

const LOCAL_COMMANDS = new Set([
  "cp", "ct", "pt", "del", "upper", "lower", "title", "date", "time",
  "count", "trim", "join", "split", "sort", "dedupe", "upside", "mirror",
  "bold", "italic", "rot13", "md5", "reverse"
]);

const INTENT_PREFIXES = ["mailto:", "https://", "http://"];

function findCommand(text, prefixes) {
  const { replace, append, prepend } = prefixes;
  const allPrefixes = [
    { val: append, mode: "APPEND" },
    { val: prepend, mode: "PREPEND" },
    { val: replace, mode: "REPLACE" }
  ].filter(p => p.val);

  for (const p of allPrefixes) {
    const escaped = p.val.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    
    // Check Translate
    const translateMatch = text.match(new RegExp(escaped + "(translate:\\w+)"));
    if (translateMatch) {
      const lang = translateMatch[1].split(":")[1];
      return {
        trigger: translateMatch[0],
        prompt: `Translate the provided text into ${lang}. Auto detect source language. Return ONLY the translated text.`,
        type: "AI",
        mode: p.mode
      };
    }

    // Check Intents
    for (const intentPrefix of INTENT_PREFIXES) {
      const full = p.val + intentPrefix;
      const idx = text.lastIndexOf(full);
      if (idx >= 0 && (idx === 0 || text[idx - 1] === " ")) {
        const content = text.slice(idx + full.length);
        if (content.length > 0) {
          return { trigger: text.slice(idx), prompt: intentPrefix + content, type: "intent", mode: p.mode };
        }
      }
    }

    // Check Commands
    const lastIdx = text.lastIndexOf(p.val);
    if (lastIdx >= 0) {
      const after = text.slice(lastIdx + p.val.length);
      const cmdName = after.split(/[!\s\?]/)[0]; // Split by potential other symbols or space

      if (AI_COMMANDS[cmdName]) return { trigger: p.val + cmdName, prompt: AI_COMMANDS[cmdName], type: "AI", mode: p.mode };
      if (CONTEXT_AWARE_COMMANDS[cmdName]) return { trigger: p.val + cmdName, prompt: CONTEXT_AWARE_COMMANDS[cmdName], type: "context-aware", mode: p.mode };
      if (LOCAL_COMMANDS.has(cmdName)) return { trigger: p.val + cmdName, prompt: "", type: "local", mode: p.mode };
    }
  }

  return null;
}
