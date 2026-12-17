// Scriptlet library ko page ke code se chhupao. Chrome ek page me har file EK hi baar chalata hai, chahe kai
// registered scripts use maange. Isliye yahan turant delete karne se baaki shards (jaise YouTube ka) bina
// library ke reh jaate the. Ab tab delete hota hai jab page ka pehla <script> DOM me aata hai, uske chalne se pehle.
(() => {
  const done = () => document.scripts.length > 0 || document.readyState !== "loading";
  const drop = () => { try { delete self["__sk$L"]; } catch (e) {} };
  const mo = new MutationObserver(() => { if (done()) { mo.disconnect(); drop(); } });
  mo.observe(document, { childList: true, subtree: true });
  document.addEventListener("readystatechange", drop, { once: true });
})();
