# Rite Chrome Extension — Implementation Log

## Status
- Build: Ready for Chrome testing
- Last updated: 2026-06-14

## Architecture Overview
- Chrome MV3 extension with service worker (background.js)
- Content script (content.js) handles trigger detection, background (background.js) handles API calls (CORS)
- Key vault: per-user dynamic `vaultSalt` generated on install, keys encrypted locally with `crypt()`/`decrypt()`
- Model selection: per-category fallback chains stored in `categoryModels`, each row has {provider, model}
- Providers: Gemini (native API), Groq/OpenAI-compatible (OpenAI, OpenRouter, Mistral, Cerebras, GitHub, etc.)

## Implemented Features

### Key Vault (options.js)
- Paste any API key → auto-detects provider (AIza=Gemini, gsk_=Groq, sk-=OpenAI, etc.)
- Encrypts with per-user salt before storing in `apiKeysVault` (chrome.storage.local)
- Each key entry: {id, provider, key(encrypted), enabled, status}
- Status tracking: WORKING, RATE_LIMITED, EXPIRED, DISABLED
- Vault UI: masked key display, status dot, enable/disable/reset/delete per entry
- Refresh All button re-validates all keys

### Per-Category Model Fallback Chains (v2 — replaces old global provider)
- 5 categories: Text Generation, Image Generation, Video Generation, Coding & Logic, Deep Research
- Each category has an independent list of {provider, model} pairs forming a fallback chain
- Edit button per category opens a modal with:
  - Provider dropdown (populated from vault, shows status indicators: ✓ ⚠ ✗ ⊘)
  - Model dropdown (auto-fetches models when provider is selected)
  - Delete button per row
  - "+ Add Fallback" button to append additional rows
- Storage: `categoryModels[categoryKey] → [{provider, model}, ...]`
- Background fallback: Row 1 → try ALL keys of that provider → Row 2 → try ALL keys → ... → throw

### API Client (lib/api-clients.js)
- `fetchModels(apiKey, provider, customEndpoint)` — fetches model list from provider API
  - Gemini: returns {id, name, inputTokenLimit, outputTokenLimit, description, methods, thinking, temperature}
  - OpenAI-compatible: returns {id, name}
- `validateApiKey(apiKey, provider)` — fetches models, returns true if any found
- `geminiGenerate()` / `geminiGenerateWithImage()` — Gemini native API calls
- `openaiCompatibleGenerate()` / `openaiCompatibleGenerateWithImage()` — OpenAI-style `/chat/completions`

### Model Categorization (lib/models.js)
- `categorizeModels(models)` — splits model list into 5 categories using name prefix + methods:
  - `imagen-*` → Image, `veo-*` → Video, `deep-research-*` → Deep Research, rest with generateContent → Text
- `getModelRecommendations(category, models)` — returns ⭐ recommended model IDs per category
- `formatTokenLimit(limit)` — human-readable context (e.g. `2M`, `128K`)

### Local Commands (lib/local.js)
- 22 built-in transforms: cp, ct, pt, del, upper, lower, title, date, time, count, trim, join, split, sort, dedupe, upside, mirror, bold, italic, rot13, md5, reverse

### AI Commands (content.js)
- Command types: AI (fix, improve, shorten, etc.), Context-aware (freply, qreply, sreply), Custom
- Trigger detection: prefix symbol at end of text followed by command name
- Supports image/screenshot for vision-capable commands

### Rate Limit Retry (background.js)
- Max 3 retries per key with exponential backoff (2s, 4s, 6s)
- On final failure: key marked RATE_LIMITED, moves to next key in vault or next row in fallback chain

### Settings Page (options.html / options.js / options.css)
- Dark theme dashboard with sidebar navigation
- Sections: AI & Models (key vault + category editor), General (trigger symbols), Custom Commands, Backup & Sync
- Creativity slider (temperature 0–2)
- Export/Import configuration JSON

## Issues & Fixes

### 2026-06-08: document.body null on content script load
- Cause: Content scripts run before body exists on some pages
- Fix: Added null guards in showToast, showGhostText, showQuickInput, content-main.js

### 2026-06-08: WhatsApp Web (Lexical) trigger detection not working
- Cause: WhatsApp uses Lexical contenteditable editor, not standard input/textarea
- Fixes:
  1. Added `beforeinput` event listener alongside `input`
  2. Added MutationObserver to watch for text changes in contenteditable
  3. Updated `getActiveElement()` to find Lexical editor via `[data-lexical-editor]` and `closest('[contenteditable="true"]')`
  4. Updated `getElementText()` to read from `[data-lexical-text]` spans
  5. Updated `setElementText()` to focus + selectAll + insertText for contenteditable
  6. Added `all_frames: true` to manifest for iframe support
  7. Added debounce (200ms) to prevent rapid-fire triggers
  8. handleInput now finds contenteditable parent from child event targets

