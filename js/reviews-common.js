// Funzioni condivise dalle pagine delle recensioni prodotti e dall'area admin.
(() => {
  const cfg = window.VI_CONFIG || {};

  const ICONS = {
    'sigarette-elettroniche': '<svg viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="20" rx="3"/><path d="M10 6h4M12 17v.01"/></svg>',
    atomizzatori: '<svg viewBox="0 0 24 24"><path d="M7 3h10v4H7zM6 7h12l-1 14H7z"/><path d="M10 11v6M14 11v6"/></svg>',
    box: '<svg viewBox="0 0 24 24"><rect x="5" y="6" width="14" height="16" rx="3"/><path d="M9 2h6v4H9zM9 11h6M12 15v3"/></svg>',
    liquidi: '<svg viewBox="0 0 24 24"><path d="M9 2h6v4l3 4v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V10l3-4z"/><path d="M6 14h12"/></svg>',
  };

  const CATEGORIES = [
    { id: 'sigarette-elettroniche', name: 'Sigarette elettroniche', desc: 'Kit completi e pod: dal primo acquisto allo svapatore esperto.' },
    { id: 'atomizzatori', name: 'Atomizzatori', desc: 'Rigenerabili e a testine, per tiro di guancia o di polmone.' },
    { id: 'box', name: 'Box', desc: 'Box mod e batterie: potenza, autonomia e funzioni a confronto.' },
    { id: 'liquidi', name: 'Liquidi', desc: 'Tabaccosi, fruttati, cremosi: pronti, shot e aromi provati per voi.' },
  ].map((c) => ({ ...c, icon: ICONS[c.id] }));

  const catById = (id) => CATEGORIES.find((c) => c.id === id);

  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const stars = (r, cls = '') => `<span class="stars ${cls}" role="img" aria-label="${r} stelle su 5"><span>★★★★★</span><span class="fill" style="width:${(Number(r) / 5) * 100}%">★★★★★</span></span>`;

  // Riconosce: youtube.com/watch?v=, youtu.be/, /shorts/, /live/, /embed/
  const youtubeId = (url = '') => {
    try {
      const u = new URL(String(url).trim());
      const host = u.hostname.replace(/^www\.|^m\./, '');
      let id = '';
      if (host === 'youtu.be') id = u.pathname.slice(1);
      else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
        id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|live|embed)\/([^/?#]+)/) || [])[1] || '';
      }
      id = id.split(/[/?#&]/)[0];
      return /^[\w-]{11}$/.test(id) ? id : '';
    } catch (e) { return ''; }
  };

  const price = (p) => (p === null || p === undefined || p === '' ? '' : Number(p).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }));

  const slugify = (s = '') => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

  // Paragrafi separati da una riga vuota; a capo singolo = <br>
  const paragraphs = (t = '') => String(t).trim().split(/\n\s*\n/).filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');

  // Copertina: miniatura leggera se c'è, poi la prima foto; la miniatura YouTube solo con il consenso del visitatore.
  const hasConsent = () => !!(window.VIConsent && window.VIConsent.has());
  const cover = (r) => r.thumb_url || (r.images && r.images[0])
    || (youtubeId(r.video_url) && hasConsent() ? `https://i.ytimg.com/vi/${youtubeId(r.video_url)}/hqdefault.jpg` : '');

  const hasConfig = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const hasLib = !!window.supabase;
  const configured = hasConfig && hasLib;
  // Motivo leggibile se il collegamento non è possibile (usato dall'area admin)
  const configProblem = !hasConfig ? 'manca la configurazione Supabase in js/config.js (prova a ricaricare la pagina con Ctrl+F5)'
    : !hasLib ? 'il componente del database (js/vendor/supabase-js) non è stato caricato: ricarica la pagina; se il problema resta, disattiva eventuali blocchi pubblicità per questo sito'
    : '';
  const db = configured ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

  window.VI = { CATEGORIES, catById, esc, stars, youtubeId, price, slugify, paragraphs, cover, db, configured, configProblem };
})();
