import type { Api } from '../api';

// Elevens LaTeX-kladder, én pr. opgave, kun i denne browser. Nøglen har elevens id med, så en delt computer ikke
// viser en andens kladde.
const noegle = async (api: Api, problem: string) => {
  const u = await api.currentUser();
  return u ? `mentorgruppen-tex/${u.id}/${problem}` : null;
};
export async function hentKladde(api: Api, problem: string): Promise<string | null> {
  try { const k = await noegle(api, problem); return k && localStorage.getItem(k); } catch { return null; }
}
export async function gemKladde(api: Api, problem: string, tex: string): Promise<void> {
  try {
    const k = await noegle(api, problem);
    if (!k) return;
    if (tex.trim()) localStorage.setItem(k, tex); else localStorage.removeItem(k);
  } catch { /* fuldt eller slået fra: kladden findes stadig på skærmen */ }
}
