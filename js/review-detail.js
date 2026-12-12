// Pagina della singola recensione: prodotto.html?p=<slug>
(async () => {
  const { catById, esc, stars, youtubeId, price, paragraphs, db, configured } = window.VI;
  const $ = (id) => document.getElementById(id);
  const state = (msg) => { $('state').hidden = !msg; $('state').innerHTML = msg || ''; };
  const slug = new URLSearchParams(location.search).get('p');
  const back = '<a class="btn btn-ghost" href="recensioni-prodotti.html">Tutte le recensioni</a>';

  if (!configured) { state(`Le recensioni saranno disponibili a breve.<br><br>${back}`); return; }
  if (!slug) { state(`Recensione non trovata.<br><br>${back}`); return; }

  const cols = 'id, created_at, updated_at, slug, category, product_name, brand, price, rating, pros, cons, body, video_url, images, available';
  let { data: r, error } = await db.from('product_reviews').select(cols).eq('slug', slug).eq('published', true).is('deleted_at', null).maybeSingle();
  if (error && error.code === '42703') ({ data: r, error } = await db.from('product_reviews').select(cols).eq('slug', slug).eq('published', true).maybeSingle());
  if (error) { state(`Impossibile caricare la recensione. Riprova più tardi.<br><br>${back}`); console.warn(error); return; }
  if (!r) { state(`Questa recensione non esiste o non è più disponibile.<br><br>${back}`); return; }

  const cat = catById(r.category);
  const vid = youtubeId(r.video_url);
  const imgs = r.images || [];
  const date = new Date(r.updated_at || r.created_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });

  document.title = `${r.product_name} – Recensione | Vapor Inside`;
  const md = document.querySelector('meta[name="description"]');
  if (md) md.content = `Recensione ${r.brand ? r.brand + ' ' : ''}${r.product_name}: voto ${r.rating}/5, pro e contro${vid ? ' e video' : ''}. Vapor Inside, Castelfranco Veneto.`;

  $('crumbs').innerHTML = `<a href="index.html">Home</a><span>›</span><a href="recensioni-prodotti.html">Recensioni prodotti</a><span>›</span><a href="recensioni-prodotti.html?cat=${r.category}">${esc(cat ? cat.name : '')}</a><span>›</span><span>${esc(r.product_name)}</span>`;

  const list = (arr, cls) => (arr || []).filter(Boolean).map((x) => `<li class="${cls}">${esc(x)}</li>`).join('');

  $('review').innerHTML = `
    <header class="review-head">
      <div class="review-media">
        ${imgs.length ? `
          <div class="gallery">
            <img class="gallery-main" id="gMain" src="${esc(imgs[0])}" alt="${esc(r.product_name)}">
            ${imgs.length > 1 ? `<div class="gallery-thumbs">${imgs.map((u, i) => `
              <button type="button" class="gthumb" data-src="${esc(u)}" aria-label="Foto ${i + 1}" aria-current="${i === 0}"><img src="${esc(u)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
          </div>`
        : vid ? '<div class="yt-frame" data-video></div>'
        : `<div class="media-placeholder">${cat ? cat.icon : ''}</div>`}
      </div>
      <div class="review-info">
        <p class="eyebrow">${esc(cat ? cat.name : '')}</p>
        ${r.brand ? `<p class="product-brand">${esc(r.brand)}</p>` : ''}
        <h1>${esc(r.product_name)}</h1>
        <div class="review-score">${stars(r.rating, 'stars-lg')}<strong>${r.rating}/5</strong></div>
        <div class="product-meta">
          ${r.price !== null && r.price !== undefined ? `<span class="product-price big">${price(r.price)}</span>` : ''}
          <span class="tag ${r.available ? 'tag-ok' : 'tag-no'}">${r.available ? 'Disponibile in negozio' : 'Al momento non disponibile'}</span>
        </div>
        <p class="review-date">Recensione aggiornata il ${date}</p>
        <a class="btn btn-primary" href="index.html#contatti">Chiedi in negozio</a>
      </div>
    </header>

    ${(r.pros && r.pros.length) || (r.cons && r.cons.length) ? `
    <div class="proscons">
      ${r.pros && r.pros.length ? `<div class="pc pc-pro"><h2>Pro</h2><ul>${list(r.pros, 'pro')}</ul></div>` : ''}
      ${r.cons && r.cons.length ? `<div class="pc pc-con"><h2>Contro</h2><ul>${list(r.cons, 'con')}</ul></div>` : ''}
    </div>` : ''}

    ${r.body ? `<div class="review-body"><h2>La nostra recensione</h2>${paragraphs(r.body)}</div>` : ''}

    ${vid && imgs.length ? `
    <div class="review-video">
      <h2>Video recensione</h2>
      <div class="yt-frame" data-video></div>
    </div>` : ''}

    <div class="review-foot">
      <a class="btn btn-ghost" href="recensioni-prodotti.html?cat=${r.category}">← Altre recensioni: ${esc(cat ? cat.name : '')}</a>
    </div>`;

  document.querySelectorAll('[data-video]').forEach((el) => window.VIConsent.frame(el, {
    src: `https://www.youtube-nocookie.com/embed/${vid}?rel=0`, title: `${r.product_name} – video recensione`,
    label: '▶ Guarda la video recensione', service: 'YouTube (Google)',
    allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture',
  }));

  state('');
  $('review').hidden = false;

  document.querySelectorAll('.gthumb').forEach((b) => b.addEventListener('click', () => {
    $('gMain').src = b.dataset.src;
    document.querySelectorAll('.gthumb').forEach((x) => x.setAttribute('aria-current', String(x === b)));
  }));
})();
