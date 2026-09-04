/* =====================================================================
   Base64 Image Converter Pro — app.js
   Encode images to base64 data URIs (with CSS/HTML snippets + size
   comparison) and decode base64 back into a downloadable image file.
   Classic script (no modules). Depends on window.WUS (core.js).
   ===================================================================== */
(function () {
  'use strict';

  var WUS = window.WUS;
  var STORE_KEY = 'b64img.prefs';

  var MIME_EXT = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/svg+xml': 'svg',
    'image/bmp': 'bmp',
    'image/x-icon': 'ico',
    'image/vnd.microsoft.icon': 'ico'
  };

  /* ----------------------------- DOM refs ---------------------------- */
  var modeEncodeBtn = document.getElementById('modeEncodeBtn');
  var modeDecodeBtn = document.getElementById('modeDecodeBtn');
  var encodePane    = document.getElementById('encodePane');
  var decodePane    = document.getElementById('decodePane');

  var dropZone      = document.getElementById('dropZone');
  var fileInput     = document.getElementById('fileInput');
  var btnChooseFile = document.getElementById('btnChooseFile');

  var encodeResult  = document.getElementById('encodeResult');
  var encodeEmpty   = document.getElementById('encodeEmpty');
  var previewImg    = document.getElementById('previewImg');
  var metaName      = document.getElementById('metaName');
  var metaType      = document.getElementById('metaType');
  var metaRawSize   = document.getElementById('metaRawSize');
  var metaEncodedSize = document.getElementById('metaEncodedSize');
  var metaOverhead  = document.getElementById('metaOverhead');

  var outDataUri    = document.getElementById('outDataUri');
  var outRawBase64  = document.getElementById('outRawBase64');
  var outHtml       = document.getElementById('outHtml');
  var outCss        = document.getElementById('outCss');

  var btnClear      = document.getElementById('btnClear');

  var decodeInput   = document.getElementById('decodeInput');
  var mimeSelect    = document.getElementById('mimeSelect');
  var filenameInput = document.getElementById('filenameInput');
  var btnDownloadDecoded = document.getElementById('btnDownloadDecoded');
  var decodeError   = document.getElementById('decodeError');
  var decodeResult  = document.getElementById('decodeResult');
  var decodeEmpty   = document.getElementById('decodeEmpty');
  var decodedPreviewImg = document.getElementById('decodedPreviewImg');
  var decMetaType   = document.getElementById('decMetaType');
  var decMetaSize   = document.getElementById('decMetaSize');

  var statusBadge   = document.getElementById('statusBadge');
  var statusText    = document.getElementById('statusText');

  /* ------------------------------ State ------------------------------ */
  var mode = 'encode';          // 'encode' | 'decode'
  var currentDataUri = null;    // last successfully decoded data URI (decode mode)
  var currentMime = null;       // last successfully decoded mime (decode mode)
  var filenameEdited = false;   // has the user typed their own filename?

  /* =================================================================
     HELPERS
     ================================================================= */
  function humanBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function setStatus(state, text) {
    statusBadge.classList.remove('is-ready', 'is-error');
    if (state === 'ready') statusBadge.classList.add('is-ready');
    else if (state === 'error') statusBadge.classList.add('is-error');
    statusText.textContent = text;
  }

  function extFromMime(mime) {
    return MIME_EXT[(mime || '').toLowerCase()] || 'bin';
  }

  function replaceExt(name, ext) {
    var base = name.replace(/\.[^./\\]+$/, '');
    if (!base) base = 'image';
    return base + '.' + ext;
  }

  /* Decode a data URI into a Blob without any network fetch. */
  function dataUriToBlob(dataUri, mime) {
    var comma = dataUri.indexOf(',');
    var payload = comma > -1 ? dataUri.slice(comma + 1) : dataUri;
    var binary = atob(payload);
    var len = binary.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime || 'application/octet-stream' });
  }

  /* =================================================================
     MODE SWITCHING
     ================================================================= */
  function setMode(next, opts) {
    mode = next === 'decode' ? 'decode' : 'encode';
    var silent = opts && opts.silent;

    modeEncodeBtn.setAttribute('aria-selected', mode === 'encode' ? 'true' : 'false');
    modeDecodeBtn.setAttribute('aria-selected', mode === 'decode' ? 'true' : 'false');
    encodePane.hidden = mode !== 'encode';
    decodePane.hidden = mode !== 'decode';

    if (!silent) persist();
  }

  /* =================================================================
     ENCODE — image file -> base64
     ================================================================= */
  function triggerFilePicker() { fileInput.click(); }

  function isAcceptableFile(file) {
    if (file.type && file.type.indexOf('image/') === 0) return true;
    // Some browsers report no MIME type for e.g. .ico — fall back to extension.
    return /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i.test(file.name || '');
  }

  function handleFile(file) {
    if (!file) return;
    if (!isAcceptableFile(file)) {
      WUS.toast('That file does not look like an image', 'error');
      setStatus('error', 'Unsupported file');
      return;
    }

    var reader = new FileReader();
    reader.onload = function () {
      var dataUri = String(reader.result);
      var comma = dataUri.indexOf(',');
      var meta = dataUri.slice(5, comma);          // "image/png;base64"
      var mime = meta.split(';')[0] || file.type || 'application/octet-stream';
      var base64Payload = dataUri.slice(comma + 1);

      renderEncodeResult(file, mime, base64Payload, dataUri);
    };
    reader.onerror = function () {
      WUS.toast('Could not read that file', 'error');
      setStatus('error', 'Read failed');
    };
    reader.readAsDataURL(file);
  }

  function renderEncodeResult(file, mime, base64Payload, dataUri) {
    var rawBytes = file.size;
    var encodedBytes = base64Payload.length; // exact on-the-wire base64 byte count
    var overheadPct = rawBytes > 0 ? ((encodedBytes - rawBytes) / rawBytes) * 100 : 0;

    previewImg.src = dataUri;
    metaName.textContent = file.name || '(unnamed)';
    metaName.title = file.name || '';
    metaType.textContent = mime;
    metaRawSize.textContent = humanBytes(rawBytes) + ' (' + rawBytes.toLocaleString() + ' B)';
    metaEncodedSize.textContent = humanBytes(encodedBytes) + ' (' + encodedBytes.toLocaleString() + ' B)';
    metaOverhead.textContent = (overheadPct >= 0 ? '+' : '') + overheadPct.toFixed(1) + '%';

    outDataUri.value = dataUri;
    outRawBase64.value = base64Payload;
    outHtml.value = '<img src="' + dataUri + '" alt="' + WUS.escapeHtml(file.name || 'image') + '">';
    outCss.value = 'background-image: url("' + dataUri + '");';

    encodeEmpty.hidden = true;
    encodeResult.hidden = false;

    setStatus('ready', 'Encoded');
    WUS.toast('Encoded ' + file.name);
  }

  function resetEncode() {
    fileInput.value = '';
    previewImg.src = '';
    outDataUri.value = '';
    outRawBase64.value = '';
    outHtml.value = '';
    outCss.value = '';
    encodeResult.hidden = true;
    encodeEmpty.hidden = false;
  }

  /* ---- Drop zone wiring ---- */
  dropZone.addEventListener('click', function (e) {
    // Avoid double-open when the inner "Choose file" button is clicked.
    if (e.target.closest && e.target.closest('#btnChooseFile')) return;
    triggerFilePicker();
  });
  dropZone.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerFilePicker(); }
  });
  btnChooseFile.addEventListener('click', function (e) {
    e.stopPropagation();
    triggerFilePicker();
  });
  fileInput.addEventListener('change', function () {
    var file = fileInput.files && fileInput.files[0];
    if (file) handleFile(file);
    fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach(function (evt) {
    dropZone.addEventListener(evt, function (e) {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add('is-dragover');
    });
  });
  ['dragleave', 'dragend'].forEach(function (evt) {
    dropZone.addEventListener(evt, function (e) {
      e.preventDefault();
      dropZone.classList.remove('is-dragover');
    });
  });
  dropZone.addEventListener('drop', function (e) {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('is-dragover');
    var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleFile(file);
  });

  // Prevent the browser from navigating away if a file is dropped outside the zone.
  ['dragover', 'drop'].forEach(function (evt) {
    window.addEventListener(evt, function (e) {
      if (!dropZone.contains(e.target)) e.preventDefault();
    });
  });

  /* ---- Copy buttons (data-copy-target) ---- */
  var copyButtons = document.querySelectorAll('[data-copy-target]');
  for (var ci = 0; ci < copyButtons.length; ci++) {
    copyButtons[ci].addEventListener('click', function (e) {
      var btn = e.currentTarget;
      var targetId = btn.getAttribute('data-copy-target');
      var el = document.getElementById(targetId);
      if (!el || !el.value) { WUS.toast('Nothing to copy yet', 'error'); return; }
      WUS.copy(el.value, 'Copied to clipboard');
    });
  }

  function copyPrimaryOutput() {
    if (mode === 'encode') {
      if (!outDataUri.value) { WUS.toast('Nothing to copy yet', 'error'); return; }
      WUS.copy(outDataUri.value, 'Data URI copied to clipboard');
    } else {
      if (!currentDataUri) { WUS.toast('Nothing to copy yet', 'error'); return; }
      WUS.copy(currentDataUri, 'Data URI copied to clipboard');
    }
  }

  /* =================================================================
     DECODE — base64 / data URI -> image
     ================================================================= */
  function parseDecodeInput(raw) {
    var trimmed = (raw || '').trim();
    if (!trimmed) return { empty: true };

    var mime, payload;
    if (/^data:/i.test(trimmed)) {
      var m = /^data:([^;,]*)?(;charset=[^;,]*)?(;base64)?,([\s\S]*)$/i.exec(trimmed);
      if (!m) return { error: 'Could not parse that data URI' };
      if (!m[3]) return { error: 'Only base64-encoded data URIs are supported (missing ";base64")' };
      mime = m[1] || mimeSelect.value;
      payload = m[4].replace(/\s+/g, '');
    } else {
      mime = mimeSelect.value;
      payload = trimmed.replace(/\s+/g, '');
    }

    if (!payload) return { error: 'No base64 payload found' };
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) {
      return { error: 'Input contains characters that are not valid base64' };
    }
    if (payload.length % 4 !== 0) {
      return { error: 'Base64 payload length is not a multiple of 4 — it looks truncated' };
    }

    return { mime: mime, payload: payload, dataUri: 'data:' + mime + ';base64,' + payload };
  }

  function clearDecodeResult() {
    currentDataUri = null;
    currentMime = null;
    decodedPreviewImg.src = '';
    decodeResult.hidden = true;
    btnDownloadDecoded.disabled = true;
  }

  function showDecodeError(msg) {
    clearDecodeResult();
    decodeError.textContent = msg;
    decodeError.hidden = false;
    decodeEmpty.hidden = true;
    setStatus('error', 'Invalid base64');
  }

  function hideDecodeError() {
    decodeError.hidden = true;
    decodeError.textContent = '';
  }

  function runDecode() {
    var raw = decodeInput.value;
    var parsed = parseDecodeInput(raw);

    if (parsed.empty) {
      hideDecodeError();
      clearDecodeResult();
      decodeEmpty.hidden = false;
      setStatus('ready', 'Ready');
      return;
    }
    if (parsed.error) {
      showDecodeError(parsed.error);
      return;
    }

    var payloadByteLength;
    try {
      payloadByteLength = atob(parsed.payload).length;
    } catch (e) {
      showDecodeError('This does not look like valid base64 data');
      return;
    }

    // Attempt to actually load it as an image — catches valid-base64-but-not-image-data.
    var testImg = new Image();
    testImg.onload = function () {
      hideDecodeError();
      decodeEmpty.hidden = true;
      decodedPreviewImg.src = parsed.dataUri;
      decMetaType.textContent = parsed.mime;
      decMetaSize.textContent = humanBytes(payloadByteLength) + ' (' + payloadByteLength.toLocaleString() + ' B)';
      decodeResult.hidden = false;
      btnDownloadDecoded.disabled = false;

      currentDataUri = parsed.dataUri;
      currentMime = parsed.mime;

      if (!filenameEdited) {
        filenameInput.value = replaceExt(filenameInput.value || 'image', extFromMime(parsed.mime));
      }
      setStatus('ready', 'Decoded');
    };
    testImg.onerror = function () {
      showDecodeError('Base64 is well-formed, but the browser could not render it as an image');
    };
    testImg.src = parsed.dataUri;
  }

  var runDecodeDebounced = WUS.debounce(runDecode, 250);

  function downloadDecoded() {
    if (!currentDataUri) { WUS.toast('Nothing valid to download yet', 'error'); return; }
    var name = filenameInput.value.trim() || replaceExt('image', extFromMime(currentMime));
    try {
      var blob = dataUriToBlob(currentDataUri, currentMime);
      WUS.download(name, blob, currentMime);
      WUS.toast('Downloaded ' + name);
    } catch (e) {
      WUS.toast('Could not build the file for download', 'error');
    }
  }

  function resetDecode() {
    decodeInput.value = '';
    filenameEdited = false;
    filenameInput.value = 'image.png';
    hideDecodeError();
    clearDecodeResult();
    decodeEmpty.hidden = false;
  }

  /* =================================================================
     CLEAR (context-aware)
     ================================================================= */
  function clearAll() {
    if (mode === 'encode') {
      resetEncode();
      setStatus('', 'Ready');
      WUS.toast('Cleared');
    } else {
      resetDecode();
      setStatus('', 'Ready');
      WUS.toast('Cleared');
    }
  }

  /* =================================================================
     PERSISTENCE — UI prefs only (never image data)
     ================================================================= */
  function persist() {
    WUS.store.set(STORE_KEY, { mode: mode, mime: mimeSelect.value });
  }

  function restore() {
    var saved = WUS.store.get(STORE_KEY, null);
    if (!saved) return;
    if (saved.mime && MIME_EXT.hasOwnProperty(saved.mime)) mimeSelect.value = saved.mime;
    if (saved.mode === 'decode' || saved.mode === 'encode') setMode(saved.mode, { silent: true });
  }

  /* =================================================================
     SHORTCUTS HELP MODAL
     ================================================================= */
  var helpBackdrop = document.getElementById('helpBackdrop');
  var helpClose    = document.getElementById('helpClose');
  var shortcutRows = document.getElementById('shortcutRows');

  var SHORTCUTS = [
    { keys: ['mod', 'C'], desc: 'Copy primary output (data URI)' },
    { keys: ['mod', 'D'], desc: 'Download decoded image' },
    { keys: ['?'], desc: 'Show this help' },
    { keys: ['Esc'], desc: 'Close dialog' }
  ];

  function buildShortcutTable() {
    var html = '';
    SHORTCUTS.forEach(function (s) {
      var kbds = s.keys.map(function (k) { return '<kbd>' + WUS.escapeHtml(k) + '</kbd>'; }).join('');
      html += '<tr><td>' + WUS.escapeHtml(s.desc) + '</td><td>' + kbds + '</td></tr>';
    });
    shortcutRows.innerHTML = html;
  }

  function openHelp() { helpBackdrop.hidden = false; helpClose.focus(); }
  function closeHelp() { helpBackdrop.hidden = true; }

  helpClose.addEventListener('click', closeHelp);
  helpBackdrop.addEventListener('click', function (e) {
    if (e.target === helpBackdrop) closeHelp();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !helpBackdrop.hidden) closeHelp();
  });

  var helpBtns = document.querySelectorAll('[data-shortcut-help]');
  for (var hi = 0; hi < helpBtns.length; hi++) helpBtns[hi].addEventListener('click', openHelp);

  /* =================================================================
     WIRING
     ================================================================= */
  modeEncodeBtn.addEventListener('click', function () { setMode('encode'); });
  modeDecodeBtn.addEventListener('click', function () { setMode('decode'); });

  btnClear.addEventListener('click', clearAll);

  decodeInput.addEventListener('input', function () {
    hideDecodeError();
    runDecodeDebounced();
  });
  mimeSelect.addEventListener('change', function () {
    persist();
    if (decodeInput.value.trim()) runDecode();
  });
  filenameInput.addEventListener('input', function () {
    filenameEdited = filenameInput.value.trim() !== '';
  });
  btnDownloadDecoded.addEventListener('click', downloadDecoded);

  /* Global keyboard shortcuts via WUS. */
  WUS.registerShortcut('mod+c', function () {
    var active = document.activeElement;
    var tag = active && active.tagName ? active.tagName.toLowerCase() : '';
    // Let native copy-from-selection work inside text fields.
    if (tag === 'textarea' || tag === 'input') return;
    copyPrimaryOutput();
  }, 'Copy primary output');
  WUS.registerShortcut('mod+d', function () {
    if (mode === 'decode') downloadDecoded();
  }, 'Download decoded image');
  WUS.registerShortcut('?', function () { openHelp(); }, 'Show shortcuts');

  /* =================================================================
     INIT
     ================================================================= */
  buildShortcutTable();
  restore();
  setStatus('', 'Ready');
})();
