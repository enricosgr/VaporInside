(() => {
  // Verifica età + scelta sui contenuti di terze parti (due pulsanti con la stessa evidenza)
  const gate = document.getElementById('ageGate');
  let ok = false;
  try { ok = localStorage.getItem('vi-age-ok') === '1'; } catch (e) {}
  if (gate && !ok) {
    gate.hidden = false;
    const close = (acceptAll) => {
      try { localStorage.setItem('vi-age-ok', '1'); } catch (e) {}
      gate.hidden = true;
      // «Accetto tutto»: consenso a Google Maps e YouTube, i riquadri della pagina si caricano subito
      if (acceptAll && window.VIConsent) window.VIConsent.give();
    };
    document.getElementById('ageAll').addEventListener('click', () => close(true));
    document.getElementById('ageYes').addEventListener('click', () => close(false));
  }

  // Nav background on scroll
  const nav = document.getElementById('nav');
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 20);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Mobile menu
  const burger = document.getElementById('burger');
  const menu = document.getElementById('menu');
  const setMenu = (open) => {
    menu.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
  };
  burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => {
    if (!menu.classList.contains('open')) return;
    // breve animazione di "tocco" prima di chiudere e scorrere alla sezione
    e.preventDefault();
    a.classList.add('tapped');
    const href = a.getAttribute('href');
    const target = href.startsWith('#') ? document.querySelector(href) : null;
    setTimeout(() => {
      a.classList.remove('tapped');
      if (!href.startsWith('#')) { location.href = href; return; } // link verso un'altra pagina
      setMenu(false);
      if (target) { target.scrollIntoView({ behavior: 'smooth' }); history.replaceState(null, '', href); }
    }, 380);
  }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  // Reveal on scroll
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('visible'); io.unobserve(e.target); }
    });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();

// ---- Brand marquee ----
(() => {
  const BRANDS = ['Vaporesso', 'GeekVape', 'Voopoo', 'SMOK', 'Aspire', 'Eleaf', 'Innokin', 'Lost Vape', 'Uwell', 'Vandy Vape', 'Dovpo', 'Hellvape', 'Wotofo', 'Freemax', 'OXVA', 'Joyetech', 'Justfog', 'Steam Crave', 'BP Mods', 'Dotmod', 'Suprem-e', 'Flavourart', 'Dea Flavor', 'Azhad\'s Elixirs', 'Valkiria', 'Svapo Wave', 'Enjoy Svapo', 'La Tabaccheria', 'Vaporart', 'Seven Wonders', 'Blendfeel', 'TNT Vape', 'Clamour Vape', 'Angolo della Guancia'];
  const track = document.getElementById('brandTrack');
  if (!track) return;
  const items = BRANDS.map((b) => `<li>${b}</li>`).join('');
  track.innerHTML = items + items.replace(/<li>/g, '<li aria-hidden="true">'); // doppio per scorrimento continuo
})();

