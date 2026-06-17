# TimeSave

A Chrome extension that gives you an instant **AI summary and clickable timestamps** for any YouTube video, in a side panel — so you can skim a long video in seconds.

## What it does
- One click opens a side panel with a concise summary and chapter timestamps for the current video
- Click a timestamp to jump to that moment
- Free tier with sign-in; shares its backend with [DescribePerfect](https://describeperfect.com)

## Tech
- Chrome Extension (Manifest V3) — side panel, background service worker, content script
- Vanilla JS, no build step
- Firebase Auth via `chrome.identity` (REST, no SDK bundle)
- Calls the DescribePerfect summarization API

## Structure
- `manifest.json` — MV3 config, permissions, side panel
- `background.js` — service worker
- `content.js` — page integration
- `sidepanel.*` — the panel UI
- `auth.js` — Google sign-in via chrome.identity + Firebase REST

> Code overview of the project. Secrets/config are provided at runtime, not committed.