### 2026-06-13: Local commands broken (extractCmdName receiving wrong argument)
- Cause: `extractCmdName` in local.js:118 was receiving the entire prefix object instead of a single prefix string
- Fix: Changed call site in local.js to pass `prefixes[0]` instead of `prefixes`

### 2026-06-13: AI commands not auto-saving provider on key add
- Cause: No `provider` storage write after key validation + save
- Fix: Added `await chrome.storage.local.set({ provider: provider + "_api" })` in options.js saveKeyBtn handler

### 2026-06-13: Public gateway code unstable (removed)
- Cause: Free public gateways (pollinations, llm7, ovh, kilocode) had unreliable uptime and inconsistent API responses
- Fix: Removed all PUBLIC_PROVIDERS logic, ensureVaultPopulated, public button in options, related toast messages. Users must provide their own API keys.

### 2026-06-13: No rate-limit retry logic
- Cause: RATE_LIMIT errors instantly broke the entire request with no retry
- Fix: Added `while (retries <= maxRetries)` loop with exponential backoff (2s × retry index) in background.js

### 2026-06-14: 5 model dropdowns vs 3 — mismatch after category redesign
- Cause: Original code had 3 slots (text, vision, coding), new spec required 5 (text, image, video, coding, deep-research)
- Fix: Replaced 3 dropdowns with 5 categorized sections. Moved image-analysis vision capability into the text category.

### 2026-06-14: customEndpointEl ReferenceError after removing global provider dropdown
- Cause: Removed `#custom-endpoint` input element from HTML but options.js still referenced `customEndpointEl` in saveKeyBtn handler (line 210)
- Fix: Replaced `customEndpointEl.value` lookup with `chrome.storage.local.get("customEndpoint")` storage read

### 2026-06-14: Stale chrome.storage.local.set({provider: ...}) after v2 redesign
- Cause: Old code still saved global provider setting after key add (`chrome.storage.local.set({ provider: provider + "_api" })`), but v2 has no global provider
- Fix: Removed the global provider storage write — categories now manage their own provider selections

### 2026-06-14: Several vault mutation handlers not re-rendering category views
- Cause: Toggle, reset, delete, and add-key handlers still called old `syncModels()` which was removed
- Fix: Replaced all `syncModels()` calls with `initCategoryViews()` in vault event handlers

## Decisions & Milestones

### 2026-06-08
- Manifest V3, service worker architecture
- Sync: custom commands + prefix via JSON export/import (no API key sync for security)
- Same trigger system as mobile app (freply, qreply, sreply, fix, upper, etc.)
- Content script handles trigger detection, background handles API calls (avoids CORS)

### 2026-06-13
- Security: Removed hardcoded encryption secret. Dynamic per-user vaultSalt generated on install.
- Rate limiting: Exponential backoff retry (2s / 4s / 6s) instead of instant failure
- No more public gateways — users must bring their own API keys

### 2026-06-14
- **Model selection v2**: Removed single global provider dropdown. Each of the 5 categories (text, image, video, coding, deep-research) has its own configurable provider+model fallback chain. Edit modal with "+ Add Fallback" for multi-row fallback.
- **Fallback semantics**: For each row in a category's chain, try ALL working API keys of that provider. If all fail, move to next row. If all rows exhausted, throw.
- **Image analysis**: Folded into Text category (most text models natively support vision). No separate image-analysis slot.
- **Gemini API enrichment**: fetchModels now returns inputTokenLimit, outputTokenLimit, description, supportedGenerationMethods, thinking flag — all from API, no hardcoded data.
- **Coding category**: Added as 5th slot for code-focused models.

## Storage Schema

Current `chrome.storage.local` keys:
- `vaultSalt` — 64-char hex salt for key encryption
- `apiKeysVault` — array of {id, provider, key(encrypted), enabled, status}
- `categoryModels` — object: `{ "text": [{provider, model}], "image": [...], "video": [...], "coding": [...], "deep-research": [...] }`
- `customEndpoint` — base URL for custom OpenAI-compatible provider
- `temperature` — float 0–2
- `prefixReplace`, `prefixAppend`, `prefixPrepend` — trigger symbol per mode
- `customCommands` — array of {trigger, prompt}
- `screenContextEnabled` — boolean

## API Reference
- Gemini: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}`
- Groq: `POST https://api.groq.com/openai/v1/chat/completions`
- OpenAI: `POST https://api.openai.com/v1/chat/completions`
- Custom: `POST {endpoint}/chat/completions`
- Models list: `GET {endpoint}/models` with `Authorization: Bearer {key}`

## Cross-Session State
- Current file: options.js (most actively developed)
- Next steps: Image/Video generation triggers (?img, ?draw), coding-specific routing in background.js
- Known quirk: "Refresh All" button also needs to call initCategoryViews() to refresh provider lists in the edit modals
