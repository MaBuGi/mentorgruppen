// Supabase Edge Function "latex": transskriberer billederne af en Runde 2-løsning til LaTeX med Claude.
//
// Kaldes fra Admin → Runde 2 (knappen "LaTeX") med { id, force? }. Kun admins/assistenter: rettigheden tjekkes af
// databasen (admin_r2_latex_job), og billederne hentes med kalderens egen adgang. Resultatet gemmes i
// r2_submissions.latex, så samme løsning aldrig koster tokens to gange (medmindre man trykker "Lav igen").
//
// Hemmeligheder (supabase secrets set ...): ANTHROPIC_API_KEY. Valgfrit: LATEX_MODEL (standard claude-opus-5-5).
// Nøglen ligger kun her på serveren, aldrig i browseren.
import Anthropic from 'npm:@anthropic-ai/sdk@1.4.0';
import { createClient } from 'npm:@supabase/supabase-js@2.75.0';

const MODEL = Deno.env.get('LATEX_MODEL') ?? 'claude-opus-5-5';
// USD pr. million tokens (input, output). Output inkluderer modellens tænkning.
const PRICE: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};

const SYSTEM = `Du transskriberer håndskrevne løsninger til matematikopgaver (dansk gymnasieniveau, olympiade) til LaTeX.
Skriv kun LaTeX-brødteksten: ingen preamble, ingen \\begin{document}, ingen kodeblok, ingen kommentarer fra dig.
Gengiv elevens tekst, sprog og struktur præcis som skrevet, også fejl: ret, fuldfør og forbedr intet.
Matematik i teksten skrives $...$, matematik på egen linje \\[...\\] (flere linjer: \\begin{aligned} inde i \\[...\\]).
Start hver ny side med linjen "% --- side N ---". Ulæselige steder: \\textbf{[ulæseligt]}. Tegninger: [Figur: kort beskrivelse].`;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const plain = (html: string) =>
  html.replace(/<\/p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();

type Job = {
  id: number; images: string[]; latex: string | null; latex_meta: Record<string, unknown> | null;
  problem: string; source: string;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Brug POST.' });
  const auth = req.headers.get('Authorization');
  if (!auth) return reply(401, { error: 'Log ind først.' });

  let id: number, force: boolean;
  try {
    const body = await req.json();
    id = Number(body.id);
    force = body.force === true;
    if (!Number.isSafeInteger(id)) throw new Error();
  } catch {
    return reply(400, { error: 'Ugyldig forespørgsel.' });
  }

  // Alt herfra sker som den indloggede bruger: databasen afviser alle andre end admins/assistenter.
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data: job, error } = await sb.rpc('admin_r2_latex_job', { p_id: id });
  if (error) return reply(403, { error: error.message });
  const j = job as Job;
  if (j.latex && !force) return reply(200, { latex: j.latex, meta: j.latex_meta, cached: true });

  const { data: urls, error: urlError } = await sb.storage.from('runde2').createSignedUrls(j.images, 600);
  if (urlError || !urls || urls.some((u) => !u.signedUrl)) return reply(500, { error: 'Kunne ikke hente billederne.' });

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  urls.forEach((u, i) => {
    content.push({ type: 'text', text: `Side ${i + 1}:` });
    content.push({ type: 'image', source: { type: 'url', url: u.signedUrl } });
  });
  content.push({
    type: 'text',
    text: `Opgaven (${j.source}):\n${plain(j.problem)}\n\nTransskribér elevens løsning (${urls.length} ${urls.length === 1 ? 'side' : 'sider'}).`,
  });

  const client = new Anthropic(); // læser ANTHROPIC_API_KEY
  let msg: Anthropic.Beta.BetaMessage;
  try {
    msg = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: 'low' }, // en transskription kræver ikke dyb tænkning: færre output-tokens
      // Ved et fejlagtigt afslag fra sikkerhedsfiltrene prøver API'et selv igen på en anden model (kun Opus/Fable).
      ...(MODEL.startsWith('claude-haiku')
        ? {}
        : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }),
      messages: [{ role: 'user', content }],
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return reply(429, { error: 'For mange forespørgsler lige nu. Prøv igen om lidt.' });
    if (e instanceof Anthropic.APIError) return reply(502, { error: `AI-fejl (${e.status ?? '?'}): ${e.message}` });
    throw e;
  }
  if (msg.stop_reason === 'refusal') return reply(422, { error: 'Modellen ville ikke transskribere denne løsning.' });

  let latex = msg.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n').trim();
  latex = latex.replace(/^```(?:latex|tex)?\s*\n?/, '').replace(/\n?```$/, '').trim();
  if (msg.stop_reason === 'max_tokens') latex += '\n% (afbrudt: svaret blev for langt)';

  const [pin, pout] = PRICE[msg.model] ?? PRICE[MODEL] ?? [0, 0];
  const meta = {
    model: msg.model,
    pages: urls.length,
    input_tokens: msg.usage.input_tokens,
    output_tokens: msg.usage.output_tokens,
    cost_usd: Math.round(((msg.usage.input_tokens * pin + msg.usage.output_tokens * pout) / 1e6) * 1e5) / 1e5,
  };
  const { error: saveError } = await sb.rpc('admin_r2_save_latex', { p_id: id, p_latex: latex, p_meta: meta });
  if (saveError) return reply(500, { error: saveError.message });
  return reply(200, { latex, meta: { ...meta, at: new Date().toISOString() }, cached: false });
});
