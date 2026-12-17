# SerenBlock — Privacy Policy

_Last updated: 17 December 2026_

SerenBlock is a content blocker for Google Chrome. This policy explains what the extension does with data.

## Summary

**SerenBlock does not collect, sell, or send any personal data. Nothing leaves your browser.**

## What SerenBlock stores, and where

All of it is stored locally in your browser (`chrome.storage.local`) and is never sent to us or to anyone else:

| Data | Why |
|---|---|
| On/off switch, protection level, enabled filter lists | Your settings |
| Sites you paused SerenBlock on (allowlist) | So SerenBlock stays off on those sites |
| Sites where you chose a stronger or gentler mode | So the choice is kept for that site |
| YouTube channels you allowed ads on (name and channel ID) | So creators you support still get ad views |
| Domains you blocked and elements you hid with the element picker | Your custom rules |
| Counters (number of blocked requests per day for the last 30 days, YouTube ads skipped, pop-ups closed) | The statistics shown in the popup and dashboard |

You can export, import or erase all of it from **Settings → Backup**. Uninstalling SerenBlock deletes it.

## What SerenBlock does not do

- No analytics, telemetry, crash reporting or remote logging.
- "Copy report" only puts text (site name, versions, list numbers) on your clipboard. Nothing is sent; you decide whether to paste it anywhere.
- No account, no sign-in, no cookies of its own.
- No browsing history is stored. The daily counters contain only numbers, never URLs or site names.
- No remote code. All filter lists ship inside the extension package and update only when the extension itself is updated through the Chrome Web Store.
- No "acceptable ads" program; no payment from advertisers.

## Chrome Web Store Limited Use

SerenBlock does not collect or transmit user data. Any information it handles on your device is used only for its single purpose, blocking ads and trackers, and complies with the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Why SerenBlock needs its permissions

| Permission | Use |
|---|---|
| `declarativeNetRequest` | Block ad and tracker requests using Chrome's built-in rule engine. Chrome does the matching; SerenBlock never sees the requests. |
| `declarativeNetRequestFeedback` | Count how many requests were blocked on the current tab (the number on the icon and in the popup). |
| Host access to all sites (`<all_urls>`) | Hide ad spaces and remove anti-adblock pop-ups on the pages you visit. |
| `scripting` | Insert the hiding styles and small compatibility scripts into pages. |
| `webNavigation` | Know when a page or frame starts loading, so hiding rules are applied before ads appear, and when a page opens a new tab, so pop-up ads can be closed. |
| `storage` | Save your settings locally. |
| `contextMenus` | The right-click item "Block an element on this page…". |
| `alarms` | Update the local statistics once a minute. |

## Changes

If this policy changes, the new version is published at the same address and the "Last updated" date changes.

## Contact

Questions: open an issue at https://github.com/manojkushwah10/serenblock/issues.
