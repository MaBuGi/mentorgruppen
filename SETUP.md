# Mentorgruppen: opsætning

Hver uge åbner 30 Abel-opgaver (runde 1) i ét emne:

| Uge | Emne | Åbner |
|---|---|---|
| 1 | algebra | 18/10 |
| 2 | kombinatorik | 25/10 |
| 3 | talteori | 2/11 |
| 4 | geometri | 9/11 |

En uge åbner kl. 00:00 dansk tid den nævnte dag og lukker aldrig igen, så ældre uger kan altid løses. Elevens point er samlet over alle uger.

Pointene er 30 / 15 / 5 for rigtigt svar i 1./2./3. forsøg. Efter tre forkerte svar er opgaven låst. Eleverne får aldrig det rigtige svar at se; kun admins kan se svarene.

```
content/<emne>.js        danske opgaver (kombinatorik, talteori, geometri); algebra kommer fra ../algebra/arcade/content.js
tools/build_weeks.py     vælger opgaverne, tjekker svarene mod loesninger.txt, klipper figurer, skriver supabase/seed.sql
supabase/schema.sql      tabeller, adgangsregler og funktioner (ingen svar)
supabase/seed.sql        GENERERET: uger, opgaver og SVAR. .gitignore'd, må ikke deles.
test/                    tests af schema.sql i PGlite:  cd test && npm i && node schema.test.mjs
web/                     selve hjemmesiden (Vite + React)
web/public/fig/          figurer klippet ud af opgaver.pdf
.github/workflows/pages.yml  bygger og udgiver web/ på GitHub Pages ved push til main
```

## 1. Supabase-projekt (≈ 5 min)

1. Opret et gratis projekt på https://supabase.com (region: Frankfurt eller Stockholm).
2. Gå til **SQL Editor**. Indsæt og kør først `supabase/schema.sql`, derefter `supabase/seed.sql`. Lav `seed.sql` med `python3 tools/build_weeks.py`, hvis den mangler.
3. Gå til **Project Settings → API**. Kopiér *Project URL* og *anon public key*.

## 2. Login med kode på mail

1. Gå til **Authentication → Sign In / Providers → Email**. Slå *Enable Email provider* til.
   - *Confirm email* må gerne være slået til. Koden bekræfter mailen.
   - Lad *Email OTP Length* stå på 6.
2. Gå til **Authentication → Emails → Templates**. Ret både **Magic Link** og **Confirm signup**. Nye elever får *Confirm signup*, og dem der har været logget ind før, får *Magic Link*. Brug fx:

   Emne:
   ```
   Din kode til Mentorgruppen
   ```

   Indhold:
   ```html
   <h2>Din kode: {{ .Token }}</h2>
   <p>Skriv koden på siden for at logge ind. Du kan også bare trykke her: <a href="{{ .ConfirmationURL }}">log ind</a>.</p>
   ```
