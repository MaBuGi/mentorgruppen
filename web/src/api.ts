// Alt hjemmesiden henter og sender, samlet ét sted. Den rigtige udgave taler med Supabase;
// `npm run dev:mock` bruger i stedet mock.ts (samme schema.sql i en Postgres i browseren).
import { createClient } from '@supabase/supabase-js';

export type Week = { id: number; topic: string; title: string; opens_at: string };
export type Problem = { id: string; week_id: number; nr: number; source: string; text: string; opts: string[]; figure: string | null };
export type Attempt = { problem_id: string; letter: string; correct: boolean; points: number; created_at: string; by?: string | null };
export type SubmitResult = { correct: boolean; points: number; wrong_left: number };
export type ScoreRow = { name: string; points: number; rank: number; pos: number; me: boolean; members?: number; series: { t: string; p: number }[] };
// frozen: de sidste minutter før slut (og efter, indtil resultatet vises). hidden: rækkerne er skjult for den, der spørger.
export type Scoreboard = { participants: number; rows: ScoreRow[]; frozen?: boolean; hidden?: boolean };
export type AdminCell = { letters: string; points: number; solved: boolean };
export type AdminUser = {
  email: string; name: string | null; joined: string; last_login: string | null;
  points: number; total: number; last_activity: string | null; cells: Record<string, AdminCell>;
};
export type AdminProgress = { problems: { id: string; nr: number; source: string; answer: string }[]; users: AdminUser[] };
// hasPassword: eleven har valgt en adgangskode (gemt i user_metadata), så de kan logge ind uden kode på mail.
export type User = { id: string; email: string; hasPassword: boolean };

// Konkurrence (hold). Et svar fra ét medlem gælder for hele holdet.
export type Contest = { id: number; title: string; opens_at: string; closes_at: string | null; freeze_minutes: number; revealed: boolean };
export type ContestProblem = { id: string; contest_id: number; nr: number; topic: string; source: string; text: string; opts: string[]; figure: string | null };
export type TeamInfo = { id: number; name: string; members: string[]; mine: boolean };
export type MyTeam = { id: number; name: string; members: { name: string; me: boolean }[]; attempts: Attempt[] };
export type AdminTeam = {
  id: number; name: string; members: { name: string | null; email: string }[];
  points: number; last_activity: string | null; cells: Record<string, AdminCell>;
};
export type AdminContest = {
  problems: { id: string; nr: number; topic: string; source: string; answer: string }[];
  teams: AdminTeam[]; unassigned: { name: string; email: string }[];
};

