(function() {
  let debounceTimer = null;

  function showFriendlyError(msg) {
    if (msg.includes("Vault check failed") || msg.includes("No enabled")) {
      showToast("No API key found. Open Rite settings to add one.");
    } else if (msg.includes("All enabled") && msg.includes("failed")) {
      showToast("AI request failed. Check your API key in Rite settings.");
    } else {
      showToast("Error: " + msg);
    }
  }

  document.addEventListener("input", handleInput, true);
  document.addEventListener("beforeinput", handleInput, true);

  let observerTarget = null;
  const observer = new MutationObserver(() => {
    if (!chrome.runtime?.id) return; // Context invalidated
    const el = getActiveElement();
    if (el && el !== observerTarget) {
      if (observerTarget) observer.disconnect();
      observerTarget = el;
      observer.observe(el, { childList: true, subtree: true, characterData: true });
    }
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const el = getActiveElement();
      if (el) processInput(el);
    }, 200);
  });

  document.addEventListener("focusin", () => {
    if (!chrome.runtime?.id) return; // Context invalidated
    const el = getActiveElement();
    if (el && el.isContentEditable) {
      observerTarget = el;
      observer.observe(el, { childList: true, subtree: true, characterData: true });
    }
  }, true);

  async function handleInput(e) {
    if (!chrome.runtime?.id) return; // Context invalidated
    let el = e.target;
    if (!el || isPasswordField(el)) return;

    if (!el.isContentEditable && el.tagName !== "INPUT" && el.tagName !== "TEXTAREA") {
      el = el.closest('[contenteditable="true"]');
      if (!el) return;
    }

    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => processInput(el), 200);
  }

  async function processInput(el) {
    if (!chrome.runtime?.id) return; // Context invalidated
    try {
      const data = await chrome.storage.local.get("extensionEnabled");
      if (data.extensionEnabled === false) return;

      const text = getElementText(el);
      if (!text) return;

      const prefixes = await getAllPrefixes();
      const command = await findMatchingCommand(text, prefixes);
      if (!command) return;

      const cleanText = text.slice(0, text.length - command.trigger.length).trim();
      const mode = command.mode;

      if (command.type === "local") {
        const result = await executeLocalCommand(command, cleanText, mode, prefixes);
        setElementText(el, applyMode(cleanText, result, mode));
        showToast("Done");

      } else if (command.type === "intent") {
        handleIntent(command.prompt);
        setElementText(el, "");

      } else if (command.type === "context-aware") {
        handleContextAware(el, command, cleanText, mode);

      } else {
        handleAI(el, command, cleanText, mode);
      }
    } catch (e) {
      if (e.message.includes("context invalidated")) return;
      console.error(e);
    }
  }

  async function handleAI(el, command, cleanText, mode) {
    if (!chrome.runtime?.id) return;
    try {
      const response = await chrome.runtime.sendMessage({
        type: "AI_GENERATE",
        prompt: command.prompt,
        text: cleanText
      });
      if (response.error) {
        showFriendlyError(response.error);
        return;
      }
      setElementText(el, applyMode(cleanText, response.result, mode));
      showToast("Done");
    } catch (err) {
      if (err.message.includes("context invalidated")) return;
      showFriendlyError(err.message);
    }
  }

  async function handleContextAware(el, command, cleanText, mode) {
    if (!chrome.runtime?.id) return;
    try {
      if (command.prompt.includes("screenshot")) {
        const base64 = await captureTab();
        const response = await chrome.runtime.sendMessage({
          type: "AI_GENERATE",
          prompt: command.prompt,
          image: base64,
          systemPromptOverride: cleanText
            ? "You are a text transformation tool. The user wants the reply tone/style to be: " + cleanText + ". " + command.prompt
            : command.prompt
        });
        if (response.error) {
          showFriendlyError(response.error);
          return;
        }
        setElementText(el, response.result);
      } else {
        const contextMode = command.trigger.includes("qreply") ? "QUICK" : "FULL";
        const context = collectScreenContext(contextMode);
        const response = await chrome.runtime.sendMessage({
          type: "AI_GENERATE",
          prompt: command.prompt,
          screenContext: context,
          systemPromptOverride: cleanText
            ? "You are a text transformation tool. The user wants the reply tone/style to be: " + cleanText + ". " + command.prompt
            : command.prompt
        });
        if (response.error) {
          showFriendlyError(response.error);
          return;
        }
        setElementText(el, response.result);
      }
      showToast("Done");
    } catch (err) {
      if (err.message.includes("context invalidated")) return;
      showFriendlyError(err.message);
    }
  }

  function handleIntent(prompt) {
    if (prompt.startsWith("mailto:") || prompt.startsWith("https://") || prompt.startsWith("http://")) {
      window.open(prompt, "_blank");
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!chrome.runtime?.id) return;
    if (msg.type === "CONTEXT_MENU_COMMAND") {
      handleContextMenuCommand(msg.command, msg.text);
    }
    if (msg.type === "OPEN_QUICK_INPUT") {
      showQuickInput();
    }
  });

  async function handleContextMenuCommand(cmdName, selectedText) {
    if (!chrome.runtime?.id) return;
    const prompt = AI_COMMANDS[cmdName];
    if (!prompt) return;

    try {
      const response = await chrome.runtime.sendMessage({
        type: "AI_GENERATE",
        prompt: prompt,
        text: selectedText
      });
      if (response.error) {
        showFriendlyError(response.error);
        return;
      }
      await navigator.clipboard.writeText(response.result);
      showToast("Copied to clipboard");
    } catch (err) {
      if (err.message.includes("context invalidated")) return;
      showFriendlyError(err.message);
    }
  }

  function showQuickInput() {
    if (!document.body) return;
    const existing = document.getElementById("rite-quick-input");
    if (existing) { existing.remove(); return; }

    const overlay = document.createElement("div");
    overlay.id = "rite-quick-input";
    Object.assign(overlay.style, {
      position: "fixed",
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      zIndex: "2147483647",
      width: "500px",
      maxWidth: "90vw"
    });

    const input = document.createElement("textarea");
    input.placeholder = "Type your text and trigger (e.g. hello ?fix)";
    Object.assign(input.style, {
      width: "100%",
      minHeight: "120px",
      padding: "16px",
      borderRadius: "12px",
      border: "1px solid rgba(255,255,255,0.2)",
      background: "#1C1C1E",
      color: "white",
      fontSize: "15px",
      fontFamily: "system-ui, sans-serif",
      resize: "vertical",
      outline: "none",
      boxSizing: "border-box"
    });

    overlay.appendChild(input);
    document.body.appendChild(overlay);
    input.focus();

    input.addEventListener("keydown", async (e) => {
      if (!chrome.runtime?.id) return;
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const text = input.value;
        const prefixes = await getAllPrefixes();
        const command = await findMatchingCommand(text, prefixes);
        if (!command) {
          showToast("No trigger found");
          return;
        }
        const cleanText = text.slice(0, text.length - command.trigger.length).trim();
        const mode = command.mode;

        if (command.type === "local") {
          const result = await executeLocalCommand(command, cleanText, mode, prefixes);
          await navigator.clipboard.writeText(applyMode(cleanText, result, mode));
          showToast("Copied to clipboard");
        } else if (command.type === "context-aware") {
          handleContextAware({ tagName: "TEXTAREA" }, command, cleanText, mode);
        } else {
          try {
            const response = await chrome.runtime.sendMessage({
              type: "AI_GENERATE",
              prompt: command.prompt,
              text: cleanText
            });
            if (response.error) {
              showFriendlyError(response.error);
              return;
            }
            await navigator.clipboard.writeText(response.result);
            showToast("Copied to clipboard");
          } catch (err) {
            if (err.message.includes("context invalidated")) return;
            showFriendlyError(err.message);
          }
        }
        overlay.remove();
      }
      if (e.key === "Escape") {
        overlay.remove();
      }
    });
  }

  async function findMatchingCommand(text, prefixes) {
    const builtIn = findCommand(text, prefixes);
    if (builtIn) return builtIn;

    try {
      const result = await chrome.storage.local.get("customCommands");
      const commands = result.customCommands || [];
      const { replace, append, prepend } = prefixes;
      const list = [
        { val: append, mode: "APPEND" },
        { val: prepend, mode: "PREPEND" },
        { val: replace, mode: "REPLACE" }
      ].filter(p => p.val);

      for (const p of list) {
        for (const cmd of commands) {
          const fullTrigger = p.val + cmd.trigger;
          if (text.endsWith(fullTrigger)) {
            return { trigger: fullTrigger, prompt: cmd.prompt, type: cmd.type || "AI", mode: p.mode };
          }
        }
      }
    } catch {}
    return null;
  }
})();
