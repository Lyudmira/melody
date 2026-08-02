(function () {
  var config = window.__MELODY_PREVIEW_CONFIG__;
  var scheduled = false;
  var MAX_AUTO_SCALE_WIDTH_RATIO = 1.5;
  function finite(value) { return Number.isFinite(value) ? value : 0; }
  function measure() {
    scheduled = false;
    try {
      var html = document.documentElement;
      var body = document.body;
      var height = 0;
      if (body) {
        body.style.zoom = '1';
        var viewportWidth = Math.max(1, html.clientWidth);
        var naturalRight = viewportWidth;
        var bodyLeft = body.getBoundingClientRect().left;
        Array.from(body.querySelectorAll('*')).forEach(function (node) {
          var rect = node.getBoundingClientRect();
          naturalRight = Math.max(naturalRight, rect.right - bodyLeft);
        });
        var naturalWidth = Math.max(html.scrollWidth, body.scrollWidth, naturalRight);
        var widthRatio = naturalWidth / viewportWidth;
        var scale = widthRatio > 1 ? 1 / Math.min(widthRatio, MAX_AUTO_SCALE_WIDTH_RATIO) : 1;
        body.style.zoom = String(scale);
        html.style.minWidth = widthRatio > MAX_AUTO_SCALE_WIDTH_RATIO ? Math.ceil(naturalWidth * scale) + 'px' : '';
        var bodyRect = body.getBoundingClientRect();
        var style = getComputedStyle(body);
        var paddingBottom = finite(parseFloat(style.paddingBottom));
        height = finite(parseFloat(style.paddingTop)) + paddingBottom;
        Array.from(body.children).forEach(function (node) {
          var rect = node.getBoundingClientRect();
          height = Math.max(height, rect.bottom - bodyRect.top + paddingBottom);
        });
        if (widthRatio > MAX_AUTO_SCALE_WIDTH_RATIO) height += Math.max(0, window.innerHeight - html.clientHeight);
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