// Runde 2: åbne opgaver; løsningen indsendes som billeder (Storage-bucket 'runde2'), og en admin giver feedback.
export type Topic = 'algebra' | 'kombinatorik' | 'talteori' | 'geometri';
export type Verdict = 'loest' | 'delvis' | 'ikke';
export type Niveau = '1-2' | '3' | '4-5'; // sværhedsgrad som GM 2. runde opg. 1–2 / 3 / 4–5
export type R2Problem = {
  id: string; topic: Topic; nr: number; source: string; text: string; figure: string | null; opens_at: string;
  concept: string | null; numeric: boolean; niveau: Niveau | null; // concept sat = koncept-opgave (træet)
  klip: number; // antal klip i den animerede gennemgang (loesning_01.mp4 …), 0 = ingen
  svartype: 'tal' | 'udtryk' | 'loesninger'; form: string | null; // se koncepter/udtryk.ts
};
// Elevens status for én koncept-opgave (koncept_status()).
export type KStatus = {
  problem_id: string; concept: string; solved: boolean; pending: boolean; wrong: number; hint: boolean; has_hint: boolean;
  opened_at: string | null; unlocked: boolean;
  ens_fra?: string | null; // samme opgave er allerede løst et andet sted i træet (den opgaves id)
};
// Koncepter-videoerne (Admin → Videoer). fil og miniature er stier i bucket 'koncept_video'.
export type KVideo = {
  id: number; koncept: string; titel: string; beskrivelse: string | null; fil: string; miniature: string | null; varighed: number;
  undertekster: string | null; // WebVTT
  musik: string | null;        // id i koncepter/musik.ts
  opgaver: string[];           // opgaverne rundt om videoen (højst 8); tom = de første
  loeser: string[];            // opgaverne, videoen er løsningen på: "Se video løsning" under dem i træet
  nr: number; synlig: boolean; oprettet: string;
};
export type KVideoKommentar = { id: string; tekst: string; oprettet: string; anonym: boolean; navn: string | null; min: boolean };
// Antal elever pr. video (mentorer tæller ikke med). faerdig = har afspillet mindst 80 %.
export type KVideoVisninger = { video_id: number; startet: number; faerdig: number };
export type KCheck = { rigtig: boolean; unlocked: boolean };
// Admin → Overblik og Træningsplaner: alle elevers mål og fremdrift i koncept-opgaverne. subs = nyeste løsning pr. opgave.
// ens: samme værdi = samme opgave i flere koncepter.
export type AdminKUser = {
  user_id: string; has_account: boolean; name: string | null; email: string; goal: Niveau | null; // user_id: 'ansoegning-<id>' uden konto
  solved: string[]; pending: string[]; tries: number; hints: number; last_activity: string | null;
  tries_koncept?: Record<string, number>; // forsøg pr. koncept (mangler, hvis databasen har en ældre admin_koncepter)
  application_id: number; hint_ids: string[]; tried: string[]; // tried = mindst ét forkert svar
  subs: { id: number; problem_id: string; verdict: Verdict | null; reviewed_at: string | null }[];
};
export type AdminKoncepter = {
  problems: { id: string; concept: string; niveau: Niveau | null; nr: number; numeric: boolean; ens: string | null }[];
  users: AdminKUser[];
};
export type R2Submission = {
  id: number; problem_id: string; images: string[]; note: string | null; created_at: string;
  tex: string | null; // skrevet af eleven som LaTeX på siden (images er så evt. figurer)
  verdict: Verdict | null; feedback: string | null; reviewed_by: string | null; reviewed_at: string | null; seen_at: string | null;
};
export type LatexMeta = { model: string; pages?: number; input_tokens: number; output_tokens: number; cost_usd: number; at?: string };
export type AdminR2Submission = R2Submission & {
  user_id: string; name: string | null; email: string; latex: string | null; latex_meta: LatexMeta | null;
  latex_queue: LatexQueue | null; // i kø til LaTeX-workeren
  hint_at: string | null; // eleven har brugt hint til opgaven (første gang)
};
export type R2VideoKind = 'opgave' | 'loesning' | `loesning_${string}`; // loesning_01 …: klip i en gennemgang
// Koncept-videoerne på GitHub Pages (repo MaBuGi/mentorgruppen-media); samme domæne som siden.
const MEDIA_URL = 'https://mabugi.github.io/mentorgruppen-media';
// Opgave-id -> mappe i bucket 'r2_media': 'r2/2023-24/runde2-1' -> '2023-24_runde2-1'.
export const r2Slug = (problemId: string) => problemId.replace(/^r2\//, '').replace('/', '_');
export type AdminR2Problem = Omit<R2Problem, 'opens_at' | 'numeric'> & { answer: string | null; idea: string | null; tal: string | null };
export type AdminR2 = { problems: AdminR2Problem[]; submissions: AdminR2Submission[] };
export type StorageUse = { files: number; bytes: number };
export type AiUsage = { conversions: number; input_tokens: number; output_tokens: number; cost_usd: number };
// LaTeX laves af LaTeX-workeren (tools/latex_worker.mjs: Claude Code på en mentors PC). worker_seen: hvornår den sidst spurgte.
export type LatexQueue = { requested_at: string; error: string | null; claimed_at?: string | null; worker_seen: string | null };

// Holdet: 'admin' kan alt; 'assistent' har admin-adgang (ser alt, retter), men styrer ikke holdet.
// topics: de emner, man retter (null = alle). notify: mail ved hver ny Runde 2-løsning i ens emner.
export type Role = 'admin' | 'assistent';
export type Staff = { role: Role; topics: Topic[] | null; notify: boolean };
export type StaffMember = Staff & { email: string; name: string | null; me: boolean };
// Alpha-testere: almindelige elever, der må se hele siden, mens den ellers kun viser ansøgningen (ONLY_APPLY).
export type AlphaMember = { email: string; name: string | null; added_at: string };

// Ansøgning til Runde 2-træningen (offentlig formular, siden #ansog). Optagelsesmailen sendes af Apps Script.
export const GRADES = ['7. klasse', '8. klasse', '9. klasse', '10. klasse', '1. g', '2. g', '3. g', 'Andet'] as const;
export const GOALS = ['Løse opgave 1-2', 'Løse opgave 3', 'Løse opgave 4-5'] as const;
export type ApplyInfo = { open: boolean; deadline: string | null; intro: string | null; count: number };
export type ApplyForm = { name: string; email: string; school: string; grade: string; parent_email: string; goal: string };
// goal er null for ansøgninger fra før feltet fandtes.
export type ApplyResult = { status: 'new' | 'exists'; mail: boolean };
export type ApplySettings = { open: boolean; deadline: string | null; intro: string | null; auto_accept: boolean };
export type Application = Omit<ApplyForm, 'goal'> & {
  goal: string | null;
  id: number; created_at: string; mail_requested_at: string | null; mail_sent_at: string | null; mail_error: string | null;
};
export type AdminApply = { settings: ApplySettings; applications: Application[] };
// Tider i juleferien (Min side → Mine tider). fra/til er minutter efter midnat; alt, der ikke er markeret, er ledigt.
export type Tidsrum = { fra: number; til: number; note?: string | null };
export type DagTider = { hele?: boolean; tider?: Tidsrum[] };
export type Dage = Record<string, DagTider>; // nøgle: 'YYYY-MM-DD'
export type MineTider = { dage: Dage; bemaerkning: string | null; updated_at: string | null; maa: boolean };
export type AdminTider = { id: number; name: string; email: string; grade: string; goal: string | null; dage: Dage;
  bemaerkning: string | null; updated_at: string | null }[];

// Grupper (Admin → Grupper). medlemmer = ansøgningernes id; moeder = {"1": "2026-12-21T19:00", …}.
// Min side: elevens egen gruppe (gruppe null: ikke i en gruppe endnu). De andre vises som "Fornavn E.".
export type MinGruppe = { ansoegt: boolean;
  gruppe: { navn: string; moeder: Partial<Record<'1' | '2' | '3', string>>; medlemmer: { navn: string; mig: boolean }[] } | null };
// trods1..3 = de elever (ansøgningernes id), som mentoren har valgt mødet på trods af, at de ikke kan.
export type Gruppe = { id: number; navn: string; moeder: Partial<Record<'1' | '2' | '3', string> & Record<'trods1' | 'trods2' | 'trods3', number[]>>;
  note: string | null; medlemmer: number[] };
// Lektier (Admin → Emner til grupper): gruppens koncepter til næste gang. moede = hvilket af gruppens møder de er til.
export type Lektie = { gruppe_id: number; koncepter: string[]; besked: string | null; moede: '1' | '2' | '3' | null; oprettet: string; rettet: string | null };
// Klokken. lektier: elevens egen gruppe, nyeste først (aktiv = de nuværende). feedback.ny = antal opgaver med feedback,
// eleven ikke har set, siden Min side sidst blev åbnet; fra = den første af dem.
export type NotifLektie = { id: number; koncepter: string[]; besked: string | null; aktiv: boolean; oprettet: string; moede_tid: string | null };
// Beskeder fra mentorerne (Admin → Notifikationer). link = adressen efter # (fx 'koncept/delelighed').
export type Besked = { titel: string; tekst: string | null; link: string | null };
export type NotifBesked = Besked & { id: number; oprettet: string };
export type Notifikationer = { aabnet_at: string | null; lektier: NotifLektie[]; beskeder?: NotifBesked[];
  test?: { oprettet: string; moede_tid: string | null } | null; // påmindelse om Regneteknik-testen, til den er afleveret
  feedback: { ny: number; fra: string | null; seneste: string | null } };
// Oversigten i Admin → Notifikationer. set = eleven har åbnet klokken, efter notifikationen kom; konto = har logget ind.
export type NotifModtager = { id: number; navn: string; gruppe: string | null; konto: boolean; set: boolean };
export type AdminNotif = { type: 'besked' | 'loes' | 'test'; id: number; titel: string | null; tekst: string | null; link: string | null;
  koncepter: string[] | null; gruppe: string | null; moede_tid: string | null; aktiv: boolean; oprettet: string; afsender: string | null;
  modtagere: NotifModtager[] };
// Udbakken: personlige mails (fx mødetider), som siden laver færdige, og som Apps Script sender. application_id null = test.
export type UdbakkeMail = { application_id: number | null; emne: string; html: string; tekst: string };
export type UdbakkeStatus = { id: number; application_id: number | null; til: string; cc: string | null; oprettet: string;
  sendt_at: string | null; fejl: string | null };
// Admin → Regneteknik: afleverede sæt i Regneteknik-testen; opg = [udfald, svar] pr. opgave.
export type AdminRtest = {
  forsoeg: { email: string; navn: string | null; saet: string; afleveret: string; opg: ['rigtig' | 'forkert' | 'blank', string | null][] }[];
  mangler: { navn: string; email: string }[];
};

export interface Api {
  mock: boolean;
  currentUser(): Promise<User | null>;
  onAuthChange(cb: (u: User | null) => void): () => void;
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  signInWithPassword(email: string, password: string): Promise<void>;
  setPassword(password: string): Promise<void>; // kræver, at man er logget ind
  signOut(): Promise<void>;
  getProfile(): Promise<string | null>;
  saveProfile(name: string): Promise<void>;
  weeks(): Promise<Week[]>;
  problems(week: number): Promise<Problem[]>;
  attempts(): Promise<Attempt[]>; // alle deltagerens egne forsøg, på tværs af uger
  submit(problem: string, letter: string): Promise<SubmitResult>;
  scoreboard(week: number | null): Promise<Scoreboard>;
  isAdmin(): Promise<boolean>;
  myStaff(): Promise<Staff | null>; // egen rolle, eller null for elever
  adminStaff(): Promise<StaffMember[]>;
  adminSetStaff(email: string, role: Role, topics: Topic[] | null, notify: boolean | null): Promise<void>;
  adminRemoveStaff(email: string): Promise<void>;
  isAlpha(): Promise<boolean>;
  adminAlpha(): Promise<AlphaMember[]>; // kun admins
  adminSetAlpha(email: string, on: boolean): Promise<void>; // kun admins
  staffSetNotify(notify: boolean): Promise<void>;
  adminProgress(week: number): Promise<AdminProgress>;
  contests(): Promise<Contest[]>;
  contestProblems(contest: number): Promise<ContestProblem[]>; // tom før opens_at
  teams(contest: number): Promise<TeamInfo[]>;
  myTeam(contest: number): Promise<MyTeam | null>;
  createTeam(contest: number, name: string): Promise<void>;
  joinTeam(team: number): Promise<void>;
  contestSubmit(problem: string, letter: string): Promise<SubmitResult>;
  teamScoreboard(contest: number): Promise<Scoreboard>;
  revealContest(contest: number, revealed: boolean): Promise<void>;
  adminContest(contest: number): Promise<AdminContest>;
  r2Problems(): Promise<R2Problem[]>;
  r2Mine(): Promise<R2Submission[]>; // egne indsendelser, ældste først
  r2Submit(problem: string, images: Blob[], note: string, tex?: string): Promise<void>; // uploader billederne (JPEG) og indsender; tex: løsningen som LaTeX
  r2Withdraw(id: number): Promise<void>;
  r2Seen(problem: string): Promise<void>;
  imageUrls(paths: string[]): Promise<Record<string, string>>; // midlertidige links til billederne
  r2Hint(problem: string): Promise<string>; // opgavens idé (HTML); logges, så mentoren kan se det
  r2Video(problem: string, kind: R2VideoKind): Promise<string | null>; // signeret link, eller null (ingen adgang/ingen video)
  kVideo(path: string): Promise<string | null>; // koncept-video i r2_media, fx 'koncept/pascal/del1.mp4'
  kVideoer(): Promise<KVideo[]>; // eleverne får kun de synlige
  kVideoFil(sti: string): Promise<string | null>; // midlertidigt link til video eller miniature
  kVideoKommentarer(video: number): Promise<KVideoKommentar[]>; // nyeste først; de anonyme får kun mentorer
  kVideoKommenter(video: number, tekst: string, anonym: boolean): Promise<void>;
  kVideoKommentarSlet(id: string): Promise<void>;
  kVideoVisning(video: number, dele: number): Promise<void>; // dele: 10 bit, én pr. afspillet tiendedel
  adminKVideoVisninger(): Promise<KVideoVisninger[]>; // kun videoer, nogen har startet
  adminKVideoUpload(sti: string, fil: Blob): Promise<void>;
  adminKVideoGem(id: number | null, v: Omit<KVideo, 'id' | 'oprettet'>): Promise<number>;
  adminKVideoSletFiler(stier: string[]): Promise<void>;
  adminKVideoSlet(id: number): Promise<void>; // også filerne og kommentarerne
  adminKoncepter(): Promise<AdminKoncepter>;
  mitMaal(): Promise<Niveau | null>; // målet fra ansøgningen (opg. 1–2, 3 eller 4–5), eller null
  kStatus(): Promise<KStatus[]>; // koncept-opgaverne: egen status
  kOpen(problem: string): Promise<void>; // første åbning (tidsgrænsen for løsningen)
  kCheck(problem: string, svar: string, vaerdier?: unknown): Promise<KCheck>; // talsvar, eller udtryk/løsninger regnet ud i testpunkterne
  kLoesning(problem: string): Promise<string | null>; // løsningen (HTML), fejler før den er låst op
  adminR2(): Promise<AdminR2>;
  adminR2Storage(): Promise<StorageUse>;
  adminR2Feedback(id: number, verdict: Verdict, feedback: string): Promise<void>;
  adminR2Delete(id: number): Promise<void>;
  adminR2Latex(id: number, images: string[]): Promise<LatexQueue>; // sæt i kø til LaTeX-workeren
  adminR2SaveLatex(id: number, latex: string): Promise<void>; // efter rettelse i hånden
  adminR2AiUsage(): Promise<AiUsage>;
  applyInfo(): Promise<ApplyInfo>; // virker uden login
  apply(form: ApplyForm): Promise<ApplyResult>; // virker uden login
  adminApply(): Promise<AdminApply>;
  adminApplySettings(s: ApplySettings): Promise<void>;
  adminSendAcceptance(ids: number[] | null): Promise<number>; // null: alle, der mangler mailen
  adminApplicationDelete(id: number): Promise<void>;
  mineTider(): Promise<MineTider>;
  gemTider(dage: Dage, bemaerkning: string): Promise<string>; // returnerer updated_at
  minGruppe(): Promise<MinGruppe>;
  adminTider(): Promise<AdminTider>;
  adminGrupper(): Promise<Gruppe[]>;
  adminGruppeNy(navn: string): Promise<number>;
  adminGruppeGem(g: Gruppe): Promise<void>;
  adminGruppeSlet(id: number): Promise<void>;
  adminGruppeFlyt(application: number, gruppe: number | null): Promise<void>;
  adminLektier(): Promise<Lektie[]>;
  adminLektieGem(l: Pick<Lektie, 'gruppe_id' | 'koncepter' | 'besked' | 'moede'>, givBesked: boolean): Promise<void>; // false: ret i stilhed
  adminLektieFjern(gruppe: number): Promise<void>;
  adminNotifikationer(): Promise<AdminNotif[]>;
  adminBeskedSend(b: Besked, modtagere: number[]): Promise<void>; // modtagere = ansøgningernes id
  adminBeskedSlet(id: number): Promise<void>;
  notifikationer(): Promise<Notifikationer>;
  notifSet(feedback: boolean): Promise<void>; // false: klokken er åbnet, true: eleven har set sin feedback
  adminRtest(): Promise<AdminRtest>;
  adminUdbakkeSend(slags: string, mails: UdbakkeMail[], kopi: boolean): Promise<number>; // kopi: til forælderen
  adminUdbakke(slags: string): Promise<UdbakkeStatus[]>;
}

// Beder Apps Script om at sende mailkøen nu (ellers sker det ved næste tidsudløser, inden for et minut).
// Kaldet er ufarligt: scriptet sender kun det, der står i kø. VITE_MAIL_URL er web-app-adressen fra Apps Script.
function kickMail() {
  const url = import.meta.env.VITE_MAIL_URL as string | undefined;
  if (url) fetch(url, { mode: 'no-cors' }).catch(() => {});
}

function fail(error: { message: string; code?: string } | null): void {
  if (!error) return;
  if (error.code === '23505') throw new Error('Det navn er taget. Vælg et andet.');
  throw new Error(error.message);
}

export function supabaseApi(url: string, key: string): Api {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  const bucket = () => sb.storage.from('runde2');
  const signed = new Map<string, { url: string; until: number }>();
  const videos = new Map<string, { url: string; until: number }>();
  const toUser = (u: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null | undefined): User | null =>
    (u ? { id: u.id, email: u.email ?? '', hasPassword: u.user_metadata?.has_password === true } : null);
  return {
    mock: false,
    async currentUser() {
      const { data } = await sb.auth.getSession();
      return toUser(data.session?.user);
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => cb(toUser(s?.user)));
      return () => data.subscription.unsubscribe();
    },
    async sendCode(email) {
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
      fail(error);
    },
    async verifyCode(email, code) {
      const { error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' });
      fail(error);
    },
    async signInWithPassword(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      fail(error);
    },
    async setPassword(password) {
      const { error } = await sb.auth.updateUser({ password, data: { has_password: true } });
      fail(error);
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async getProfile() {
      const { data, error } = await sb.from('profiles').select('display_name').maybeSingle();
      fail(error);
      return data?.display_name ?? null;
    },
    async saveProfile(name) {
      const { data: s } = await sb.auth.getSession();
      const { error } = await sb.from('profiles').upsert({ user_id: s.session!.user.id, display_name: name.trim() });
      fail(error);
    },
    async weeks() {
      const { data, error } = await sb.from('weeks').select('*').order('id');
      fail(error);
      return data ?? [];
    },
    async problems(week) {
      const { data, error } = await sb.from('problems').select('*').eq('week_id', week).order('nr');
      fail(error);
      return data ?? [];
    },
    async attempts() {
      const { data, error } = await sb.from('attempts').select('problem_id, letter, correct, points, created_at').order('created_at');
      fail(error);
      return data ?? [];
    },
    async submit(problem, letter) {
      const { data, error } = await sb.rpc('submit_answer', { p_problem: problem, p_letter: letter });
      fail(error);
      return data as SubmitResult;
    },
    async scoreboard(week) {
      const { data, error } = await sb.rpc('scoreboard', { p_week: week });
      fail(error);
      return (data as Scoreboard) ?? { participants: 0, rows: [] };
    },
    async isAdmin() {
      const { data } = await sb.rpc('is_admin');
      return data === true;
    },
    async myStaff() {
      const { data, error } = await sb.rpc('my_staff');
      fail(error);
      return (data as Staff) ?? null;
    },
    async adminStaff() {
      const { data, error } = await sb.rpc('admin_staff');
      fail(error);
      return (data as StaffMember[]) ?? [];
    },
    async adminSetStaff(email, role, topics, notify) {
      const { error } = await sb.rpc('admin_set_staff', { p_email: email, p_role: role, p_topics: topics, p_notify: notify });
      fail(error);
    },
    async adminRemoveStaff(email) {
      const { error } = await sb.rpc('admin_remove_staff', { p_email: email });
      fail(error);
    },
    async isAlpha() {
      const { data, error } = await sb.rpc('is_alpha');
      fail(error);
      return data === true;
    },
    async adminAlpha() {
      const { data, error } = await sb.rpc('admin_alpha');
      fail(error);
      return (data as AlphaMember[]) ?? [];
    },
    async adminSetAlpha(email, on) {
      const { error } = await sb.rpc('admin_set_alpha', { p_email: email, p_on: on });
      fail(error);
    },
    async staffSetNotify(notify) {
      const { error } = await sb.rpc('staff_set_notify', { p_notify: notify });
      fail(error);
    },
    async adminProgress(week) {
      const { data, error } = await sb.rpc('admin_progress', { p_week: week });
      fail(error);
      return data as AdminProgress;
    },
    async contests() {
      const { data, error } = await sb.from('contests').select('*').order('id');
      fail(error);
      return data ?? [];
    },
    async contestProblems(contest) {
      const { data, error } = await sb.from('contest_problems').select('*').eq('contest_id', contest).order('nr');
      fail(error);
      return data ?? [];
    },
    async teams(contest) {
      const { data, error } = await sb.rpc('contest_teams', { p_contest: contest });
      fail(error);
      return (data as TeamInfo[]) ?? [];
    },
    async myTeam(contest) {
      const { data, error } = await sb.rpc('my_team', { p_contest: contest });
      fail(error);
      return (data as MyTeam) ?? null;
    },
    async createTeam(contest, name) {
      const { error } = await sb.rpc('create_team', { p_contest: contest, p_name: name });
      fail(error);
    },
    async joinTeam(team) {
      const { error } = await sb.rpc('join_team', { p_team: team });
      fail(error);
    },
    async contestSubmit(problem, letter) {
      const { data, error } = await sb.rpc('contest_submit', { p_problem: problem, p_letter: letter });
      fail(error);
      return data as SubmitResult;
    },
    async teamScoreboard(contest) {
      const { data, error } = await sb.rpc('team_scoreboard', { p_contest: contest });
      fail(error);
      return (data as Scoreboard) ?? { participants: 0, rows: [] };
    },
    async revealContest(contest, revealed) {
      const { error } = await sb.rpc('reveal_contest', { p_contest: contest, p_revealed: revealed });
      fail(error);
    },
    async adminContest(contest) {
      const { data, error } = await sb.rpc('admin_contest', { p_contest: contest });
      fail(error);
      return data as AdminContest;
    },
    async r2Problems() {
      // Supabase giver højst 1000 rækker ad gangen, og der er flere opgaver end det: hent dem side for side.
      const alle: R2Problem[] = [];
      for (;;) {
        const { data, error } = await sb.from('r2_problems').select('*').order('topic').order('nr').order('id').range(alle.length, alle.length + 999);
        fail(error);
        alle.push(...(data ?? []));
        if ((data?.length ?? 0) < 1000) return alle;
      }
    },
    async r2Mine() {
      const { data, error } = await sb.from('r2_submissions').select('*').order('created_at');
      fail(error);
      return data ?? [];
    },
    async r2Submit(problem, images, note, tex) {
      const { data: s } = await sb.auth.getSession();
      const uid = s.session?.user.id;
      if (!uid) throw new Error('Du er ikke logget ind.');
      const paths: string[] = [];
      try {
        for (const img of images) {
          const path = `${uid}/${crypto.randomUUID()}.jpg`;
          const { error } = await bucket().upload(path, img, { contentType: 'image/jpeg', upsert: false });
          if (error) throw new Error(`Upload fejlede: ${error.message}`);
          paths.push(path);
        }
        const { error } = await sb.rpc('r2_submit', { p_problem: problem, p_images: paths, p_note: note, ...(tex ? { p_tex: tex } : {}) });
        fail(error);
      } catch (e) {
        if (paths.length) await bucket().remove(paths); // ingen forældreløse filer
        throw e;
      }
    },
    async r2Withdraw(id) {
      const { data, error } = await sb.rpc('r2_withdraw', { p_id: id });
      fail(error);
      if ((data as string[])?.length) await bucket().remove(data as string[]);
    },
    async r2Seen(problem) {
      const { error } = await sb.rpc('r2_seen', { p_problem: problem });
      fail(error);
    },
    async imageUrls(paths) {
      // Signerede links gemmes i 50 min., så browseren kan genbruge billedet fra sin cache (sparer båndbredde).
      const now = Date.now();
      const missing = paths.filter((p) => !(signed.get(p)?.until! > now));
      if (missing.length) {
        const { data, error } = await bucket().createSignedUrls(missing, 3600);
        if (error) throw new Error(error.message);
        for (const d of data ?? []) if (d.signedUrl && d.path) signed.set(d.path, { url: d.signedUrl, until: now + 50 * 60e3 });
      }
      return Object.fromEntries(paths.filter((p) => signed.has(p)).map((p) => [p, signed.get(p)!.url]));
    },
    async r2Hint(problem) {
      const { data, error } = await sb.rpc('r2_hint', { p_problem: problem });
      fail(error);
      return data as string;
    },
    async r2Video(problem, kind) {
      // Signeringen går gennem RLS-policyen r2_media_read: ingen adgang (eller ingen fil) giver en fejl -> null.
      const path = `${r2Slug(problem)}/${kind}.mp4`;
      const hit = videos.get(path);
      if (hit && hit.until > Date.now()) return hit.url;
      const { data, error } = await sb.storage.from('r2_media').createSignedUrl(path, 3600);
      if (error || !data?.signedUrl) return null;
      videos.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60e3 });
      return data.signedUrl;
    },
    async kVideo(path) {
      // Koncept-videoerne (åbne for alle indloggede) ligger på GitHub Pages, ikke i Supabase: Supabase Free har kun
      // 5 GB udgående trafik om måneden. Læg dem dér med tools/publish_koncept_media.py. Løsningsvideoerne bliver
      // i Supabase (låst). En manglende video giver null ("kommer snart"), ligesom før.
      if (path.startsWith('koncept/')) {
        const url = `${MEDIA_URL}/${path}`;
        const ok = await fetch(url, { method: 'HEAD' }).then((r) => r.ok, () => false);
        return ok ? url : null;
      }
      const hit = videos.get(path);
      if (hit && hit.until > Date.now()) return hit.url;
      const { data, error } = await sb.storage.from('r2_media').createSignedUrl(path, 3600);
      if (error || !data?.signedUrl) return null;
      videos.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60e3 });
      return data.signedUrl;
    },
    async kVideoer() {
      const { data, error } = await sb.from('k_videoer').select('*');
      fail(error);
      return data ?? [];
    },
    async kVideoFil(sti) {
      const noegle = `koncept_video:${sti}`;
      const hit = videos.get(noegle);
      if (hit && hit.until > Date.now()) return hit.url;
      const { data, error } = await sb.storage.from('koncept_video').createSignedUrl(sti, 6 * 3600);
      if (error || !data?.signedUrl) return null;
      videos.set(noegle, { url: data.signedUrl, until: Date.now() + 3 * 3600e3 }); // mindst 3 timer tilbage at se videoen i
      return data.signedUrl;
    },
    async kVideoKommentarer(video) {
      const { data, error } = await sb.rpc('kvideo_kommentarer', { p_video: video });
      fail(error);
      return data as KVideoKommentar[];
    },
    async kVideoKommenter(video, tekst, anonym) {
      const { error } = await sb.rpc('kvideo_kommenter', { p_video: video, p_tekst: tekst, p_anonym: anonym });
      fail(error);
    },
    async kVideoKommentarSlet(id) {
      const { error } = await sb.rpc('kvideo_kommentar_slet', { p_id: id });
      fail(error);
    },
    async kVideoVisning(video, dele) {
      const { error } = await sb.rpc('kvideo_visning', { p_video: video, p_dele: dele });
      fail(error);
    },
    async adminKVideoVisninger() {
      const { data, error } = await sb.rpc('admin_kvideo_visninger');
      fail(error);
      return data as KVideoVisninger[];
    },
    async adminKVideoUpload(sti, fil) {
      const { error } = await sb.storage.from('koncept_video').upload(sti, fil, { contentType: fil.type, cacheControl: '31536000', upsert: false });
      if (error) throw new Error(`Upload fejlede: ${error.message}`);
    },
    async adminKVideoGem(id, v) {
      const { data, error } = await sb.rpc('admin_kvideo_gem', { p_id: id, p: v });
      fail(error);
      return data as number;
    },
    async adminKVideoSletFiler(stier) {
      if (!stier.length) return;
      const { error } = await sb.storage.from('koncept_video').remove(stier);
      fail(error);
    },
    async adminKVideoSlet(id) {
      const { data, error } = await sb.rpc('admin_kvideo_slet', { p_id: id });
      fail(error);
      const { error: e } = await sb.storage.from('koncept_video').remove(data as string[]);
      fail(e);
    },
    async adminKoncepter() {
      const { data, error } = await sb.rpc('admin_koncepter');
      fail(error);
      return data as AdminKoncepter;
    },
    async mineTider() {
      const { data, error } = await sb.rpc('mine_tider');
      fail(error);
      return data as MineTider;
    },
    async gemTider(dage, bemaerkning) {
      const { data, error } = await sb.rpc('gem_tider', { p_dage: dage, p_bemaerkning: bemaerkning });
      fail(error);
      return data as string;
    },
    async minGruppe() {
      const { data, error } = await sb.rpc('min_gruppe');
      fail(error);
      return data as MinGruppe;
    },
    async adminTider() {
      const { data, error } = await sb.rpc('admin_tider');
      fail(error);
      return (data as AdminTider) ?? [];
    },
    async adminGrupper() {
      const { data, error } = await sb.rpc('admin_grupper');
      fail(error);
      return ((data as Gruppe[]) ?? []).map((g) => ({ ...g, id: Number(g.id), medlemmer: g.medlemmer.map(Number) }));
    },
    async adminGruppeNy(navn) {
      const { data, error } = await sb.rpc('admin_gruppe_ny', { p_navn: navn });
      fail(error);
      return Number(data);
    },
    async adminGruppeGem(g) {
      fail((await sb.rpc('admin_gruppe_gem', { p_id: g.id, p_navn: g.navn, p_moeder: g.moeder, p_note: g.note ?? '' })).error);
    },
    async adminGruppeSlet(id) {
      fail((await sb.rpc('admin_gruppe_slet', { p_id: id })).error);
    },
    async adminGruppeFlyt(application, gruppe) {
      fail((await sb.rpc('admin_gruppe_flyt', { p_application: application, p_gruppe: gruppe })).error);
    },
    async adminLektier() {
      const { data, error } = await sb.rpc('admin_lektier');
      fail(error);
      return ((data as Lektie[]) ?? []).map((l) => ({ ...l, gruppe_id: Number(l.gruppe_id) }));
    },
    async adminLektieGem(l, givBesked) {
      fail((await sb.rpc('admin_lektie_gem', { p_gruppe: l.gruppe_id, p_koncepter: l.koncepter, p_besked: l.besked, p_moede: l.moede, p_giv_besked: givBesked })).error);
    },
    async adminLektieFjern(gruppe) {
      fail((await sb.rpc('admin_lektie_fjern', { p_gruppe: gruppe })).error);
    },
    async adminNotifikationer() {
      const { data, error } = await sb.rpc('admin_notifikationer');
      fail(error);
      return (data as AdminNotif[]) ?? [];
    },
    async adminBeskedSend(b, modtagere) {
      fail((await sb.rpc('admin_besked_send', { p_titel: b.titel, p_tekst: b.tekst, p_link: b.link, p_modtagere: modtagere })).error);
    },
    async adminBeskedSlet(id) {
      fail((await sb.rpc('admin_besked_slet', { p_id: id })).error);
    },
    async notifikationer() {
      const { data, error } = await sb.rpc('mine_notifikationer');
      fail(error);
      return data as Notifikationer;
    },
    async notifSet(feedback) {
      fail((await sb.rpc('notif_set', { p_feedback: feedback })).error);
    },
    async adminRtest() {
      const { data, error } = await sb.rpc('admin_rtest');
      fail(error);
      return data as AdminRtest;
    },
    async adminUdbakkeSend(slags, mails, kopi) {
      const { data, error } = await sb.rpc('admin_udbakke_send', { p_slags: slags, p_mails: mails, p_kopi: kopi });
      fail(error);
      kickMail();
      return Number(data);
    },
    async adminUdbakke(slags) {
      const { data, error } = await sb.rpc('admin_udbakke', { p_slags: slags });
      fail(error);
      return ((data as UdbakkeStatus[]) ?? []).map((u) => ({ ...u, id: Number(u.id), application_id: u.application_id === null ? null : Number(u.application_id) }));
    },
    async mitMaal() {
      const { data, error } = await sb.rpc('mit_maal');
      fail(error);
      return (data as Niveau) ?? null;
    },
    async kStatus() {
      const { data, error } = await sb.rpc('koncept_status');
      fail(error);
      return (data as KStatus[]) ?? [];
    },
    async kOpen(problem) {
      const { error } = await sb.rpc('r2_open', { p_problem: problem });
      fail(error);
    },
    async kCheck(problem, svar, vaerdier) {
      const { data, error } = await sb.rpc('r2_check', { p_problem: problem, p_svar: svar, p_vaerdier: vaerdier ?? null });
      fail(error);
      return data as KCheck;
    },
    async kLoesning(problem) {
      const { data, error } = await sb.rpc('r2_loesning', { p_problem: problem });
      fail(error);
      return (data as string) ?? null;
    },
    async adminR2() {
      const { data, error } = await sb.rpc('admin_r2');
      fail(error);
      return data as AdminR2;
    },
    async adminR2Storage() {
      const { data, error } = await sb.rpc('admin_r2_storage');
      fail(error);
      return data as StorageUse;
    },
    async adminR2Feedback(id, verdict, feedback) {
      const { error } = await sb.rpc('admin_r2_feedback', { p_id: id, p_verdict: verdict, p_feedback: feedback });
      fail(error);
    },
    async adminR2Delete(id) {
      const { data, error } = await sb.rpc('admin_r2_delete', { p_id: id });
      fail(error);
      if ((data as string[])?.length) await bucket().remove(data as string[]);
    },
    async adminR2Latex(id, images) {
      // Workeren har ingen adgang til bucket'en: den får signerede links (gyldige en uge, hvis PC'en er slukket).
      const { data: signed, error: e1 } = await bucket().createSignedUrls(images, 7 * 24 * 3600);
      if (e1 || !signed || signed.some((u) => !u.signedUrl)) throw new Error('Kunne ikke lave links til billederne.');
      const { data, error } = await sb.rpc('admin_r2_request_latex', { p_id: id, p_urls: signed.map((u) => u.signedUrl) });
      fail(error);
      return data as LatexQueue;
    },
    async adminR2SaveLatex(id, latex) {
      const { error } = await sb.rpc('admin_r2_save_latex', { p_id: id, p_latex: latex, p_meta: null });
      fail(error);
    },
    async adminR2AiUsage() {
      const { data, error } = await sb.rpc('admin_r2_ai_usage');
      fail(error);
      return data as AiUsage;
    },
    async applyInfo() {
      const { data, error } = await sb.rpc('apply_info');
      fail(error);
      return data as ApplyInfo;
    },
    async apply(f) {
      const { data, error } = await sb.rpc('apply', {
        p_name: f.name, p_email: f.email, p_school: f.school, p_grade: f.grade, p_parent_email: f.parent_email, p_goal: f.goal,
      });
      fail(error);
      const r = data as ApplyResult;
      if (r.mail) kickMail();
      return r;
    },
    async adminApply() {
      const { data, error } = await sb.rpc('admin_applications');
      fail(error);
      return data as AdminApply;
    },
    async adminApplySettings(st) {
      const { error } = await sb.rpc('admin_apply_settings', {
        p_open: st.open, p_deadline: st.deadline, p_intro: st.intro, p_auto_accept: st.auto_accept,
      });
      fail(error);
    },
    async adminSendAcceptance(ids) {
      const { data, error } = await sb.rpc('admin_send_acceptance', { p_ids: ids });
      fail(error);
      if (data) kickMail();
      return data as number;
    },
    async adminApplicationDelete(id) {
      const { error } = await sb.rpc('admin_application_delete', { p_id: id });
      fail(error);
    },
  };
}

// Kun én forbindelse pr. side (React StrictMode kører effekter to gange i udvikling).
let made: Promise<Api> | null = null;
export function makeApi(): Promise<Api> {
  return (made ??= create());
}

async function create(): Promise<Api> {
  if (import.meta.env.VITE_MOCK === '1') {
    const { mockApi } = await import('./mock');
    return mockApi();
  }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !key) throw new Error('VITE_SUPABASE_URL og VITE_SUPABASE_ANON_KEY mangler (se .env.example).');
  return supabaseApi(url, key);
}
