(function () {
  var config = window.__MELODY_PREVIEW_CONFIG__;
  var lastX = 0;
  var lastY = 0;
  var direction = '';
  function touch(event) { return event.touches && event.touches.length === 1 ? event.touches[0] : null; }
  document.addEventListener('touchstart', function (event) {
    var point = touch(event);
    if (!point) return;
    lastX = point.clientX;
    lastY = point.clientY;
    direction = '';
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', function (event) {
    var point = touch(event);
    if (!point) return;
    var deltaX = point.clientX - lastX;
    var deltaY = point.clientY - lastY;
    if (!direction && Math.max(Math.abs(deltaX), Math.abs(deltaY)) >= 6) direction = Math.abs(deltaY) > Math.abs(deltaX) ? 'vertical' : 'horizontal';
    lastX = point.clientX;
    lastY = point.clientY;
    if (direction !== 'vertical') return;
    event.preventDefault();
    parent.postMessage({ type: config.scrollType, frameId: config.frameId, nonce: config.nonce, deltaY: -deltaY }, '*');
  }, { capture: true, passive: false });
  document.addEventListener('touchend', function () { direction = ''; }, { capture: true, passive: true });
  document.addEventListener('touchcancel', function () { direction = ''; }, { capture: true, passive: true });
})();
