# Chrome Web Store listing (copy and paste)

**Name:** Tab Timeline
**Category:** Productivity
**Language:** English

**Summary (max 132 chars):**
See every tab you've opened, open or closed, as a scrollable timeline like X. Private and stored on your device.

**Description:**
Tab Timeline turns your browser tabs into a timeline you can scroll, like X or Instagram.

Every tab becomes a post with its title, description, preview image or video, favicon, last activity and whether it's still open or when you closed it. Never lose "that page I had open last week" again.

FREE
• Infinite-scroll timeline of open and closed tabs
• Dark and light mode
• Sort, group by day or site, and filter by date and time range
• Likes and tags
• Find and close duplicate tabs in one click
• Pause recording, never-record list, cleaned URLs, incognito off by default
• Optional AI assistant (off by default): describe a page in plain words and find it in your tabs, using your own API key
• Your data stays on your device

PRO (monthly or yearly subscription, optional)
• Search across everything you've seen
• Keyboard shortcuts and a command palette
• Top sites with one-click filtering
• Comments on any tab
• Backup: export and import as JSON, CSV or Markdown

PRIVACY
Everything is stored locally in your browser. Nothing is uploaded unless you turn on the optional AI assistant, which is off by default and only sends what you ask it about, straight to the AI provider you choose with your own key. No analytics, no ads. Open source: https://github.com/suleigolden/tab-timeline

**Single purpose:** Show and organize the user's browser tabs, open and closed, as a searchable timeline.

## Permission justifications (Privacy tab)

- **tabs:** read tab titles, addresses and open/close events to build the timeline and show open-tab counts.
- **storage / unlimitedStorage:** keep the timeline, likes, tags and settings on the device.
- **scripting:** read page metadata (description, preview image) from tabs that were already open when the extension was installed.
- **Host permissions (all sites) and content script:** read each page's own description and preview image/video so the post can show them. Nothing from the page is sent anywhere, except the short title, path and description the user chooses to send when using the optional AI assistant.
- **Remote code:** none.

## Data usage disclosures (Privacy tab)

- Collected: **Web history** (tab titles and URLs) and **Website content** (page descriptions and preview links), stored **on the user's device**. If the user turns on the optional AI assistant and presses Ask, selected tab details (title, site and path, short description, dates) are sent to the AI provider the user chose, with their own key. Pro: **email and license key** (to issue and verify the license).
- Certify: not sold, not used for unrelated purposes, not used for creditworthiness or lending.
- Privacy policy URL: https://github.com/suleigolden/tab-timeline/blob/main/PRIVACY.md

## Assets to prepare

- Icon 128×128 (have: `icons/icon-128.png`)
- 3–5 screenshots, **1280×800**: dark timeline, light timeline, filters/group-by, duplicates, Pro panel
- Small promo tile **440×280** (required), marquee **1400×560** (optional)

## Changes to make in the dashboard when the AI assistant ships (v1.1.0)

- **Description:** add the AI bullet and the updated privacy paragraph above.
- **Privacy tab, host permission justification:** add that requests go to the AI provider the user chose, only on their request.
- **Privacy tab, data usage:** keep "Web history" and "Website content" ticked. Make sure the privacy policy URL shows the updated policy.
- **Test instructions:** say the AI assistant is optional and needs the reviewer's own API key, so it is not required to review the core features.
- **Privacy policy and terms** (site `src/content/*.md`, core `PRIVACY.md` / `TERMS.md`): set the "Effective" date to the release date. Add the credits-mode paragraph when Phase B ships.
