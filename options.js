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
  const smartKeyInput = document.getElementById("smart-api-key");
  const saveKeyBtn = document.getElementById("save-key-btn");
  const validationStatus = document.getElementById("validation-status");
  const vaultList = document.getElementById("key-vault-list");
  const refreshVaultBtn = document.getElementById("refresh-vault-btn");
  
  const creativityEl = document.getElementById("creativity");
  const creativityValueEl = document.getElementById("creativity-value");
  
  // Granular Prefixes
  const prefixReplaceEl = document.getElementById("prefix-replace");
  const prefixAppendEl = document.getElementById("prefix-append");
  const prefixPrependEl = document.getElementById("prefix-prepend");

  const exportBtn = document.getElementById("export-btn");
  const importBtn = document.getElementById("import-btn");
  const importFile = document.getElementById("import-file");

  // Modal elements
  const modalEl = document.getElementById("model-modal");
  const modalTitle = document.getElementById("modal-title");
  const modalRows = document.getElementById("modal-rows");
  const modalAddRow = document.getElementById("modal-add-row");
  const modalDone = document.getElementById("modal-done");
  const modalClose = document.getElementById("modal-close");

  // Load settings
  const settings = await chrome.storage.local.get([
    "temperature", "vaultSalt", "categoryModels",
    "prefixReplace", "prefixAppend", "prefixPrepend"
  ]);

  let vaultSalt = settings.vaultSalt;
  if (!vaultSalt) {
    vaultSalt = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map(b => b.toString(16).padStart(2, '0')).join('');
    await chrome.storage.local.set({ vaultSalt });
  }

  if (creativityEl) {
    creativityEl.value = settings.temperature ?? 0.5;
    creativityValueEl.textContent = String(settings.temperature ?? 0.5);
  }

  if (prefixReplaceEl) prefixReplaceEl.value = settings.prefixReplace || "?";
  if (prefixAppendEl) prefixAppendEl.value = settings.prefixAppend || "!";
  if (prefixPrependEl) prefixPrependEl.value = settings.prefixPrepend || "+";

  renderVault();
  initCategoryViews(); 

  // Smart Key Manager Logic
  async function renderVault() {
    if (!vaultList) return;
    const result = await chrome.storage.local.get("apiKeysVault");
    const vault = result.apiKeysVault || [];
    vaultList.innerHTML = "";

    if (vault.length === 0) {
      const emptyMsg = document.createElement("p");
      emptyMsg.className = "description";
      emptyMsg.style.fontStyle = "italic";
      emptyMsg.textContent = "Your vault is empty.";
      vaultList.appendChild(emptyMsg);
      updateProviderDropdown([]);
      return;
    }

    vault.forEach(item => {
      const decrypted = decrypt(item.key, vaultSalt);
      const masked = decrypted.length > 8 ? decrypted.slice(0, 4) + "..." + decrypted.slice(-4) : "****";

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
        "zhipu": "Zhipu AI", "opencodezen": "OpenCode Zen", "ollama": "Ollama Cloud"
      };
      let displayLabel = (labels[item.provider] || item.provider.charAt(0).toUpperCase() + item.provider.slice(1)) + " (API)";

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
        initCategoryViews();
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
          initCategoryViews();
        });
      }

      const delBtn = el.querySelector(".delete");
      delBtn.addEventListener("click", async () => {
        const res = await chrome.storage.local.get("apiKeysVault");
        const newVault = (res.apiKeysVault || []).filter(k => k.id !== item.id);
        await chrome.storage.local.set({ apiKeysVault: newVault });
        renderVault();
        initCategoryViews();
      });

      vaultList.appendChild(el);
    });
  }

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

      const ep = await chrome.storage.local.get("customEndpoint");
      const isValid = await validateApiKey(rawKey, provider, ep.customEndpoint || "");
      if (isValid) {
        const encrypted = crypt(rawKey, vaultSalt);
        const res = await chrome.storage.local.get("apiKeysVault");
        const vault = res.apiKeysVault || [];
        vault.push({ id: Date.now().toString(), provider, key: encrypted, enabled: true, status: "WORKING" });
        await chrome.storage.local.set({ apiKeysVault: vault });
        validationStatus.innerHTML = `<span style="color:#10b981">✓ Key Added!</span>`;
        smartKeyInput.value = "";
        renderVault();
        initCategoryViews();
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
      await initCategoryViews();
      renderVault();
      refreshVaultBtn.disabled = false;
      refreshVaultBtn.textContent = "↻ Refresh All";
    });
  }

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

  // ---- Category Model Configuration ----

  const CATEGORY_DEFS = [
    { key: "text",           title: "Text Generation",          desc: "Writing, rewriting, grammar, summarization, translation, and image analysis" },
    { key: "image",          title: "Image Generation",         desc: "Generate images from text descriptions (Imagen)" },
    { key: "video",          title: "Video Generation",         desc: "Generate videos from text descriptions (Veo)" },
    { key: "coding",         title: "Coding & Logic",           desc: "Code generation, debugging, and logical reasoning" },
    { key: "deep-research",  title: "Deep Research",            desc: "In-depth research, complex analysis, and multi-step reasoning" }
  ];

  let activeCategory = null;

  async function initCategoryViews() {
    const container = document.getElementById("category-container");
    if (!container) return;
    const res = await chrome.storage.local.get("categoryModels");
    const categoryModels = res.categoryModels || {};

    container.innerHTML = "";

    for (const cat of CATEGORY_DEFS) {
      const chain = categoryModels[cat.key] || [];
      const card = document.createElement("div");
      card.className = "category-card";

      let chainHtml = "";
      if (chain.length === 0) {
        chainHtml = '<span class="chain-item" style="color:#52525b">Not configured</span>';
      } else {
        chainHtml = chain.map((entry, i) => {
          const pLabel = providerLabel(entry.provider);
          return `<span class="chain-item">${i + 1}. <span class="provider-tag">${pLabel}</span> <span class="arrow">→</span> ${entry.model || "?"}</span>`;
        }).join("");
      }

      card.innerHTML = `
        <div class="category-header">
          <span class="category-title">${cat.title}</span>
          <button class="category-edit-btn" data-category="${cat.key}">Edit</button>
        </div>
        <p class="category-desc">${cat.desc}</p>
        <div class="category-chain">${chainHtml}</div>
      `;

      card.querySelector(".category-edit-btn").addEventListener("click", () => {
        openModal(cat);
      });

      container.appendChild(card);
    }
  }

  function providerLabel(virtualProvider) {
    if (!virtualProvider) return "?";
    const [p] = virtualProvider.split("_");
    const labels = {
      "gemini": "Gemini", "groq": "Groq", "cerebras": "Cerebras", "openai": "OpenAI",
      "openrouter": "OpenRouter", "mistral": "Mistral AI", "github": "GitHub Models",
      "nvidia": "NVIDIA NIM", "huggingface": "HuggingFace", "cohere": "Cohere",
      "zhipu": "Zhipu (BigModel)", "opencodezen": "OpenCode Zen", "ollama": "Ollama Cloud"
    };
    return labels[p] || p.charAt(0).toUpperCase() + p.slice(1);
  }

  async function openModal(cat) {
    activeCategory = cat.key;
    modalTitle.textContent = `Configure ${cat.title}`;
    modalRows.innerHTML = "";

    const res = await chrome.storage.local.get("categoryModels");
    const chain = (res.categoryModels || {})[cat.key] || [];

    if (chain.length === 0) {
      addModalRow(null, null);
    } else {
      chain.forEach(entry => addModalRow(entry.provider, entry.model));
    }

    modalEl.classList.remove("hidden");
  }

  function closeModal() {
    modalEl.classList.add("hidden");
    activeCategory = null;
  }

  async function addModalRow(providerVal, modelVal) {
    const row = document.createElement("div");
    row.className = "modal-row";
    row.draggable = false;
    row.innerHTML = `
      <span class="drag-handle" draggable="true">&#8942;&#8942;</span>
      <div class="custom-dropdown">
        <button class="custom-dropdown-trigger select" type="button">
          <span class="selected-text">-- Select Provider --</span>
          <span class="dropdown-arrow">&#9660;</span>
        </button>
        <div class="custom-dropdown-panel hidden"></div>
        <select class="provider-select-hidden" style="display:none"></select>
      </div>
      <select class="select model-select"><option value="">Select a provider first</option></select>
      <button class="modal-row-delete">&times;</button>
    `;

    const customDropdown = row.querySelector(".custom-dropdown");
    const trigger = customDropdown.querySelector(".custom-dropdown-trigger");
    const hiddenSelect = customDropdown.querySelector(".provider-select-hidden");
    const modelSelect = row.querySelector(".model-select");

    await populateProviderDropdown(customDropdown);

    if (providerVal) {
      const opt = hiddenSelect.querySelector(`option[value="${providerVal}"]`);
      if (opt) {
        hiddenSelect.value = providerVal;
        updateTriggerFromHidden(trigger, hiddenSelect);
        populateModelOptions(modelSelect, providerVal, modelVal);
      }
    }

    row.querySelector(".modal-row-delete").addEventListener("click", () => {
      if (modalRows.children.length > 1) {
        row.remove();
      }
    });

    const handle = row.querySelector(".drag-handle");
    let dragIndex = -1;

    handle.addEventListener("dragstart", (e) => {
      e.stopPropagation();
      dragIndex = Array.from(modalRows.children).indexOf(row);
      row.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(dragIndex));
    });

    handle.addEventListener("dragend", () => {
      row.classList.remove("dragging");
      modalRows.querySelectorAll(".drag-over").forEach(el => el.classList.remove("drag-over"));
    });

    row.addEventListener("dragover", (e) => {
      if (!row.classList.contains("dragging")) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        row.classList.add("drag-over");
      }
    });

    row.addEventListener("dragleave", () => {
      row.classList.remove("drag-over");
    });

    row.addEventListener("drop", (e) => {
      e.preventDefault();
      row.classList.remove("drag-over");
      const fromIdx = parseInt(e.dataTransfer.getData("text/plain"), 10);
      const toIdx = Array.from(modalRows.children).indexOf(row);
      if (fromIdx !== toIdx && !isNaN(fromIdx)) {
        const fromRow = modalRows.children[fromIdx];
        if (toIdx < fromIdx) {
          modalRows.insertBefore(fromRow, row);
        } else {
          modalRows.insertBefore(fromRow, row.nextSibling);
        }
      }
    });

    modalRows.appendChild(row);
  }

  function populateProviderDropdown(customDropdown) {
    const trigger = customDropdown.querySelector(".custom-dropdown-trigger");
    const panel = customDropdown.querySelector(".custom-dropdown-panel");
    const hiddenSelect = customDropdown.querySelector(".provider-select-hidden");

    return chrome.storage.local.get("apiKeysVault").then(result => {
      const vault = result.apiKeysVault || [];
      const providerGroups = {};

      vault.forEach(item => {
        const key = item.provider + "_api";
        if (!providerGroups[key]) {
          providerGroups[key] = { provider: item.provider, keys: [] };
        }
        providerGroups[key].keys.push(item);
      });

      panel.innerHTML = "";
      hiddenSelect.innerHTML = '<option value="">-- Select Provider --</option>';

      const entries = Object.values(providerGroups);

      if (entries.length === 0) {
        panel.innerHTML = '<div class="dropdown-option" style="color:#52525b;cursor:default">No keys in vault</div>';
        return;
      }

      entries.forEach(group => {
        const vKey = group.provider + "_api";

        const opt = document.createElement("option");
        opt.value = vKey;
        opt.textContent = providerLabel(vKey);
        hiddenSelect.appendChild(opt);

        const optDiv = document.createElement("div");
        optDiv.className = "dropdown-option";
        optDiv.dataset.value = vKey;

        const nameSpan = document.createElement("span");
        nameSpan.textContent = providerLabel(vKey);

        const dotsSpan = document.createElement("span");
        dotsSpan.className = "status-dots";

        group.keys.forEach(k => {
          const dot = document.createElement("span");
          dot.className = "dot";
          if (k.enabled === false) {
            dot.classList.add("dot-disabled");
          } else if (k.status === "WORKING" || !k.status) {
            dot.classList.add("dot-working");
          } else if (k.status === "RATE_LIMITED") {
            dot.classList.add("dot-limited");
          } else {
            dot.classList.add("dot-expired");
          }
          dotsSpan.appendChild(dot);
        });

        optDiv.appendChild(nameSpan);
        optDiv.appendChild(dotsSpan);

        optDiv.addEventListener("click", () => {
          hiddenSelect.value = vKey;
          updateTriggerFromHidden(trigger, hiddenSelect);
          panel.classList.add("hidden");
          trigger.classList.remove("open");

          const modelSelect = customDropdown.closest(".modal-row").querySelector(".model-select");
          modelSelect.innerHTML = '<option value="">Loading...</option>';
          populateModelOptions(modelSelect, vKey, null);
        });

        panel.appendChild(optDiv);
      });

      setupDropdownToggle(customDropdown);
    });
  }

  function updateTriggerFromHidden(trigger, hiddenSelect) {
    const selectedText = trigger.querySelector(".selected-text");
    const selectedOpt = hiddenSelect.options[hiddenSelect.selectedIndex];
    if (selectedOpt && selectedOpt.value) {
      const panel = trigger.parentElement.querySelector(".custom-dropdown-panel");
      const optionDivs = panel.querySelectorAll(".dropdown-option");
      optionDivs.forEach(d => d.classList.toggle("selected", d.dataset.value === selectedOpt.value));

      selectedText.innerHTML = "";
      const nameSpan = document.createElement("span");
      nameSpan.textContent = selectedOpt.textContent;
      nameSpan.style.flexShrink = "0";
      selectedText.appendChild(nameSpan);

      const dotsClone = panel.querySelector(`.dropdown-option[data-value="${selectedOpt.value}"] .status-dots`);
      if (dotsClone) {
        const copy = dotsClone.cloneNode(true);
        copy.style.flexShrink = "0";
        selectedText.appendChild(copy);
      }
    } else {
      selectedText.textContent = "-- Select Provider --";
    }
  }

  function setupDropdownToggle(customDropdown) {
    const trigger = customDropdown.querySelector(".custom-dropdown-trigger");
    const panel = customDropdown.querySelector(".custom-dropdown-panel");

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = !panel.classList.contains("hidden");
      document.querySelectorAll(".custom-dropdown-panel:not(.hidden)").forEach(p => {
        if (p !== panel) {
          p.classList.add("hidden");
          p.parentElement.querySelector(".custom-dropdown-trigger").classList.remove("open");
        }
      });
      panel.classList.toggle("hidden");
      trigger.classList.toggle("open");
    });
  }

  document.addEventListener("click", () => {
    document.querySelectorAll(".custom-dropdown-panel:not(.hidden)").forEach(p => {
      p.classList.add("hidden");
      p.parentElement.querySelector(".custom-dropdown-trigger").classList.remove("open");
    });
  });

  async function populateModelOptions(selectEl, virtualProvider, selectedModel) {
    if (!virtualProvider) {
      selectEl.innerHTML = '<option value="">Select a provider first</option>';
      return;
    }

    const [provider, type] = virtualProvider.split("_");
    const res = await chrome.storage.local.get(["apiKeysVault", "customEndpoint"]);
    const vault = res.apiKeysVault || [];

    const keyEntry = vault.find(k =>
      k.provider === provider &&
      k.enabled !== false &&
      k.status === "WORKING"
    );

    if (!keyEntry) {
      selectEl.innerHTML = '<option value="">No working key for this provider</option>';
      return;
    }

    const decryptedKey = keyEntry.key ? decrypt(keyEntry.key, vaultSalt) : "";
    const models = await fetchModels(decryptedKey, provider, res.customEndpoint || "");

    const relevantIds = getRelevantModels(activeCategory, models);
    const recommendations = getModelRecommendations(activeCategory, models);

    const sorted = [...models].sort((a, b) => {
      const aRel = relevantIds.has(a.id);
      const bRel = relevantIds.has(b.id);
      if (aRel && !bRel) return -1;
      if (!aRel && bRel) return 1;
      return 0;
    });

    selectEl.innerHTML = '<option value="">-- Select Model --</option>';
    sorted.forEach(m => {
      const opt = document.createElement("option");
      opt.value = m.id;
      const ctx = formatTokenLimit(m.inputTokenLimit);
      let label = ctx ? `${m.name} [${ctx} ctx]` : m.name;
      const isRec = recommendations.includes(m.id);
      const isRel = relevantIds.has(m.id);
      if (isRel && !isRec) label += " [related]";
      if (isRec) label += " [recommended]";
      if (m.thinking) label += " [deep-think]";
      opt.textContent = label;
      selectEl.appendChild(opt);
    });

    if (selectedModel && models.some(m => m.id === selectedModel)) {
      selectEl.value = selectedModel;
    }
  }

  async function saveCategoryModels() {
    const res = await chrome.storage.local.get("categoryModels");
    const all = res.categoryModels || {};

    const chain = [];
    modalRows.querySelectorAll(".modal-row").forEach(row => {
      const hiddenSelect = row.querySelector(".provider-select-hidden");
      const modelSelect = row.querySelector(".model-select");
      if (hiddenSelect && hiddenSelect.value && modelSelect && modelSelect.value) {
        chain.push({ provider: hiddenSelect.value, model: modelSelect.value });
      }
    });

    all[activeCategory] = chain;
    await chrome.storage.local.set({ categoryModels: all });
  }

  modalAddRow.addEventListener("click", () => {
    addModalRow(null, null);
  });

  modalDone.addEventListener("click", async () => {
    await saveCategoryModels();
    closeModal();
    initCategoryViews();
  });

  modalClose.addEventListener("click", closeModal);

  modalEl.addEventListener("click", (e) => {
    if (e.target === modalEl) closeModal();
  });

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
