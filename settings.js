// Sabhi content scripts ke liye common: extension chalu hai ya nahi,
// aur kya ye site "is site par band" list me hai.
(() => {
  function topHost() {
    try {
      const a = location.ancestorOrigins;
      if (a && a.length) return new URL(a[a.length - 1]).hostname;
    } catch (e) {}
    return location.hostname;
  }
  const host = topHost().replace(/^www\./, "");
  let state = null;
  let features = {};
  const waiting = [];

  chrome.storage?.local.get({ enabled: true, allowlist: [], features: {}, level: "optimal", siteLevels: {} }, (d) => {
    features = { popupTabs: true, nagRemover: true, ytSkip: true, collapse: true, twitchAds: true, ...(d.features || {}) };
    // "Basic" level (poore browser ya sirf is site ka): page ke andar kuch mat badlo
    const own = Object.keys(d.siteLevels).filter((h) => host === h || host.endsWith("." + h)).sort((a, b) => b.length - a.length)[0];
    const level = own ? d.siteLevels[own] : d.level;
    if (level === "basic") features.collapse = false;
    if (own && level === "basic") features.nagRemover = false;
    const allowed = d.allowlist.some((h) => host === h || host.endsWith("." + h));
    state = d.enabled && !allowed;
    if (!state) document.documentElement?.classList.add("myab-off");
    waiting.splice(0).forEach((cb) => cb(state, features));
  });

  // Callback tabhi chalega jab settings padh li jayein
  globalThis.__myabReady = (cb) => (state === null ? waiting.push(cb) : cb(state, features));
})();
