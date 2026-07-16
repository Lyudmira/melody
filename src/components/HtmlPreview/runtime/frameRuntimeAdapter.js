(function () {
  var config = window.__MELODY_PREVIEW_CONFIG__;
  var latestSequence = -1;
  var dirtyControls = new WeakSet();
  var seenIds = new Map();
  var typesetTimer = null;
  var typesetRunning = false;
  var typesetPending = false;

  function runTypeset() {
    typesetTimer = null;
    if (!window.MathJax || typeof window.MathJax.typesetPromise !== 'function') { typesetPending = true; return; }
    if (typesetRunning) { typesetPending = true; return; }
    typesetRunning = true;
    typesetPending = false;
    try { if (typeof window.MathJax.typesetClear === 'function') window.MathJax.typesetClear([document.body]); } catch (_) {}
    Promise.resolve(window.MathJax.typesetPromise([document.body])).catch(function () {}).finally(function () {
      typesetRunning = false;
      if (typesetPending) scheduleTypeset();
    });
  }

  function scheduleTypeset() {
    typesetPending = true;
    if (typesetTimer !== null) clearTimeout(typesetTimer);
    typesetTimer = setTimeout(runTypeset, 120);
  }

  window.__MELODY_MATHJAX_READY__ = function () { if (typesetPending) scheduleTypeset(); };

  document.addEventListener('input', function (event) { if (event.target instanceof Element) dirtyControls.add(event.target); }, true);
  document.addEventListener('change', function (event) { if (event.target instanceof Element) dirtyControls.add(event.target); }, true);

  function copyRuntimeState(oldNode, newNode) {
    if (!dirtyControls.has(oldNode)) return;
    if (oldNode instanceof HTMLInputElement && newNode instanceof HTMLInputElement) { newNode.value = oldNode.value; newNode.checked = oldNode.checked; }
    else if (oldNode instanceof HTMLTextAreaElement && newNode instanceof HTMLTextAreaElement) newNode.value = oldNode.value;
    else if (oldNode instanceof HTMLSelectElement && newNode instanceof HTMLSelectElement) {
      var selected = Array.from(oldNode.selectedOptions).map(function (option) { return option.value; });
      Array.from(newNode.options).forEach(function (option) { option.selected = selected.indexOf(option.value) !== -1; });
    } else if (oldNode instanceof HTMLDetailsElement && newNode instanceof HTMLDetailsElement) newNode.open = oldNode.open;
  }

  function countIds(root) {
    seenIds.clear();
    root.querySelectorAll('[id]').forEach(function (node) { seenIds.set(node.id, (seenIds.get(node.id) || 0) + 1); });
  }

  function permanent(oldNode, newNode) {
    if (!(oldNode instanceof Element) || !(newNode instanceof Element) || !oldNode.id || oldNode.id !== newNode.id || oldNode.tagName !== newNode.tagName) return false;
    if (seenIds.get(oldNode.id) !== 1) return false;
    return oldNode.hasAttribute('data-melody-preview-permanent') || oldNode.matches('canvas,video,audio,iframe');
  }

  function update(message) {
    if (!Number.isInteger(message.sequence) || message.sequence <= latestSequence || !message.payload) return;
    latestSequence = message.sequence;
    var style = document.getElementById('melody-user-style');
    if (style) style.textContent = message.payload.styleContent || '';
    var template = document.createElement('template');
    template.innerHTML = message.payload.bodyHtml || '';
    var target = document.createElement('body');
    target.appendChild(template.content);
    countIds(target);
    Idiomorph.morph(document.body, target, {
      morphStyle: 'innerHTML',
      ignoreActiveValue: true,
      restoreFocus: true,
      callbacks: { beforeNodeMorphed: function (oldNode, newNode) { copyRuntimeState(oldNode, newNode); if (permanent(oldNode, newNode)) return false; } }
    });
    scheduleTypeset();
  }

  window.addEventListener('message', function (event) {
    var message = event.data;
    if (!message || message.type !== config.updateType || message.frameId !== config.frameId || message.nonce !== config.nonce) return;
    try { update(message); } catch (error) { parent.postMessage({ type: config.errorType, frameId: config.frameId, nonce: config.nonce, message: error instanceof Error ? error.message : String(error) }, '*'); }
  });
  parent.postMessage({ type: config.readyType, frameId: config.frameId, nonce: config.nonce }, '*');
})();
