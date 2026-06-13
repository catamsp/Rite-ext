importScripts("lib/utils.js", "lib/api-clients.js");

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "AI_GENERATE") {
    handleAIGenerate(msg).then(result => sendResponse({ result })).catch(e => sendResponse({ error: e.message }));
    return true;
  }

  if (msg.type === "CAPTURE_TAB") {
    chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" })
      .then(dataUrl => sendResponse({ dataUrl }))
      .catch(e => sendResponse({ error: e.message }));
    return true;
  }

  if (msg.type === "GET_ALL_TABS") {
    chrome.tabs.query({}, tabs => {
      sendResponse({ tabs: tabs.map(t => ({ id: t.id, url: t.url, title: t.title })) });
    });
    return true;
  }

  if (msg.type === "READ_TAB_CONTENT") {
    chrome.scripting.executeScript({
      target: { tabId: msg.tabId },
      files: ["lib/utils.js", "lib/screen-context.js"]
    }).then(() => {
      return chrome.tabs.sendMessage(msg.tabId, { type: "EXTRACT_TEXT", mode: msg.mode });
    }).then(sendResponse).catch(e => sendResponse({ error: e.message }));
    return true;
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const result = await chrome.storage.local.get("vaultSalt");
  if (!result.vaultSalt) {
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(b => b.toString(16).padStart(2, '0')).join('');
    await chrome.storage.local.set({ vaultSalt: salt });
  }

  chrome.contextMenus.create({ id: "rite-fix", title: "Rite: Fix grammar", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "rite-summarize", title: "Rite: Summarize", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "rite-translate", title: "Rite: Translate to English", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "rite-explain", title: "Rite: Explain simply", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "rite-improve", title: "Rite: Improve writing", contexts: ["selection"] });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const commandMap = {
    "rite-fix": "fix", "rite-summarize": "sum", "rite-translate": "tl", "rite-explain": "explain", "rite-improve": "improve"
  };
  const cmd = commandMap[info.menuItemId];
  if (cmd) {
    chrome.tabs.sendMessage(tab.id, { type: "CONTEXT_MENU_COMMAND", command: cmd, text: info.selectionText });
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === "quick-input") {
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
      if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { type: "OPEN_QUICK_INPUT" });
    });
  }
});

async function handleAIGenerate(msg) {
  const settings = await chrome.storage.local.get([
    "provider", "customEndpoint", "temperature", "apiKeysVault", "vaultSalt", "selectedModels"
  ]);

  // Self-heal missing salt
  let salt = settings.vaultSalt;
  if (!salt) {
    salt = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(b => b.toString(16).padStart(2, '0')).join('');
    await chrome.storage.local.set({ vaultSalt: salt });
  }

  let virtualProvider = settings.provider || "gemini_api";
  if (!virtualProvider.includes('_')) virtualProvider += "_api";

  const [provider, type] = virtualProvider.split('_');
  const isPublicSelection = (type === 'public');
  const temp = settings.temperature ?? 0.5;
  const vault = settings.apiKeysVault || [];
  const selectedModels = settings.selectedModels?.[virtualProvider] || {};
  
  let model = selectedModels.text;
  if (msg.image || msg.prompt.includes("screenshot")) {
    model = selectedModels.vision || model;
  } else if (msg.prompt.toLowerCase().includes("code")) {
    model = selectedModels.coding || model;
  }

  const keysToTry = vault.filter(k => 
    k.provider === provider && 
    k.enabled !== false &&
    (isPublicSelection ? k.id.startsWith("public-") : !k.id.startsWith("public-"))
  );

  if (keysToTry.length === 0) {
    throw new Error(`Vault check failed: No enabled ${isPublicSelection ? 'Public' : 'API'} keys found for ${provider}.`);
  }

  let lastError = null;

  for (const entry of keysToTry) {
    if (entry.status === "EXPIRED" || entry.status === "RATE_LIMITED") continue;

    const apiKey = entry.key ? decrypt(entry.key, salt) : "";
    try {
      let result;
      if (provider === "gemini") {
        const activeModel = model || "gemini-1.5-flash";
        result = (msg.image || msg.prompt.includes("screenshot"))
          ? await geminiGenerateWithImage(msg.prompt, msg.image, apiKey, activeModel, temp)
          : await geminiGenerate(msg.prompt, msg.text, apiKey, activeModel, temp, msg.screenContext, msg.systemPromptOverride);
      } else {
        let endpoint = "";
        if (provider === "groq") endpoint = "https://api.groq.com/openai/v1";
        else if (provider === "cerebras") endpoint = "https://api.cerebras.ai/v1";
        else if (provider === "openai") endpoint = "https://api.openai.com/v1";
        else if (provider === "openrouter") endpoint = "https://openrouter.ai/api/v1";
        else if (provider === "mistral") endpoint = "https://api.mistral.ai/v1";
        else if (provider === "github") endpoint = "https://models.inference.ai.azure.com";
        else if (provider === "nvidia") endpoint = "https://integrate.api.nvidia.com/v1";
        else if (provider === "huggingface") endpoint = "https://api-inference.huggingface.co/v1";
        else if (provider === "cohere") endpoint = "https://api.cohere.ai/v1";
        else if (provider === "zhipu") endpoint = "https://open.bigmodel.cn/api/paas/v4";
        else if (provider === "opencodezen") endpoint = "https://api.opencodezen.com/v1";
        else if (provider === "ollama") endpoint = "https://api.ollama.com/v1";
        else if (provider === "pollinations") endpoint = "https://text.pollinations.ai/openai";
        else if (provider === "kilo") endpoint = "https://api.kilo.ai/api/gateway";
        else if (provider === "llm7") endpoint = "https://api.llm7.com/v1";
        else if (provider === "ovh") endpoint = "https://api.ovh.com/v1";
        else endpoint = settings.customEndpoint || "";

        if (!endpoint) throw new Error("Connection failed: No API endpoint configured.");
        
        // Better defaults for different providers
        let defaultModel = "gpt-3.5-turbo";
        if (provider === "groq") defaultModel = "llama-3.3-70b-versatile";
        else if (provider === "kilo") defaultModel = "kilocode/kilo/auto";
        else if (provider === "pollinations") defaultModel = "openai";

        const activeModel = model || defaultModel;
        
        result = (msg.image || msg.prompt.includes("screenshot"))
          ? await openaiCompatibleGenerateWithImage(msg.prompt, msg.image, apiKey, activeModel, temp, endpoint)
          : await openaiCompatibleGenerate(msg.prompt, msg.text, apiKey, activeModel, temp, endpoint, msg.screenContext, msg.systemPromptOverride);
      }
      
      if (entry.status !== "WORKING") updateKeyStatus(entry.id, "WORKING");
      return result;

    } catch (e) {
      lastError = e;
      if (e.message === "RATE_LIMIT") {
        updateKeyStatus(entry.id, "RATE_LIMITED");
        continue;
      }
      if (e.message === "AUTH_ERROR") {
        updateKeyStatus(entry.id, "EXPIRED");
        continue;
      }
      throw e;
    }
  }

  throw new Error(`All enabled ${provider} keys failed. Last error: ${lastError?.message || 'Unknown'}`);
}

async function updateKeyStatus(id, status) {
  const res = await chrome.storage.local.get("apiKeysVault");
  const vault = res.apiKeysVault || [];
  const newVault = vault.map(k => {
    if (k.id === id) k.status = status;
    return k;
  });
  await chrome.storage.local.set({ apiKeysVault: newVault });
}
