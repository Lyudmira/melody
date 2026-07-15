(function () {
  var config = window.__MELODY_PREVIEW_CONFIG__;
  var scheduled = false;
  function measure() {
    scheduled = false;
    try {
      var height = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0, document.documentElement.offsetHeight, document.body ? document.body.offsetHeight : 0);
      parent.postMessage({ type: config.heightType, frameId: config.frameId, nonce: config.nonce, height: height }, '*');
    } catch (_) {}
  }
  function schedule() { if (!scheduled) { scheduled = true; requestAnimationFrame(measure); } }
  function attach() {
    schedule();
    try { var observer = new ResizeObserver(schedule); observer.observe(document.documentElement); if (document.body) observer.observe(document.body); }
    catch (_) { try { new MutationObserver(schedule).observe(document.documentElement, { attributes: true, childList: true, subtree: true }); } catch (_) {} }
    window.addEventListener('load', schedule);
    window.addEventListener('resize', schedule);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach); else attach();
})();
