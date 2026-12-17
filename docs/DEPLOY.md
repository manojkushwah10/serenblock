# SerenBlock v2.3.0 — Analysis, Optimization aur Deployment Guide

## 1. Ad blocker extensions kaise kaam karti hain (research)

Har achha ad blocker (uBlock Origin Lite, AdGuard, AdBlock, SerenBlock) ki 4 parat hoti hain:

| Parat | Kya karti hai | SerenBlock me kahan |
|---|---|---|
| **1. Network blocking** | Ad/tracker server ki request hi nahi jaane deti. MV3 me Chrome khud match karta hai (`declarativeNetRequest`). Extension traffic nahi dekhti, isliye ye fast aur private hai. | `rules.json`, `rulesets/*.json` (2.3 lakh rules default) |
| **2. Redirect (neutralize)** | Ad script block karne ke bajaye nakli "khaali" version deti hai, taaki site toote nahi aur "adblock detected" na bole. | `stubs/`, `web-accessible-resources/redirects/` |
| **3. Cosmetic filtering** | Ad ki khaali jagah / bache hue boxes CSS se chhupati hai. | `data/cosmetic_*.json`, `generic_*.css`, `youtube.css`, `content.css` |
| **4. Scriptlets** | Page ke apne JavaScript me chhote patch, page shuru hote hi. Anti-adblock aur YouTube ads yahin harte hain (jaise YouTube ke player data se `adPlacements` hata dena). | `lib/scriptlets-main.js` + `data/scr/*.js` (document_start, MAIN world) |

Iske upar UX features: per-site pause, element picker, custom domain block, stats, backup.

### YouTube aur Spotify par asal me kya hota hai
- **YouTube**: AdGuard Base list ke scriptlets YouTube ke `playerResponse` se ad data hata dete hain, isliye ad aata hi nahi. Agar koi ad phir bhi chal jaaye to `youtube.js` usse mute karke aage badha deta hai aur skip dabata hai. "Ad blockers are not allowed on YouTube" wala popup ab hata diya jaata hai aur video phir se chal padta hai.
- **Spotify (web player, open.spotify.com)**: list me ek rule hai jo audio ad ko khaamosh MP3 se badal deta hai, aur `spotify.com/ads/`, `ad-logic` requests block hoti hain. **Spotify desktop/mobile app par koi bhi browser extension kaam nahi karti.**
- **Sach**: YouTube har kuch hafton me apna system badalta hai. Koi bhi ad blocker 100% guarantee nahi de sakta. uBlock Origin wale bhi lists roz update karte hain. Isliye neeche section 6 (updates) zaroori hai.

## 2. Code me kya mila aur kya theek kiya

| # | Problem | Asar | Fix |
|---|---|---|---|
| 1 | **Extension sites ko dikh jaati thi**: `web_accessible_resources` me `use_dynamic_url` nahi tha. Sites `chrome-extension://<id>/stubs/noop.js` fetch karke pata kar sakti thi ki ad blocker laga hai. Anti-adblock scripts ka ye ek common tareeka hai. | "Adblock detected" warnings | `use_dynamic_url: true` (test se confirm kiya ki redirects ab bhi chalte hain) |
| 2 | **CSS injection**: element picker ka selector bina check kiye CSS me jud jaata tha (`a{} body{display:none}`). | Site ka layout tod sakta tha | `isSafeSelector()`: `{ } ; @ /*` mana. Storage se aane wale purane selectors bhi filter hote hain. |
| 3 | **Koi bhi content script privileged messages bhej sakti thi** (`apply`, `status`, `pick`) | Security hardening | Sirf extension ke apne pages se; `addCosmetic` sirf tab se |
| 4 | **Scriptlets do baar inject**: 98% scriptlets registered scripts (document_start) se bhi chalte the aur har frame ke `onCommitted` par `executeScript` se bhi. | Har page/iframe par bekaar kaam aur 5 MB JSON padhna (library ka apna guard doosri baar ka asar rok deta tha, isliye nuksaan sirf speed ka tha) | `onCommitted` ab sirf `example.*` wildcard wale scriptlets chalata hai (jo registered scripts nahi kar sakte) |
| 5 | **Browser restart par saare scriptlets dobara register** hote the (signature `storage.session` me tha) | Startup par kuch second tak anti-adblock protection band | Signature `storage.local` me, version ke saath |
| 6 | **Nag remover bahut bhaari tha**: har DOM badlav (100ms) par poore page ka `textContent` + hazaron elements scan, aur backdrop ke liye `body *` par `getComputedStyle` | Bade/dynamic pages (Twitter, news) par CPU aur lag | Poora scan sirf 3 baar (shuru, 2s, 5s). Baaki samay sirf **naye** nodes. Backdrop search 2 level tak. |
| 7 | **YouTube script**: har mutation par `querySelectorAll` (YouTube sau-sau mutations/second karta hai) + 500ms timer | CPU | `requestAnimationFrame` throttle, skip-button search sirf ad ke dauraan, 1s backup timer |
| 8 | YouTube "Ad blockers are not allowed" popup handle nahi tha | Video ruk jaata tha | Popup + backdrop hatao, video play |
| 9 | **Counters race**: kai frames ek saath `get → set` karte the, ginti kho jaati thi | Galat stats | Background me ek qataar (`bump` message) |
| 10 | Allowlist/custom domains: **har site ka alag dynamic rule** (IDs 10000+i) | Rule limit, 10000+ par ID takraav | Ek-ek rule, `requestDomains` list ke saath |
| 11 | Stats har minute storage likhte the (0 ho tab bhi) → dashboard re-render | Bekaar kaam | Sirf jab kuch block hua ho |
| 12 | `activeTab` permission bekaar (pehle se `<all_urls>` hai) | Store review me sawaal | Hataya |
| 14 | **YouTube ka pehla surakshaa-star chal hi nahi raha tha** (original code, v2.1, v2.2 — sab me). Chrome ek page me har file ek hi baar chalata hai; `scriptlets-cleanup.js` pehle shard ke baad library delete kar deta tha, to jis site ke rules 2+ shards me the wahan baaki shards bekaar the. | YouTube ad data hatta nahi tha, sirf `youtube.js` ka skip/mute kaam karta tha; kai aur sites bhi | Library ab page ke pehle script se theek pehle hatti hai (v2.3.0). Asli YouTube par jaancha. |
| 13 | `youtube-nocookie.com` embeds par YouTube logic nahi | Embedded ads | Match me joda |

