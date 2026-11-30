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
export type R2Problem = { id: string; topic: Topic; nr: number; source: string; text: string; figure: string | null; opens_at: string };
export type R2Submission = {
  id: number; problem_id: string; images: string[]; note: string | null; created_at: string;
  verdict: Verdict | null; feedback: string | null; reviewed_by: string | null; reviewed_at: string | null; seen_at: string | null;
};
export type AdminR2Submission = R2Submission & { user_id: string; name: string | null; email: string };
export type AdminR2Problem = Omit<R2Problem, 'opens_at'> & { answer: string | null; idea: string | null };
export type AdminR2 = { problems: AdminR2Problem[]; submissions: AdminR2Submission[] };
export type StorageUse = { files: number; bytes: number };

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
  r2Submit(problem: string, images: Blob[], note: string): Promise<void>; // uploader billederne (JPEG) og indsender
  r2Withdraw(id: number): Promise<void>;
  r2Seen(problem: string): Promise<void>;
  imageUrls(paths: string[]): Promise<Record<string, string>>; // midlertidige links til billederne
  adminR2(): Promise<AdminR2>;
  adminR2Storage(): Promise<StorageUse>;
  adminR2Feedback(id: number, verdict: Verdict, feedback: string): Promise<void>;
  adminR2Delete(id: number): Promise<void>;
  applyInfo(): Promise<ApplyInfo>; // virker uden login
  apply(form: ApplyForm): Promise<ApplyResult>; // virker uden login
  adminApply(): Promise<AdminApply>;
  adminApplySettings(s: ApplySettings): Promise<void>;
  adminSendAcceptance(ids: number[] | null): Promise<number>; // null: alle, der mangler mailen
  adminApplicationDelete(id: number): Promise<void>;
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
      const { data, error } = await sb.from('r2_problems').select('*').order('topic').order('nr');
      fail(error);
      return data ?? [];
    },
    async r2Mine() {
      const { data, error } = await sb.from('r2_submissions').select('*').order('created_at');
      fail(error);
      return data ?? [];
    },
    async r2Submit(problem, images, note) {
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
        const { error } = await sb.rpc('r2_submit', { p_problem: problem, p_images: paths, p_note: note });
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
