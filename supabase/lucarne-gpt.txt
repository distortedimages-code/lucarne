// Lucarne · relais GPT (fonction Edge Supabase « lucarne-gpt »)
//
// Rôle : garder la clé OpenAI hors du navigateur. La page envoie le corps exact déjà relu par le propriétaire ;
// ce relais vérifie que l'appel vient de ton compte et de ton site, que le corps respecte la liste blanche
// (modèle, store: false, taille, sortie plafonnée), ajoute la clé et transmet à OpenAI. Il ne garde rien.
//
// Secrets à créer dans Supabase (Edge Functions → Secrets) :
//   OPENAI_API_KEY   ta clé OpenAI (obligatoire)
//   LUCARNE_EMAIL    l’adresse de ton compte Lucarne (conseillé : personne d’autre ne peut utiliser ta clé)

const ORIGINES = ["https://distortedimages-code.github.io"];
const MODELES = ["gpt-6-luna"];
const MAX_SORTIE = 4000;          // jetons de sortie au plus
const MAX_OCTETS = 80_000;        // taille maximale du corps reçu
const CHAMPS = ["model", "store", "max_output_tokens", "reasoning", "instructions", "input", "text"];

function entetes(origine: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": ORIGINES.includes(origine) ? origine : ORIGINES[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  };
}

Deno.serve(async (req) => {
  const origine = req.headers.get("Origin") ?? "";
  const h = entetes(origine);
  const repondre = (statut: number, corps: unknown) => new Response(JSON.stringify(corps), { status: statut, headers: h });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (!ORIGINES.includes(origine)) return repondre(403, { erreur: "Origine refusée." });

  // 1. Le compte : jeton de session Supabase valide (et, si configuré, uniquement ton adresse)
  const auth = req.headers.get("Authorization") ?? "";
  const jeton = auth.replace(/^Bearer\s+/i, "");
  if (!jeton) return repondre(401, { erreur: "Connexion requise." });
  const apikey = req.headers.get("apikey") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  let utilisateur: { email?: string } | null = null;
  try {
    const u = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, { headers: { Authorization: `Bearer ${jeton}`, apikey } });
    if (u.ok) utilisateur = await u.json();
  } catch (_e) { utilisateur = null; }
  if (!utilisateur) return repondre(401, { erreur: "Session expirée : reconnecte-toi." });
  const attendu = (Deno.env.get("LUCARNE_EMAIL") ?? "").trim().toLowerCase();
  if (attendu && (utilisateur.email ?? "").toLowerCase() !== attendu) return repondre(403, { erreur: "Compte non autorisé." });

  const cle = Deno.env.get("OPENAI_API_KEY") ?? "";
  if (req.method === "GET") return repondre(200, { ok: true, cle: cle.length > 0 });
  if (req.method !== "POST") return repondre(405, { erreur: "Méthode refusée." });
  if (!cle) return repondre(503, { erreur: "Secret OPENAI_API_KEY absent dans Supabase." });

  // 2. Le corps : exactement l'aperçu validé, dans la liste blanche
  const brut = await req.text();
  if (brut.length > MAX_OCTETS) return repondre(413, { erreur: "Texte trop long." });
  let c: Record<string, unknown>;
  try { c = JSON.parse(brut); } catch { return repondre(400, { erreur: "Corps illisible." }); }
  if (!c || typeof c !== "object" || Array.isArray(c)) return repondre(400, { erreur: "Corps illisible." });
  if (Object.keys(c).some((k) => !CHAMPS.includes(k))) return repondre(400, { erreur: "Champ non autorisé." });
  if (!MODELES.includes(String(c.model))) return repondre(400, { erreur: "Modèle non autorisé." });
  if (c.store !== false) return repondre(400, { erreur: "store doit valoir false." });
  if (typeof c.max_output_tokens !== "number" || c.max_output_tokens < 1 || c.max_output_tokens > MAX_SORTIE)
    return repondre(400, { erreur: "Sortie trop longue." });
  if (typeof c.input !== "string" || typeof c.instructions !== "string") return repondre(400, { erreur: "Texte attendu." });
  const format = (c.text as { format?: { type?: string } } | undefined)?.format;
  if (!format || format.type !== "json_schema") return repondre(400, { erreur: "Réponse structurée attendue." });

  // 3. L'appel, sans redirection, avec un délai
  const ctrl = new AbortController();
  const minuterie = setTimeout(() => ctrl.abort(), 90_000);
  try {
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST", redirect: "error", signal: ctrl.signal,
      headers: { "Authorization": `Bearer ${cle}`, "Content-Type": "application/json" },
      body: JSON.stringify(c),
    });
    return repondre(200, { statut: r.status, corps: await r.text() });
  } catch (_e) {
    return repondre(504, { erreur: "OpenAI ne répond pas (délai dépassé)." , peutEtreEnvoye: true });
  } finally {
    clearTimeout(minuterie);
  }
});
