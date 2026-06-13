# Rite 🚀

**Rite** is a powerful, system-wide text utility for your browser. It allows you to transform text in any input field using AI (Gemini, Groq, Cerebras, OpenAI, and many others) or local JavaScript functions.

## ✨ Key Features
- **Universal LLM Support:** Compatible with Gemini, Groq, Cerebras, OpenAI, OpenRouter, GitHub Models, and more.
- **Smart Key Vault:** Securely store and rotate multiple API keys with autonomous health monitoring and failover.
- **Trigger-Based Workflow:** Simply type a trigger (e.g., `?fix`, `!sum`) at the end of your text to transform it instantly.
- **Zero-Config Public Access:** One-click access to free public AI gateways (Pollinations, Kilo, LLM7, etc.).
- **Dynamic Model Discovery:** Rite automatically fetches and categorizes available models from your API providers.
- **Context Aware:** High-quality replies based on page content or screenshots.

## 🛠 Installation
1. Download or clone this repository.
2. Open Chrome/Helium and go to `chrome://extensions`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the folder containing these files.

## ⌨️ How to Use
- **Replace:** `Your text ?fix` -> Swaps text with AI correction.
- **Append:** `Note !sum` -> Adds summary below your note.
- **Prepend:** `Message +formal` -> Adds professional rewrite above.
- **Quick Input:** Press `Ctrl+Shift+F` to open the overlay.

## 🔒 Security
Rite uses a **dynamic per-user encryption salt** generated on installation. Your API keys are scrambled locally and are never sent to any server except the official AI providers you configure.

---
Built with ❤️ for a cleaner writing experience.