3. **SMTP (vigtigt).** Supabases indbyggede mail sender kun til projektets egne medlemmer og kun et par mails i timen. Opsæt derfor egen SMTP under **Authentication → Emails → SMTP Settings**. Den nemmeste løsning er en Gmail-konto med en app-adgangskode (https://myaccount.google.com/apppasswords):

   | Felt | Værdi |
   |---|---|
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | User | gmail-adressen |
   | Password | app-adgangskoden |
   | Sender name | `TalentCamp Mentorgruppen` |

   Gmail kan sende ca. 500 mails om dagen. Resend, Brevo og lignende virker også.
4. Gå til **Authentication → Rate Limits** og hæv *emails per hour*, hvis mange elever logger ind samtidig.
5. Gå til **Authentication → URL Configuration**. Sæt *Site URL* til sidens adresse (fx `https://mabugi.github.io/mentorgruppen/`), og tilføj den samme adresse under *Redirect URLs*.

## 3. Hjemmesiden

Lokalt:
```
cd web
cp .env.example .env.local      # indsæt URL og anon key
npm install
npm run dev                     # mod det rigtige Supabase
npm run dev:mock                # helt uden Supabase: database i browseren, demo-elever, login-kode 123456
```

Udgivelse: repoet MaBuGi/mentorgruppen bygger automatisk ved push til `main` (`.github/workflows/pages.yml`).
Supabase-adressen og den offentlige nøgle ligger som repo-variablerne `SUPABASE_URL` og `SUPABASE_ANON_KEY`.
Det byggede site indeholder hverken svar eller testdatabase (mock-delen fjernes ved build).

`supabase/seed.sql` (med svarene) er .gitignore'd og findes kun lokalt. `tools/build_weeks.py` og algebra-opgaverne
kræver resten af GM_TC-mappen (../algebra, ../geometri osv.), så kør den fra ~/TC/GM_TC/traeningsgym.

## Konkurrence (holdkonkurrence)

Fanen **Konkurrence** er for alle: eleverne opretter eller vælger et hold (de kan skifte, og pointene bliver på holdet).
Et svar fra ét medlem gælder for hele holdet: 3 forsøg pr. opgave pr. hold, 30/15/5 point. Top 3 hold kan ses af alle,
men scoreboardet er skjult for eleverne de sidste `freeze_minutes` (10) minutter før `closes_at` og efter slut, indtil en admin
trykker **Vis resultatet for alle** under Admin → Konkurrence. Før `opens_at` er opgaverne skjult (nedtælling, hold kan dannes);
efter `closes_at` kan de ses, men ikke besvares.

```
content/konkurrence.js         opgaverne (dansk)
tools/build_konkurrence.py     tjekker og skriver supabase/seed_konkurrence.sql (MED SVAR, gitignored) + figurer
test/konkurrence.test.mjs      tests af holddelen:  cd test && node konkurrence.test.mjs
test/konkurrence_stub.sql      4 testopgaver, bruges af testen og af dev:mock, hvis seed_konkurrence.sql mangler
```

Udrulning (rækkefølgen er vigtig, ellers fejler fanen):
1. SQL Editor: kør `supabase/schema.sql` (kan køres igen) og derefter `supabase/seed_konkurrence.sql`.
2. Push til `main` (GitHub Pages bygger siden).

Tider rettes i Table Editor → `contests` (`opens_at`, `closes_at`, `freeze_minutes`) eller i seed-filen; en ny seed rører ikke
`freeze_minutes` og `revealed`. Slet et testhold: `delete from teams where name = '...';` (forsøgene slettes med).
`npm run dev:mock` lægger konkurrencen ind, så den startede for 20 minutter siden og slutter om 40, med fire demohold.

## Drift

- **Du som admin.** `mathiasbuhlgilje@gmail.com` står i tabellen `admins`. Når du logger ind med den mail, får du fanen **Admin**: et heatmap over alle elever × opgaver, hvem der ikke er startet, % løst pr. opgave og CSV-eksport. Øverst på Admin-fanen ligger også scoreboardet (top 3 over alle uger); admins selv tæller ikke med. Tilføj flere admins i SQL Editor:
  ```sql
  insert into admins values ('mail@eksempel.dk');
  ```
- **Flyt en uge.** Ret datoerne i Table Editor → `weeks`, eller ret `WEEKS` i `tools/build_weeks.py` og kør `seed.sql` igen. Det kan gøres når som helst, og elevernes forsøg bevares.
- **Ret en opgave.** Ret i `content/<emne>.js`, kør `python3 tools/build_weeks.py`, og kør `seed.sql` igen.
- **Nye uger.** Tilføj en linje i `WEEKS`. For et nyt emne skal der også oprettes en `content/<emne>.js`. Kør derefter build og seed.
- **En elev vil skifte navn eller slettes.** Brug Table Editor → `profiles`, eller Authentication → Users → Delete.

## Runde 2 (løsninger som billeder + feedback)

Fanen **Runde 2** erstatter Konkurrence-fanen (holdkonkurrencens resultat ligger stadig under Admin → Konkurrence (arkiv)).
20 åbne opgaver fra Abel 2. runde og finale, fem pr. emne (Algebra, Kombinatorik, Talteori, Geometri). Eleven uploader billeder
af sin håndskrevne løsning (1–6 sider); en admin giver en vurdering (Løst / Delvist løst / Ikke løst endnu) og skriftlig feedback
under Admin → Runde 2. Eleven ser feedbacken med et rødt badge og kan indsende en ny version.

Lager: billederne ligger i den **private** Supabase Storage-bucket `runde2` (aldrig i databasen og aldrig i GitHub-repoet, som er
offentligt). Browseren skalerer hver side ned til højst 1800 px JPEG (≈ 0,2–0,5 MB) før upload; bucketten afviser filer over 3 MB
og andet end billeder, og hver elev kan højst have 100 filer. Gratisplanens 1 GB rækker til ≈ 3000 sider. Admin → Runde 2 viser
forbruget. Admins ser billederne via signerede links, der gemmes i 50 min. i browseren (sparer båndbredde).

```
tools/build_runde2.py      vælger opgaverne (PICK) fra ../Runde2/data og skriver supabase/seed_runde2.sql (svar + idé, gitignored)
test/runde2.test.mjs       tests af adgang, upload-regler, indsendelse og feedback:  cd test && node runde2.test.mjs
test/runde2_stub.sql       testopgaver, bruges af testen og af dev:mock, hvis seed_runde2.sql mangler
```

Udrulning (rækkefølgen er vigtig):
1. SQL Editor: kør `supabase/schema.sql` (opretter også bucketten og Storage-reglerne) og derefter `supabase/seed_runde2.sql`.
2. Push til `main`.

Pladsforbrug i SQL: `select count(*), pg_size_pretty(sum((metadata->>'size')::bigint)) from storage.objects where bucket_id = 'runde2';`

## Ansøgning til Runde 2-træningen

Siden **#ansog** (fx https://mabugi.github.io/mentorgruppen/#ansog) er en offentlig formular, der virker uden login: navn, e-mail,
skole, klassetrin, en forælders e-mail (påkrævet) og elevens mål til 2. runde (opgave 1-2, 3 eller 4-5; bruges kun til at
sammensætte grupper). Der er link til den fra login-siden og fanen **Ansøg** for indloggede.
Siden viser fristen med nedtælling og, fra 5 ansøgere, hvor mange der har ansøgt. Efter ansøgningen kan eleven dele linket
eller logge ind og træne med det samme (e-mailen er udfyldt). En e-mail kan kun ansøge én gang, og en ansøgning kan ikke
ændres fra formularen (ret eller slet den under Admin).

**Kun ansøgning:** Med `ONLY_APPLY = true` i `web/src/config.ts` viser alle adresser kun ansøgningen, og der er intet login-link.
Administratorer logger ind på den skjulte adresse **#login** og ser hele siden. Andre, der logger ind, ser stadig kun
ansøgningen (med "Log ud"). Det er kun skjult i hjemmesiden; databasen giver stadig indloggede elever adgang til opgaverne.
Sæt den til `false` og push for at åbne for det hele igen.

**Admin → Ansøgninger:** frist, tekst øverst, åben/lukket, "Send optagelsesmail med det samme", listen over ansøgere med
mailstatus, CSV, og knappen **Send til N ansøgere** (den fælles optagelsesmail til alle, der ikke har fået den). Fristen
lukker ikke formularen; efter fristen vises den bare ikke længere.

**Optagelsesmailen** sendes af Google Apps Script fra din Gmail (`mail/optagelsesmail.gs`), med kopi til forælderen.
Hjemmesiden sætter kun ansøgere i kø; scriptet henter køen med `mail_queue()` og melder tilbage med `mail_done()`. Begge
kræver `mail_token`, som kun findes i databasen og i scriptets indstillinger.

1. SQL Editor: kør `supabase/schema.sql`, og hent tokenet: `select mail_token from apply_settings;`
2. script.google.com → Nyt projekt → indsæt `mail/optagelsesmail.gs`. Ret `CONFIG.SUBJECT` og `BODY` (teksten til mailen).
3. Projektindstillinger → Script Properties: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (den offentlige) og `MAIL_TOKEN`.
4. Kør `sendTestEmail()` (godkend adgang til Gmail), og tjek mailen.
5. Kør `installTrigger()` én gang. Køen sendes derefter hvert minut.
6. Valgfrit, så mailen kommer med det samme: Implementér → Ny implementering → Web-app, "Udfør som: mig", "Adgang: alle".
   Læg adressen i repo-variablen `MAIL_URL` (og i `web/.env.local` som `VITE_MAIL_URL`) og push. Kaldet sender kun det, der
   allerede står i køen, så det er ufarligt, at adressen er offentlig.

Gmail-kvoten for MailApp er ca. 100 modtagere om dagen på en almindelig Gmail-konto (1500 med Workspace), og kopien til
forælderen tæller med: ≈ 50 ansøgere om dagen. Er kvoten brugt, bliver resten i køen og sendes næste dag. En mail, der
fejler (fx ugyldig adresse), vises som "Fejl" og prøves ikke igen, før du trykker **Send igen**.
Nyt token (fx hvis det er lækket): `update apply_settings set mail_token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');`
og ret det i Apps Script.

```
mail/optagelsesmail.gs     Apps Script, der sender optagelsesmailen
test/ansoegning.test.mjs   tests af formular, admin og mailkø:  cd test && node ansoegning.test.mjs
```
`npm run dev:mock` har fem demoansøgere; "sendte" mails skrives i browserens konsol.
