export const buildWordLookupSource = (hoverType: string, leaveType: string, clickType: string) => `(function () {
  var config = window.__MELODY_PREVIEW_CONFIG__;
  var lastWord = '';

  function caretPosition(x, y) {
    if (document.caretPositionFromPoint) {
      var pos = document.caretPositionFromPoint(x, y);
      if (pos && pos.offsetNode) return { node: pos.offsetNode, offset: pos.offset };
    }
    if (document.caretRangeFromPoint) {
      var range = document.caretRangeFromPoint(x, y);
      if (range && range.startContainer) return { node: range.startContainer, offset: range.startOffset };
    }
    return null;
  }

  function segmentAt(text, offset) {
    if (!window.Intl || !Intl.Segmenter) return null;
    try {
      var segmenter = new Intl.Segmenter(document.documentElement.lang || undefined, { granularity: 'word' });
      var cursor = 0;
      var iterator = segmenter.segment(text)[Symbol.iterator]();
      var result = iterator.next();
      while (!result.done) {
        var segment = result.value;
        var end = cursor + segment.segment.length;
        if (offset >= cursor && offset < end && segment.isWordLike) return { start: cursor, end: end, word: segment.segment };
        cursor = end;
        result = iterator.next();
      }
    } catch (_) {}
    return null;
  }

  function contextFor(node) {
    var element = node.nodeType === 3 ? node.parentElement : node;
    while (element && element !== document.body && element.textContent.length < 40) element = element.parentElement;
    var text = (element && element.textContent || '').trim();
    return text.length > 600 ? text.slice(0, 600) : text;
  }

  function wordAtPoint(x, y) {
    var position = caretPosition(x, y);
    if (!position || position.node.nodeType !== 3) return null;
    var text = position.node.data || '';
    var segment = segmentAt(text, position.offset);
    if (!segment) return null;
    var range = document.createRange();
    range.setStart(position.node, segment.start);
    range.setEnd(position.node, segment.end);
    var rect = range.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) return null;
    return { word: segment.word, context: contextFor(position.node), rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } };
  }

  function reportHover(x, y) {
    var found = wordAtPoint(x, y);
    if (!found) {
      if (lastWord) { lastWord = ''; parent.postMessage({ type: '${leaveType}', frameId: config.frameId, nonce: config.nonce }, '*'); }
      return;
    }
    if (found.word === lastWord) return;
    lastWord = found.word;
    parent.postMessage({ type: '${hoverType}', frameId: config.frameId, nonce: config.nonce, word: found.word, context: found.context, rect: found.rect }, '*');
  }

  document.addEventListener('mousemove', function (event) { reportHover(event.clientX, event.clientY); }, { passive: true });
  document.addEventListener('mouseleave', function () { if (lastWord) { lastWord = ''; parent.postMessage({ type: '${leaveType}', frameId: config.frameId, nonce: config.nonce }, '*'); } });
  document.addEventListener('click', function (event) {
    var found = wordAtPoint(event.clientX, event.clientY);
    if (!found) return;
    parent.postMessage({ type: '${clickType}', frameId: config.frameId, nonce: config.nonce, word: found.word, context: found.context, rect: found.rect }, '*');
  });
})();`;
