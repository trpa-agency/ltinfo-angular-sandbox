/* LT Info sandbox, Pages gate.
   scripts/build-pages.mjs copies this file to gate.js in the Pages build and loads it first
   in <head> of index.html, so every address of the Pages copy (each is a copy of index.html,
   404.html included) asks for the shared passphrase before it shows. The unlock is kept in
   localStorage for TTL_DAYS. The Docker app on localhost does not load it.

   The passphrase is not in the repo: only the SHA-256 of SALT + passphrase is. This keeps
   casual visitors out of a working draft. It is not security; the repo is public and the
   pages and their data still ship to the browser. Nothing that must stay private belongs
   in the Pages copy, gated or not.

   To change the passphrase, run from Sandbox.Web:
     node scripts/gate-hash.mjs "new passphrase"
   and paste the printed hash into HASH below. The stored unlock carries the hash, so a new
   one asks everyone again on their next visit. */
(function () {
  'use strict';

  var HASH = 'a5a0c4b885b763fe215d0ab151b5b84dcd6adfeaac62ae50353b9133e77b7b69';
  var SALT = 'trpa-agency/ltinfo-angular-sandbox';
  var KEY = 'ltinfo-sandbox-gate';
  var TTL_DAYS = 30;
  var LIVE = 'https://monitoring.laketahoeinfo.org/';
  var REQUEST_MAILTO = 'mailto:gis@trpa.gov?subject=' + encodeURIComponent('Monitoring Dashboard sandbox passphrase') +
    '&body=' + encodeURIComponent('Hi GIS team,\n\nCould you send me the passphrase for the Monitoring Dashboard sandbox?\n\nName:\nAgency:\nPage: ') +
    encodeURIComponent(location.href);

  function unlocked() {
    try {
      var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
      return !!saved && saved.hash === HASH && saved.until > Date.now();
    } catch (e) { return false; }
  }

  function remember() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ hash: HASH, until: Date.now() + TTL_DAYS * 86400000 }));
    } catch (e) { /* private mode: the unlock lasts for this page only */ }
  }

  function sha256(text) {
    var bytes = new TextEncoder().encode(text);
    return crypto.subtle.digest('SHA-256', bytes).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    });
  }

  // Lock again from the console: sandboxGate.lock()
  window.sandboxGate = {
    lock: function () { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); }
  };

  if (unlocked()) return;

  // The build's base path is the folder this script is served from.
  var base = (document.currentScript && document.currentScript.src || '').replace(/[^\/]*$/, '');

  var root = document.documentElement;
  root.classList.add('gate-locked');

  // LT Info navy and brand green (src/ecology/css/theme-ltinfo.css), set here in full so the
  // card does not wait on, or change with, the app's stylesheet.
  var style = document.createElement('style');
  style.textContent = [
    'html.gate-locked { overflow: hidden !important; }',
    'html.gate-locked body > :not(.gate) { visibility: hidden !important; }',
    '.gate { position: fixed; inset: 0; z-index: 2147483647; display: flex; flex-direction: column; align-items: center; justify-content: center;',
    '  gap: 1.5rem; padding: 1.5rem; box-sizing: border-box; overflow: auto; background: #0b1f41; visibility: visible !important;',
    '  font-family: "Lexend Deca", "Segoe UI", system-ui, sans-serif; color: #0b1f41; }',
    '.gate * { box-sizing: border-box; }',
    '.gate .gate-logo { display: block; height: 40px; width: auto; max-width: 100%; }',
    '.gate .gate-card { width: 100%; max-width: 440px; background: #fff; border-radius: 8px; padding: 1.75rem 1.75rem 1.25rem;',
    '  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35); border-top: 6px solid #789440; }',
    '.gate .gate-eyebrow { margin: 0 0 0.4rem; font-size: 0.75rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #4a5d2e; }',
    '.gate h1 { font-size: 1.3rem; font-weight: 600; margin: 0 0 0.5rem; line-height: 1.3; color: #0b1f41; }',
    '.gate p { margin: 0 0 1.25rem; font-size: 0.95rem; line-height: 1.5; color: #3d4a63; }',
    '.gate label { display: block; font-size: 0.85rem; font-weight: 600; margin-bottom: 0.35rem; }',
    '.gate .gate-row { display: flex; gap: 0.5rem; }',
    '.gate input { flex: 1; min-width: 0; min-height: 44px; font: inherit; font-size: 1rem; padding: 0.6rem 0.75rem; border: 1px solid #8a93a6; border-radius: 6px;',
    '  color: #0b1f41; background: #fff; color-scheme: light; -webkit-appearance: none; appearance: none; box-shadow: none; }',
    '.gate button { min-height: 44px; font: inherit; font-size: 1rem; font-weight: 600; padding: 0.6rem 1.25rem; border: 0; border-radius: 6px; background: #4a5d2e; color: #fff; cursor: pointer; }',
    '.gate button:hover { background: #3a4a24; }',
    '.gate button:disabled { opacity: 0.6; cursor: default; }',
    '.gate input:focus-visible, .gate button:focus-visible, .gate a:focus-visible { outline: 3px solid #0b1f41; outline-offset: 2px; box-shadow: 0 0 0 2px #fff; }',
    '.gate .gate-error { min-height: 1.3em; margin: 0.6rem 0 0; font-size: 0.875rem; color: #a32020; }',
    '.gate .gate-request { display: inline-flex; align-items: center; gap: 0.4rem; min-height: 44px; margin: 0.5rem 0 0; padding: 0.5rem 0.9rem; border: 1px solid #4a5d2e; border-radius: 6px;',
    '  background: #fff; color: #4a5d2e; font-size: 0.9rem; font-weight: 600; text-decoration: none; }',
    '.gate .gate-request:hover { background: #f1f5e8; }',
    '.gate .gate-request svg { width: 16px; height: 16px; flex: none; }',
    '.gate .gate-foot { margin: 1.25rem 0 0; padding-top: 0.9rem; border-top: 1px solid #e3e6ec; font-size: 0.8rem; color: #55617a; }',
    '.gate .gate-foot a { color: #4a5d2e; font-weight: 600; }',
    '@media (prefers-reduced-motion: no-preference) { .gate .gate-card.shake { animation: gate-shake 0.35s; } }',
    '@keyframes gate-shake { 20%, 60% { transform: translateX(-6px); } 40%, 80% { transform: translateX(6px); } }'
  ].join('\n');
  document.head.appendChild(style);

  function render() {
    var gate = document.createElement('div');
    gate.className = 'gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'gate-title');
    gate.innerHTML =
      '<img class="gate-logo" src="' + base + 'shell/lt-info-logo-white.png" alt="Lake Tahoe Info" />' +
      '<form class="gate-card" autocomplete="off">' +
        '<p class="gate-eyebrow">Monitoring Dashboard sandbox</p>' +
        '<h1 id="gate-title">Draft under review</h1>' +
        '<p>This is a working draft of the new Monitoring Dashboard. Pages may change or break. Enter the passphrase to continue.</p>' +
        '<label for="gate-input">Passphrase</label>' +
        '<div class="gate-row">' +
          '<input id="gate-input" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="gate-error" required />' +
          '<button type="submit">Enter</button>' +
        '</div>' +
        '<p class="gate-error" id="gate-error" role="alert"></p>' +
        '<a class="gate-request" href="' + REQUEST_MAILTO + '">' +
          '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1.5" y="3" width="13" height="10" rx="1.5"/><path d="M2 4l6 5 6-5"/></svg>' +
          'Request the passphrase' +
        '</a>' +
        '<p class="gate-foot">Looking for the live dashboard? <a href="' + LIVE + '">monitoring.laketahoeinfo.org</a></p>' +
      '</form>';
    document.body.appendChild(gate);

    var form = gate.querySelector('form');
    var input = gate.querySelector('input');
    var button = gate.querySelector('button');
    var error = gate.querySelector('.gate-error');

    if (!(window.crypto && crypto.subtle)) {
      error.textContent = 'This page has to be opened over https or localhost to unlock.';
      input.disabled = button.disabled = true;
      return;
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var value = input.value.trim();
      if (!value) return;
      button.disabled = true;
      error.textContent = '';
      sha256(SALT + value).then(function (hex) {
        if (hex === HASH) {
          remember();
          root.classList.remove('gate-locked');
          gate.remove();
          style.remove();
          return;
        }
        error.textContent = 'That passphrase did not match.';
        form.classList.remove('shake');
        void form.offsetWidth;
        form.classList.add('shake');
        input.select();
        button.disabled = false;
      });
    });

    input.focus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render);
  } else {
    render();
  }
})();
