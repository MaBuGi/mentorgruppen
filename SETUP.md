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
kræver resten af GM-mappen (../../mentorgruppen/algebra, ../../mentorgruppen/geometri osv.), så kør den fra ~/TC/GM/platform/mentorgruppen.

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
under Admin → Besvarelser. Eleven ser feedbacken med et rødt badge og kan indsende en ny version.

Lager: billederne ligger i den **private** Supabase Storage-bucket `runde2` (aldrig i databasen og aldrig i GitHub-repoet, som er
offentligt). Browseren skalerer hver side ned til højst 1800 px JPEG (≈ 0,2–0,5 MB) før upload; bucketten afviser filer over 3 MB
og andet end billeder, og hver elev kan højst have 100 filer. Gratisplanens 1 GB rækker til ≈ 3000 sider. Admin → Besvarelser viser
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

## Runde 2: animationer, hint og løsningsvideoer

> **Udrulles først 24. november 2026**, samlet med resten. Indtil da: intet i Supabase, intet upload, intet push.

Hver af de 20 opgaver har (når videoerne er rendret):
- **Animation** af opsætningen (15–40 s, ingen løsning). Den afspilles lydløst én gang, første gang mindst halvdelen af den er
  synlig, og bliver stående på sidste billede. »↻ Se igen« og afspillerens knapper afspiller den igen.
- **Hint**-knap: viser opgavens *Idé* (`r2_keys.idea`) via `r2_hint()`. Første gang logges i `r2_hints`, og mentoren ser
  »brugte hint« i Admin → Besvarelser (i listen og ved løsningen).
- **Vis løsning**: en løsningsvideo (1–3 min). Knappen vises først, når eleven har en løsning med feedback (`reviewed_at`
  sat), og databasen udleverer først da et link til videoen.

Videoerne ligger **aldrig** i git, i `web/public` eller i bygget, fordi repoet og GitHub Pages er offentlige. De ligger i den
**private** bucket `r2_media` som `<slug>/opgave.mp4` og `<slug>/loesning.mp4`, hvor slug er opgavens id uden `r2/` og med `_`
for `/`, fx `2023-24_runde2-1`. Siden henter signerede links (1 time). Læsereglen (`r2_media_allowed`) giver adgang til
`opgave.mp4`, når opgaven er åben, til `loesning.mp4` kun med elevens egen løsning med feedback, og til admins/assistenter alt.
Kildekoden til videoerne (`tools/r2_manim/<slug>.py`) indeholder løsningerne og er derfor gitignored. Kun `common.py` og
`build.py` er i git.

```
tools/r2_manim/build.py [slug] [--scene Opgave|Loesning] [--draft] [--sheet]
                           renderer til media/runde2/<slug>/ (720p30, H.264, +faststart, < 8 MB); --sheet laver kontaktark
tools/upload_r2_media.py   uploader media/runde2/*/*.mp4 til bucket r2_media (service-nøgle fra miljøet; uden --yes kun oversigt)
tools/publish_koncept_media.py  lægger media/runde2/koncept/** på GitHub Pages (repo MaBuGi/mentorgruppen-media, OFFENTLIGT):
                           koncept-videoerne hentes derfra, så de ikke bruger Supabase Free's 5 GB trafik/md.
test/runde2_media.test.mjs hint, hint-log og læsereglerne for videoerne:  cd test && node runde2_media.test.mjs
```
I testtilstand (`npm run dev:mock`) serverer Vite `media/runde2` som `./r2-media/`, og mocken lægger filerne ind i
`storage.objects`, så den rigtige læseregel fra schema.sql bestemmer, hvad eleven får at se.

Udrulning 24/11 (efter at Runde 2 er udrullet):
1. SQL Editor: kør `supabase/schema.sql` igen. Den opretter `r2_hints`, `r2_hint()`, bucket `r2_media` og læsereglen, og
   `admin_r2()` får `hint_at`. Tjek: `select id, public from storage.buckets where id = 'r2_media';` skal give `public = false`.
2. `python3 tools/r2_manim/build.py` (eller brug de allerede rendrede filer i `media/runde2/`).
3. `export SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=…` og `python3 tools/upload_r2_media.py` (oversigt), derefter `--yes`.
4. Push til `main`. Tjek som elev: animationen starter, Hint virker, og Vis løsning er skjult, indtil der er feedback.

