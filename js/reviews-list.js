// Pagina "Recensioni prodotti": scelta categoria → elenco prodotti.
(async () => {
  const { CATEGORIES, catById, esc, stars, price, cover, db, configured } = window.VI;
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const current = catById(params.get('cat'));

  const showState = (msg) => { $('state').hidden = !msg; $('state').textContent = msg || ''; };

  if (!configured) { showState('Le recensioni saranno disponibili a breve.'); return; }

  // Carico i campi necessari per tutte le categorie in una sola richiesta (pochi KB).
  // Esclude bozze e cestino anche se nel browser c'è una sessione da amministratore.
  const fetchAll = (legacy) => {
    let q = db.from('product_reviews')
      .select(`slug, category, product_name, brand, price, rating, images, ${legacy ? '' : 'thumb_url, '}video_url, available, created_at`)
      .eq('published', true);
    if (!legacy) q = q.is('deleted_at', null);
    return q.order('created_at', { ascending: false });
  };
  let { data, error } = await fetchAll(false);
  if (error && error.code === '42703') ({ data, error } = await fetchAll(true)); // database non ancora aggiornato (migration-2.sql)
  if (error) { showState('Impossibile caricare le recensioni in questo momento. Riprova più tardi.'); console.warn(error); return; }
  const all = data || [];
  const count = (id) => all.filter((r) => r.category === id).length;

  // ---- Vista 1: le quattro categorie ----
  if (!current) {
    $('catGrid').innerHTML = CATEGORIES.map((c) => `
      <a class="cat-card reveal visible" href="?cat=${c.id}">
        <span class="icon">${c.icon}</span>
        <span class="cat-name">${esc(c.name)}</span>
        <span class="cat-desc">${esc(c.desc)}</span>
        <span class="cat-count">${count(c.id) === 1 ? '1 recensione' : `${count(c.id)} recensioni`} →</span>
      </a>`).join('');
    return;
  }

  // ---- Vista 2: prodotti della categoria ----
  document.title = `${current.name} – Recensioni | Vapor Inside`;
  $('catGrid').hidden = true;
  $('catView').hidden = false;
  $('pageEyebrow').textContent = 'Recensioni prodotti';
  $('pageTitle').textContent = current.name;
  $('pageLead').textContent = current.desc;
  $('crumbs').innerHTML = `<a href="index.html">Home</a><span>›</span><a href="recensioni-prodotti.html">Recensioni prodotti</a><span>›</span><span>${esc(current.name)}</span>`;

  $('catTabs').innerHTML = CATEGORIES.map((c) => `
    <a role="tab" href="?cat=${c.id}" class="cat-tab" aria-selected="${c.id === current.id}">${esc(c.name)} <small>${count(c.id)}</small></a>`).join('');

  const items = all.filter((r) => r.category === current.id);

  const render = () => {
    const q = $('q').value.trim().toLowerCase();
    const sort = $('sort').value;
    const list = items
      .filter((r) => !q || `${r.product_name} ${r.brand || ''}`.toLowerCase().includes(q))
      .sort((a, b) => sort === 'rating' ? b.rating - a.rating || a.product_name.localeCompare(b.product_name, 'it')
        : sort === 'name' ? a.product_name.localeCompare(b.product_name, 'it')
        : new Date(b.created_at) - new Date(a.created_at));

    $('products').innerHTML = list.map((r) => {
      const img = cover(r);
      return `
      <a class="product-card" href="prodotto.html?p=${encodeURIComponent(r.slug)}">
        <span class="product-thumb">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="thumb-icon">${current.icon}</span>`}
          ${r.video_url ? '<span class="tag tag-video">▶ Video</span>' : ''}
        </span>
        <span class="product-body">
          ${r.brand ? `<span class="product-brand">${esc(r.brand)}</span>` : ''}
          <span class="product-name">${esc(r.product_name)}</span>
          ${stars(r.rating)}
          <span class="product-meta">
            ${r.price !== null && r.price !== undefined ? `<span class="product-price">${price(r.price)}</span>` : ''}
            <span class="tag ${r.available ? 'tag-ok' : 'tag-no'}">${r.available ? 'Disponibile' : 'Non disponibile'}</span>
          </span>
        </span>
      </a>`;
    }).join('');

    showState(!items.length ? 'Non ci sono ancora recensioni in questa categoria. Torna a trovarci presto!'
      : !list.length ? 'Nessun prodotto corrisponde alla ricerca.' : '');
  };

  $('q').addEventListener('input', render);
  $('sort').addEventListener('change', render);
  render();
})();
