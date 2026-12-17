/* SerenBlock: Google AdSense ka nakli version - site ko lage ki ads load ho gaye */
(function () {
  function fill() {
    document.querySelectorAll("ins.adsbygoogle:not([data-adsbygoogle-status])").forEach(function (ins) {
      ins.setAttribute("data-adsbygoogle-status", "done");
      ins.setAttribute("data-ad-status", "unfilled");
    });
  }
  var q = window.adsbygoogle;
  var obj = {
    loaded: true,
    push: function () { fill(); return 1; }
  };
  window.adsbygoogle = obj;
  if (Array.isArray(q)) q.forEach(function () { fill(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fill);
  else fill();
})();