## Assistenter, mails om nye løsninger og LaTeX-knappen

> **Udrulles først 24. november 2026**, samlet med resten (Runde 2, tema, navn). Indtil da: intet i Supabase, intet push.

**Roller.** `admins` har nu en rolle: *admin* (alt) eller *assistent* (admin-adgang: ser alt og retter, men kan ikke ændre holdet).
Admins styrer holdet under **Admin → Roller**: e-mail (den, personen logger ind med), rolle, hvilke Runde 2-emner personen retter
(eller alle) og om der skal sendes mail ved nye løsninger. Assistenter lander på Admin → Besvarelser med deres egne emner valgt:
øverst *rettebunken* (hvor mange løsninger der venter, pr. emne og pr. opgave; et klik på en opgave viser kun dens løsninger),
og tallet på Admin-fanen og i fanens titel er antallet i deres emner. Admins og assistenter kan selv slå mails til/fra og
slå skrivebordsnotifikationer til (virker, mens siden er åben).

**Mail ved hver ny løsning.** En trigger på `r2_submissions` bygger mailene i databasen (`r2_notification()`: modtagere efter
emne, antal ventende og et link `…/#admin/r2/<id>`) og sender dem med `pg_net` til Edge Function `notify`, der sender via SMTP.
Mangler noget af opsætningen, sendes der intet, og indsendelser virker som før.

Afmelding: hver mail har et afmeldingslink (og List-Unsubscribe-headere, så Gmail viser en "Afmeld"-knap). Linket er signeret
med `NOTIFY_SECRET`, virker uden login og slår kun mails fra for modtageren selv (`staff_unsubscribe`, kun for service-nøglen).
Inde på siden kan alle (admins og assistenter) slå mails til/fra med afkrydsningsfeltet øverst i Admin → Besvarelser, og en admin
kan ændre det for andre under Admin → Roller.

Opsætning (én gang):
1. Database → Extensions: slå **pg_net** til (før `schema.sql` køres; ellers kør `schema.sql` igen bagefter).
2. Lav en lang tilfældig hemmelighed, fx `openssl rand -hex 32`.
3. `supabase functions deploy notify --no-verify-jwt` og
   `supabase secrets set NOTIFY_SECRET=<hemmelighed> SMTP_USER=<gmail> SMTP_PASS=<app-adgangskode>` (samme Gmail som login-mailene).
4. SQL Editor:
   ```sql
   select vault.create_secret('https://<projekt>.supabase.co/functions/v1/notify', 'r2_notify_url');
   select vault.create_secret('<hemmelighed>', 'r2_notify_secret');
   ```
Test: indsend en løsning i testtilstand på den rigtige side og se `select * from net._http_response order by id desc limit 5;`.

**Løsninger skrevet i LaTeX.** Under "Indsend løsning" vælger eleven mellem billeder af papir og "Skriv i LaTeX" med levende
visning (`web/src/tex/`: tex.ts oversætter LaTeX til HTML med KaTeX i browseren, tikzvis.ts viser TikZ fra Tegnebrættet).
Teksten gemmes i `r2_submissions.tex`, evt. med billeder som figurer (`\includegraphics{billede1}`). Kladden ligger i elevens
browser. Test: `node --test test/tex.test.mjs`. Kør schema.sql før siden udrulles.

**LaTeX-knappen.** Under hver løsning i Admin → Besvarelser. Knappen sætter løsningen i kø (`r2_latex_queue`, med signerede
billedlinks, gyldige en uge). LaTeX-workeren `tools/latex_worker.mjs` kører på en mentors PC, spørger hvert 15. sekund,
transskriberer med Claude Code (`claude -p`, kun værktøjet Read, på mentorens Claude-abonnement: ingen API-nøgle, intet
ekstra forbrug) og gemmer i `r2_submissions.latex`. Resultatet genbruges; det kan rettes i hånden, kopieres eller hentes som
`.tex`. Er PC'en slukket, venter løsningen i køen (panelet siger det).
1. Nøgle til workeren (kun hashen ligger i databasen):
   `t=$(openssl rand -hex 32)`, gem `SUPABASE_URL`, `SUPABASE_KEY` (den offentlige) og `WORKER_TOKEN=$t` i
   `~/.config/mentorgruppen/latex-worker.env` (chmod 600), og kør i SQL Editor
   `insert into latex_worker (token_hash) values ('<sha256 af $t i hex>');` (`printf %s "$t" | sha256sum`).
