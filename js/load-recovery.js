// Load before the game scripts: recovery must work even if the shell cannot start.
(function () {
  const base = new URL('../', document.currentScript.src);
  let panel;
  window.dismissGameLoadError = () => panel?.remove();
  window.showGameLoadError = (error) => {
    console.error('52! could not load', error);
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', () => window.showGameLoadError(error), { once: true });
      return;
    }
    document.querySelector('.app-views')?.classList.remove('is-fading-out');
    if (panel?.isConnected) return;
    panel = document.createElement('section');
    panel.id = 'game-load-recovery';
    panel.setAttribute('role', 'alert');
    panel.style.cssText = 'position:fixed;inset:0;z-index:100000;background:#141218;color:#f6f0e7;display:grid;place-content:center;gap:16px;padding:32px;font:16px/1.5 system-ui;text-align:center;overflow:auto';
    const title = document.createElement('h1');
    title.textContent = '52! couldn’t finish loading';
    title.style.cssText = 'font-size:24px;margin:0';
    const text = document.createElement('p');
    text.textContent = 'Your saved progress is still on this device. Try again, or refresh the game files without deleting your progress.';
    text.style.cssText = 'max-width:440px;margin:0 auto';
    const retry = document.createElement('button');
    retry.textContent = 'Try Again';
    retry.style.cssText = 'padding:14px;border:0;border-radius:10px;font:700 16px system-ui;background:#f5f0e8;color:#151218';
    retry.onclick = () => window.location.reload();
    const repair = document.createElement('a');
    repair.id = 'game-repair-link';
    repair.textContent = 'Refresh Game Files (Keep Progress)';
    repair.href = new URL('repair.html', base).href;
    repair.style.color = '#c8ff3d';
    const home = document.createElement('a');
    home.textContent = 'Return Home';
    home.href = new URL('index.html', base).href;
    home.style.color = '#f5f0e8';
    panel.append(title, text, retry, repair, home);
    document.body.appendChild(panel);
  };
  window.addEventListener('error', (event) => {
    const script = event.target;
    if (script?.tagName === 'SCRIPT') {
      if (/\/js\/artwork\.js(?:\?|$)/.test(script.src)) return; // Optional PNG support.
      if (script.src.startsWith(base.href)) window.showGameLoadError(new Error('A game script could not load.'));
    } else if (event.filename?.startsWith(base.href)) {
      window.showGameLoadError(event.error || new Error(event.message));
    }
  }, true);
  window.addEventListener('unhandledrejection', (event) => window.showGameLoadError(event.reason));
  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      if (!document.querySelector('#app-root')) return;
      if (!document.querySelector('.app-view.active') || document.querySelector('.app-views.is-fading-out')) {
        window.showGameLoadError(new Error('The game did not finish opening.'));
      }
    }, 20000);
  }, { once: true });
})();
