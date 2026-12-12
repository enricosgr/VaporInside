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