2. Systemd-brugertjeneste `~/.config/systemd/user/mentorgruppen-latex.service` (ExecStart=node …/tools/latex_worker.mjs,
   Restart=always), `systemctl --user enable --now mentorgruppen-latex`. Log: `journalctl --user -u mentorgruppen-latex -f`.
3. Når PC'en er slukket: `.github/workflows/latex.yml` kører samme worker på GitHub Actions hvert 5. minut (kun når der
   er noget i køen installeres Claude Code). Repo-hemmeligheder: `CLAUDE_CODE_OAUTH_TOKEN` (fra `claude setup-token`, bruger
   abonnementet, gyldig et år) og `LATEX_WORKER_TOKEN` (egen worker-nøgle; hashen indsættes i `latex_worker` som i trin 1).
   Et job tages kun af én worker ad gangen (`r2_latex_queue.claimed_at`, frigives efter 10 min.). NB: GitHub slår planlagte
   workflows fra i offentlige repoer efter 60 dage uden commits; slå det til igen under Actions → LaTeX-worker.

```
supabase/functions/notify/index.ts   mails om nye løsninger (kaldes kun af databasen, med x-notify-secret)
tools/latex_worker.mjs               LaTeX-workeren (Claude Code); én runde: node tools/latex_worker.mjs --once
test/assistent.test.mjs              roller, notifikationer (pg_net efterlignes) og LaTeX-cachen:  cd test && node assistent.test.mjs
```
I testtilstand (`npm run dev:mock`) findes en demo-assistent: log ind som `assistent@example.dk`. Mocken kalder ikke Claude,
men viser en eksempel-transskription.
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

## Geometrifigurer (interaktive) og Tegnebrættet

Geometrifigurer skrives som små Python-filer i manim-stil og vises på siden som interaktive SVG-figurer
(`web/src/geo/`). Stregerne tegnes op, når opgaven åbnes. Eleven kan holde musen over vinkler, punkter og skæringer,
markere vinkler og tegne linjer, cirkler og vinkler med musen. Elevens tegninger gemmes kun i browseren (localStorage).

- En figur til en koncept-opgave: læg `content/koncepter/fig/<navn>.py`, og skriv `Figur: <navn>.py` som første linje i
  opgaven. `python3 tools/build_koncepter.py` gemmer den som `geo:{…}` i `r2_problems.figure` (ingen ny kolonne).
  Kør derefter `supabase/seed_koncepter.sql` i SQL-editoren som før.
- Byg og kontrollér en figur: `python3 tools/geo/mgeo.py content/koncepter/fig/<navn>.py --check`. Hele API'et står
  øverst i `tools/geo/mgeo.py` (Dot, Midpoint, Intersection, Circumcenter, Line, FullLine, Circle, Polygon, Angle …).
- Gradtal vises ikke i opgaver, fordi de ellers ville afsløre svaret i en vinkeljagt. `config(measures='button')` giver
  eleven en "Vis mål"-knap, og `config(measures=True)` viser gradtallene fra start.
- Tegnebrættet (fanen *Tegnebræt*, `#tegn`) er et frit lærred med eksempler fra `tools/geo/eksempler/*.py`. Efter en
  ændring: `python3 tools/geo/build_eksempler.py` (skriver `web/src/geo/eksempler.json`).
- Til videoer: `mgeo.to_manim(mgeo.load('fig.py'))` giver samme figur som manim-objekter i sidens farver.
- Test: `node --test test/geo.test.mjs`.

## Løs inden …: opgaver pr. gruppe og klokken

Admin → **Emner til grupper** (`AdminLektier.tsx`, tabellen `lektier`): vælg koncepter, evt. en besked og hvilket møde det er til.
Koncepterne lyser i guld i gruppens træ, og eleverne får en notifikation i klokken (`Notifikationer.tsx`); der sendes ingen
mail. *Gem uden ny besked* retter i stilhed. Et gråt eller skjult koncept åbnes kun for den gruppe, der får det.
Tabellen `test_beskeder` giver enkelte elever påmindelsen "Lav testen senest inden <gruppens møde>" (rækker indsættes i SQL
Editor); den forsvinder, når Regneteknik-testen er afleveret.
Feedback samles til én notifikation, indtil eleven har set den på Min side (`notif_laest`). Ordet "lektier" bruges kun i
koden. Test: `test/lektier.test.mjs`.

