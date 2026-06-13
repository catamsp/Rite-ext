document.addEventListener("DOMContentLoaded", async () => {
  const toggle = document.getElementById("extension-toggle");
  const statusText = document.getElementById("status-text");
  const openSettingsBtn = document.getElementById("open-settings");

  // Load current state
  const data = await chrome.storage.local.get("extensionEnabled");
  const isEnabled = data.extensionEnabled !== false; // Default to true

  toggle.checked = isEnabled;
  updateStatusUI(isEnabled);

  toggle.addEventListener("change", () => {
    const active = toggle.checked;
    chrome.storage.local.set({ extensionEnabled: active });
    updateStatusUI(active);
  });

  openSettingsBtn.addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });

  function updateStatusUI(active) {
    statusText.textContent = active ? "Active" : "Disabled";
    statusText.style.color = active ? "#30d158" : "#8e8e93";
  }
});