// ---- YouTube: ultimo video in evidenza + carosello ----
// Senza consenso: elenco dalla copia salvata, nessuna miniatura/video da YouTube.
// Con consenso: elenco dal vivo (API YouTube), miniature e player.
const VALID_YT = /^[\w-]{11}$/;
async function initVideos() {
  const player = document.getElementById('ytPlayer');
  if (!player) return;
  const consent = !!(window.VIConsent && window.VIConsent.has());

  const live = async () => {
    const { ytKey, ytChannel } = window.VI_CONFIG || {};
    if (!consent || !ytKey || !ytChannel) return [];
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=15&playlistId=UU${ytChannel.slice(2)}&key=${ytKey}`;
    const j = await (await fetch(url)).json();
    if (j.error) throw new Error(j.error.message);
    return (j.items || []).map(({ snippet: s }) => ({ id: s.resourceId && s.resourceId.videoId, title: s.title, published: s.publishedAt }))
      .filter((v) => v.title !== 'Private video' && v.title !== 'Deleted video');
  };
  const saved = async () => ((await (await fetch('data/videos.json', { cache: 'no-cache' })).json()).videos || []);

  let videos = [];
  try { videos = await live(); } catch (e) { console.warn('YouTube live non disponibile:', e.message); }
  if (!videos.length) { try { videos = await saved(); } catch (e) {} }
  videos = videos.filter((v) => v && VALID_YT.test(v.id) && v.title);
  if (!videos.length) return;

  const title = document.getElementById('ytTitle');
  const date = document.getElementById('ytDate');
  const badge = document.getElementById('ytBadge');
  const fmt = (d) => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const show = (v, autoplay) => {
    window.VIConsent.frame(player, {
      src: `https://www.youtube-nocookie.com/embed/${v.id}?rel=0${autoplay ? '&autoplay=1' : ''}`,
      title: v.title, label: '▶ Guarda il video', service: 'YouTube (Google)',
      allow: 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture',
    });
    title.textContent = v.title;
    date.textContent = 'Pubblicato il ' + fmt(v.published);
    badge.hidden = v !== videos[0];
    document.querySelectorAll('.vcard').forEach((c) => c.setAttribute('aria-current', String(c.dataset.id === v.id)));
  };

  const track = document.getElementById('track');
  track.innerHTML = videos.map((v) => `
    <li><button type="button" class="vcard" data-id="${v.id}">
      <span class="thumb">${consent ? `<img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" loading="lazy">` : '<span class="thumb-ph" aria-hidden="true">▶</span>'}</span>
      <span class="vt">${esc(v.title)}</span>
      <time datetime="${esc(v.published)}">${fmt(v.published)}</time>
    </button></li>`).join('');
  track.onclick = (e) => {
    const c = e.target.closest('.vcard');
    if (!c) return;
    show(videos.find((v) => v.id === c.dataset.id), true);
    player.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  document.querySelectorAll('#carousel .cbtn').forEach((b) => { b.onclick = () => {
    track.scrollBy({ left: Number(b.dataset.dir) * track.clientWidth * 0.9, behavior: 'smooth' });
  }; });

  show(videos[0], false);
  document.getElementById('carousel').hidden = videos.length < 2;
}
initVideos();
// Dopo il consenso: elenco aggiornato dal vivo e miniature
document.addEventListener('vi-consent', () => setTimeout(initVideos, 0), { once: true });

// ---- Mappa (solo dopo consenso) + recensioni clienti + dati di contatto ----
(async () => {
  const $ = (id) => document.getElementById(id);
  if (!$('gRating')) return;
  let g = {};
  try { g = (await (await fetch('data/reviews.json', { cache: 'no-cache' })).json()) || {}; } catch (e) {}
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const stars = (r) => `<span class="stars" role="img" aria-label="${Number(r)} su 5"><span>★★★★★</span><span class="fill" style="width:${(Number(r) / 5) * 100}%">★★★★★</span></span>`;
  const safeUrl = (u) => (/^https:\/\//.test(String(u || '')) ? u : '');

  const q = encodeURIComponent([g.name || 'Vapor Inside', g.address || 'Castelfranco Veneto'].join(', '));
  window.VIConsent.frame($('cMap'), {
    src: `https://www.google.com/maps?q=${q}&z=17&output=embed`,
    title: 'Mappa Vapor Inside', label: '📍 Mostra la mappa', service: 'Google Maps',
  });
  if (!g.placeId) return;

  if (g.rating) {
    $('gRating').textContent = Number(g.rating).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    $('gStars').querySelector('.fill').style.width = (Number(g.rating) / 5) * 100 + '%';
    $('gCount').textContent = `Media su ${Number(g.count)} recensioni`;
  }
  if (safeUrl(g.reviewUrl)) $('gWrite').href = g.reviewUrl;
  if (safeUrl(g.url)) $('gAll').href = g.url;

  // Contatti
  if (g.address) $('cAddr').textContent = g.address;
  if (g.phone && /^[\d +]+$/.test(g.phone)) $('cPhone').innerHTML = `<a href="tel:${g.phone.replace(/\s/g, '')}">${esc(g.phone)}</a>`;
  if (g.hours && g.hours.length) $('cHours').innerHTML = '<ul class="hours">' + g.hours.map((h) => {
    const [d, ...t] = String(h).split(': ');
    return `<li><b>${esc(d)}</b><span>${esc(t.join(': '))}</span></li>`;
  }).join('') + '</ul>';

  // Carosello: recensioni scelte a mano in data/reviews-manual.json
  let reviews = [];
  try { reviews = (await (await fetch('data/reviews-manual.json', { cache: 'no-cache' })).json()).reviews || []; } catch (e) {}
  const list = reviews.filter((r) => Number(r.rating) >= 4 && r.text);
  if (!list.length) return;
  $('rTrack').innerHTML = list.map((r) => `
    <li><article class="rcard">
      <div class="rhead">
        <span class="avatar">${esc((r.author || '?')[0].toUpperCase())}</span>
        <div>${safeUrl(g.url) ? `<a href="${esc(g.url)}" target="_blank" rel="noopener" class="rname">${esc(r.author)}</a>` : `<span class="rname">${esc(r.author)}</span>`}<small>${esc(r.when || '')}</small></div>
      </div>
      ${stars(r.rating)}
      <p>${esc(r.text)}</p>
    </article></li>`).join('');
  $('rCarousel').hidden = false;
  const track = $('rTrack');
  document.querySelectorAll('#rCarousel .cbtn').forEach((b) => b.addEventListener('click', () => {
    track.scrollBy({ left: Number(b.dataset.dir) * track.clientWidth * 0.9, behavior: 'smooth' });
  }));
  // scorrimento automatico, in pausa al passaggio del mouse
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let pause = false;
    track.addEventListener('mouseenter', () => (pause = true));
    track.addEventListener('mouseleave', () => (pause = false));
    track.addEventListener('touchstart', () => (pause = true), { passive: true });
    setInterval(() => {
      if (pause || document.hidden) return;
      const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 5;
      track.scrollTo({ left: end ? 0 : track.scrollLeft + track.firstElementChild.offsetWidth + 18, behavior: 'smooth' });
    }, 5000);
  }
})();