## Notifikationer: send beskeder, og se hvem der har set dem

Admin → **Notifikationer** (`AdminNotif.tsx`, `#admin/notifikationer`, tabellerne `beskeder` og `besked_modtagere`): send en
besked til klokken hos grupper eller enkelte elever, evt. med et link til en side eller et koncept. Der sendes ingen mail.
Modtagerne ligger fast fra afsendelsen. Oversigten viser også notifikationerne fra Løs inden og testpåmindelserne; "set" =
eleven har åbnet klokken (`notif_laest.aabnet_at`), efter notifikationen kom. *Træk tilbage* sletter beskeden hos eleverne.
Test: `test/lektier.test.mjs`.

## Overblik: hvem har lavet hvad

Admin → **Overblik** (`AdminOverblik.tsx`, `#admin/overblik`, data fra `admin_koncepter()`): scoreboard (1/2/3 point for en
grøn/gul/rød opgave; samme opgave i flere koncepter tæller én gang; kun mentorer ser det), løste opgaver pr. felt, og pr.
opgave: løst, prøvet, hint, indsendt løsning og feedback. Klik på en indsendt løsning for at åbne den i Besvarelser.
Ugeopgaver (1. runde) er skjult i menuen, men findes på `#admin/ugeopgaver`. Test: `test/koncepter.test.mjs`.

## Koncepter: videoer med undertekster, musik og kommentarer
Fanen Koncepter viser videoerne, og konceptets opgaver ligger rundt om afspilleren. Alle elever ser alle synlige videoer; opgaverne følger de samme låse som i Træet.
- **Første gang:** kør `supabase/schema.sql` i SQL Editor **før** push (tabellerne `k_videoer` og `k_video_kommentarer`, bucket `koncept_video`).
- **Læg en video op:** Admin → Videoer → Ny video. Store filer (OBS) komprimeres i browseren først; Supabase Free tager højst 50 MB pr. fil. Nye videoer er skjult, til man trykker "Vis for elever".
- **Undertekster:** `uv run --no-project --with faster-whisper tools/undertekster.py video.mp4 --ord "fagord i videoen"` laver en `.vtt`. Læs den igennem, og vælg den i formularen.
- **Musik:** `web/public/musik` og `web/src/koncepter/musik.ts`. Kun musik, vi må bruge (nu otte stykker fra Goldberg-variationerne, CC0, og Scott Buckley, CC BY 4.0). En ny video får det Goldberg-stykke, færrest videoer bruger; det kan ændres i formularen. Nye filer gøres lave (-36 LUFS), se `musik.ts`. Krediteringen under afspilleren skal blive stående.
- **Kommentarer:** "Anonymt" kan kun læses af mentorer, og databasen gemmer ikke, hvem der skrev. "Med navn" kan læses af alle på siden.
- **Visninger:** Admin → Videoer viser, hvor mange elever der har set hver video (mindst 80 % afspillet; spoling tæller ikke) og startet den. Løsningsvideoerne i Træet tæller med, mentorer gør ikke. Tallene ligger i `k_video_visninger` og tæller fra den dag, `schema.sql` er kørt.
- **Trafik:** Supabase Free har 5 GB om måneden. En video på 12 min fylder ca. 15-25 MB.
- Test: `cd test && node kvideo.test.mjs`

## Google Kalender: gruppernes møder

Edge Function `kalender` (`supabase/functions/kalender`, deployet uden JWT-tjek) giver alle valgte mødetider som JSON
(eller iCalendar med `?format=ics`) ud fra `kalender_feed()` i schema.sql. Kun gruppenavn, mødenummer, tid og antal elever.
Apps Script-projektet **Mentorgruppen kalender** (`tools/google_kalender.gs`, på mentorens Google-konto) henter feedet
hvert 10. minut og opretter, flytter og sletter møderne i kontoens standardkalender (mærket med mødets id; andre
begivenheder røres ikke). Opsætning: indsæt koden, kør `installTrigger` én gang og giv adgang. Andre mentorer kan gøre det
samme på deres egen konto, eller abonnere på `…/functions/v1/kalender?format=ics` (Google opdaterer det langsomt).
