# Tab Timeline

Scroll through every browser tab you've opened, open or closed, as a timeline that looks and feels like X.

Each tab becomes a post with its favicon, title, description, image or video preview, last activity, and, if closed, the date and time it was closed.

## Features

- **Timeline feed** with infinite scroll, in an X-style three-column layout
- **Open and closed tabs** with the exact time each was opened, last active, and closed
- **Rich previews:** description, image, or video taken from the page
- **Filters:** All, Open, Closed, With media, Liked
- **Sort and group:** newest or oldest first, grouped by day or by site
- **Date and time range filter** with quick presets (last hour, today, last 7 days, …)
- **Search** across titles, URLs, and descriptions
- **Likes and comments** on any page, saved locally
- **Dark and light mode** (follows your system by default)
- **Click a card** to jump to the open tab, or reopen a closed one
- **Local-first:** all data stays in your browser; nothing is sent anywhere

## Install (from source)

1. Clone this repo:
   ```bash
   git clone https://github.com/suleigolden/tab-timeline.git
   ```
2. Open `chrome://extensions` in Chrome (or any Chromium browser) and turn on **Developer mode**.
3. Click **Load unpacked** and select the `tab-timeline` folder.
4. Click the extension's toolbar icon to open your timeline.

Tabs that are already open are captured on install. After that, tabs are tracked as you browse.

## How it works

| File | Role |
|---|---|
| `manifest.json` | Manifest V3 config and permissions |
| `background.js` | Service worker that records tab events (open, switch, navigate, close) into `chrome.storage.local` |
| `content.js` | Reads page metadata (description, image, video, favicon) |
| `timeline.html/css/js` | The timeline page |
| `theme.js` | Applies the saved theme before first paint |

## Privacy

Everything is stored on your device in `chrome.storage.local` and `localStorage`. The extension makes no network requests of its own. It asks for access to all sites only so it can read each page's title and preview metadata.

## Limitations

- Only `http`, `https`, and `file` pages are tracked (not `chrome://` pages).
- Tabs that were open before installing show the install time as their activity time.
- Most video sites (e.g. YouTube) show a thumbnail instead of a playable video.

## Contributing

Issues and pull requests are welcome. Please open an issue first for larger changes.

## License

[MIT](LICENSE)
