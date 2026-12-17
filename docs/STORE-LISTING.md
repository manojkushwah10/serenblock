# Chrome Web Store — copy-paste text

Developer Dashboard ke har field me kya bharna hai.

---

## Store listing tab

**Name:** SerenBlock: Ad, Popup & Cookie Banner Blocker

**Summary (max 132 chars):**
Blocks ads, trackers, pop-up tabs and cookie banners. Mutes Twitch ads, skips YouTube ads. Free, calm and no tracking.

**Category:** Productivity → Workflow & Planning _(or "Privacy & Security" if available in your dashboard)_

**Language:** English

**Description:**
```
SerenBlock makes the web quiet again.

WHAT IT BLOCKS
• Ads on websites — banners, video ads, sponsored boxes
• Video ads on YouTube, including the "ad blockers are not allowed" pop-up
• Trackers and analytics that follow you from site to site
• Pop-up and pop-under ad tabs
• "Please disable your ad blocker" walls
• Cookie consent banners — turn on with one switch, free
• Tracking parameters in links (utm_source, fbclid, gclid…)
• Known scam and badware sites

HOW IT WORKS
SerenBlock uses Chrome's built-in content-blocking engine with well-known community filter lists (AdGuard, EasyList and regional lists). The matching happens inside Chrome itself — fast, and SerenBlock never sees your traffic.

FEATURES
• Three protection levels: Basic, Optimal, Complete
• 26 filter lists, including language lists
• "Still seeing ads" and "Page looks broken" buttons that fix just that one site
• Closes the empty boxes that blocked ads leave behind
• Pause on any site with one click
• Support creators: allow ads on the YouTube channels you choose
• Mutes and covers Twitch ads while they play
• Popup in 8 languages; settings in English and Hindi
• Element picker — right-click any leftover ad and hide it forever
• Your own blocked-domain list
• Statistics: blocked today, this week, all time
• Backup and restore your settings
• Keyboard shortcuts: Alt+Shift+S (pause on site), Alt+Shift+E (pick element)

PRIVACY
No premium version, no trial, no rating pop-ups.
No data collection. No analytics. No accounts. No "acceptable ads". Everything stays in your browser.

OPEN SOURCE
Free software under the GNU GPL v3. Source code: https://github.com/manojkushwah10/serenblock
```

**Assets (`docs/store/` me taiyaar):**
| Asset | Size | Zaroori? |
|---|---|---|
| Store icon | 128×128 PNG → `icons/icon128.png` | Haan |
| Screenshots | 1280×800 (ya 640×400) PNG/JPEG, 1 se 5 | Kam se kam 1 |
| Small promo tile | 440×280 PNG/JPEG | Haan |
| Marquee promo tile | 1400×560 | Nahi (optional) |

Sab taiyaar hain: `docs/store/` (`1-popup` … `5-picker`, `promo-small-440x280`, `promo-marquee-1400x560`). UI badle to `node tools/store-images.mjs` dobara chalayein.
YouTube ka logo ya YouTube/Spotify ke screenshots apne promo images me **mat** lagayein (trademark).

---

## Privacy practices tab

**Single purpose description:**
```
SerenBlock blocks advertisements, trackers and ad-related pop-ups on web pages, and removes anti-adblock messages, so users can browse without ads.
```

**Permission justifications:**

| Permission | Justification (paste) |
|---|---|
| declarativeNetRequest | Blocks ad, tracker and scam-site requests with Chrome's built-in rule engine using bundled filter lists. |
| declarativeNetRequestFeedback | Shows the user how many requests were blocked on the current tab (popup and icon badge). The data is only counted locally. |
| scripting | Inserts cosmetic CSS that hides ad spaces and small bundled scripts that neutralise anti-adblock code on the pages the user visits. |
| webNavigation | Detects when a page or frame starts loading so hiding rules are applied before ads are shown. |
| storage | Saves the user's settings, allowlist, custom rules and local statistics. |
| contextMenus | Adds "Block an element on this page…" and "Pause SerenBlock on this site" to the right-click menu. |
| alarms | Updates the local blocked-request statistics once per minute. |
| Host permission `<all_urls>` | An ad blocker must work on every site the user visits: hiding ad elements and removing anti-adblock pop-ups requires access to page content on all sites. |

**Are you using remote code?** → **No, I am not using remote code.**
_(Saare filter lists aur scriptlets package ke andar hain.)_

**Data usage:** Kisi bhi category par tick **mat** karein (Personally identifiable info, Health, Financial, Authentication, Personal communications, Location, Web history, User activity, Website content — sab NO).

Teeno certifications par tick karein:
- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** `https://github.com/manojkushwah10/serenblock/blob/main/docs/PRIVACY.md`

**Support URL:** `https://github.com/manojkushwah10/serenblock/issues`

---

## Distribution tab

- Visibility: **Public** (ya pehle **Unlisted** — sirf link wale log install kar sakte hain; testing ke liye accha)
- Regions: All regions
- Pricing: Free
