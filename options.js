// Constants
const BUILTIN_AI = {
  "fix": "Fix grammar & spelling",
  "improve": "Improve clarity",
  "shorten": "Make it shorter",
  "expand": "Make it longer",
  "formal": "Rewrite formally",
  "casual": "Friendly tone",
  "emoji": "Add emojis",
  "reply": "Smart reply",
  "sum": "Summarize",
  "bullet": "Bullet points",
  "rewrite": "Rephrase",
  "remove": "Clean formatting",
  "tl": "Translate to English",
  "explain": "Simple explanation",
  "fancy": "Unicode style"
};

const BUILTIN_CONTEXT = {
  "freply": "Reply based on page context",
  "qreply": "Quick context reply",
  "sreply": "Screenshot-based reply"
};

const BUILTIN_LOCAL = [
  "cp", "ct", "pt", "del", "upper", "lower", "title", "date", "time",
  "count", "trim", "join", "split", "sort", "dedupe", "upside", "mirror",
  "bold", "italic", "rot13", "md5", "reverse"
];

document.addEventListener("DOMContentLoaded", async () => {
  // UI Elements
  const providerEl = document.getElementById("provider");
  const customSection = document.getElementById("custom-section");
  const customEndpointEl = document.getElementById("custom-endpoint");
  
  const smartKeyInput = document.getElementById("smart-api-key");
  const saveKeyBtn = document.getElementById("save-key-btn");
  const validationStatus = document.getElementById("validation-status");
  const vaultList = document.getElementById("key-vault-list");
  const refreshVaultBtn = document.getElementById("refresh-vault-btn");
  
  const modelTextEl = document.getElementById("model-text");
  const modelVisionEl = document.getElementById("model-vision");
  const modelCodingEl = document.getElementById("model-coding");

  const creativityEl = document.getElementById("creativity");
  const creativityValueEl = document.getElementById("creativity-value");
  
  // Granular Prefixes
  const prefixReplaceEl = document.getElementById("prefix-replace");
  const prefixAppendEl = document.getElementById("prefix-append");
  const prefixPrependEl = document.getElementById("prefix-prepend");

  const exportBtn = document.getElementById("export-btn");
  const importBtn = document.getElementById("import-btn");
  const importFile = document.getElementById("import-file");

  // Load settings
  const settings = await chrome.storage.local.get([
    "provider", "customEndpoint", "temperature", "vaultSalt",
    "selectedModels", "prefixReplace", "prefixAppend", "prefixPrepend"
  ]);

  let vaultSalt = settings.vaultSalt;
  if (!vaultSalt) {
    vaultSalt = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(b => b.toString(16).padStart(2, '0')).join('');
    await chrome.storage.local.set({ vaultSalt });
  }

  if (providerEl) providerEl.value = settings.provider || "gemini_api";
  if (customEndpointEl) customEndpointEl.value = settings.customEndpoint || "";
  
  if (creativityEl) {
    creativityEl.value = settings.temperature ?? 0.5;
    creativityValueEl.textContent = String(settings.temperature ?? 0.5);
  }

  if (prefixReplaceEl) prefixReplaceEl.value = settings.prefixReplace || "?";
  if (prefixAppendEl) prefixAppendEl.value = settings.prefixAppend || "!";
  if (prefixPrependEl) prefixPrependEl.value = settings.prefixPrepend || "+";

  updateProviderSections(providerEl.value);
  renderVault();
  syncModels(); 

  // Smart Key Manager Logic
  async function renderVault() {
    if (!vaultList) return;
    const result = await chrome.storage.local.get("apiKeysVault");
    const vault = result.apiKeysVault || [];
    vaultList.innerHTML = "";
    
    // Check for presence of public/anonymous gateways
    const publicProviders = ["pollinations", "kilo", "llm7", "ovh"];
    const hasPublic = vault.some(k => k.id.startsWith("public-"));
    
    if (!hasPublic) {
      const publicBtn = document.createElement("button");
      publicBtn.className = "btn primary";
      publicBtn.style.width = "100%";
      publicBtn.style.marginBottom = "16px";
      publicBtn.textContent = "✨ Enable Free Public Gateways (No Key Needed)";
      publicBtn.onclick = async () => {
        const newKeys = publicProviders.map(p => ({
          id: `public-${p}`,
          provider: p,
          key: "",
          enabled: true,
          status: "WORKING"
        }));
        const currentVault = (await chrome.storage.local.get("apiKeysVault")).apiKeysVault || [];
        await chrome.storage.local.set({ apiKeysVault: [...currentVault, ...newKeys] });
        renderVault();
        syncModels();
      };
      vaultList.appendChild(publicBtn);
    } else {
      const revertBtn = document.createElement("button");
      revertBtn.className = "btn";
      revertBtn.style.width = "100%";
      revertBtn.style.marginBottom = "16px";
      revertBtn.style.borderColor = "#ef4444";
      revertBtn.style.color = "#ef4444";
      revertBtn.textContent = "🗑 Remove All Public Gateways";
      revertBtn.onclick = async () => {
        const currentVault = (await chrome.storage.local.get("apiKeysVault")).apiKeysVault || [];
        const filteredVault = currentVault.filter(k => !k.id.startsWith("public-"));
        await chrome.storage.local.set({ apiKeysVault: filteredVault });
        renderVault();
        syncModels();
      };
      vaultList.appendChild(revertBtn);
    }

    if (vault.length === 0 && !hasPublic) {
      const emptyMsg = document.createElement("p");
      emptyMsg.className = "description";
      emptyMsg.style.fontStyle = "italic";
      emptyMsg.textContent = "Your vault is empty.";
      vaultList.appendChild(emptyMsg);
      updateProviderDropdown([]);
      return;
    }

    const availableEntries = [];
    vault.forEach(k => {
      const type = k.id.startsWith("public-") ? "_public" : "_api";
      const key = k.provider + type;
      if (!availableEntries.includes(key)) availableEntries.push(key);
    });
    updateProviderDropdown(availableEntries);

    vault.forEach(item => {
      const decrypted = item.key ? decrypt(item.key, vaultSalt) : "Public Access";
      const masked = item.key 
        ? (decrypted.length > 8 ? decrypted.slice(0, 4) + "..." + decrypted.slice(-4) : "****")
        : "No Key Required";
      
      const el = document.createElement("div");
      let lightClass = "status-unknown";
      let effectiveStatus = item.status || "WORKING";

      if (item.enabled === false) {
        lightClass = "status-disabled";
      } else if (effectiveStatus === "WORKING") {
        lightClass = "status-working";
      } else if (effectiveStatus === "RATE_LIMITED") {
        lightClass = "status-limited";
      } else if (effectiveStatus === "EXPIRED") {
        lightClass = "status-expired";
      }

      let badgeLabel = item.provider;
      if (item.provider === "custom") badgeLabel = "Other";
      
      const labels = { 
        "gemini": "Gemini", "groq": "Groq", "cerebras": "Cerebras", "openai": "OpenAI", 
        "openrouter": "OpenRouter", "mistral": "Mistral", "github": "GitHub Models",
        "nvidia": "NVIDIA NIM", "huggingface": "HuggingFace", "cohere": "Cohere",
        "zhipu": "Zhipu AI", "opencodezen": "OpenCode Zen", "ollama": "Ollama Cloud",
        "pollinations": "Pollinations", "kilo": "Kilo Gateway", "llm7": "LLM7", "ovh": "OVH AI"
      };
      let displayLabel = labels[item.provider] || (item.provider.charAt(0).toUpperCase() + item.provider.slice(1));
      if (item.id.startsWith("public-")) displayLabel += " (Public)";
      else displayLabel += " (API)";

      el.className = `vault-item ${item.enabled !== false ? 'active' : ''}`;
      el.innerHTML = `
        <div class="vault-info">
          <div class="status-dot-large ${lightClass}"></div>
          <div class="vault-details">
            <div style="display:flex; align-items:center; gap:8px">
              <div class="vault-label">${displayLabel}</div>
              <span class="status-text ${lightClass}">${item.enabled !== false ? effectiveStatus : "DISABLED"}</span>
            </div>
            <div style="display:flex; align-items:center; gap:8px">
              <span class="provider-badge badge-${item.provider}">${badgeLabel}</span>
              <span class="key-masked">${masked}</span>
            </div>
          </div>
        </div>
        <div class="vault-actions">
          <button class="action-btn toggle-enable" data-id="${item.id}">${item.enabled !== false ? 'Disable' : 'Enable'}</button>
          ${effectiveStatus && effectiveStatus !== 'WORKING' ? `<button class="action-btn reset" data-id="${item.id}">Reset Status</button>` : ''}
          <button class="action-btn delete" data-id="${item.id}">Delete</button>
        </div>
      `;
      
      el.querySelector(".toggle-enable").addEventListener("click", async () => {
        const res = await chrome.storage.local.get("apiKeysVault");
        const newVault = (res.apiKeysVault || []).map(k => {
          if (k.id === item.id) k.enabled = (k.enabled === false);
          return k;
        });
        await chrome.storage.local.set({ apiKeysVault: newVault });
        renderVault();
        syncModels();
      });

      const resBtn = el.querySelector(".reset");
      if (resBtn) {
        resBtn.addEventListener("click", async () => {
          const res = await chrome.storage.local.get("apiKeysVault");
          const newVault = (res.apiKeysVault || []).map(k => {
            if (k.id === item.id) k.status = "WORKING";
            return k;
          });
          await chrome.storage.local.set({ apiKeysVault: newVault });
          renderVault();
          syncModels();
        });
      }

      const delBtn = el.querySelector(".delete");
      delBtn.addEventListener("click", async () => {
        const res = await chrome.storage.local.get("apiKeysVault");
        const newVault = (res.apiKeysVault || []).filter(k => k.id !== item.id);
        await chrome.storage.local.set({ apiKeysVault: newVault });
        renderVault();
        syncModels();
      });
      
      vaultList.appendChild(el);
    });
  }

  function updateProviderDropdown(availableEntries) {
    if (!providerEl) return;
    const currentVal = providerEl.value;
    providerEl.innerHTML = "";
    
    if (availableEntries.length === 0) {
      providerEl.innerHTML = `<option value="">Add a key first...</option>`;
      return;
    }

    const labels = { 
      "gemini": "Gemini", "groq": "Groq", "cerebras": "Cerebras", "openai": "OpenAI", 
      "openrouter": "OpenRouter", "mistral": "Mistral AI", "github": "GitHub Models",
      "nvidia": "NVIDIA NIM", "huggingface": "HuggingFace", "cohere": "Cohere",
      "zhipu": "Zhipu (BigModel)", "opencodezen": "OpenCode Zen", "ollama": "Ollama Cloud",
      "pollinations": "Pollinations", "kilo": "Kilo Gateway", "llm7": "LLM7", "ovh": "OVH AI"
    };

    availableEntries.forEach(entry => {
      const [p, type] = entry.split('_');
      const opt = document.createElement("option");
      opt.value = entry;
      const baseLabel = labels[p] || (p.charAt(0).toUpperCase() + p.slice(1));
      opt.textContent = `${baseLabel} (${type === 'public' ? 'Public' : 'API'})`;
      providerEl.appendChild(opt);
    });

    if (availableEntries.includes(currentVal)) {
      providerEl.value = currentVal;
    } else {
      providerEl.value = availableEntries[0];
      save("provider", providerEl.value);
      updateProviderSections(providerEl.value);
    }
  }

  async function syncModels() {
    const virtualProvider = providerEl.value;
    if (!virtualProvider) return;

    const [provider, type] = virtualProvider.split('_');
    const isPublic = (type === 'public');

    const res = await chrome.storage.local.get(["apiKeysVault", "customEndpoint", "selectedModels"]);
    const vault = res.apiKeysVault || [];
    
    const activeKeyEntry = vault.find(k => 
      k.provider === provider && 
      k.enabled !== false && 
      k.status === "WORKING" &&
      (isPublic ? k.id.startsWith("public-") : !k.id.startsWith("public-"))
    );
    
    if (!activeKeyEntry) {
      [modelTextEl, modelVisionEl, modelCodingEl].forEach(el => {
        if (el) el.innerHTML = `<option value="">No healthy key found</option>`;
      });
      return;
    }

    const decryptedKey = activeKeyEntry.key ? decrypt(activeKeyEntry.key, vaultSalt) : "";
    const models = await fetchModels(decryptedKey, provider, res.customEndpoint || "");
    
    renderModelDropdowns(models, res.selectedModels?.[virtualProvider] || {});
  }

  function renderModelDropdowns(models, saved) {
    [modelTextEl, modelVisionEl, modelCodingEl].forEach((el, index) => {
      if (!el) return;
      el.innerHTML = "";
      
      if (models.length === 0) {
        el.innerHTML = `<option value="">No models found for this key</option>`;
        return;
      }

      models.forEach(m => {
        const opt = document.createElement("option");
        opt.value = m.id;
        opt.textContent = m.name;
        el.appendChild(opt);
      });

      const categories = ['text', 'vision', 'coding'];
      const key = categories[index];
      if (saved[key] && models.some(m => m.id === saved[key])) {
        el.value = saved[key];
      }
    });
  }

  async function saveSelectedModels() {
    const virtualProvider = providerEl.value;
    if (!virtualProvider) return;
    
    const res = await chrome.storage.local.get("selectedModels");
    const selected = res.selectedModels || {};
    selected[virtualProvider] = {
      text: modelTextEl.value,
      vision: modelVisionEl.value,
      coding: modelCodingEl.value
    };
    await chrome.storage.local.set({ selectedModels: selected });
  }

  [modelTextEl, modelVisionEl, modelCodingEl].forEach(el => {
    if (el) el.addEventListener("change", saveSelectedModels);
  });

  if (saveKeyBtn) {
    saveKeyBtn.addEventListener("click", async () => {
      const rawKey = smartKeyInput.value.trim();
      if (!rawKey) return;
      saveKeyBtn.disabled = true;
      validationStatus.innerHTML = `<div class="status-spinner"></div> <span>Checking key...</span>`;
      
      let provider = "custom";
      if (rawKey.startsWith("AIza")) provider = "gemini";
      else if (rawKey.startsWith("gsk_")) provider = "groq";
      else if (rawKey.startsWith("csk-")) provider = "cerebras";
      else if (rawKey.startsWith("sk-or-v1-")) provider = "openrouter";
      else if (rawKey.startsWith("sk-")) provider = "openai";
      else if (rawKey.startsWith("ghp_") || rawKey.startsWith("github_pat_")) provider = "github";
      else if (rawKey.startsWith("nvapi-")) provider = "nvidia";
      else if (rawKey.startsWith("hf_")) provider = "huggingface";
      else if (rawKey.startsWith("cz-")) provider = "opencodezen";
      else if (rawKey.startsWith("kilo-") || rawKey.startsWith("eyJ")) provider = "kilo";

      const isValid = await validateApiKey(rawKey, provider, customEndpointEl ? customEndpointEl.value : "");
      if (isValid) {
        const encrypted = crypt(rawKey, vaultSalt);
        const res = await chrome.storage.local.get("apiKeysVault");
        const vault = res.apiKeysVault || [];
        vault.push({ id: Date.now().toString(), provider, key: encrypted, enabled: true, status: "WORKING" });
        await chrome.storage.local.set({ apiKeysVault: vault });
        validationStatus.innerHTML = `<span style="color:#10b981">✓ Key Added!</span>`;
        smartKeyInput.value = "";
        renderVault();
        syncModels();
        setTimeout(() => { if (validationStatus) validationStatus.innerHTML = ""; }, 3000);
      } else {
        validationStatus.innerHTML = `<span style="color:#ef4444">✗ Invalid key.</span>`;
      }
      saveKeyBtn.disabled = false;
    });
  }

  if (refreshVaultBtn) {
    refreshVaultBtn.addEventListener("click", async () => {
      refreshVaultBtn.disabled = true;
      refreshVaultBtn.textContent = "↻ Checking...";
      await syncModels();
      renderVault();
      refreshVaultBtn.disabled = false;
      refreshVaultBtn.textContent = "↻ Refresh All";
    });
  }

  if (providerEl) {
    providerEl.addEventListener("change", () => {
      updateProviderSections(providerEl.value);
      save("provider", providerEl.value);
      syncModels();
    });
  }

  if (customEndpointEl) customEndpointEl.addEventListener("input", () => {
    save("customEndpoint", customEndpointEl.value);
    syncModels();
  });

  if (creativityEl) {
    creativityEl.addEventListener("input", () => {
      const val = parseFloat(creativityEl.value);
      if (creativityValueEl) creativityValueEl.textContent = String(val);
      save("temperature", val);
    });
  }

  // Prefix Listeners
  if (prefixReplaceEl) prefixReplaceEl.addEventListener("change", () => save("prefixReplace", prefixReplaceEl.value));
  if (prefixAppendEl) prefixAppendEl.addEventListener("change", () => save("prefixAppend", prefixAppendEl.value));
  if (prefixPrependEl) prefixPrependEl.addEventListener("change", () => save("prefixPrepend", prefixPrependEl.value));

  function updateProviderSections(virtualProvider) {
    const [p] = virtualProvider.split('_');
    if (customSection) customSection.classList.toggle("hidden", p !== "custom");
  }

  function save(key, value) {
    chrome.storage.local.set({ [key]: value });
  }

  function loadBuiltinCommands() {
    const list = document.getElementById("builtin-commands-list");
    if (!list) return;
    list.innerHTML = "";
    Object.entries(BUILTIN_AI).forEach(([t, d]) => renderCommandItem(list, t, d, true, "AI"));
    Object.entries(BUILTIN_CONTEXT).forEach(([t, d]) => renderCommandItem(list, t, d, true, "Context"));
    BUILTIN_LOCAL.forEach(t => renderCommandItem(list, t, "Local transformation", true, "Local"));
  }

  function renderCommandItem(container, trigger, prompt, isBuiltin, typeLabel) {
    const prefix = "?"; 
    const item = document.createElement("div");
    item.className = "cmd-item";
    if (isBuiltin) item.classList.add("builtin");
    item.innerHTML = `
      <div style="display:flex; align-items:center; gap:12px; flex:1">
        <span class="cmd-trigger">${prefix}${trigger}</span>
        <span class="cmd-type-badge">${typeLabel}</span>
        <span class="cmd-prompt">${prompt}</span>
      </div>
    `;
    container.appendChild(item);
  }

  const navItems = document.querySelectorAll(".nav-item");
  navItems.forEach(item => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      const targetId = item.getAttribute("href").slice(1);
      const targetEl = document.getElementById(targetId);
      if (targetEl) targetEl.scrollIntoView({ behavior: "smooth" });
      navItems.forEach(n => n.classList.remove("active"));
      item.classList.add("active");
    });
  });

  loadBuiltinCommands();
});
