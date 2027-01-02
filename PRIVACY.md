# Tab Timeline privacy policy

Effective 2027-01-02. Tab Timeline is local-first: your browsing data stays in your browser.

## What the extension saves (on your device only)

- For each tab: its title, address (URL), icon, the page's description and preview image or video links, and when you opened, used and closed it.
- Your likes, tags and (with Pro) comments, plus your settings.

This data lives in your browser's own storage (IndexedDB and `chrome.storage`). It is **never uploaded** by Tab Timeline, and we have no access to it. The only exception is what you choose to send with the optional AI assistant, explained below.

## Your controls

- **Pause recording** any time, from the timeline or Settings.
- **Never record** chosen websites.
- **Clean URLs** (on by default) removes everything after `?` and `#` before saving.
- **Incognito** windows are not recorded unless you turn that on.
- **Delete** your recorded tabs, or everything, from Settings. Removing the extension deletes all of it.

## Network use

- **Free features** make no requests of their own, except the optional AI assistant described below when you use it. Preview images and icons are loaded from the websites they belong to, as they would be when you visit them.
- **Pro (optional paid upgrade):**
  - Your license key is sent to our license server to check that it is valid. This happens when you activate it and about once a day afterwards. It is also sent when you open "Manage subscription".
  - The extension also asks our server for the current plan prices and to start checkout, and, if you use "Lost your key?", sends the email address you type so we can email the key to you.
  - No browsing data is ever sent.
  - Payments are handled by **Stripe**, under Stripe's own privacy policy. We never see your card details. We receive your email address and subscription status from Stripe, store them to issue, verify and recover your license key, and email you the key.
  - We keep that license record for as long as your subscription is active, and afterwards only as long as needed for billing, tax and legal purposes. You can ask us to delete it.
  - Our server may keep standard technical logs (such as IP addresses) for security and abuse prevention.

## AI assistant (optional, off by default)

Tab Timeline has an optional assistant that finds a page from a description in plain words. It does nothing until you turn it on in Settings and agree to a notice, and it contacts an AI provider only when you press **Ask**.

- **What is sent when you press Ask:** your question and, for up to 40 tabs that might match, each tab's title, its site and page path (no query strings, hashes or credentials), a short description (up to 200 characters) and the dates it was opened and closed.
- **What is never sent:** page text, screenshots, cookies or passwords, tabs from sites on your never-record list, and anything at all before you press Ask.
- **Where it goes:** with your own API key, straight from your browser to the provider you choose (Anthropic, OpenAI or Google), under your account and their privacy terms. We have no server in the middle, and we never see your questions, your tabs or your key. The key is stored encrypted on your device.
- **Your control:** turn it off at any time, remove the key, and open "What was sent" under any answer to see the exact text that left your browser. "Delete everything" in Settings also removes the saved key.
- **The provider's handling:** how long an AI provider keeps what you send, and whether it uses it, is set by that provider and your account settings with them. Check their terms.

## What we don't do

No analytics, no tracking, no ads, no selling or sharing of data, and no remote code. We never receive your AI provider key. The extension's source code is public.

## Changes

If we change this policy in a way that matters, we'll update the date above and, for big changes, tell you in the extension.

## Contact

Privacy questions and deletion requests: SUPPORT_EMAIL_HERE. Bug reports: https://github.com/suleigolden/tab-timeline/issues (please don't post personal details there).

See also our [terms of service](terms.html).
