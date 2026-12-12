# Vapor Inside – sito web

Sito statico (HTML/CSS/JS, nessuna build) del negozio di sigarette elettroniche Vapor Inside, Castelfranco Veneto.

Aprire `index.html` nel browser, oppure pubblicare con GitHub Pages (Settings → Pages → branch principale, cartella root).

## Pubblicazione (GitHub Pages)
La workflow `.github/workflows/pages.yml` pubblica il sito a ogni push e **ogni 3 ore**,
scaricando prima gli ultimi video del canale YouTube in `data/videos.json` (`scripts/fetch-videos.mjs`).

Requisito una tantum: *Settings → Pages → Build and deployment → Source: **GitHub Actions***.


I marchi del banner scorrevole si modificano nell'array `BRANDS` in `js/main.js`.

## Recensioni Google
`scripts/fetch-reviews.mjs` scarica valutazione, recensioni (max 5, limite di Google), indirizzo, telefono e orari
tramite Google Places API. Serve il secret `GOOGLE_PLACES_API_KEY`
(*Settings → Secrets and variables → Actions → Secrets*). Facoltativa la variabile `GOOGLE_PLACE_ID`.

## Recensioni prodotti e area riservata
Pagine: `recensioni-prodotti.html` (categorie → prodotti), `prodotto.html?p=<slug>` (singola recensione),
`admin/` (area riservata, non collegata dal menu e con `noindex`).
I dati stanno su **Supabase** (piano gratuito): le recensioni compaiono subito, senza ripubblicare il sito.

**Solo due amministratori** possono accedere; nessuno può registrarsi:
1. le registrazioni sono disattivate in Supabase e il sito non ha moduli di registrazione;
2. il database accetta scritture solo dagli utenti elencati nella tabella `admins` (funzione `is_admin()`);
3. chi entra senza essere in `admins` viene disconnesso con "Accesso non autorizzato".

### Configurazione (una volta sola)
1. Crea un progetto gratuito su [supabase.com](https://supabase.com) (regione consigliata: Europa).
2. **SQL Editor → New query**: incolla tutto `supabase/schema.sql` e premi **Run**.
3. **Authentication → Sign In / Providers**: disattiva **Allow new users to sign up** (lascia attivo il provider Email).
4. **Authentication → Users → Add user → Create new user**: crea i due account (tuo e del gestore), spuntando **Auto Confirm User**. Usa password robuste.
5. **SQL Editor**: esegui le due righe `insert into public.admins …` in fondo a `schema.sql`, con le due email.
   L'ultima query di controllo deve restituire esattamente 2 righe.
6. **Project Settings → API**: copia *Project URL* e *anon public key* in `js/config.js` (`supabaseUrl`, `supabaseAnonKey`).
   Sono dati pubblici: la protezione è data dalle regole del database.

### Uso per il gestore
Vai su `https://enricosgr.github.io/VaporInside/admin/`, accedi, e usa **+ Nuova recensione**.
Campi: categoria, nome, marca, prezzo, voto, disponibilità, pro/contro (uno per riga), testo
(riga vuota = nuovo paragrafo), link YouTube facoltativo, foto facoltative (la prima è la copertina).
Con l'interruttore **Pubblicata** una recensione si può tenere in bozza.

Nota: un progetto Supabase gratuito va in pausa dopo 7 giorni senza alcuna attività; le visite al sito lo tengono attivo.

## Sicurezza, backup e privacy (aggiornamento 2)
- **Database**: per i progetti già creati esegui una volta `supabase/migration-2.sql` (SQL Editor → Run). Aggiunge cestino e
  miniature, nasconde ai visitatori gli ID degli amministratori, aggiunge la funzione di backup e separa le regole di lettura
  (i visitatori non usano più `is_admin()`, che resta riservata agli utenti autenticati).
- **Cestino**: "Sposta nel cestino" nasconde la recensione dal sito; si ripristina o si elimina definitivamente (doppia conferma)
  attivando l'interruttore **Cestino** nell'area riservata.
- **Backup**: pulsante **⤓ Scarica backup** nell'area riservata (file JSON con tutte le recensioni, bozze e cestino compresi,
  ed elenco delle foto). Il piano gratuito di Supabase non fa backup: scaricane uno almeno una volta al mese.
- **Foto**: ridotte a 1200 px (~150 KB) + miniatura di copertina 480 px (~30 KB) per la griglia, per restare nei 5 GB/mese
  di traffico gratuito di Supabase.
- **Privacy**: font ospitati sul sito (`assets/fonts`, licenza OFL); Google Maps e YouTube si caricano solo dopo il clic del
  visitatore (`js/consent.js`); pagina `privacy.html` (completare i campi `[DA COMPLETARE]`).
- **Content-Security-Policy** su tutte le pagine; l'area riservata non funziona se incorniciata da un altro sito.