**Jaan-boojhkar nahi badla**: scriptlet library (third-party, GPL) waisi ki waisi; UI ka design.

## 3. Verify kaise kiya

```bash
node tools/validate.mjs        # static checks: manifest, 2.87 lakh rules, IDs, regex limit, redirect files, JS syntax, CSP, remote code
node tools/browser-test.mjs    # asli Chrome (temporary profile) me extension load karke 44 tests (nakli pages)
node tools/live-test.mjs       # asli YouTube, Twitch, Spotify, news sites: extension ke bina aur saath
sh tools/build.sh              # validate + dist/serenblock-<version>.zip
```

Browser test kya check karta hai: extension load, service worker bina error, default lists on, koi list rule-limit se fail nahi, scriptlets registered, ad requests block/redirect, gpt.js stub (site nahi tootti), anti-adblock popup hata + scroll wapas + asli content bacha, fake YouTube (https) par skip click + feed ad hidden + enforcement popup hata, counters, allowlist par kuch block nahi, ek hi dynamic rule, unsafe selector reject, dashboard aur popup render.

### Asli sites par nateeja (17 December 2026, bina login, headless Chrome 159)

| Site | Bina SerenBlock | SerenBlock ke saath |
|---|---|---|
| YouTube, live-test ke 5 videos | 1 par video ad chala, ad data 5/5 me | 0 ad, ad data 0/5 me |
| YouTube, 12 aur page loads | 1 par lamba ad (45s+) | 0 ad |
| ndtv.com ad requests | 259 | 0 |
| timesofindia | 83 | 0 |
| independent.co.uk | 49 | 0 |
| cnet / speedtest | 10 / 9 | 0 / 0 |
| Twitch | — | 1 stream par asli ad aaya: 14.5s poora mute + dhaka |
| Spotify (bina login) | khulta hai | khulta hai, 108 cards waise hi, koi JS error nahi |

**YouTube thoda der se shuru ho sakta hai**: 12 me se 6 baar video 5–13 second baad shuru hua (bina SerenBlock ~1s). YouTube ka server un seconds me video ki jagah 18–128 byte ke khaali jawab deta hai; hum wo request block nahi karte.

dailymail.co.uk ne headless Chrome ko page hi nahi diya, isliye uska nateeja nahi hai.

**Login wale account par jaanch nahi hui.** Release se pehle haath se check karein:
- [ ] youtube.com par 5 videos (logged-in), shorts, music.youtube.com
- [ ] open.spotify.com free account par 20 min
- [ ] 5 news sites (timesofindia, ndtv, hindustantimes, forbes, cnn)
- [ ] Gmail, Google Docs, banking site, Netflix — kuch toota to nahi
- [ ] popup: on/off, site pause, element picker, dashboard ke saare tab

## 4. Legal aur policy

