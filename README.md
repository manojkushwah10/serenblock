<p align="center"><img src="icons/icon128.png" width="96" alt="SerenBlock icon"></p>
<h1 align="center">SerenBlock</h1>
<p align="center">A free, open-source ad, pop-up and cookie banner blocker for Chrome.<br>No tracking, no account, no premium version.</p>

![SerenBlock popup](docs/store/1-popup.png)

## What it does

- **Blocks ads and trackers** with 26 community filter lists (286,000+ rules), using Chrome's built-in blocking engine.
- **YouTube:** removes video ads and the "ad blockers are not allowed" message. You can allow ads on the channels you want to support.
- **Pop-up tabs:** closes new tabs opened by known ad networks.
- **Cookie banners:** hides most of them. Off by default, one switch to turn on.
- **Twitch:** mutes and covers ads while they play. Twitch ads are part of the stream, so they cannot be removed.
- **Anti-adblock walls:** removes "please disable your ad blocker" messages.
- **Element picker:** click anything left on a page to hide it for good.
- **Links:** strips tracking parameters such as `utm_source`, `fbclid` and `gclid`.
- **Three filtering levels**, per-site pause, your own blocked domains, statistics, and backup.
- **Dark, light and system themes**, in a calm teal design.
- **8 languages:** English, Hindi, German, Spanish, French, Indonesian, Portuguese (Brazil) and Russian.

| | |
|---|---|
| ![Protection settings](docs/store/3-protection.png) | ![Filter lists](docs/store/4-lists.png) |
| ![Allow ads on a channel](docs/store/2-channel.png) | ![Element picker](docs/store/5-picker.png) |

## Install

SerenBlock is not on the Chrome Web Store yet. To install it by hand (Chrome 121 or newer):

1. Download the zip from the [latest release](https://github.com/manojkushwah10/serenblock/releases/latest) and extract it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the extracted folder (the one that contains `manifest.json`). Keep that folder: Chrome loads the extension from it.
4. Reload the tabs you already have open.

An extension installed this way does not update itself, so check the releases page for new versions.

Remove other ad blockers first. Chrome shares one rule limit between all extensions, so running two can leave some lists switched off.

## Using it

| Want to… | Do this |
|---|---|
| Pause on one site | Switch the site off in the popup, or press `Alt+Shift+S` |
| Hide something on a page | Right-click → **Block an element on this page…**, or press `Alt+Shift+E` |
| Fix a site that looks broken | Popup → **Page looks broken** |
| Remove ads that are still showing | Popup → **Still seeing ads** |

## Known limits

- YouTube changes often, so an ad may get through until the lists are updated. Some videos may also start a few seconds late.
- Sites change every day. If something breaks, use **Copy report** in the popup and [open an issue](https://github.com/manojkushwah10/serenblock/issues). The report names the site you were on, so check it before posting.

## Privacy

Nothing leaves your browser. Settings and statistics are stored on your device only. Read the [privacy policy](docs/PRIVACY.md), which also explains every permission.

## Development

You need Node.js 22 and Chrome. There is nothing to install and no build step for the extension itself.

```bash
node tools/validate.mjs             # static checks
node tools/browser-test.mjs         # end-to-end tests in a temporary Chrome profile
node tools/update-lists.mjs --bump  # fetch the latest filter lists
sh tools/build.sh                   # create dist/serenblock-<version>.zip
```

A guide in Hinglish, with the version history, is in [README.txt](README.txt).

## Licence and credits

SerenBlock is free software under the [GNU GPL v3](LICENSE.txt). It relies on the work of AdGuard, EasyList, uBlock Origin and many regional list maintainers; see [THIRD-PARTY.txt](THIRD-PARTY.txt) for every component and its licence.

SerenBlock is not affiliated with YouTube, Twitch or any other site named here.
