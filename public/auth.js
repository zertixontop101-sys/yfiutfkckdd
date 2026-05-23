/**
 * auth.js — Fleet Command Auth Guard + Real-time Sync
 * Load AFTER React CDN, BEFORE portal JS on every protected page.
 */
(function () {
  'use strict';

  var LOGIN_PAGE = '/login.html';
  var API_DATA   = '/api/data';
  var _origSet   = Storage.prototype.setItem;

  // ── Redirect to login if not authenticated ────────────────────────────────
  var token = localStorage.getItem('fc_auth_token');
  var user  = null;
  try { user = JSON.parse(localStorage.getItem('fc_auth_user') || 'null'); } catch(e) {}

  if (!token || !user) {
    window.location.replace(LOGIN_PAGE);
    throw new Error('Not authenticated');
  }

  window.FC_USER  = user;
  window.FC_TOKEN = token;

  // Validate token with server (async)
  fetch('/api/auth/me', { headers: { 'x-auth-token': token } })
    .then(function(r) {
      if (!r.ok) { doLogout(true); return null; }
      return r.json();
    })
    .then(function(u) {
      if (!u) return;
      window.FC_USER = u;
      _origSet.call(localStorage, 'fc_auth_user', JSON.stringify(u));
    })
    .catch(function() {});

  // ── Logout ────────────────────────────────────────────────────────────────
  function doLogout(silent) {
    if (!silent) {
      fetch('/api/auth/logout', { method: 'POST', headers: { 'x-auth-token': token } }).catch(function(){});
    }
    localStorage.removeItem('fc_auth_token');
    localStorage.removeItem('fc_auth_user');
    window.location.replace(LOGIN_PAGE);
  }
  window.FC_LOGOUT = function() { doLogout(false); };

  // ── Pre-load server data into localStorage BEFORE React mounts ────────────
  try {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', API_DATA, false); // synchronous
    xhr.send();
    if (xhr.status === 200) {
      var data = JSON.parse(xhr.responseText);
      Object.keys(data).forEach(function(k) {
        try { _origSet.call(localStorage, k, JSON.stringify(data[k])); } catch(e) {}
      });
    }
  } catch(e) {}

  // ── localStorage interceptor → push fc_ writes to backend ────────────────
  Storage.prototype.setItem = function(key, value) {
    _origSet.call(this, key, value);
    if (this === localStorage && key.startsWith('fc_')) {
      try {
        fetch(API_DATA + '/' + encodeURIComponent(key), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value: JSON.parse(value) })
        }).then(function(r) { setDot(r.ok ? 'ok' : 'err'); })
          .catch(function() { setDot('err'); });
      } catch(e) {}
    }
  };

  // ── Sync dot ──────────────────────────────────────────────────────────────
  var dot = null;
  function initDot() {
    if (dot) return;
    dot = document.createElement('div');
    dot.title = 'Server sync · click to sign out';
    dot.style.cssText = [
      'position:fixed','bottom:12px','right:12px','z-index:99999',
      'width:10px','height:10px','border-radius:50%',
      'background:#888','cursor:pointer',
      'box-shadow:0 0 0 2px rgba(0,0,0,.4)',
      'transition:background .4s'
    ].join(';');
    dot.onclick = function() { if (confirm('Sign out?')) doLogout(false); };
    document.body.appendChild(dot);
  }
  function setDot(s) {
    if (!dot) return;
    dot.style.background = (s === 'ok' ? '#22c55e' : s === 'err' ? '#ef4444' : '#f59e0b');
  }

  // ── SSE real-time sync (replaces polling) ─────────────────────────────────
  function connectSSE() {
    var es = new EventSource('/api/events');
    es.onopen = function() { setDot('ok'); };
    es.onmessage = function(e) {
      try {
        var msg = JSON.parse(e.data);
        if (!msg || !msg.key) return;
        if (msg.key === 'fc_reset') { window.location.reload(); return; }
        var newStr = JSON.stringify(msg.value);
        if (localStorage.getItem(msg.key) !== newStr) {
          _origSet.call(localStorage, msg.key, newStr);
          try {
            var bc = new BroadcastChannel('fc_sync');
            bc.postMessage({ key: msg.key, next: msg.value });
            bc.close();
          } catch(ex) {}
        }
      } catch(err) {}
    };
    es.onerror = function() {
      setDot('err');
      es.close();
      setTimeout(connectSSE, 5000); // reconnect after 5s
    };
  }

  // ── Reset all data ─────────────────────────────────────────────────────────
  window.FC_RESET = function() {
    if (!confirm('Reset ALL Fleet Command data to defaults? Cannot be undone.')) return;
    fetch(API_DATA, { method: 'DELETE' })
      .then(function() {
        Object.keys(localStorage)
          .filter(function(k) { return k.startsWith('fc_'); })
          .forEach(function(k) { localStorage.removeItem(k); });
        window.location.reload();
      })
      .catch(function() { window.location.reload(); });
  };

  // ── Init on DOM ready ──────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', function() {
    initDot();
    setDot('ok');
    connectSSE();
  });

})();
