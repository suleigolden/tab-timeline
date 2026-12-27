# Tab Timeline

Chrome extension that shows every tab you open as an infinite-scroll feed (like X / Instagram):
favicon, title, description, image or video preview, last activity, and open/closed status with close time.

## Install
1. Open `chrome://extensions`, enable **Developer mode**.
2. **Load unpacked** and select this folder.
3. Click the toolbar icon to open the timeline.

Click a card to jump to the tab (or reopen it if closed). Filter by Open/Closed, or search.
Data is stored locally in `chrome.storage.local`; only tabs opened/seen after install are tracked
(existing tabs are captured on install).
