(function () {
  var config = window.__MELODY_PREVIEW_CONFIG__;
  var scheduled = false;
  function measure() {
    scheduled = false;
    try {
      var body = document.body;
      var height = 0;
      if (body) {
        var bodyRect = body.getBoundingClientRect();
        var style = getComputedStyle(body);
        height = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
        Array.from(body.children).forEach(function (node) {
          var rect = node.getBoundingClientRect();
          height = Math.max(height, rect.bottom - bodyRect.top + parseFloat(style.paddingBottom));
        });
      }
      parent.postMessage({ type: config.heightType, frameId: config.frameId, nonce: config.nonce, height: Math.max(1, Math.ceil(height)) }, '*');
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
