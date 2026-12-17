/* SerenBlock: Google Publisher Tag (googletag) ka nakli version */
(function () {
  var noop = function () {};
  var slot = {
    addService: function () { return slot; }, defineSizeMapping: function () { return slot; },
    setTargeting: function () { return slot; }, setCollapseEmptyDiv: function () { return slot; },
    clearTargeting: function () { return slot; }, getSlotElementId: function () { return ""; },
    getAdUnitPath: function () { return ""; }, getTargeting: function () { return []; },
    getTargetingKeys: function () { return []; }, setConfig: noop
  };
  var pubads = {
    addEventListener: function () { return pubads; }, removeEventListener: function () { return pubads; },
    enableSingleRequest: function () { return pubads; }, collapseEmptyDivs: function () { return pubads; },
    disableInitialLoad: noop, enableLazyLoad: noop, refresh: noop, clear: function () { return true; },
    setTargeting: function () { return pubads; }, clearTargeting: function () { return pubads; },
    getTargeting: function () { return []; }, getTargetingKeys: function () { return []; },
    getSlots: function () { return []; }, setPrivacySettings: function () { return pubads; },
    setRequestNonPersonalizedAds: function () { return pubads; }, set: function () { return pubads; },
    setCentering: noop, enableVideoAds: noop, updateCorrelator: noop, isInitialLoadDisabled: function () { return false; }
  };
  var old = window.googletag || {};
  var cmd = old.cmd || [];
  var gt = {
    apiReady: true, pubadsReady: true,
    pubads: function () { return pubads; }, companionAds: function () { return pubads; }, content: function () { return pubads; },
    defineSlot: function () { return slot; }, defineOutOfPageSlot: function () { return slot; },
    destroySlots: function () { return true; }, display: noop, enableServices: noop,
    disablePublisherConsole: noop, openConsole: noop, setConfig: noop, getConfig: noop,
    sizeMapping: function () { var b = { addSize: function () { return b; }, build: function () { return []; } }; return b; },
    cmd: { push: function (f) { try { f(); } catch (e) {} return 1; } }
  };
  window.googletag = gt;
  cmd.forEach(function (f) { try { f(); } catch (e) {} });
})();
