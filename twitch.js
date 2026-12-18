// Twitch: live stream ke ad video ke andar hi sile hote hain, isliye unhe extension se hataya nahi ja sakta.
// Jo ho sakta hai: ad chalte hi aawaz band aur screen dhak do, ad khatam hote hi sab wapas.
(() => {
  const AD = '[data-a-target="video-ad-label"], [data-a-target="video-ad-countdown"], [data-test-selector="ad-banner-default-text"]';
  let muted = null;      // jis video ko humne mute kiya
  let cover = null;

  const mainVideo = (root) => [...root.querySelectorAll("video")]
    .sort((a, b) => b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight)[0];

  function adOn(label) {
    const box = label.closest('.video-player__container, [data-a-target="video-player"], .video-player') || document.body;
    const video = mainVideo(box) || mainVideo(document);
    if (!video) return;
    if (muted !== video) restoreSound();
    if (!video.muted) { video.muted = true; muted = video; }
    if (!cover?.isConnected) {
      cover = document.createElement("div");
      cover.id = "serenblock-twitch-cover";
      cover.textContent = chrome.i18n.getMessage("twitchCover") || "Ad muted by SerenBlock. The stream will be back soon.";
      cover.style.cssText = "position:absolute;inset:0;z-index:1;display:flex;align-items:center;justify-content:center;padding:24px;" +
        "text-align:center;background:radial-gradient(60% 55% at 50% 40%,#14b8a640,transparent 70%),#0a0f12;color:#eef4f3;font:400 20px system-ui,sans-serif;pointer-events:none";
      (video.parentElement || box).append(cover);
    }
  }
  function restoreSound() { if (muted) { muted.muted = false; muted = null; } }
  function adOff() { restoreSound(); if (cover) { cover.remove(); cover = null; } }

  globalThis.__myabReady((on, features) => {
    if (!on || features.twitchAds === false) return;
    setInterval(() => {
      const label = [...document.querySelectorAll(AD)].find((e) => e.getClientRects().length);
      if (label) adOn(label); else if (cover || muted) adOff();
    }, 400);
  });
})();
