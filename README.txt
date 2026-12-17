SerenBlock — Ad Blocker  (v2.3.0)
Calm, ad-free browsing
==============================

INSTALL
-------
1. Zip extract karein -> ek folder banega (isme manifest.json hai)
2. Chrome me kholein:  chrome://extensions
3. Upar daayein "Developer mode" on karein
4. Purana "Sukoon" ya "My AdBlocker" ho to pehle Remove karein
5. "Load unpacked" -> wahi folder chunein
6. Puzzle (🧩) icon se SerenBlock ko pin karein, khule tabs reload karein
Folder ko delete/move na karein. Chrome 121 ya naya chahiye.
Doosre ad blocker saath me na chalayein (Chrome ki rule limit bant jaati hai).

V2.3 ME KYA NAYA
----------------
- BUG: YouTube ka ad data ab sach me hatta hai (pehle library pehle hi delete ho jaati thi)
- BUG: dheere khulne wale pop-up ad tab ab turant band
- Filter lists taaza (15 Dec 2026) + ek command ka updater: tools/update-lists.mjs
- YouTube: pasand ke channel par ads allow karna (popup)
- Twitch: ad chalte hi mute + screen dhaki (ad hatta nahi)
- 3 lists hatayi (licence), paywall rules hataye (store policy); ab 26 lists, 2,86,000+ rules
- Naya look (manojkushwah.vercel.app jaisa): dark, light, system; naye icons; chart ke bars ab sahi oonchai ke
- 8 bhashayein (popup), settings English + Hindi
- tools/live-test.mjs: asli sites par extension ke bina aur saath

V2.2 ME KYA NAYA  (doosre ad blockers ke user reviews se)
----------------
- Popup: "Still seeing ads" / "Page looks broken" - sirf usi site ka mode badalta hai
- Popup: cookie banner hatane ka switch (muft), "Copy report"
- Ad hatne ke baad khaali dabbe band
- Pop-up tab blocker: 35 se 59,000+ ad hosts
- Rule limit par zaroori lists pehle
- BUG: ad blocker ka zikr karne wali chat/comments ab gayab nahi hote

V2.1 ME KYA NAYA
----------------
- Sites ab extension ko pakad nahi sakti (web resources dynamic URL par)
- YouTube "Ad blockers are not allowed" popup hatata hai, video phir chalta hai
- Anti-adblock popup remover bahut halka (sirf naye elements dekhta hai)
- Scriptlets do baar inject nahi hote; browser restart par dobara register nahi
- Security: element picker CSS injection band, background messages par sender check
- Stats/counters ab sahi (race condition theek)
- activeTab permission hataya
- tools/: validate.mjs, browser-test.mjs, build.sh (store zip)
- docs/: DEPLOY.md (poori guide), PRIVACY.md, STORE-LISTING.md

V2.0 ME KYA NAYA
----------------
- 29 filter lists, 3,47,000+ rules (pehle 54 domains the)
  Default chalu: Ads (AdGuard Base + EasyList), IndianList, Tracking,
  URL tracking, Malicious URL, Badware  = 2,34,000+ rules
- 3 filtering levels: Basic / Optimal / Complete
- Site-specific cosmetic rules (1,48,000+ selectors) aur CSS fixes
- Scriptlets: sites ke anti-adblock code ko page shuru hote hi band karte hain
- URL se tracking parameters hatana (utm_source, fbclid, gclid ...)
- Element picker: page par kisi cheez par click karke hamesha ke liye chhupana
- Apne blocked domains ki list
- Pop-up ad tabs apne-aap band
- Settings dashboard: stats (7 din ka chart), lists, rules, allowed sites, backup
- Keyboard shortcuts: Alt+Shift+S (site par pause), Alt+Shift+E (element pick)
- Right-click menu: "Block an element on this page…"

ISTEMAAL
--------
Popup:      bada switch = sab on/off; site switch = sirf is site par band
            "Block element" = picker; "Settings" = dashboard
Dashboard:  icon par right-click -> "Open SerenBlock settings"
Koi site toot jaye:  popup me us site ka switch band karein, ya
            Settings -> Protection -> level "Basic" karein
Kuch ad reh jaye:    right-click -> "Block an element on this page…"

FILES
-----
manifest.json                 settings
background.js                 engine: lists, cosmetic, scriptlets, stats, pop-up tabs
rules.json + stubs/           SerenBlock ke apne rules + nakli ad scripts
rulesets/                     filter lists ke network rules
data/                         cosmetic rules, scriptlet rules, list ki jaankari
lib/                          scriptlet library
web-accessible-resources/     redirect files
content.js/css, settings.js   anti-adblock popup hatana
youtube.js/css                YouTube ads, channel allow
twitch.js                     Twitch ad mute
i18n.js, _locales/            bhashayein
picker.js/css                 element picker
popup.*, dashboard.*          UI
theme.css/js, fonts/          rang, font, dark/light (icons: node tools/icons.mjs)
LICENSE.txt, THIRD-PARTY.txt  licence aur credits (inhe package me rakhein)

LISTS UPDATE KARNA
------------------
Lists extension ke andar band hain (Chrome Web Store ka niyam: remote code nahi).
Taaza karna:  node tools/update-lists.mjs --bump   phir test aur build (docs/DEPLOY.md, section 6)

CHROME WEB STORE
----------------
Poori guide: docs/DEPLOY.md   (listing text: docs/STORE-LISTING.md, privacy: docs/PRIVACY.md)
Store images: docs/store/  (node tools/store-images.mjs)
Zip banana:  sh tools/build.sh   ->  dist/serenblock-<version>.zip
Test:        node tools/browser-test.mjs