- **Ad blocking aam taur par legal maana jaata hai**, aur Chrome Web Store par AdBlock, AdGuard, uBlock Origin Lite jaise extensions hain. India me is par koi seedha court faisla nahi mila. **Germany me maamla khula hai**: 2018 me BGH ne ad blocker ke paksh me faisla diya tha (competition law), lekin 31 July 2025 ko BGH (I ZR 131/23) ne copyright wala case dobara sunwai ke liye Hamburg bhej diya. Ye kanooni salah nahi hai.
- **Site ki Terms**: YouTube/Spotify ki terms users ko ad blocking se mana karti hain. Ye user aur site ke beech ka maamla hai; extension user ki marzi se kaam karti hai. Store listing me "YouTube ads block" likhna chalta hai, lekin **naam, icon ya promo images me YouTube/Spotify ka naam ya logo na daalein** (trademark).
- **GPL v3**: filter lists aur AdGuard scriptlets GPL v3 hain, isliye SerenBlock bhi GPL v3. Store par daalne ke saath **source code public** karna hoga (GitHub). `LICENSE.txt` aur `THIRD-PARTY.txt` package me hain, unhe na hatayein.
- **Teen lists hatayi gayi** (v2.3.0): URLhaus (muft sirf not-for-profit use), OpenPhish wali phishing list (commercial/product use mana), Polish list (CC BY-NC-SA, GPL ke saath nahi chalta). Chrome ka apna Safe Browsing malware/phishing sambhalta hai.
- **Paywall rules hataye gaye**: store paywall todna mana karta hai. `tools/update-lists.mjs` har baar unhe nikaalta hai, `validate.mjs` jaanchta hai.
- **Chrome Web Store policies** jo is extension par lagti hain:
  - *Remote code mana*: lists package me hain ✓ (koi `eval`/remote script nahi, validator check karta hai)
  - *Single purpose*: ad blocking ✓
  - *Minimum permissions*: `activeTab` hataya; baaki sab ka kaaran `STORE-LISTING.md` me ✓
  - *Privacy policy*: `docs/PRIVACY.md` ✓ (public URL chahiye)
  - *Deceptive behaviour*: "100% ads block" jaise daave listing me na karein

## 5. Deploy kahan aur kaise

### A) Chrome Web Store (main)
1. **Developer account**: https://chrome.google.com/webstore/devconsole → Google account se sign-in → **$5 ek baar ki fee** → Google account par 2-Step Verification on hona zaroori.
2. Account settings me **publisher name**, contact email verify karein. EU ke liye *trader / non-trader* declaration bharein (free, personal project ho to "non-trader").
3. **Source code public karein**: GitHub par repo banayein (GPL ki shart). `docs/PRIVACY.md` ko GitHub Pages ya repo link se public karein.
4. Code https://github.com/manojkushwah10/serenblock par push karein (privacy policy ka link wahin se khulta hai).
5. Zip banayein: `sh tools/build.sh` → `dist/serenblock-2.3.0.zip`
6. Dashboard → **New item** → zip upload.
7. **Store listing**, **Privacy practices**, **Distribution** tabs: `docs/STORE-LISTING.md` se copy-paste. Images `docs/store/` me taiyaar hain.
8. Pehli baar **Unlisted** rakh kar submit karein → review ke baad link se khud install karke test → phir **Public**.
9. **Review time**: `<all_urls>` + scripting ki wajah se "in-depth review" hota hai; aam taur par kuch din se 2–3 hafte. Reject ho to email me kaaran aata hai; theek karke dobara bhejein.

### B) Microsoft Edge Add-ons (free, wahi zip)
https://partner.microsoft.com/dashboard/microsoftedge → free developer account → same zip upload. Edge Chromium hai, koi code badlaav nahi.

### C) Opera add-ons
https://addons.opera.com/developer → free → same zip. (Brave aur Vivaldi users seedha Chrome Web Store se install kar lete hain.)

### D) Firefox (alag kaam)
Firefox bhi `declarativeNetRequest` support karta hai, lekin `background.service_worker`, `world: "MAIN"` aur kuch API alag hain; `browser_specific_settings` chahiye. Ye ek alag port hai — abhi ye zip Firefox par nahi chalega.

## 6. Updates (sabse zaroori kaam)

Ad blocker "ek baar bana ke chhod do" wali cheez nahi hai. Filter lists roz badalti hain, YouTube har mahine.

Har 1–2 hafte:

1. `node tools/update-lists.mjs --bump` — AdGuard ki taaza lists download karke `rulesets/` aur `data/` dobara banata hai aur version badhata hai. Format badla ho ya koi list achanak aadhi ho jaye to ruk jaata hai aur kuch nahi likhta.
2. `node tools/browser-test.mjs` (aur ho sake to `node tools/live-test.mjs`)
3. `sh tools/build.sh`
4. Dashboard → item → **Package** → *Upload new package* → Submit. Users ko update apne-aap milta hai (kuch ghante se 1–2 din).

**Apne-aap**: code GitHub par daalne ke baad `.github/workflows/update-lists.yml` har Somvaar yahi karke zip bana dega (Actions → Artifacts). Ye workflow abhi GitHub par chala kar nahi dekha gaya. Store par upload aap hi karenge.

## 7. Aage ke sujhaav (abhi nahi kiye)

- **Procedural cosmetic rules** (`:contains()`, `:upward()` jaise, ~5,300): Chrome ke CSS me nahi chalte, apna engine likhna padega.
- **Cosmetic rules ko registered CSS me badalna** (uBO Lite jaisa): abhi har page par service worker cosmetic JSON (kai MB) se selectors nikaalta hai. Host-wise pehle se baante hue files se SW ka kaam aur memory kam hogi.
- **Default rules kam karna**: 2.32 lakh default rules Chrome ke 30,000 guaranteed se zyada hain; baaki shared pool (300k, sab extensions ka) se aate hain. Agar user ke paas doosra ad blocker bhi hai to kuch list on nahi hogi (dashboard "rule limit reached" dikhata hai). Tracking list (1.4 lakh) ko optional karna ek vikalp hai.
