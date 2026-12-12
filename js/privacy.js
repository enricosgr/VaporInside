// Pagina privacy: stato e revoca del consenso ai contenuti di Google/YouTube.
(() => {
  const btn = document.getElementById('revokeConsent');
  const state = document.getElementById('consentState');
  const render = () => {
    const on = window.VIConsent.has();
    state.textContent = on ? ' Stato: contenuti Google/YouTube consentiti.' : ' Stato: contenuti Google/YouTube non caricati.';
    btn.disabled = !on;
  };
  btn.addEventListener('click', () => { window.VIConsent.revoke(); render(); });
  render();
})();
