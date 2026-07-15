(function () {
  function createStorage() {
    var store = Object.create(null);
    return {
      get length() { return Object.keys(store).length; },
      key: function (index) { var keys = Object.keys(store); return index >= 0 && index < keys.length ? keys[index] : null; },
      getItem: function (key) { key = String(key); return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
      setItem: function (key, value) { store[String(key)] = String(value); },
      removeItem: function (key) { delete store[String(key)]; },
      clear: function () { store = Object.create(null); }
    };
  }
  ['localStorage', 'sessionStorage'].forEach(function (name) {
    try { window[name]; return; } catch (_) {}
    try { Object.defineProperty(window, name, { configurable: true, value: createStorage() }); } catch (_) {}
  });
})();
