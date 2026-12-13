// Area riservata: accesso solo per gli amministratori presenti nella tabella "admins".
// Nessuna registrazione: gli account si creano solo dal pannello di Supabase.
(() => {
  // Protezione anti-incorniciamento (clickjacking): la pagina non funziona dentro un iframe di un altro sito.
  if (window.top !== window.self) { document.documentElement.innerHTML = ''; return; }

  const { CATEGORIES, catById, esc, stars, youtubeId, price, slugify, db, configured, configProblem } = window.VI;
  const $ = (id) => document.getElementById(id);
  const BUCKET = 'review-images';
  const MAX_SIDE = 1200;   // foto: lato lungo max (≈150 KB)
  const THUMB_SIDE = 480;  // miniatura copertina per la griglia (≈30 KB)
  const MIGRATION_HINT = ' – il database va aggiornato: esegui supabase/migration-2.sql nell\'SQL Editor di Supabase.';

  const views = ['loginView', 'listView', 'formView'];
  const show = (v) => views.forEach((id) => { $(id).hidden = id !== v; });
  const notice = (msg, kind = 'info') => {
    const n = $('notice');
    n.hidden = !msg; n.textContent = msg || ''; n.dataset.kind = kind;
    if (msg && kind !== 'error') setTimeout(() => { if (n.textContent === msg) n.hidden = true; }, 4000);
  };
  const fail = (el, msg) => { $(el).hidden = !msg; $(el).textContent = msg || ''; };

  if (!configured) {
    notice('Impossibile collegarsi al database: ' + configProblem + '.', 'error');
    return;
  }

  let reviews = [];       // elenco completo
  let editing = null;     // recensione in modifica (null = nuova)
  let photos = [];        // [{ url } | { file, preview }]
  let removedUrls = [];   // foto esistenti tolte durante la modifica

  // ---------------- Accesso ----------------
  const enter = async (session) => {
    if (!session) { $('userBox').hidden = true; show('loginView'); return; }
    // Seconda verifica, lato database: l'utente deve essere nella tabella admins.
    const { data: ok, error } = await db.rpc('is_admin');
    if (error || ok !== true) {
      await db.auth.signOut();
      show('loginView');
      fail('loginError', 'Accesso non autorizzato.');
      return;
    }
    // Nome dell'amministratore: ognuno può leggere solo la propria riga della tabella admins
    const { data: me } = await db.from('admins').select('label').eq('user_id', session.user.id).maybeSingle();
    $('userName').textContent = (me && me.label) || session.user.email;
    $('userBox').hidden = false;
    await loadList();
    show('listView');
  };

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    fail('loginError', '');
    $('loginBtn').disabled = true;
    const { data, error } = await db.auth.signInWithPassword({ email: $('email').value.trim(), password: $('password').value });
    $('loginBtn').disabled = false;
    if (error) { fail('loginError', 'Email o password non corretti.'); return; }
    $('password').value = '';
    enter(data.session);
  });

  $('logout').addEventListener('click', async () => { await db.auth.signOut(); enter(null); });

  // ---------------- Elenco ----------------
  $('filterCat').innerHTML += CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  $('fCategory').innerHTML = '<option value="">Scegli…</option>' + CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');

  const who = (name) => name || '—';
  const when = (d) => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });

  async function loadList() {
    const { data, error } = await db.from('product_reviews').select('*').order('updated_at', { ascending: false });
    if (error) { notice('Errore nel caricamento delle recensioni: ' + error.message, 'error'); return; }
    reviews = data || [];
    renderList();
    renderBackupInfo();
  }

  function renderList() {
    const cat = $('filterCat').value;
    const q = $('filterQ').value.trim().toLowerCase();
    const trash = $('showTrash').checked;
    const inTrash = reviews.filter((r) => r.deleted_at).length;
    $('trashCount').textContent = inTrash ? `(${inTrash})` : '';
    const list = reviews.filter((r) => !!r.deleted_at === trash && (!cat || r.category === cat) && (!q || `${r.product_name} ${r.brand || ''}`.toLowerCase().includes(q)));
    $('list').innerHTML = list.length ? list.map((r) => `
      <article class="admin-row" data-id="${r.id}">
        <div class="admin-row-main">
          <span class="tag">${esc((catById(r.category) || {}).name || r.category)}</span>
          ${r.deleted_at ? `<span class="tag tag-no">Nel cestino dal ${when(r.deleted_at)}</span>` : r.published ? '' : '<span class="tag tag-no">Bozza</span>'}
          <h2>${esc(r.product_name)} ${r.brand ? `<small>${esc(r.brand)}</small>` : ''}</h2>
          <div class="admin-row-meta">${stars(r.rating)} ${r.price != null ? price(r.price) : ''} ${r.video_url ? '· ▶ video' : ''} ${(r.images || []).length ? `· ${r.images.length} foto` : ''}</div>
          <p class="admin-row-by">Scritta da ${esc(who(r.created_by_name))} il ${when(r.created_at)} · ultima modifica di ${esc(who(r.updated_by_name))} il ${when(r.updated_at)}</p>
        </div>
        <div class="admin-row-actions">${r.deleted_at ? `
          <button type="button" class="btn btn-ghost btn-sm" data-act="restore">Ripristina</button>
          <button type="button" class="btn btn-danger btn-sm" data-act="purge">Elimina definitivamente</button>` : `
          <label class="switch" title="Visibile sul sito"><input type="checkbox" data-act="publish" ${r.published ? 'checked' : ''}><span></span> Pubblicata</label>
          <a class="btn btn-ghost btn-sm" href="../prodotto.html?p=${encodeURIComponent(r.slug)}" target="_blank" rel="noopener">Vedi</a>
          <button type="button" class="btn btn-ghost btn-sm" data-act="edit">Modifica</button>
          <button type="button" class="btn btn-danger btn-sm" data-act="delete">Sposta nel cestino</button>`}
        </div>
      </article>`).join('')
      : `<p class="state">${trash ? 'Il cestino è vuoto.' : reviews.length ? 'Nessuna recensione corrisponde ai filtri.' : 'Non ci sono ancora recensioni. Crea la prima con "+ Nuova recensione".'}</p>`;
  }
  $('filterCat').addEventListener('change', renderList);
  $('filterQ').addEventListener('input', renderList);
  $('showTrash').addEventListener('change', renderList);

  $('list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.dataset.act === 'publish') return;
    const r = reviews.find((x) => x.id === btn.closest('.admin-row').dataset.id);
    if (btn.dataset.act === 'edit') openForm(r);
    if (btn.dataset.act === 'delete' || btn.dataset.act === 'restore') {
      const del = btn.dataset.act === 'delete';
      if (del && !confirm(`Spostare nel cestino la recensione "${r.product_name}"?\nSparirà dal sito, ma potrai ripristinarla dal cestino.`)) return;
      const { error } = await db.from('product_reviews').update({ deleted_at: del ? new Date().toISOString() : null }).eq('id', r.id);
      if (error) { notice('Operazione non riuscita: ' + error.message + (error.code === '42703' || error.code === 'PGRST204' || /deleted_at/.test(error.message) ? MIGRATION_HINT : ''), 'error'); return; }
      notice(del ? 'Recensione spostata nel cestino.' : 'Recensione ripristinata.');
      loadList();
    }
    if (btn.dataset.act === 'purge') {
      if (!confirm(`Eliminare DEFINITIVAMENTE "${r.product_name}" e le sue foto?\nL'operazione non si può annullare.`)) return;
      if (!confirm('Confermi? Ti consigliamo di scaricare prima un backup.')) return;
      const { error } = await db.from('product_reviews').delete().eq('id', r.id);
      if (error) { notice('Eliminazione non riuscita: ' + error.message, 'error'); return; }
      await removeFiles([...(r.images || []), r.thumb_url].filter(Boolean));
      notice('Recensione eliminata definitivamente.');
      loadList();
    }
  });
  $('list').addEventListener('change', async (e) => {
    if (e.target.dataset.act !== 'publish') return;
    const r = reviews.find((x) => x.id === e.target.closest('.admin-row').dataset.id);
    const { error } = await db.from('product_reviews').update({ published: e.target.checked }).eq('id', r.id);
    if (error) { e.target.checked = !e.target.checked; notice('Modifica non riuscita: ' + error.message, 'error'); return; }
    notice(e.target.checked ? 'Recensione pubblicata.' : 'Recensione nascosta (bozza).');
    loadList();
  });

  // ---------------- Modulo ----------------
  $('newBtn').addEventListener('click', () => openForm(null));
  $('cancelBtn').addEventListener('click', () => { if (confirmLeave()) show('listView'); });

  let dirty = false;
  $('reviewForm').addEventListener('input', () => { dirty = true; fail('formError', ''); });
  const confirmLeave = () => !dirty || confirm('Ci sono modifiche non salvate. Uscire comunque?');

  function openForm(r) {
    editing = r;
    dirty = false;
    removedUrls = [];
    photos = (r ? r.images || [] : []).map((url) => ({ url }));
    $('formTitle').textContent = r ? `Modifica: ${r.product_name}` : 'Nuova recensione';
    $('fCategory').value = r ? r.category : ($('filterCat').value || '');
    $('fName').value = r ? r.product_name : '';
    $('fBrand').value = r ? r.brand || '' : '';
    $('fPrice').value = r && r.price != null ? r.price : '';
    document.querySelectorAll('input[name="rating"]').forEach((i) => { i.checked = r ? Number(i.value) === r.rating : false; });
    $('fAvailable').checked = r ? r.available : true;
    $('fPublished').checked = r ? r.published : true;
    $('fPros').value = r ? (r.pros || []).join('\n') : '';
    $('fCons').value = r ? (r.cons || []).join('\n') : '';
    $('fBody').value = r ? r.body || '' : '';
    $('fVideo').value = r ? r.video_url || '' : '';
    $('viewLink').hidden = !r;
    if (r) $('viewLink').href = `../prodotto.html?p=${encodeURIComponent(r.slug)}`;
    fail('formError', '');
    updateVideo();
    renderPhotos();
    show('formView');
    window.scrollTo(0, 0);
  }

  // Anteprima video
  function updateVideo() {
    const url = $('fVideo').value.trim();
    const id = youtubeId(url);
    $('videoHint').textContent = url && !id ? '⚠ Link non riconosciuto: incolla il link di un video YouTube (es. youtube.com/watch?v=… oppure youtu.be/…).' : '';
    $('videoHint').classList.toggle('bad', !!(url && !id));
    $('videoPreview').hidden = !id;
    $('videoPreview').innerHTML = id ? '<div class="yt-frame" id="videoFrame"></div>' : '';
    if (id) window.VIConsent.frame($('videoFrame'), { src: `https://www.youtube-nocookie.com/embed/${id}?rel=0`, title: 'Anteprima video', label: '▶ Mostra anteprima', service: 'YouTube (Google)', privacyHref: '../privacy.html', allow: 'encrypted-media; picture-in-picture' });
  }
  let vt;
  $('fVideo').addEventListener('input', () => { clearTimeout(vt); vt = setTimeout(updateVideo, 300); });

  // Foto
  function renderPhotos() {
    $('photos').innerHTML = photos.map((p, i) => `
      <div class="photo" data-i="${i}">
        <img src="${esc(p.url || p.preview)}" alt="">
        ${i === 0 ? '<span class="tag">Copertina</span>' : ''}
        <div class="photo-tools">
          <button type="button" data-ph="left" aria-label="Sposta prima" ${i === 0 ? 'disabled' : ''}>‹</button>
          <button type="button" data-ph="remove" aria-label="Rimuovi foto">✕</button>
          <button type="button" data-ph="right" aria-label="Sposta dopo" ${i === photos.length - 1 ? 'disabled' : ''}>›</button>
        </div>
      </div>`).join('');
  }
  $('photos').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ph]');
    if (!b) return;
    const i = Number(b.closest('.photo').dataset.i);
    if (b.dataset.ph === 'remove') {
      const [p] = photos.splice(i, 1);
      if (p.url) removedUrls.push(p.url);
      if (p.preview) URL.revokeObjectURL(p.preview);
    } else {
      const j = b.dataset.ph === 'left' ? i - 1 : i + 1;
      [photos[i], photos[j]] = [photos[j], photos[i]];
    }
    dirty = true;
    renderPhotos();
  });
  $('fPhotos').addEventListener('change', async (e) => {
    for (const f of e.target.files) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { notice(`"${f.name}" non è un'immagine JPG, PNG o WebP.`, 'error'); continue; }
      try {
        const file = await resize(f);
        photos.push({ file, preview: URL.createObjectURL(file) });
      } catch (err) { notice(`Impossibile leggere "${f.name}".`, 'error'); }
    }
    e.target.value = '';
    dirty = true;
    renderPhotos();
  });

  // Ridimensiona nel browser e converte in JPEG (foto: 1200px q.0,8 – miniatura: 480px q.0,75).
  async function resize(file, side = MAX_SIDE, quality = 0.8) {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
    return new File([blob], (file.name || 'foto').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  }

  const pathFromUrl = (url) => {
    const m = String(url).match(new RegExp(`/storage/v1/object/public/${BUCKET}/(.+)$`));
    return m ? decodeURIComponent(m[1]) : null;
  };
  async function removeFiles(urls) {
    const paths = urls.map(pathFromUrl).filter(Boolean);
    if (paths.length) await db.storage.from(BUCKET).remove(paths);
  }

  async function uniqueSlug(base) {
    const { data } = await db.from('product_reviews').select('slug').like('slug', `${base}%`);
    const taken = new Set((data || []).map((x) => x.slug));
    if (!taken.has(base)) return base;
    let n = 2;
    while (taken.has(`${base}-${n}`)) n++;
    return `${base}-${n}`;
  }

  const lines = (t) => t.split('\n').map((x) => x.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);

  $('reviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    fail('formError', '');
    const rating = Number((document.querySelector('input[name="rating"]:checked') || {}).value || 0);
    const name = $('fName').value.trim();
    const video = $('fVideo').value.trim();
    const priceVal = $('fPrice').value.trim();
    const errors = [];
    if (!$('fCategory').value) errors.push('scegli la categoria');
    if (name.length < 2) errors.push('scrivi il nome del prodotto');
    if (!rating) errors.push('dai un voto da 1 a 5 stelle');
    if (video && !youtubeId(video)) errors.push('il link YouTube non è valido');
    if (priceVal && !(Number(priceVal) >= 0)) errors.push('il prezzo non è valido');
    if (errors.length) { fail('formError', 'Controlla: ' + errors.join(', ') + '.'); return; }

    $('saveBtn').disabled = true;
    $('saveBtn').textContent = 'Salvataggio…';
    try {
      const slug = editing ? editing.slug : await uniqueSlug(slugify(`${$('fBrand').value} ${name}`) || slugify(name) || 'prodotto');

      const uploaded = [];
      const upload = async (file, suffix = '') => {
        const path = `${slug}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}${suffix}.jpg`;
        const { error } = await db.storage.from(BUCKET).upload(path, file, { contentType: 'image/jpeg', upsert: false });
        if (error) throw new Error('caricamento foto non riuscito (' + error.message + ')');
        const url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
        uploaded.push(url);
        return url;
      };

      // Carica le foto nuove
      const images = [];
      for (const p of photos) images.push(p.url || await upload(p.file));

      // Miniatura della copertina (prima foto): rigenerata solo se la copertina è cambiata
      let thumb = null;
      const oldThumb = editing ? editing.thumb_url || null : null;
      if (photos.length) {
        const first = photos[0];
        if (first.url && editing && editing.images && editing.images[0] === first.url && oldThumb) thumb = oldThumb;
        else {
          const src = first.file || await (await fetch(first.url)).blob();
          thumb = await upload(await resize(src, THUMB_SIDE, 0.75), '-thumb');
        }
      }

      const row = {
        slug,
        category: $('fCategory').value,
        product_name: name,
        brand: $('fBrand').value.trim() || null,
        price: priceVal === '' ? null : Number(priceVal),
        rating,
        pros: lines($('fPros').value),
        cons: lines($('fCons').value),
        body: $('fBody').value.trim(),
        video_url: video || null,
        images,
        thumb_url: thumb,
        available: $('fAvailable').checked,
        published: $('fPublished').checked,
      };

      const q = editing
        ? db.from('product_reviews').update(row).eq('id', editing.id)
        : db.from('product_reviews').insert(row);
      const { error } = await q;
      if (error) { await removeFiles(uploaded); throw new Error(error.message + (error.code === '42703' || error.code === 'PGRST204' || /thumb_url|deleted_at|_by_name/.test(error.message) ? MIGRATION_HINT : '')); }

      await removeFiles([...removedUrls, ...(oldThumb && oldThumb !== thumb ? [oldThumb] : [])]);
      photos.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
      dirty = false;
      notice(editing ? 'Recensione aggiornata.' : 'Recensione pubblicata!');
      await loadList();
      show('listView');
    } catch (err) {
      fail('formError', 'Salvataggio non riuscito: ' + err.message);
    } finally {
      $('saveBtn').disabled = false;
      $('saveBtn').textContent = 'Salva recensione';
    }
  });

  // ---------------- Backup ----------------
  const BACKUP_KEY = 'vi-last-backup';
  function renderBackupInfo() {
    let last = null;
    try { last = localStorage.getItem(BACKUP_KEY); } catch (e) {}
    const days = last ? Math.floor((Date.now() - Number(last)) / 864e5) : null;
    $('backupInfo').textContent = last ? `Ultimo backup da questo dispositivo: ${new Date(Number(last)).toLocaleDateString('it-IT')}${days > 30 ? ' – è ora di farne uno nuovo!' : ''}` : 'Nessun backup scaricato da questo dispositivo.';
    $('backupInfo').classList.toggle('bad', !last || days > 30);
  }
  $('backupBtn').addEventListener('click', async () => {
    // Per un amministratore la lettura restituisce tutto: pubblicate, bozze e cestino
    const { data, error } = await db.from('product_reviews').select('*').order('created_at');
    if (error) { notice('Backup non riuscito: ' + error.message, 'error'); return; }
    const payload = {
      sito: 'Vapor Inside', esportato_il: new Date().toISOString(), recensioni: data.length,
      foto: [...new Set(data.flatMap((r) => [...(r.images || []), r.thumb_url].filter(Boolean)))],
      dati: data,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `backup-recensioni-vaporinside-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    try { localStorage.setItem(BACKUP_KEY, String(Date.now())); } catch (e) {}
    renderBackupInfo();
    notice(`Backup scaricato: ${data.length} recensioni.`);
  });

  window.addEventListener('beforeunload', (e) => { if (dirty && !$('formView').hidden) { e.preventDefault(); e.returnValue = ''; } });

  // Avvio: sessione ricordata dal browser
  db.auth.getSession().then(({ data }) => enter(data.session));
})();
