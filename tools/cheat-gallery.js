// No main/input/game-state scripts: this page previews artwork without running gameplay.
(async function () {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    document.body.textContent = 'This development gallery is available through the local server only.';
    return;
  }
  const version = '20261021b';
  const style = document.createElement('link');
  style.rel = 'stylesheet'; style.href = `../styles.css?v=${version}`;
  document.head.prepend(style);
  const loadScript = name => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `../js/${name}.js?v=${version}`;
    script.onload = resolve; script.onerror = reject; document.head.append(script);
  });
  for (const name of ['constants', 'powers', 'cheats', 'cheat-balance-overrides', 'apply-cheat-balance-overrides', 'render']) await loadScript(name);
  const review = await fetch('../artwork/cheat-import-report.json').then(r => r.json());
  const notes = new Map(review.assets.map(a => [a.id, a]));
  const root = document.getElementById('cheat-choice-container');
  const refinementIds = ['split_the_difference', 'corporate_icebreaker', 'emergency_services', 'blackjack'];
  const focused = new URLSearchParams(location.search).get('review') === 'refinements';
  const active = CHEATS.filter(c => c.included !== false && (!focused || refinementIds.includes(c.id)));
  if (focused) {
    document.body.classList.add('review-refinements');
    document.querySelector('h1').textContent = 'Four revised Cheat icons';
  }
  const reviewLink = document.createElement('a');
  reviewLink.href = focused ? 'cheat-gallery.html' : 'cheat-gallery.html?review=refinements';
  reviewLink.textContent = focused ? `Show all ${CHEATS.filter(c => c.included !== false).length} Cheats` : 'Review the four revised icons at mobile size';
  document.querySelector('header').append(reviewLink);
  for (const rarity of focused ? ['refinements'] : ['common', 'uncommon', 'rare', 'legendary']) {
    const cheats = active.filter(c => focused || c.rarity === rarity);
    if (!cheats.length) continue;
    const section = document.createElement('section');
    const heading = document.createElement('h2'); heading.textContent = focused ? 'Actual mobile button size' : `${rarity} (${cheats.length})`;
    const list = document.createElement('div'); list.className = 'gallery-items';
    for (const cheat of cheats) {
      const note = notes.get(cheat.id);
      const item = document.createElement('article'); item.className = 'gallery-item'; item.dataset.cheatId = cheat.id;
      const row = document.createElement('div'); row.className = 'gallery-coin';
      const button = document.createElement('button'); button.type = 'button';
      button.className = `choice-card cheat-choice-card cheat-button ${cheat.rarity}`;
      button.dataset.longName = String(cheat.name.length > 20);
      button.innerHTML = buildCheatButtonMarkup(cheat.name, getCheatIcon(cheat.name), 0, '', cheat.id);
      button.setAttribute('aria-label', cheat.name); button.setAttribute('aria-pressed', 'false');
      button.onclick = () => button.setAttribute('aria-pressed', String(button.classList.toggle('is-previewed')));
      row.append(button); item.append(row);
      for (const [tag, text, cls] of [
        ['h3', cheat.name], ['p', getCheatDescription(cheat)],
        ['code', note?.filename || `images/artist/cheats/${cheat.id}.png`],
        ['p', `${note?.status || 'Artwork pending; using fallback'} · ${note?.recipe || ''}`, 'review-status'],
      ]) {
        const el = document.createElement(tag); el.textContent = text; if (cls) el.className = cls; item.append(el);
      }
      list.append(item);
    }
    section.append(heading, list); root.append(section);
  }
  await loadScript('artwork');
  window.galleryReady = true;
  const updateStatus = () => {
    const loaded = root.querySelectorAll('.cheat-icon.artist-art-loaded').length;
    document.getElementById('gallery-status').textContent = `${active.length} active Cheats · ${loaded}/${active.length} PNGs loaded · Local development preview`;
  };
  new MutationObserver(updateStatus).observe(root, { subtree: true, attributes: true, attributeFilter: ['class'] });
  updateStatus();
})().catch(error => { document.getElementById('gallery-status').textContent = `Gallery could not load: ${error.message}`; });
