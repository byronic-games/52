// Optional artist PNGs. Failed/missing images never replace the generated fallback.
(function () {
  if (window.location.protocol === 'file:') return;
  const script = document.currentScript;
  const root = new URL('../', script.src);
  const version = new URL(script.src).searchParams.get('v') || '1';
  const cache = new Map();
  const pending = new WeakMap();
  let entries = new Map(), rules = [], frame = 0;
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL(`artwork.css?v=${version}`, root).href;
  document.head.appendChild(stylesheet);

  function load(entry) {
    if (!cache.has(entry.key)) {
      cache.set(entry.key, new Promise(resolve => {
        const image = new Image();
        const url = new URL(entry.filename, root);
        url.searchParams.set('v', version);
        image.onload = () => resolve(image.naturalWidth ? { url: url.href, image } : null);
        image.onerror = () => resolve(null);
        image.src = url.href;
      }));
    }
    return cache.get(entry.key);
  }

  // Cheat coins ignore transparent margins in choices and the main-game inventory.
  function choiceArtwork(art, entry) {
    if (art.choice) return art.choice;
    const image = art.image;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let left = canvas.width, top = canvas.height, right = -1, bottom = -1;
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          if (!pixels[(y * canvas.width + x) * 4 + 3]) continue;
          left = Math.min(left, x); right = Math.max(right, x);
          top = Math.min(top, y); bottom = Math.max(bottom, y);
        }
      }
      if (right >= left) {
        const width = right - left + 1, height = bottom - top + 1;
        canvas.width = width; canvas.height = height;
        ctx.drawImage(image, left, top, width, height, 0, 0, width, height);
        const url = canvas.toDataURL('image/png');
        let darkUrl = url;
        // Recolour only the separately identified symbol layer, never the card pixels.
        // The SVG uses the PNG's alpha as a mask, retaining the exact symbol silhouette.
        if (Number.isFinite(entry.symbolStartX)) {
          const x = Math.max(0, entry.symbolStartX - left);
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><clipPath id="card"><rect width="${x}" height="${height}"/></clipPath><clipPath id="symbol"><rect x="${x}" width="${width}" height="${height}"/></clipPath><mask id="ink" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" style="mask-type:alpha"><image href="${url}" width="${width}" height="${height}"/></mask></defs><image href="${url}" width="${width}" height="${height}" clip-path="url(#card)"/><rect width="${width}" height="${height}" fill="#151923" mask="url(#ink)" clip-path="url(#symbol)"/></svg>`;
          darkUrl = `data:image/svg+xml,${encodeURIComponent(svg)}`;
        }
        return art.choice = { url, darkUrl, aspect: width / height };
      }
    } catch { /* Keep the uncropped image if pixel access is unavailable. */ }
    return art.choice = { url: art.url, aspect: image.naturalWidth / image.naturalHeight };
  }

  function adaptChoiceContrast() {
    const luminance = rgb => rgb.map(v => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const navy = luminance([21, 25, 35]);
    document.querySelectorAll('.cheat-choice-card, #cheat-choice-flyout, #cheat-list > .cheat-button:not(.nudge-cheat-button)').forEach(button => {
      const rgb = getComputedStyle(button).backgroundColor.match(/[\d.]+/g);
      if (!rgb || rgb.length < 3) return;
      const bg = luminance(rgb.slice(0, 3).map(Number));
      const dark = (bg + 0.05) / (navy + 0.05) >= 1.05 / (bg + 0.05);
      const ink = dark ? 'dark' : 'light';
      if (button.dataset.choiceInk !== ink) button.dataset.choiceInk = ink;
      button.style.setProperty('--cheat-coin-text', dark ? '#151923' : '#ffffff');
    });
  }

  function scan() {
    frame = 0;
    adaptChoiceContrast();
    fitCheatNames();
    const matched = new Map();
    for (const entry of rules) {
      document.querySelectorAll(entry.selector).forEach(el => matched.set(el, entry));
    }
    document.querySelectorAll('[data-artwork-rule]').forEach(el => {
      if (matched.has(el)) return;
      if (el.dataset.artwork === el.dataset.artworkRule) delete el.dataset.artwork;
      delete el.dataset.artworkRule;
      pending.delete(el);
      el.classList.remove('artist-art-loaded');
      el.style.removeProperty('--artist-art-image');
      el.style.removeProperty('--artist-art-aspect');
      el.style.removeProperty('--artist-art-image-dark');
    });
    matched.forEach((entry, el) => {
      if (el.dataset.artwork !== entry.key) el.dataset.artwork = entry.key;
      if (el.dataset.artworkRule !== entry.key) el.dataset.artworkRule = entry.key;
    });
    document.querySelectorAll('[data-artwork]').forEach(el => {
      const key = el.dataset.artwork;
      const entry = entries.get(key);
      if (!entry || pending.get(el) === key) return;
      if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') return;
      pending.set(el, key);
      el.classList.remove('artist-art-loaded');
      el.style.removeProperty('--artist-art-image');
      el.style.removeProperty('--artist-art-aspect');
      el.style.removeProperty('--artist-art-image-dark');
      load(entry).then(art => {
        if (!art || !el.isConnected || el.dataset.artwork !== key) return;
        const choice = el.matches('.cheat-choice-card > .cheat-icon, #cheat-choice-flyout > .cheat-icon, #cheat-list > .cheat-button:not(.nudge-cheat-button) > .cheat-icon');
        const fitted = choice ? choiceArtwork(art, entry) : art;
        el.style.setProperty('--artist-art-image', `url("${fitted.url}")`);
        if (choice) el.style.setProperty('--artist-art-image-dark', `url("${fitted.darkUrl || fitted.url}")`);
        if (choice) el.style.setProperty('--artist-art-aspect', String(fitted.aspect));
        el.dataset.artworkMode = entry.mode || 'replace';
        el.classList.add('artist-art-loaded');
      });
    });
  }

  // Fit the longest complete word, rather than letting overflow-wrap split it.
  // Start from the CSS size on every pass so resizing can also restore larger text.
  const textMeasure = document.createElement('canvas').getContext('2d');
  function fitCheatNames() {
    document.querySelectorAll('.cheat-button > .cheat-name').forEach(label => {
      if (!label.getClientRects().length) return;
      label.style.removeProperty('font-size');
      const css = getComputedStyle(label);
      const size = parseFloat(css.fontSize);
      textMeasure.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      const text = css.textTransform === 'uppercase' ? label.textContent.toUpperCase() : label.textContent;
      const spacing = parseFloat(css.letterSpacing) || 0;
      const longest = Math.max(0, ...text.trim().split(/\s+/).map(word => textMeasure.measureText(word).width + spacing * word.length));
      const available = label.clientWidth - 1;
      if (available > 0 && longest > available) {
        label.style.setProperty('font-size', `${Math.floor(size * available / longest * 100) / 100}px`, 'important');
      }
    });
  }

  function refresh() {
    if (!frame) frame = requestAnimationFrame(scan);
  }
  window.GameArtwork = {
    refresh,
    retry() { cache.clear(); pendingReset(); },
  };
  function pendingReset() {
    document.querySelectorAll('[data-artwork]').forEach(el => pending.delete(el));
    refresh();
  }
  fetch(new URL(`artwork/asset-manifest.json?v=${version}`, root))
    .then(response => response.ok ? response.json() : Promise.reject())
    .then(manifest => {
      entries = new Map(manifest.assets.map(entry => [entry.key, entry]));
      rules = manifest.assets.filter(entry => entry.selector);
      new MutationObserver(refresh).observe(document.body, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['class', 'data-artwork', 'hidden', 'aria-hidden'],
      });
      window.addEventListener('resize', refresh, { passive: true });
      document.fonts?.ready.then(refresh);
      refresh();
    })
    .catch(() => { /* The entire artwork pack is optional. */ });
})();
