// UI ki bhasha: data-i18n="key" wale elements me browser ki bhasha ka text (_locales/). Na mile to HTML wala English.
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String)) || key;
document.querySelectorAll("[data-i18n]").forEach((n) => { const s = chrome.i18n.getMessage(n.dataset.i18n); if (s) n.textContent = s; });
document.querySelectorAll("[data-i18n-title]").forEach((n) => { const s = chrome.i18n.getMessage(n.dataset.i18nTitle); if (s) n.title = s; });
document.documentElement.lang = chrome.i18n.getUILanguage();
// Arabic/Hebrew jaisi bhasha aaye to page apne aap right-to-left
document.documentElement.dir = chrome.i18n.getMessage("@@bidi_dir") || "ltr";
// Tareekh aur ginti usi bhasha me jisme UI dikh raha hai. Jis bhasha ka anuvaad nahi, wahan UI English hai, to ginti bhi en-US.
const UI_LOCALE = ["de", "es", "fr", "hi", "id", "pt", "ru"].includes(chrome.i18n.getUILanguage().split(/[-_]/)[0])
  ? chrome.i18n.getUILanguage().replace("_", "-") : "en-US";
