// Contenuti esterni (Google Maps, YouTube) caricati solo dopo il consenso del visitatore.
// Il consenso viene ricordato nel browser e si può revocare dalla pagina privacy.
(() => {
  const KEY = 'vi-consent-google';
  const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const VIConsent = {
    has: read,
    give() {
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
      document.dispatchEvent(new CustomEvent('vi-consent'));
    },
    revoke() { try { localStorage.removeItem(KEY); } catch (e) {} },

    // Inserisce un iframe esterno nel contenitore, oppure un riquadro con pulsante finché non c'è consenso.
    // opts: { src, title, label, service, allow }
    frame(container, opts) {
      if (!container) return;
      const load = () => {
        container.innerHTML = `<iframe src="${esc(opts.src)}" title="${esc(opts.title || '')}" loading="lazy"
          referrerpolicy="strict-origin-when-cross-origin" ${opts.allow ? `allow="${esc(opts.allow)}" allowfullscreen` : ''}></iframe>`;
      };
      if (read()) { load(); return; }
      container.innerHTML = `
        <div class="consent-box">
          <button type="button" class="btn btn-primary consent-btn">${esc(opts.label || 'Carica contenuto')}</button>
          <p>Il contenuto è fornito da ${esc(opts.service || 'Google')}: cliccando, il tuo browser si collegherà ai suoi server.
          <a href="${esc(opts.privacyHref || 'privacy.html')}">Privacy</a></p>
        </div>`;
      container.querySelector('.consent-btn').addEventListener('click', () => VIConsent.give());
      // Al consenso (da questo o da un altro riquadro) si caricano tutti i contenuti della pagina
      document.addEventListener('vi-consent', load, { once: true });
    },
  };

  window.VIConsent = VIConsent;
})();
