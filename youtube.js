// YouTube ऐड स्किपर (बैकअप परत)
// पहली परत: filter list के scriptlets (json-prune) — वे YouTube के player data से ऐड पहले ही हटा देते हैं।
// यह फ़ाइल सिर्फ़ तब काम आती है जब कोई ऐड फिर भी चल जाए:
//   #movie_player पर "ad-showing" क्लास → म्यूट करके अंत तक पहुँचाओ और "Skip" दबाओ।
// साथ में YouTube का "Ad blockers are not allowed" पॉपअप हटाकर वीडियो फिर से चलाते हैं।

(() => {
  let enabled = false;          // सेटिंग पढ़ने तक कुछ नहीं करना
  let wasMutedByUs = false;
  let countedThisAd = false;    // एक ऐड को एक ही बार गिनना

  const SKIP_SELECTORS = [
    ".ytp-skip-ad-button",
    ".ytp-ad-skip-button",
    ".ytp-ad-skip-button-modern",
    ".ytp-ad-skip-button-slot button",
    ".ytp-ad-overlay-close-button"
  ].join(",");
  const ENFORCEMENT = "ytd-enforcement-message-view-model";

  function bumpCounter() {
    try { chrome.runtime.sendMessage({ type: "bump", key: "blocked" }); } catch (e) {}
  }

  // "Ad blockers are not allowed on YouTube" डायलॉग
  function removeEnforcement() {
    const msg = document.querySelector(ENFORCEMENT);
    if (!msg) return;
    const dialog = msg.closest("tp-yt-paper-dialog, ytd-popup-container > *") || msg;
    dialog.remove();
    document.querySelectorAll("tp-yt-iron-overlay-backdrop").forEach((b) => b.remove());
    document.body?.style.removeProperty("overflow");
    const video = document.querySelector("#movie_player video");
    if (video && video.paused && video.currentTime > 0) video.play().catch(() => {});
  }

  function handleAds() {
    if (!enabled) return;
    removeEnforcement();

    const player = document.querySelector("#movie_player");
    const video = player?.querySelector("video");
    if (!player || !video) return;

    if (player.classList.contains("ad-showing")) {
      // 1) Skip बटन दिखे तो दबाओ
      document.querySelectorAll(SKIP_SELECTORS).forEach((btn) => btn.click());
      // 2) वीडियो ऐड को चुपचाप अंत तक
      if (!video.muted) { video.muted = true; wasMutedByUs = true; }
      video.playbackRate = 16;
      if (isFinite(video.duration) && video.duration > 0 && video.currentTime < video.duration - 0.1) {
        video.currentTime = video.duration;
      }
      if (!countedThisAd) { countedThisAd = true; bumpCounter(); }
    } else {
      countedThisAd = false;
      document.querySelectorAll(".ytp-ad-overlay-close-button").forEach((btn) => btn.click());
      if (wasMutedByUs) {
        // ऐड खत्म — असली वीडियो की आवाज़ और स्पीड वापस
        video.muted = false;
        if (video.playbackRate === 16) video.playbackRate = 1;
        wasMutedByUs = false;
      }
    }
  }

  // YouTube हर सेकंड सैकड़ों DOM बदलाव करता है: हर बदलाव पर नहीं, एक frame में एक बार
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; handleAds(); });
  };

  // ---------- "Allow ads on this channel" ----------
  // Ad data page shuru hote hi hataya jaata hai, jab channel abhi pata nahi hota. Isliye allow kiye channel
  // par page ek baar nishaan (sessionStorage) ke saath reload hota hai; nishaan dekhkar scriptlets
  // (data/scr) ruk jaate hain aur background is tab ke YouTube requests chhod deta hai.
  const FLAG = "__skYtAllow";
  const videoId = () => (location.pathname === "/watch" ? new URLSearchParams(location.search).get("v") : null);
  const getFlag = () => { try { return sessionStorage.getItem(FLAG); } catch (e) { return null; } };
  const setFlag = (v) => { try { v ? sessionStorage.setItem(FLAG, v) : sessionStorage.removeItem(FLAG); return true; } catch (e) { return false; } };
  const allowMode = window === window.top && !!videoId() && getFlag() === videoId();   // ye page ads ke saath load hua
  let allowed = [];

  // Video ke neeche wale naam se channel: { id: "/channel/UC…", handle: "/@name", name }
  function currentChannel() {
    if (!videoId()) return null;
    const links = [...document.querySelectorAll("ytd-watch-metadata ytd-video-owner-renderer a[href], ytm-slim-owner-renderer a[href]")];
    const path = (re) => links.map((a) => re.exec(a.getAttribute("href") || "")?.[0]).find(Boolean) || "";
    const id = path(/^\/channel\/UC[\w-]{22}/), handle = decodeURIComponent(path(/^\/@[^/?#]+/));
    if (!id && !handle) return null;
    return { id, handle, name: links.map((a) => a.textContent.trim()).find(Boolean) || handle.slice(1) || id };
  }
  const isAllowed = (c) => !!c && allowed.some((a) => (a.id && a.id === c.id) || (a.handle && a.handle === c.handle));

  async function syncChannel() {
    const v = videoId();
    if (!v) {
      // Allow-mode wale page se bahar: ye document ads ke saath bana hai, agla video saaf page par khule
      if (allowMode && location.pathname !== "/watch") leaveAllow();
      return;
    }
    const c = currentChannel();
    if (!c) return;
    if (isAllowed(c)) {
      if (allowMode) { setFlag(v); return; }
      if (getFlag() === v || !setFlag(v)) return;                 // ek baar koshish ho chuki: loop mat banao
      await chrome.runtime.sendMessage({ type: "ytAllow", on: true }).catch(() => {});
      location.reload();
    } else if (allowMode) leaveAllow();
  }
  async function leaveAllow() {
    setFlag(null);
    await chrome.runtime.sendMessage({ type: "ytAllow", on: false }).catch(() => {});
    location.reload();
  }

  function startChannelAllow() {
    if (allowMode) document.documentElement?.classList.add("myab-off");
    chrome.runtime.sendMessage({ type: "ytAllow", on: allowMode }).catch(() => {});
    if (!allowMode && getFlag()) setFlag(null);
    // Naye video par channel ka naam thodi der baad badalta hai: do baar ek jaisa dikhe tabhi maano
    let last = "", timer = 0;
    const watch = () => {
      clearInterval(timer); last = "";
      let n = 0;
      timer = setInterval(() => {
        const c = currentChannel(), key = videoId() ? c && videoId() + c.id + c.handle : "none";
        if (key && key === last) { clearInterval(timer); syncChannel(); }
        last = key || "";
        if (++n > 40) clearInterval(timer);
      }, 600);
    };
    chrome.storage.local.get({ ytChannels: [] }, (d) => { allowed = d.ytChannels; if (allowed.length || allowMode) watch(); });
    chrome.storage.onChanged.addListener((c, area) => {
      if (area === "local" && c.ytChannels) { allowed = c.ytChannels.newValue || []; watch(); }
    });
    document.addEventListener("yt-navigate-finish", () => { if (allowed.length || allowMode) watch(); });
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (msg?.type !== "ytChannel") return;
      const c = currentChannel();
      reply(c ? { ...c, allowed: isAllowed(c) } : null);
    });
  }

  globalThis.__myabReady((on, features) => {
    if (on && window === window.top) startChannelAllow();
    enabled = on && features.ytSkip !== false && !allowMode;
    if (!enabled) return;
    const observer = new MutationObserver(queue);
    const start = () => {
      observer.observe(document.documentElement, {
        childList: true, subtree: true,
        attributes: true, attributeFilter: ["class"]
      });
      handleAds();
    };
    if (document.documentElement) start();
    else document.addEventListener("DOMContentLoaded", start, { once: true });
    // बैकअप: background टैब में rAF रुक जाता है, इसलिए हर सेकंड भी चेक
    setInterval(handleAds, 1000);
  });
})();
