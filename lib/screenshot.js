async function captureTab() {
  const response = await chrome.runtime.sendMessage({ type: "CAPTURE_TAB" });
  if (response.error) throw new Error(response.error);
  return response.dataUrl.split(",")[1];
}
