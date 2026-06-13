# Rite Chrome Extension — Implementation Log

## Status
- Phase: 0-5 (Complete)
- Build: Ready for Chrome testing
- Last updated: 2026-06-08

## Implemented
- [x] Phase 0: Scaffold — manifest.json, all stub files, icons, imp.md
- [x] Phase 1: Trigger detection — content.js listens for input, finds triggers at end of text
- [x] Phase 2: Local commands — all 22 transforms implemented in lib/local.js
- [x] Phase 3: API clients — Gemini + Groq/OpenAI-compatible in lib/api-clients.js, background.js
- [x] Phase 4: AI command routing — content.js routes by type (local/intent/context-aware/AI/custom)
- [x] Phase 5: Text replacement — setElementText handles input/textarea/contenteditable
- [ ] Phase 6: Screen context
- [ ] Phase 7: Screenshot capture
- [ ] Phase 8: Custom commands — popup add/delete, import/export JSON
- [ ] Phase 9: Settings popup — provider, model, creativity, trigger prefix
- [ ] Phase 10: Context menus
- [ ] Phase 11: Keyboard shortcuts
- [ ] Phase 12: Ghost text
- [ ] Phase 13: Multi-tab context
- [ ] Phase 14: Site-aware prompts
- [ ] Phase 15: Dark theme

## Current Session
- Phase: 0 Complete
- Files created: manifest.json, imp.md, background.js, content.js, content-main.js, popup.html/js/css, lib/utils.js, lib/commands.js, lib/local.js, lib/api-clients.js, lib/screen-context.js, lib/screenshot.js, lib/ghost-text.js, icons/icon{16,48,128}.png
- Next: Load extension in Chrome, verify manifest loads, test trigger detection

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

## Decisions
- 2026-06-08: Manifest V3, service worker architecture
- 2026-06-08: Sync — custom commands + prefix via JSON export/import, no API key sync
- 2026-06-08: Same trigger system as Android (freply, qreply, sreply, fix, upper, etc.)
- 2026-06-08: Same three providers (Gemini, Groq, OpenAI-compatible)
- 2026-06-08: Content script does trigger detection, background handles API calls (no CORS)
- 2026-06-13: Security — Removed hardcoded encryption secret. Implemented dynamic per-user `vaultSalt` generated on installation for secure open-source release.

## API Reference
- Gemini: POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}
- Groq: POST https://api.groq.com/openai/chat/completions
- Custom: POST {endpoint}/chat/completions

## Cross-Session State
- Current phase: 0
- Current file: manifest.json
- Last error: none
- Next step: Create all stub files, then test manifest loads in Chrome
