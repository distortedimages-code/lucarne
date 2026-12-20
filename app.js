"use strict";
/* Lucarne : interface locale. Aucune ressource externe ; seules les requêtes vers ce serveur local sont faites. */
{
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const NB = "\u202f";
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MC = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const moisLib = (m) => { const [a, mo] = String(m).split("-"); return MOIS[+mo - 1] + " " + a; };
const mois_prec = (m) => { let [a, mo] = String(m).split("-").map(Number); mo -= 1; if (!mo) { mo = 12; a -= 1; } return `${a}-${String(mo).padStart(2, "0")}`; };
const dateLongue = (d) => { if (!d) return ""; const [a, m, j] = d.split("-"); return `${+j} ${MOIS[+m - 1]} ${a}`; };
const dateFr = (d) => d ? d.slice(0, 10).split("-").reverse().join("/") : "";
const lireEuros = (t) => {
  let s = String(t ?? "").replace(/[\s\u00a0\u202f€]/g, "").replace("−", "-");
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "");
  s = s.replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null;
  const [ent, dec = ""] = s.replace("-", "").split(".");
  const c = parseInt(ent, 10) * 100 + parseInt((dec + "00").slice(0, 2), 10);
  return s.startsWith("-") ? -c : c;
};
const dec = (t) => esc(String(t ?? "").replace(".", ","));
const enSaisie = (c) => c === null || c === undefined ? "" : (c / 100).toFixed(2).replace(".", ",").replace(",00", "");
const STATUTS = { documente: "documenté", declare: "déclaré", estime: "estimé", hypothese: "hypothèse", a_verifier: "à vérifier", confirme: "confirmé",
  valide: "validé", rapproche: "rapproché", montant_declare_charges_a_verifier: "déclaré, charges à vérifier", corrige: "corrigé", propose: "proposé",
  saisi: "saisi", je_ne_sais_pas: "je ne sais pas", plus_tard: "plus tard", suggestion_gpt: "suggestion GPT", pointe: "pointé", partiel: "partiel",
  trop_percu: "trop-perçu", inconnu: "inconnu", en_cours: "en cours", fait: "terminé" };

let ICONS = {}, ETAT = {}, TAB = "accueil", MOISSEL = null, FILTRE = "Tous", RECH = "", CHAT = [], RETOUR = null;
const CATS = { impots: "Impôts", locataire: "Locataire", bail: "Bail", caf: "CAF", occupation: "Occupants", syndic: "Syndic", assureur: "Assureur", loyers: "Loyers" };
const ONGLETS = [["accueil", "Accueil", "accueil"], ["budget", "Budget", "budget"], ["documents", "Documents", "dossier"], ["demarches", "Démarches", "taches"], ["assistant", "Assistant", "assistant"]];

/* ---------- composants ---------- */
const icon = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${ICONS[n] || ""}"/></svg>`;
const tag = (i, c = "green") => `<span class="tile ${c}">${icon(i)}</span>`;
const pill = (s, c = "") => `<span class="pill ${c}">${esc(cap(String(s ?? "")))}</span>`;
const btn = (a, t, i = "", c = "out", extra = "") => `<button type="button" class="${c}" data-a="${esc(a)}"${extra}>${i ? icon(i) : ""}${esc(t)}</button>`;
const note = (t, c = "grey", i = "information") => `<div class="callout ${c}">${icon(i)}<p>${t}</p></div>`;
const info = (a, b) => `<div class="row"><span>${a}</span><b class="end">${b}</b></div>`;
const mat = (head, desc, ico, c, action, tail = "") => `<button type="button" class="row" data-a="${esc(action)}">${tag(ico, c + " small")}<span><b>${esc(head)}</b><small>${desc}</small></span>${tail}</button>`;
const heading = (t, add = true) => `<div class="bar heading"><h1 tabindex="-1">${esc(t)}</h1>${add ? btn("ajouter", "Ajouter", "plus", "primary", ' aria-label="Ajouter un document ou un dossier"') : ""}</div>`;
const masque = () => ETAT.masquer && ETAT.base === "prive";
const eur = (c, signe) => {
  if (c === null || c === undefined) return "À vérifier";
  if (masque()) return '<span class="masque" aria-label="montant masqué">•••</span>\u00a0€';
  const n = Math.abs(c), e = Math.floor(n / 100), d = n % 100;
  const s = String(e).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + (d ? "," + String(d).padStart(2, "0") : "") + "\u00a0€";
  return c < 0 ? "−" + s : (signe && c > 0 ? "+" + s : s);
};
const eurTxt = (c) => { const m = ETAT.masquer; ETAT.masquer = false; const s = eur(c); ETAT.masquer = m; return s; };

/* ---------- réseau ---------- */
async function api(chemin, corps, brut) {
  if (window.LucarneWeb) return window.LucarneWeb.api(chemin, corps, brut);
  const opts = corps === undefined && !brut ? {} : { method: "POST", headers: { "X-LM": "1", ...(brut ? brut.entetes || {} : { "Content-Type": "application/json" }) },
    body: brut ? brut.corps : JSON.stringify(corps) };
  let r;
  try { r = await fetch(chemin, opts); } catch (e) { throw new Error("Lucarne ne répond pas : relance l’application. Tes données sont intactes."); }
  const t = r.headers.get("Content-Type") || "";
  if (!t.includes("json")) { if (!r.ok) throw new Error("Erreur " + r.status); return r; }
  const j = await r.json();
  if (!r.ok) { const e = new Error(j.erreur || "Erreur"); e.code = r.status; throw e; }
  return j;
}
async function telecharger(chemin) {
  if (window.LucarneWeb) return window.LucarneWeb.telecharger(chemin);
  const r = await fetch(chemin);
  if (!r.ok) { let m = "Erreur"; try { m = (await r.json()).erreur; } catch (e) {} throw new Error(m); }
  const cd = r.headers.get("Content-Disposition") || "";
  return { octets: new Uint8Array(await r.arrayBuffer()), nom: (cd.match(/filename="([^"]+)"/) || [])[1] || "fichier" };
}
function enregistrerFichier(octets, nom, type) {
  const url = URL.createObjectURL(new Blob([octets], { type: type || "application/octet-stream" }));
  const a = document.createElement("a"); a.href = url; a.download = nom; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 3000);
}
function choisirFichiers(accept, multiple) {
  return new Promise((ok) => {
    const f = $("#fichier"); f.value = ""; f.accept = accept || ""; f.multiple = !!multiple;
    f.onchange = () => ok([...f.files]); f.click();
  });
}

/* ---------- annonces, fiches et focus ---------- */
let tT;
function toast(m) { clearTimeout(tT); $("#toast").textContent = m; $("#annonce").textContent = m; tT = setTimeout(() => { $("#toast").textContent = ""; }, 4200); }
function erreur(e) { toast(e.message || String(e)); }
const dlg = () => $("#dlg");
function pop(titre, html, opts = {}) {
  const d = dlg();
  if (!d.open) { const a = document.activeElement; RETOUR = a && !d.contains(a) ? { el: a, action: a.dataset && a.dataset.a, y: scrollY } : null; }
  d.className = opts.wide ? "wide" : "";
  d.innerHTML = `<div class="bar headline"><h2 class="serif" id="dlgTitle">${esc(titre)}</h2><button type="button" class="round" data-a="fermer" aria-label="Fermer">${icon("fermer")}</button></div>${html}`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  if (opts.init) opts.init(d);
  const f = (opts.focus && $(opts.focus, d)) || $("[autofocus]", d) || $("button[data-a=fermer]", d);
  if (f) f.focus({ preventScroll: true });
}
function fermer() {
  const d = dlg();
  if (d.open) d.close();
}
dlg().addEventListener("close", () => {
  // L'événement « close » arrive après coup : si une nouvelle fenêtre s'est ouverte entre-temps, on n'y touche pas.
  if (dlg().open) return;
  dlg().innerHTML = "";
  const r = RETOUR; RETOUR = null;
  if (!r) return;
  const cible = (r.el && r.el.isConnected) ? r.el : (r.action && $(`[data-a="${CSS.escape(r.action)}"]`)) || $("#page h1");
  if (cible) cible.focus({ preventScroll: true });
});
dlg().addEventListener("click", (e) => {
  if (e.target !== dlg()) return;
  const r = dlg().getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) fermer();
});
const statusLine = (id, t = "") => `<p class="statusline" role="status" id="${id}">${t}</p>`;
const footer = (inner) => `<footer>${inner}</footer>`;

/* ---------- démarrage et navigation ---------- */
async function demarrer() {
  try { ICONS = await (await fetch("identite/traces-icones.json")).json(); } catch (e) { ICONS = {}; }
  $("#prefs").innerHTML = icon("reglages");
  await rafraichirEtat();
  if (!ETAT.base) return accueilVierge();
  const v = (ETAT.vue || "accueil").split(":")[0];
  aller(ONGLETS.some((o) => o[0] === v) || NAV_DE[v] ? v : "accueil", true);
}
async function rafraichirEtat() {
  ETAT = await api("/api/etat");
  document.body.classList.toggle("contrast", !!ETAT.contraste);
  $("#nomApp").textContent = ETAT.nom_app || "Lucarne";
  $(".brand").setAttribute("aria-label", (ETAT.nom_app || "Lucarne") + ", accueil");
  $("#badgeDemo").hidden = ETAT.base !== "demo";
  $("#nav").hidden = !ETAT.base;
  $("#prefs").hidden = !ETAT.base;
  $("#nav").innerHTML = ONGLETS.map(([k, t, i]) => `<button type="button" data-a="tab:${k}"${(TAB === k || NAV_DE[TAB] === k) && ETAT.base ? ' aria-current="page"' : ""}>${icon(i)}${t}</button>`).join("");
}
async function aller(t, depart) {
  if (!ETAT.base) return accueilVierge();
  if (dlg().open) fermer();
  TAB = t;
  const nav = NAV_DE[t] || t;
  $$("#nav button").forEach((b) => { if (b.dataset.a === "tab:" + nav) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  document.title = `${TITRES[t] || (ONGLETS.find((o) => o[0] === t) || [, "Accueil"])[1]} · ${ETAT.nom_app || "Lucarne"}`;
  try { await PAGES()[t](); }
  catch (e) { $("#page").innerHTML = `<div class="erreur-page">${heading("Oups", false)}${note(esc(e.message), "orange", "information")}<div class="wrap spaced">${btn("tab:" + t, "Réessayer", "horloge", "primary")}</div></div>`; }
  if (!depart) { scrollTo(0, 0); const h = $("#page h1"); if (h) h.focus({ preventScroll: true }); }
  memo();
}
function memo() { api("/api/vue", { vue: TAB, mois: MOISSEL, filtre: FILTRE }).catch(() => {}); }
async function recharger() {
  const y = scrollY, act = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.a : null;
  await aller(TAB, true); scrollTo(0, y);
  const c = act && $(`[data-a="${CSS.escape(act)}"]`, $("#page"));
  if (c && !dlg().open) c.focus({ preventScroll: true });
}

/* ---------- premier lancement ---------- */
function accueilVierge() {
  $("#page").innerHTML = `<div class="welcome"><h1 tabindex="-1">Bienvenue</h1><p class="spaced">Suivi des loyers, du prêt, des pièces et des démarches de ton logement meublé. Tout reste sur cet appareil.</p>
    <section class="hero spaced"><div class="copy"><div class="eyebrow">${icon("soleil")}Pour commencer</div>
      <div class="choice">
        ${ETAT.exemple_disponible ? `<button type="button" class="primary" data-a="demo">${icon("etoile")}<span>Essayer un exemple<small>Données fictives, rangées à part, marquées Démo</small></span></button>` : ""}
        <button type="button" class="out" data-a="importer">${icon("zip")}<span>Importer mon dossier<small>Ton ZIP est lu ici ; tu valides un résumé avant tout enregistrement</small></span></button>
        ${ETAT.prive ? `<button type="button" class="out" data-a="base:prive">${icon("dossier")}<span>Ouvrir mon dossier</span></button>` : ""}
        ${ETAT.demo ? `<button type="button" class="out" data-a="base:demo">${icon("dossier")}<span>Ouvrir la démo</span></button>` : ""}
      </div></div><div class="art" aria-hidden="true"><img src="identite/illustrations/quartier.svg" alt=""></div></section>
    ${note("Aucun compte, aucun abonnement, aucune IA externe par défaut.", "green", "cadenas")}</div>`;
}

/* ---------- accueil ---------- */
async function bilan(m) {
  const b = await api("/api/mois" + (m ? "?m=" + encodeURIComponent(m) : ""));
  MOISSEL = b.mois;
  return b;
}
function blocBilan(b) {
  const prevu = b.prevision;
  const met = [[b.loyer_prevu ? "Loyer attendu" : "Loyer reçu", b.loyer, "cle", "green", 0], [prevu ? "Dépenses prévues" : "Dépenses", b.total_depenses, "facture", "orange", 1],
    [prevu ? "Solde prévu" : "Solde du mois", b.solde, "budget", "violet", 2]];
  return `<div class="bar section"><h2>${prevu ? "Prévisions du mois" : "Bilan du mois"}</h2><button type="button" class="select" data-a="mois" aria-label="Choisir le mois, ${esc(moisLib(b.mois))}">${icon("calendrier")}${esc(cap(moisLib(b.mois)))}${icon("choix")}</button></div>
    <div class="grid">${met.map(([t, n, i, c, k]) => `<button type="button" class="box metric" data-a="metric:${k}">${tag(i, c)}<span>${t}${k === 2 && n < 0 ? " · à compléter de ta poche" : ""}<strong>${eur(n, k === 2)}</strong></span></button>`).join("")}</div>
    ${prevu ? `<p class="note">${b.loyer_prevu ? "Aucun loyer pointé pour ce mois : ce n’est pas un retard. " : ""}Estimation avant impôts. ${esc(b.base)}</p>` : ""}`;
}
function blocOperations(b, lien = "Tout voir", act = "tab:budget") {
  const ops = b.operations.slice(0, 5);
  return `<section class="box padded list"><div class="bar"><h2>${b.prevision ? "Mouvements et échéances" : "Opérations du mois"}</h2>${btn(act, lien, "", "link")}</div>
    ${ops.length ? ops.map((o) => mat(o.libelle, `${o.date ? dateLongue(o.date) : cap(moisLib(b.mois))} · ${esc(o.detail)}`, o.icone, o.couleur,
      o.libelle === "Mensualité du prêt" ? "pret" : o.libelle === "Copropriété" ? "charges" : "metric:0",
      `<b class="amount ${o.nature === "constate" && o.montant > 0 ? "plus" : ""}">${eur(o.nature === "constate" ? o.montant : -o.montant, true)}</b>`)).join("")
      : `<div class="empty"><p>Aucun mouvement pour ce mois.</p></div>`}</section>`;
}
async function bandeauPieces() {
  const conn = await api("/api/connaissance").catch(() => ({ pieces: [] }));
  const n = conn.pieces.reduce((a, x) => a + x.a_confirmer, 0);
  return n ? mat(`${n} information(s) de tes pièces à confirmer`, esc(conn.pieces.slice(0, 2).map((x) => x.titre + " : " + x.exemples.slice(0, 2).join(", ")).join(" · ")) + " · tant que tu ne confirmes pas, ton dossier garde les anciennes valeurs", "etoile", "yellow", "apprend") : "";
}
async function vAccueil() {
  const [a, b, pf, pieces] = await Promise.all([api("/api/accueil"), bilan(MOISSEL), api("/api/profil").catch(() => null), bandeauPieces()]);
  const t = a.tache;
  const hero = `<section class="hero"><div class="copy"><div class="eyebrow">${icon(t ? "soleil" : "verifie")}${t ? "Prochaine étape" : "Pour aujourd’hui"}</div>
    <h2 class="serif">${esc(t ? t.titre : "Tu peux souffler.")}</h2><p>${esc(t ? t.utilite : "Les démarches reportées restent dans Démarches.")}</p>
    ${t ? `<p><small>${esc(t.date_texte)}${t.reportee ? " · reportée" : ""}</small></p>` : ""}
    <div class="wrap">${t ? btn("tache:" + t.id, t.bouton || "Commencer", t.courrier ? "message" : "valider", "primary") + btn("plustard:" + t.id, "Plus tard", "horloge", "plain") : btn("tab:demarches", "Voir les démarches", "taches", "primary")}</div></div>
    <div class="art" aria-hidden="true"><img src="identite/illustrations/quartier.svg" alt=""></div></section>`;
  const aide = `<section class="box padded assistant"><div class="flex"><span class="sun" aria-hidden="true"><img src="identite/illustrations/compagnon.svg" alt=""></span><h2>Mon assistant</h2></div>
    <p class="intro">Que veux-tu vérifier ?</p>${btn("ask:Comment est calculé mon solde ?", "Comment est calculé mon solde ?", "budget", "question")}
    ${btn("ask:Quels documents me manquent ?", "Quels documents me manquent ?", "dossier", "question")}${btn("tab:assistant", "Poser une question", "assistant", "question")}</section>`;
  const ecarts = a.ecarts.map((e) => note(esc(e.texte), "yellow", "information")).join("");
  const imp = pf ? pf.aides.filter((x) => x.statut === "important") : [];
  const pourToi = pf ? `<section class="box padded list section-gap"><div class="bar"><h2>Ce qui te concerne</h2>${btn("tab:profil", "Tout voir", "", "link")}</div>${pieces}
    ${(imp.length ? imp : pf.aides).slice(0, 3).map((x) => mat(x.titre, esc(x.pourquoi.join(" · ")), (STATUT_AIDE[x.statut] || STATUT_AIDE.possible)[2], (STATUT_AIDE[x.statut] || STATUT_AIDE.possible)[1], "tab:profil")).join("") || "<p>Rien d’urgent.</p>"}
    ${pf.manque.length > 3 ? `<p class="mini">Complète ton profil pour des conseils qui te correspondent vraiment. ${btn("tab:profil", "Mon profil", "", "link")}</p>` : ""}</section>` : "";
  $("#page").innerHTML = heading(ETAT.bien || "Mon appartement") + hero + blocBilan(b) + `<div class="halves">${blocOperations(b)}${aide}</div>` + pourToi +
    `<div class="spaced">${ecarts}</div><p class="note">${a.verifies} information(s) documentée(s) ou confirmée(s), ${a.incertains} à vérifier. ${btn("dossier", "Voir ce qui reste incertain", "", "link")}</p>`;
}

/* ---------- détail des montants ---------- */
async function detailMetric(k) {
  const b = await bilan(MOISSEL);
  const mo = cap(moisLib(b.mois));
  if (k === 0) {
    return pop(`Loyer de ${moisLib(b.mois)}`, `${pill(b.loyer_prevu ? "Aucun versement pointé" : "Versement pointé", b.loyer_prevu ? "yellow" : "green")}
      <div class="preview">${info("Loyer attendu (charges comprises)", eur(b.attendu))}${info("Montant pointé", eur(b.pointe))}${info("Reste à vérifier", eur(Math.max(0, (b.attendu || 0) - b.pointe)))}</div>
      <p>Source du montant attendu : ${esc(STATUTS[b.statut_attendu] || b.statut_attendu || "inconnue")}. Un mois sans preuve reste « À vérifier » : ce n’est jamais un impayé.</p>
      ${footer(btn("pointer:" + b.mois, "Pointer un versement", "valider", "primary") + btn("tab:budget", "Loyers mois par mois", "budget"))}`);
  }
  if (k === 1) {
    return pop("Dépenses du mois", `<p>${esc(mo)} · ${b.prevision ? "prévisions et dépenses saisies" : "opérations"}</p>
      ${b.depenses.map((d) => mat(d.libelle, esc(d.detail), d.icone, d.couleur, d.libelle === "Mensualité du prêt" ? "pret" : "charges", `<b class="amount">${eur(d.montant)}</b>`)).join("") || "<p>Aucune dépense prévue.</p>"}
      <div class="total">Total <b>${eur(b.total_depenses)}</b></div>
      ${b.non_couverts.length ? note("Non compris : " + b.non_couverts.map((x) => esc(x.libelle) + " (" + eur(x.montant) + " par an)").join(", ") + ".", "yellow") : ""}`);
  }
  pop("Calcul du solde", `<p>${esc(mo)} · ${b.prevision ? "prévision" : "constaté"}</p>
    <div class="preview">${info(b.loyer_prevu ? "Loyer attendu" : "Loyer pointé", eur(b.loyer))}${b.depenses.map((d) => info(esc(d.libelle), eur(-d.montant))).join("")}</div>
    <div class="total">Solde avant impôts <b>${eur(b.solde, true)}</b></div>
    ${note(esc(b.base), "yellow")}${footer(btn("comparer", "Voir les estimations annuelles", "courbe", "primary"))}`);
}
async function choisirMois() {
  const b = await bilan(MOISSEL);
  const parAn = {};
  for (const m of b.disponibles) (parAn[m.slice(0, 4)] ||= []).push(m);
  pop("Choisir un mois", `<p>Les mois à venir sont des prévisions. Ils n’alimentent pas les comptes.</p>
    ${Object.entries(parAn).map(([a, ms]) => `<p class="mois-annee">${a}</p><div class="mois-grille">${ms.map((m) => btn("choixmois:" + m, MC[+m.slice(5) - 1] + (m === b.courant ? " ·" : ""), "", m === b.mois ? "primary" : "out", ` aria-label="${esc(moisLib(m))}${m === b.courant ? ", mois en cours" : ""}"${m === b.mois ? ' aria-pressed="true"' : ""}`)).join("")}</div>`).join("")}`);
}

/* ---------- budget ---------- */
function attenduActuel(d) {
  const r = (d.mois || []).slice().reverse().find((x) => x.attendu !== null);
  return r ? { mois: r.mois, total: r.attendu, loyer: r.loyer_cc, accessoires: r.accessoires || [] } : null;
}
const detailAttendu = (a) => a.accessoires.length ? `loyer ${eurTxt(a.loyer)} + ${a.accessoires.map((x) => esc(x.libelle.toLowerCase()) + " " + eurTxt(x.montant)).join(" + ")}` : "loyer charges comprises";
function blocAttendu(d) {
  const a = attenduActuel(d);
  if (!a) return `<p class="note">Montant du loyer inconnu. ${btn("accessoires", "Indiquer le montant attendu", "", "link")}</p>`;
  const futurs = (d.accessoires || []).filter((x) => x.depuis > a.mois);
  return `<div class="attendu"><span><small>Virement attendu chaque mois</small><b>${eur(a.total)}</b><small>${detailAttendu(a)}</small></span>${btn("accessoires", "Modifier", "edition", "link", ' aria-label="Modifier le montant attendu chaque mois"')}</div>
    ${futurs.length ? `<p class="note">${futurs.map((x) => `${esc(x.libelle)} ${eurTxt(x.montant)} attendu à partir de ${esc(moisLib(x.depuis))}`).join(", ")}.</p>` : ""}
    ${!(d.accessoires || []).length ? `<p class="note">Un garage, un parking ou une cave loué en plus ? ${btn("accessoires", "L’ajouter au montant attendu", "", "link")}</p>` : ""}`;
}
async function vBudget() {
  const [b, d, an] = await Promise.all([bilan(MOISSEL), api("/api/budget"), api("/api/annee").catch(() => null)]);
  const pret = b.depenses.find((x) => x.libelle === "Mensualité du prêt"), copro = b.depenses.find((x) => x.libelle === "Copropriété");
  const base = Math.max(1, b.loyer);
  const reste = b.loyer - (pret ? pret.montant : 0) - (copro ? copro.montant : 0);
  const repart = `<div class="box padded side"><h2>Répartition du loyer</h2><div class="progress" aria-hidden="true"><i data-w="${(pret ? pret.montant : 0) / base * 100}"></i><i data-w="${(copro ? copro.montant : 0) / base * 100}"></i></div>
    <div class="legende" aria-hidden="true"><span><i class="a"></i>Prêt</span><span><i class="b"></i>Copropriété</span><span><i class="c"></i>Reste</span></div>
    <div>${info("Prêt", eur(pret ? pret.montant : 0))}${info("Copropriété", eur(copro ? copro.montant : 0))}${info("Reste avant impôts", eur(reste, true))}</div>${btn("metric:2", "Voir le calcul", "euros")}</div>`;
  const mois = d.mois.slice().reverse();
  const ligneMois = (r) => mat(cap(r.libelle), `${r.attendu === null ? "Montant attendu inconnu" : "Attendu " + eurTxt(r.attendu)}${r.statut === "a_verifier" ? " · aucun versement pointé" : " · " + esc(r.texte)}`,
    r.statut === "pointe" ? "verifie" : r.statut === "a_verifier" ? "horloge" : "cle", r.statut === "pointe" ? "green" : r.statut === "a_verifier" ? "grey" : "yellow",
    "loyermois:" + r.mois, `<span class="end">${pill(STATUTS[r.statut] || r.statut, r.statut === "pointe" ? "green" : r.statut === "a_verifier" ? "grey" : "orange")}</span>`);
  const loyers = `<section class="box padded list section-gap"><div class="bar"><h2>Loyers mois par mois</h2>${btn("pointer:", "Pointer", "plus", "link", ' aria-label="Pointer un versement"')}</div>
    ${d.ecarts.map((e) => note(esc(e.texte), "yellow")).join("")}
    ${!d.ventilation || (mois[0] && mois[0].attendu !== null && mois[0].loyer_hc === null) ? `<p class="note">Montants charges comprises, tels que déclarés. La répartition hors charges / charges reste à confirmer avant toute quittance. ${btn("ventilation", "Confirmer la répartition", "", "link")}</p>` : ""}
    ${blocAttendu(d)}
    <div id="moisListe">${mois.slice(0, 6).map(ligneMois).join("")}</div>
    ${mois.length > 6 ? btn("toutmois", `Afficher les ${mois.length} mois`, "choix", "link") : ""}</section>`;
  const pr = d.pret;
  const pretBox = `<section class="box padded list"><div class="bar"><h2>Prêt</h2>${btn("pret", "Détail", "", "link")}</div>
    ${pr ? mat("Capital restant dû", `${pr.nb} échéances du ${dateLongue(pr.debut)} au ${dateLongue(pr.fin)}`, "banque", "violet", "pret", `<b class="amount">${eur(pr.restant)}</b>`) +
      mat("Total des échéances", `Dont intérêts ${eurTxt(pr.total.interets)} et assurance ${eurTxt(pr.total.assurance_frais)}`, "courbe", "violet", "pret", `<b class="amount">${eur(pr.total.echeance)}</b>`)
      : "<p>Aucun tableau de prêt.</p>"}</section>`;
  const chargesBox = `<section class="box padded list"><div class="bar"><h2>Charges</h2>${btn("charges", "Gérer", "", "link")}</div>
    ${d.charges.slice(0, 4).map((c) => mat(c.libelle, `${esc(c.frequence)} · ${esc(STATUTS[c.statut] || c.statut)}`, c.poste === "copropriete" ? "immeuble" : "facture", "orange", "charges", `<b class="amount">${eur(c.montant)}</b>`)).join("")}</section>`;
  const autres = `<section class="box padded list"><div class="bar"><h2>Banque et locataires</h2></div>
    ${mat("Relevé bancaire", d.releve_a_rapprocher ? `${d.releve_a_rapprocher} ligne(s) à rapprocher · vérifier les paiements` : "Importer un extrait de compte (Excel ou CSV) et vérifier que tout a été payé", "banque", "violet", "banque")}
    ${mat("Dépôt de garantie", `${d.depot.prevu === null ? "Montant prévu à confirmer" : "Prévu " + eurTxt(d.depot.prevu)} · détenu d’après les versements ${eurTxt(d.depot.detenu)}`, "cle", "green", "depot")}
    ${mat("Occupants", d.occupants.map((o) => esc(o.nom_usage || o.code) + " (" + esc(o.role) + ")").join(", "), "accueil", "green", "occupants")}
    ${mat("Toi, bailleur", d.bailleur.nom ? esc(d.bailleur.nom) : "Nom et adresse à renseigner pour les quittances", "edition", "yellow", "bailleur")}
    ${mat("Courriers calculés", "Régularisation des charges, rappel d’impayé : calculés et mis en page en PDF", "message", "violet", "tab:lettres")}</section>`;
  $("#page").innerHTML = heading("Mon budget", false) + blocBilan(b) + `<div class="halves">${blocOperations(b, "Détail", "metric:2")}${repart}</div>` + loyers +
    `<div class="halves">${pretBox}${chargesBox}</div><div class="halves">${an ? blocAnnee(an) : ""}<section class="box padded"><h2>Et l’an prochain ?</h2><p class="classic">Comparer le micro-BIC et le réel, à loyer identique, avec les hypothèses et la formule. Aucune hausse automatique.</p>${btn("comparer", "Comparer les scénarios", "courbe", "primary")}</section></div>
    <div class="section-gap">${autres}</div>`;
  $$(".progress i[data-w]").forEach((i) => { i.style.width = Math.max(0, Math.min(100, +i.dataset.w)) + "%"; });
  window._mois = mois; window._ligneMois = ligneMois; window._budget = d;
}

async function detailLoyerMois(m) {
  const d = await api("/api/budget");
  const r = d.mois.find((x) => x.mois === m);
  if (!r) return;
  pop(cap(r.libelle), `${pill(STATUTS[r.statut] || r.statut, r.statut === "pointe" ? "green" : "grey")}
    <div class="preview">${info("Attendu", eur(r.attendu))}${r.loyer_hc !== null ? info("dont hors charges", eur(r.loyer_hc)) + info("dont charges", eur(r.charges)) : ""}${(r.accessoires || []).map((x) => info("dont " + esc(x.libelle.toLowerCase()), eur(x.montant))).join("")}${info("Pointé", eur(r.recu))}${info("Solde", eur(r.solde))}</div>
    ${(r.accessoires || []).length && r.solde > 0 ? `<div class="wrap">${r.accessoires.map((x, i) => btn(`accrecu:${m}:${i}`, `${x.libelle} reçu (${eurTxt(x.montant)})`, "cle")).join("")}</div>` : ""}
    ${r.versements.length ? `<h3>Versements pointés</h3>${r.versements.map((v) => info(`${dateFr(v.date)} · ${esc(v.payeur)} · ${esc(v.nature)}`, eur(v.montant))).join("")}` : "<p>Aucun versement pointé. Ce n’est pas un retard.</p>"}
    ${footer(btn("pointer:" + m, "Pointer un versement", "valider", "primary") + (r.recu > 0 ? btn("quittance:" + m, r.recu >= (r.attendu || 0) ? "Quittance PDF" : "Reçu PDF", "telecharger") : "") + btn("versements", "Historique", "horloge"))}`);
}

function saisirVersement(mois) {
  const d = window._budget;
  const go = (dd) => {
    const now = new Date(), iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const dernier = dd.mois[dd.mois.length - 1]?.mois;
    const m0 = mois || dernier;
    const options = dd.mois.map((r) => `<option value="${r.mois}">${esc(cap(r.libelle))}</option>`).join("");
    pop("Pointer un versement", `<p>Ce que tu constates sur ton compte. Rien n’est enregistré avant ta confirmation.</p>
      <div class="two"><label class="field">Date sur le relevé<input id="vd" type="date" value="${iso}"></label><label class="field">Montant reçu (€)<input id="vm" inputmode="decimal" placeholder="965" autofocus></label></div>
      <label class="field">Qui a payé ?<select id="vp"><option value="locataire">Locataire</option><option value="caf">CAF (aide versée à toi)</option><option value="autre">Autre</option><option value="bailleur">Toi (remboursement au locataire)</option></select></label>
      <p><b>Pour quel(s) mois ?</b></p><div id="lignes" class="lignes"></div>${btn("plusmois", "Répartir sur un autre mois", "plus", "link")}
      ${statusLine("reste")}${footer(btn("fermer", "Annuler") + btn("verifversement", "Vérifier", "valider", "primary"))}`, { focus: "#vm", init: () => {
      const ajouter = (m, mt) => {
        const div = document.createElement("div"); div.className = "two ligne";
        div.innerHTML = `<label class="field">Mois<select class="lm">${options}</select></label><label class="field">Montant (€)<input class="lmt" inputmode="decimal" value="${esc(mt || "")}"></label>
          <label class="field">Nature<select class="nat"><option value="loyer">Loyer et charges</option><option value="depot">Dépôt de garantie reçu</option><option value="depot_restitution">Dépôt rendu</option><option value="remboursement">Remboursement au locataire</option></select></label>`;
        $("#lignes").appendChild(div); div.querySelector(".lm").value = m;
        div.querySelectorAll("input,select").forEach((x) => x.addEventListener("input", calc));
      };
      const calc = () => {
        const tot = lireEuros($("#vm").value), ls = $$("#lignes .lmt");
        if (ls.length === 1 && tot !== null) ls[0].value = enSaisie(tot);
        const s = ls.reduce((a, x) => a + (lireEuros(x.value) || 0), 0);
        $("#reste").textContent = tot === null ? "" : s === tot ? "Répartition complète." : `Reste à répartir : ${eurTxt(tot - s)}`;
      };
      ajouter(m0 && m0 <= dernier ? m0 : dernier, "");
      $("#vm").addEventListener("input", calc);
      window._ajouterLigne = () => { ajouter(m0, "0"); calc(); };
    } });
  };
  if (d) go(d); else api("/api/budget").then((x) => { window._budget = x; go(x); }).catch(erreur);
}
function verifierVersement() {
  const montant = lireEuros($("#vm").value);
  if (!montant) { $("#reste").textContent = "Indique le montant reçu."; return; }
  const affs = $$("#lignes .ligne").map((x) => ({ mois: $(".lm", x).value, montant: lireEuros($(".lmt", x).value), nature: $(".nat", x).value }));
  if (affs.some((a) => a.montant === null)) { $("#reste").textContent = "Un montant de répartition est illisible."; return; }
  const p = { date_banque: $("#vd").value, montant, payeur: $("#vp").value, affectations: affs.filter((a) => a.montant !== 0) };
  const qui = $("#vp").selectedOptions[0].text;
  window._versement = p;
  pop("Confirmer ?", `<p>Affecter <b>${eurTxt(montant)}</b> reçu le ${dateFr(p.date_banque)} (${esc(qui)}) :</p>
    <div class="preview">${p.affectations.map((a) => info(esc(cap(moisLib(a.mois))) + " · " + esc(a.nature), eurTxt(a.montant))).join("")}</div>
    ${statusLine("confv")}${footer(btn("pointer:", "Modifier") + btn("okversement", "Confirmer", "valider", "primary"))}`);
}

/* ---------- documents ---------- */
async function vDocuments() {
  const d = await api(`/api/documents?q=${encodeURIComponent(RECH)}&cat=${encodeURIComponent(FILTRE)}`);
  const pieces = await bandeauPieces();
  $("#page").innerHTML = heading("Mes documents") + (pieces ? `<div class="spaced">${pieces}</div>` : "") + `<label class="search">${icon("loupe")}<input id="find" type="search" aria-label="Rechercher dans les documents" placeholder="Rechercher un document, un montant, une année" value="${esc(RECH)}" autocomplete="off"></label>
    <div class="wrap tabs" role="group" aria-label="Filtrer par catégorie">${d.categories.map((c) => btn("filtre:" + c, c, "", FILTRE === c ? "primary" : "out", FILTRE === c ? ' aria-pressed="true"' : ' aria-pressed="false"')).join("")}</div>
    <div class="spaced">${mat("Ma copropriété", "PV d’AG, appels de fonds, comptes : résumés, dates et démarches", "immeuble", "green", "tab:copro")}</div>
    <div class="docarea" id="docs">${cartes(d)}</div><div class="spaced">${note("Tes documents restent sur cet appareil. Une valeur lue sur une pièce ne devient jamais un paiement sans ta confirmation.", "grey", "cadenas")}</div>`;
  const champ = $("#find");
  let tid;
  champ.addEventListener("input", () => { clearTimeout(tid); tid = setTimeout(async () => {
    RECH = champ.value; const r = await api(`/api/documents?q=${encodeURIComponent(RECH)}&cat=${encodeURIComponent(FILTRE)}`); $("#docs").innerHTML = cartes(r);
    $("#annonce").textContent = r.documents.length + " document(s) trouvé(s)"; }, 220); });
}
function cartes(d) {
  if (!d.total) return `<div class="empty"><p>Aucun document pour l’instant.</p>${btn("ajouter", "Ajouter des pièces", "plus", "primary")}</div>`;
  if (!d.documents.length) return `<div class="empty"><p>Aucune pièce trouvée. Essaie un autre mot.</p>${btn("toutdocs", "Effacer les filtres")}</div>`;
  return d.documents.map((x) => `<button type="button" class="box padded doc" data-a="doc:${x.id}"><span class="bar full">${tag(x.icone, x.couleur)}${pill(x.categorie, x.couleur)}</span>
    <b>${esc(x.nom)}</b><span class="muted">${esc(x.type_libelle)}${x.periode ? " · " + esc(x.periode) : ""}${x.a_verifier_n ? ` · ${x.a_verifier_n} valeur(s) à vérifier` : ""}${!x.lisible ? " · saisie à la main" : ""}</span>
    ${x.extrait ? `<span class="extrait">… ${esc(x.extrait)} …</span>` : ""}</button>`).join("");
}
function champMois(attrs, val, optionnel) {
  const v = /^\d{4}-\d{2}$/.test(val || "") ? val : "";
  const an = new Date().getFullYear(), ya = v ? +v.slice(0, 4) : null;
  const annees = []; for (let y = Math.max(an + 3, ya || 0); y >= Math.min(2000, ya || 2000); y--) annees.push(y);
  const vide = optionnel || !v ? '<option value="">—</option>' : "";
  return `<span class="mois-choix"><select data-mc="m" aria-label="Mois">${vide}${MOIS.map((n, i) => `<option value="${String(i + 1).padStart(2, "0")}"${v && +v.slice(5) === i + 1 ? " selected" : ""}>${cap(n)}</option>`).join("")}</select>
    <select data-mc="a" aria-label="Année">${vide}${annees.map((y) => `<option${y === ya ? " selected" : ""}>${y}</option>`).join("")}</select><input type="hidden" ${attrs} value="${esc(v)}"></span>`;
}
document.addEventListener("change", (e) => {
  const sel = e.target.closest && e.target.closest("[data-mc]");
  if (!sel) return;
  const box = sel.closest(".mois-choix"), m = $('[data-mc="m"]', box).value, a = $('[data-mc="a"]', box).value, h = $("input[type=hidden]", box);
  h.value = m && a ? `${a}-${m}` : "";
  h.dispatchEvent(new Event("input", { bubbles: true }));
});
function champFait(f) {
  const v = f.valeur, id = `fv_${f.cle.replace(/\W/g, "_")}`, att = `id="${id}" class="faitv" data-fait="${esc(f.cle)}" aria-label="${esc(f.libelle)}"`;
  if (f.nature === "classe") return `<select ${att}><option value="">—</option>${"ABCDEFG".split("").map((c) => `<option${c === v ? " selected" : ""}>${c}</option>`).join("")}</select>`;
  if (f.nature === "choix") return `<select ${att}><option value="">—</option>${f.choix.map((c) => `<option value="${esc(c.valeur)}"${c.valeur === v ? " selected" : ""}>${esc(c.libelle)}</option>`).join("")}</select>`;
  if (f.nature === "date") return `<input ${att} type="date" value="${esc(v || "")}">`;
  if (f.nature === "mois") return champMois(att, v || "", true);
  const val = v === null ? "" : f.nature === "montant" ? enSaisie(v) : f.nature === "taux" ? String(v / 100).replace(".", ",") : String(v).replace(".", ",");
  return `<input ${att} ${["montant", "decimal", "taux"].includes(f.nature) ? 'inputmode="decimal"' : ["entier", "annee", "jour"].includes(f.nature) ? 'inputmode="numeric"' : ""} value="${esc(val)}">`;
}
function ligneFait(f, docId, aConfirmer) {
  const deja = f.statut === "applique" ? pill("Dans ton dossier", "green") : f.identique ? pill("Déjà dans ton dossier", "green") : "";
  const coche = f.valeur !== null && f.statut === "propose" && !f.identique && (!f.auxiliaire || aConfirmer > 0);
  const src = [f.page ? `page ${f.page}` : "", f.extrait ? `« ${esc(f.extrait)} »` : "", f.origine === "gpt" ? "proposé par GPT" : ""].filter(Boolean).join(" · ");
  return `<div class="fait"><label class="toggle"><input type="checkbox" class="faitc" data-fait="${esc(f.cle)}"${coche ? " checked" : ""}> <b>${esc(f.libelle)}${f.unite ? ` (${esc(f.unite)})` : ""}</b> ${deja}</label>
    ${champFait(f)}
    <small>${src ? src + "<br>" : ""}${f.actuel_txt !== null && !f.identique ? `Actuellement dans ton dossier : ${esc(f.actuel_txt)}<br>` : ""}Sert à : ${esc(f.sert)}</small>
    ${f.page ? btn(`docpage:${docId}:${f.page}`, `Voir la page ${f.page}`, "loupe", "link") : ""}</div>`;
}
function blocFaits(x, r) {
  const F = r.faits, trouves = F.faits.filter((f) => f.valeur !== null), reste = F.faits.filter((f) => f.valeur === null);
  return `<section class="box padded faits spaced" aria-labelledby="faitsT"><div class="bar"><h3 id="faitsT">Ce que cette pièce apprend à Lucarne</h3>
      ${F.a_confirmer ? pill(`${F.a_confirmer} à confirmer`, "yellow") : F.appliques ? pill("Dossier à jour", "green") : ""}</div>
    <p class="mini">${trouves.length ? "Coche ce qui est juste, corrige si besoin, puis mets ton dossier à jour : ces informations servent ensuite au budget, au contrôle des paiements, aux quittances et aux conseils." : F.lisible ? "Lucarne n’a rien trouvé automatiquement dans le texte de cette pièce. Tu peux saisir ce que tu y lis." : "Pièce scannée ou photo : saisis ce que tu y lis, Lucarne s’en servira partout."}</p>
    ${trouves.map((f) => ligneFait(f, x.id, F.a_confirmer)).join("")}
    ${reste.length ? `<details class="classic"${trouves.length ? "" : " open"}><summary>${trouves.length ? `Saisir à la main ce que Lucarne n’a pas trouvé (${reste.length})` : "Informations à saisir"}</summary>${reste.map((f) => ligneFait(f, x.id, F.a_confirmer)).join("")}</details>` : ""}
    ${statusLine("faitst")}
    <div class="wrap">${btn("faitsok:" + x.id, "Mettre à jour mon dossier", "valider", "primary")}${r.gpt && F.lisible && reste.length ? btn("faitsgpt:" + x.id, "Compléter avec GPT", "etoile") : ""}${F.a_confirmer ? btn("faitsignorer:" + x.id, "Ne rien reprendre", "fermer", "plain") : ""}</div></section>`;
}
async function ouvrirDocument(id, page) {
  const r = await api("/api/document?id=" + id);
  const x = r.document;
  const p = page || (x.valeurs.find((v) => v.page)?.page) || 1;
  const vue = x.mime === "application/pdf" ? `<iframe title="Pièce d’origine, page ${p}" data-piece="${esc(x.empreinte)}" data-page="${p}" src="${window.LucarneWeb ? "about:blank" : `/api/piece/${esc(x.empreinte)}#page=${p}`}"></iframe>` : `<img class="piece" data-piece="${esc(x.empreinte)}" src="${window.LucarneWeb ? "" : `/api/piece/${esc(x.empreinte)}`}" alt="Pièce d’origine : ${esc(x.nom)}">`;
  const val = (v) => typeof v.valeur === "number" && !/taux/i.test(v.cle) ? eur(v.valeur) : esc(String(v.valeur ?? ""));
  const etats = { ok: "Texte lu sur l’appareil.", sans_texte: "Pièce scannée sans texte : saisis les valeurs utiles à la main.", ocr_absent: "Photo : la lecture automatique n’est pas installée ici. Saisis les valeurs à la main.",
    illisible: "Lecture impossible : saisis les valeurs utiles à la main ou reprends plus tard.", delai_depasse: "Lecture trop longue, interrompue : saisis les valeurs à la main.", reporte: "Lecture reportée : saisis les valeurs à la main.", protege: "PDF protégé par un mot de passe : saisis les valeurs à la main." };
  pop(x.nom, `<div class="wrap">${pill(x.type_libelle, x.couleur)}${x.periode ? pill(x.periode, "grey") : ""}${pill(x.origine === "import" ? "Dossier importé" : "Ajoutée par toi", "grey")}</div>
    ${r.faits ? blocFaits(x, r) : ""}
    ${note(esc(etats[x.lecture] || "Valeurs à vérifier sur la pièce."), x.lisible ? "green" : "yellow", x.lisible ? "verifie" : "information")}
    <div class="cote spaced"><div class="page">${vue}</div><div><h3>Valeurs de la pièce</h3><div class="fields">
      ${x.valeurs.length ? x.valeurs.map((v) => `<div class="row">${tag(v.statut === "valide" || v.statut === "documente" || v.statut === "corrige" ? "verifie" : "information", (v.statut === "valide" || v.statut === "documente" ? "green" : "yellow") + " small")}
        <span><b>${esc(v.cle)}</b><small>${val(v)}${v.page ? ` · page ${v.page}` : ""} · ${esc(STATUTS[v.statut] || v.statut)}</small></span>
        <div class="acts">${v.page ? btn(`docpage:${x.id}:${v.page}`, `Voir la page ${v.page}`, "loupe") : ""}${btn(`val:${v.id}:valide`, "C’est juste", "valider")}${btn(`corr:${v.id}:${typeof v.valeur === "number" ? 1 : 0}`, "Corriger", "edition")}${btn(`val:${v.id}:je_ne_sais_pas`, "Je ne sais pas")}${btn(`val:${v.id}:plus_tard`, "Plus tard", "horloge")}</div></div>`).join("")
        : "<p>Aucune valeur repérée.</p>"}</div>
      ${btn("ajoutval:" + x.id, "Saisir une valeur à la main", "plus", "link")}
      ${x.pages_texte && x.pages_texte.length ? `<details class="classic"><summary>Texte lu sur l’appareil</summary>${x.pages_texte.map((t, i) => `<p class="mini"><b>Page ${i + 1}</b></p><pre class="texte-envoye">${esc(t.slice(0, 3000))}</pre>`).join("")}</details>` : ""}
    </div></div>${statusLine("docst")}
    ${footer(btn("classer:" + x.id, "Classer", "dossier") + `<a class="click out" data-piece="${esc(x.empreinte)}" href="${window.LucarneWeb ? "#" : `/api/piece/${esc(x.empreinte)}`}" target="_blank" rel="noopener">${icon("fichier")}Ouvrir l’original</a>` +
      (r.gpt && x.pages_texte && x.pages_texte.length ? btn("gptdoc:" + x.id + (r.copro ? ":copro" : ""), r.copro ? "Résumer avec GPT" : "Analyser avec GPT", "etoile") : ""))}
    ${r.analyses && r.analyses.length ? `<div class="spaced">${r.analyses.map((a) => mat("Résumé gardé le " + dateFr(a.cree_le), esc((a.resume || "").slice(0, 140)) + ((a.resume || "").length > 140 ? "…" : ""), "etoile", "yellow", `analyse:${a.id}:${x.id}`)).join("")}</div>` : ""}
    ${r.copro && !r.gpt ? note("Document de copropriété : active l’analyse GPT pour en obtenir un résumé, les dates et les démarches. " + btn("gpt", "Voir l’option", "", "link"), "grey", "etoile") : ""}
    <p class="muted mini">Empreinte ${esc(x.empreinte.slice(0, 16))}… · ${Math.round(x.octets / 1024)} Ko${x.pages ? " · " + x.pages + " page(s)" : ""}. L’original reste intact.</p>`, { wide: true });
  if (window.LucarneWeb) window.LucarneWeb.brancherPieces(dlg());
}
async function corrigerValeur(ext, nombre) {
  const c = $(`[data-a^="corr:${ext}:"]`).closest(".row");
  const lab = $("b", c).textContent;
  pop("Corriger la valeur", `<p>${esc(lab)}</p><label class="field">Nouvelle valeur${nombre ? " (€)" : ""}<input id="cv" autofocus ${nombre ? 'inputmode="decimal"' : ""}></label>${statusLine("cvst")}
    ${footer(btn("fermer", "Annuler") + btn(`corrok:${ext}:${nombre}`, "Enregistrer la correction", "valider", "primary"))}`, { focus: "#cv" });
}
function ajouterValeur(id) {
  pop("Saisir une valeur", `<p>Lis la valeur sur la pièce et recopie-la. Elle reste une donnée : jamais un paiement.</p>
    <label class="field">Intitulé<input id="av_k" placeholder="Ex. Montant total" autofocus></label>
    <div class="two"><label class="field">Montant (€)<input id="av_v" inputmode="decimal"></label><label class="field">Page<input id="av_p" inputmode="numeric"></label></div>
    ${statusLine("avst")}${footer(btn("doc:" + id, "Retour") + btn("avok:" + id, "Enregistrer", "valider", "primary"))}`, { focus: "#av_k" });
}
async function classerDoc(id) {
  const r = await api("/api/document?id=" + id);
  const x = r.document;
  pop("Classer la pièce", `<label class="field">Type<select id="cl_t">${Object.entries(r.types).map(([k, v]) => `<option value="${k}"${k === x.type ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
    <label class="field">Période (année ou mois)<input id="cl_p" value="${esc(x.periode || "")}" placeholder="2026 ou 2026-03"></label>
    <label class="field">Nom<input id="cl_n" value="${esc(x.nom)}"></label>${statusLine("clst")}
    ${footer(btn("doc:" + id, "Retour") + btn("clok:" + id, "Valider le classement", "valider", "primary"))}`);
}

/* ---------- ajouter ---------- */
function ajouter() {
  pop("Ajouter", `<p>Deux façons d’ajouter, toutes deux lues sur cet appareil.</p>
    ${mat("Importer mon dossier", "ZIP structuré : profil, prêt, démarches et pièces, avec résumé avant import", "zip", "green", "importer")}
    ${mat("Ajouter des pièces", "Une photo, un PDF ou un lot de fichiers en ZIP. Tu valides le classement.", "photo", "orange", "pieces")}
    ${note("Les documents restent sur ton appareil. Aucun envoi vers une IA.", "green", "cadenas")}`);
}
async function importer() {
  const [f] = await choisirFichiers(".zip,application/zip");
  if (!f) return;
  pop("Lecture du dossier", `<p role="status">Contrôle du ZIP sur cet appareil…</p>`);
  let r;
  try { r = await api("/api/import/apercu", undefined, { corps: await f.arrayBuffer(), entetes: { "Content-Type": "application/zip" } }); }
  catch (e) { return pop("Import refusé", note(esc(e.message), "orange", "information") + `<p>Tes données précédentes sont inchangées.</p>` + footer(btn("fermer", "Compris", "", "primary"))); }
  const s = r.resume;
  const liste = (t, a) => a.length ? `<h3>${t}</h3><ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
  window._import = r.jeton;
  pop("Vérifier le dossier", `${pill(s.jeu === "exemple" ? "Démo · données fictives" : "Dossier privé", s.jeu === "exemple" ? "yellow" : "green")}
    <p class="classic"><b>${esc(s.bien)}</b>${s.commune ? " · " + esc(s.commune) : ""}</p>
    ${s.deja_importe ? note("Ce dossier est déjà importé : l’importer à nouveau ne changera rien.", "green", "verifie") : ""}
    <div class="preview">${info("Pièces", s.pieces.length)}${info("Prêt", dateFr(s.pret_debut) + " → " + dateFr(s.pret_fin))}${info("Échéances prévues", s.echeances)}
      ${info("Occupants historiques", s.occupants)}${info("Points en conflit", s.conflits)}${info("Démarches", s.taches)}${info("Paiements rapprochés", s.paiements_rapproches)}</div>
    ${s.conflits_detail.map((c) => note(esc(c), "yellow")).join("")}
    <details class="classic" id="vis"><summary>Visualiser le détail</summary>${liste("Pièces", s.pieces.map((p) => `${p.nom} (${Math.round(p.octets / 1024)} Ko)`))}${liste("Informations manquantes", s.manquants)}
      ${liste("Avertissements", s.avertissements)}${liste("Écarts avec le fichier de contrôle", s.temoins)}
      ${s.differences.length ? `<h3>Différences avec le dossier actuel</h3><ul>${s.differences.map((d) => `<li>${esc(d.cle)} : ${esc(JSON.stringify(d.actuel))} → ${esc(JSON.stringify(d.nouveau))}${d.garde ? " (ta correction est gardée)" : ""}</li>`).join("")}</ul>` : ""}</details>
    ${footer(btn("importnon", "Annuler") + btn("importvis", "Visualiser", "loupe") + btn("importok", "Importer", "valider", "primary"))}`);
}
async function ajouterPieces() {
  const fs = await choisirFichiers(".pdf,.jpg,.jpeg,.png,.zip,application/pdf,image/jpeg,image/png,application/zip", true);
  if (!fs.length) return;
  pop("Lecture des pièces", `<p role="status" id="lotst">Lecture sur cet appareil…</p>`);
  let j, r;
  try {
    j = (await api("/api/lot/nouveau", {})).jeton;
    for (let i = 0; i < fs.length; i++) {
      $("#lotst") && ($("#lotst").textContent = `Lecture de ${i + 1} sur ${fs.length} : ${fs[i].name}`);
      r = await api("/api/lot/fichier", undefined, { corps: await fs[i].arrayBuffer(), entetes: { "Content-Type": "application/octet-stream", "X-Jeton": j, "X-Nom": encodeURIComponent(fs[i].name) } });
    }
  } catch (e) { if (j) api("/api/lot/annuler", { jeton: j }).catch(() => {}); return pop("Ajout refusé", note(esc(e.message), "orange") + footer(btn("fermer", "Compris", "", "primary"))); }
  window._lot = { jeton: j, r };
  const etats = { ok: "texte lu", sans_texte: "scan sans texte : saisie à la main", ocr_absent: "photo : saisie à la main", illisible: "illisible : saisie à la main", reporte: "lecture reportée", delai_depasse: "lecture interrompue", protege: "PDF protégé" };
  const types = r.types;
  pop("Vérifier le classement", `<p>${r.retenus.length} pièce(s) retenue(s), ${r.rejetes.length} refusée(s). Rien n’est enregistré avant ta validation.</p>
    ${r.retenus.map((p) => `<section class="box padded spaced" data-cle="${esc(p.cle)}"><div class="bar"><b>${esc(p.nom)}</b>${pill(etats[p.lecture] || p.lecture, p.lecture === "ok" ? "green" : "yellow")}</div>
      ${p.deja ? note(`Cette pièce est déjà classée (« ${esc(p.deja.nom)} »). Elle ne sera pas ajoutée une seconde fois.`, "green", "verifie") : ""}
      ${p.possible_doublon ? note(`Ressemble à « ${esc(p.possible_doublon.nom)} » (même type, année et montant). Vérifie avant de garder.`, "yellow") : ""}
      ${p.deja ? "" : `<div class="two"><label class="field">Type proposé<select class="lt">${Object.entries(types).map(([k, v]) => `<option value="${k}"${k === p.proposition.type ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
        <label class="field">Période<input class="lp" value="${esc(p.proposition.annee || "")}" placeholder="2026 ou 2026-03"></label></div>
        ${p.proposition.montants.length ? `<p class="mini muted">Montants repérés (à vérifier après classement) : ${p.proposition.montants.slice(0, 4).map((m) => eurTxt(m.montant_cents) + " p." + m.page).join(", ")}</p>` : ""}
        <label class="toggle"><input type="checkbox" class="li"> Ne pas garder cette pièce</label>`}</section>`).join("")}
    ${r.rejetes.length ? `<h3 class="section-gap">Refusées</h3>${r.rejetes.map((x) => info(esc(x.nom), esc(x.motif))).join("")}` : ""}
    ${statusLine("lotst2")}${footer(btn("lotnon", "Annuler") + (r.retenus.some((p) => !p.deja) ? btn("lotok", "Valider le classement", "valider", "primary") : btn("lotok", "Terminer", "valider", "primary")))}`, { wide: true });
}

/* ---------- démarches ---------- */
async function vDemarches() {
  const g = await api("/api/demarches");
  const ligne = (t, st) => mat(t.titre, esc(t.date_texte.length > 60 ? (CATS[t.categorie] || cap(t.categorie || "")) + (t.note ? " · " + t.note : "") : (CATS[t.categorie] || "") + " · " + t.date_texte),
    st === "fait" ? "verifie" : st === "reporte" ? "horloge" : t.courrier ? "message" : "taches", st === "reporte" ? "yellow" : "green", "tache:" + t.id,
    `<span class="end">${pill(st === "fait" ? (t.preuve_jointe ? "Terminé · preuve jointe" : "Terminé · déclaré") : st === "reporte" ? "Reporté" : t.etat === "en_cours" ? "En cours" : "À vérifier", st === "fait" ? "green" : st === "reporte" ? "yellow" : "grey")}</span>`);
  $("#page").innerHTML = heading("Mes démarches", false) + `<section class="box padded tasklist"><div class="bar"><h2>Mon suivi</h2>${pill(g.nb_terminees + " sur " + g.total + " terminées", "green")}</div>
    ${g.priorite ? `<p class="eyebrow spaced">${icon("soleil")}Priorité</p>${ligne(g.priorite, g.priorite.reportee ? "reporte" : "")}` : "<p>Aucune démarche en attente.</p>"}
    ${g.a_faire.length ? `<p class="eyebrow spaced">À faire ensuite</p>${g.a_faire.map((t) => ligne(t, "")).join("")}` : ""}
    ${g.reportees.length ? `<p class="eyebrow spaced">${icon("horloge")}Reportées</p>${g.reportees.map((t) => ligne(t, "reporte")).join("")}` : ""}
    ${g.terminees.length ? `<p class="eyebrow spaced">${icon("verifie")}Terminées</p>${g.terminees.map((t) => ligne(t, "fait")).join("")}` : ""}</section>
    <div class="spaced">${note("Reporter une démarche la garde dans cette liste avec sa date. Tu peux reprendre ton brouillon à tout moment. Un fait déclaré et un justificatif reçu restent distincts.", "grey", "horloge")}</div>
    ${g.historique.length ? `<details class="classic"><summary>Historique</summary>${g.historique.map((h) => `<p class="mini">${dateFr(h.le)} ${esc(h.le.slice(11, 16))} · ${esc(h.titre || h.tache_id)} : ${esc({ commencer: "commencée", plus_tard: "reportée", deja_fait: "terminée", a_reprendre: "à reprendre", rouvrir: "réactivée", copie: "brouillon copié" }[h.evenement] || h.evenement)}</p>`).join("")}</details>` : ""}`;
}
async function ouvrirTache(id) {
  const g = await api("/api/demarches");
  const t = [g.priorite, ...g.a_faire, ...g.reportees, ...g.terminees].find((x) => x && x.id === id);
  if (!t) return toast("Démarche introuvable.");
  if (t.etat === "a_verifier" && !t.reportee) api("/api/tache", { id, action: "commencer" }).catch(() => {});
  let c = null;
  if (t.courrier) c = (await api("/api/demarche/brouillon?id=" + encodeURIComponent(id))).courrier;
  const fait = t.etat === "fait";
  pop(t.titre, `<div class="wrap">${pill(CATS[t.categorie] || cap(t.categorie || "Démarche"), "green")}${pill(fait ? "Terminé" : t.reportee ? "Reporté" : "En cours", fait ? "green" : t.reportee ? "yellow" : "grey")}</div>
    <p class="classic">${esc(t.action)}</p><p><small>${esc(t.date_texte)}</small></p>
    ${c ? `<label class="field">Ton brouillon<textarea id="draft" data-c="${c.id}" maxlength="20000">${esc(c.corps)}</textarea></label>
      <div class="wrap">${btn("copier:" + c.id + ":" + id, "Copier", "copier", "primary")}${fait ? btn("rouvrir:" + id, "Réactiver", "edition") : t.reportee ? btn("reprendre:" + id, "Reprendre maintenant", "edition") : btn("plustard:" + id, "Plus tard", "horloge")}</div>
      ${statusLine("copymsg", c.statut === "copie" ? "Déjà copié une fois. Copier ne veut pas dire envoyé." : "Rien ne sera envoyé. Tes modifications sont enregistrées sur cet appareil.")}`
      : `<div class="wrap">${t.ecran ? btn("ecran:" + t.ecran, t.bouton, t.ecran === "comparer" ? "courbe" : "budget", "primary") : ""}${fait ? btn("rouvrir:" + id, "Réactiver", "edition") : t.reportee ? btn("reprendre:" + id, "Reprendre maintenant", "edition") : btn("plustard:" + id, "Plus tard", "horloge")}</div>`}
    ${note("À conserver ensuite · " + esc(t.preuve_attendue), "grey", "dossier")}
    ${t.liens.length ? `<details class="classic"><summary>Liens officiels</summary>${t.liens.map((l) => `<p><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.titre)} ↗</a></p>`).join("")}</details>` : ""}
    ${fait ? `<p class="note">Terminée le ${dateFr(t.fait_le)}${t.preuve_jointe ? " · preuve jointe" : " · déclarée, sans justificatif joint"}${t.note ? " · " + esc(t.note) : ""}.</p>`
      : footer(btn("fait:" + id, "Marquer comme fait", "verifie") + btn("reprise:" + id, "Service indisponible : reprendre plus tard", "pause"))}`);
}
let tSave;
document.addEventListener("input", (e) => {
  if (e.target.id === "draft") {
    clearTimeout(tSave);
    const id = +e.target.dataset.c, v = e.target.value;
    $("#copymsg").textContent = "Brouillon modifié…";
    tSave = setTimeout(() => api("/api/courrier/modifier", { id, corps: v }).then(() => { $("#copymsg") && ($("#copymsg").textContent = "Brouillon enregistré sur cet appareil. Rien n’est envoyé."); }).catch(erreur), 500);
  }
});
addEventListener("pagehide", () => { const t = $("#draft"); if (t) fetch("/api/courrier/modifier", { method: "POST", keepalive: true, headers: { "X-LM": "1", "Content-Type": "application/json" }, body: JSON.stringify({ id: +t.dataset.c, corps: t.value }) }).catch(() => {}); });
async function confirmerFait(id) {
  const d = await api("/api/documents");
  pop("Terminer la démarche ?", `<p>Le brouillon n’est pas envoyé. Tu pourras réactiver la démarche.</p>
    <label class="field">Joindre une preuve (facultatif)<select id="fp"><option value="">Aucune : je déclare l’avoir fait</option>${d.documents.map((x) => `<option value="${x.id}">${esc(x.nom)}${x.periode ? " · " + esc(x.periode) : ""}</option>`).join("")}</select></label>
    ${btn("ajouter", "Ajouter d’abord la pièce", "plus", "link")}
    <label class="field">Note (facultatif)<input id="fn" maxlength="300" placeholder="Ex. réponse reçue le 12/01"></label>
    ${footer(btn("tache:" + id, "Retour") + btn("faitok:" + id, "Terminer", "valider", "primary"))}`);
}

/* ---------- assistant ---------- */
const QUESTIONS = ["Comment est calculé mon solde ?", "Quels documents me manquent ?", "Que faire maintenant ?", "Préparer un message au syndic"];
function vAssistant() {
  $("#page").innerHTML = `<div class="compact">${heading("Mon assistant", false)}<div class="flex space"><span class="sun" aria-hidden="true"><img src="identite/illustrations/compagnon.svg" alt=""></span>
    <div><b>Comment puis-je t’aider ?</b><div class="muted">Réponses locales${ETAT.gpt_active ? " · GPT activé, sur confirmation à chaque fois" : " · GPT désactivé"}</div></div></div>
    <div class="chat stack" id="chat" aria-live="polite">${CHAT.length ? CHAT.map(bulle).join("") : QUESTIONS.map((q) => btn("ask:" + q, q, "message", "question")).join("")}</div>
    <form id="question" class="compose spaced"><input aria-label="Ta question" placeholder="Écris ta question…" maxlength="300" required autocomplete="off"><button class="primary" aria-label="Envoyer ma question">${icon("papier")}</button></form>
    <div class="bar"><small>Les réponses viennent de ton dossier, sur cet appareil.</small>${btn(CHAT.length ? "effacerchat" : "confidentialite", CHAT.length ? "Effacer" : "Confidentialité", "", "link")}</div></div>`;
  const ch = $("#chat"); if (CHAT.length) ch.lastElementChild.scrollIntoView({ block: "end" });
}
const bulle = (c) => c.me ? `<div class="bubble me">${esc(c.texte)}</div>` : `<div class="bubble${c.gpt ? " gpt" : ""}">${c.gpt ? "<b>Réponse de GPT, à vérifier</b>\n" : ""}${esc(c.texte)}${c.source ? `\n<small>Source : ${esc(c.source)}</small>` : ""}${c.action ? `<div>${btn("act:" + c.action.type + ":" + (c.action.id ?? ""), c.action.libelle || "Ouvrir")}</div>` : ""}${c.gptq ? `<div>${btn("gptq:" + c.gptq, "Demander aussi à GPT", "etoile")}</div>` : ""}</div>`;
async function demander(q) {
  CHAT.push({ me: true, texte: q });
  try { const r = await api("/api/assistant", { question: q, mois: MOISSEL }); CHAT.push({ texte: r.texte, source: r.source, action: r.action, gptq: ETAT.gpt_active ? CHAT.length - 1 : null }); }
  catch (e) { CHAT.push({ texte: e.message }); }
  if (TAB !== "assistant") await aller("assistant"); else vAssistant();
  $("#question input") && $("#question input").focus();
}
document.addEventListener("submit", (e) => { if (e.target.id === "question") { e.preventDefault(); const i = e.target.elements[0]; const q = i.value.trim(); if (q) { i.value = ""; demander(q); } } });
async function action(a) {
  if (a.type === "courrier") return pop("Brouillon", `<label class="field">Ton brouillon<textarea id="draft" data-c="${a.id}"></textarea></label>${statusLine("copymsg")}`, { init: async () => { const c = (await api("/api/courriers")).courriers.find((x) => x.id === a.id); $("#draft").value = c ? c.corps : ""; } });
  if (a.type === "tache") return ouvrirTache(a.id);
  if (a.type === "piece") return ouvrirDocument(a.id);
  if (a.type === "ecran") return aller(a.id);
  if (a.type === "pret") return detailPret();
  if (a.type === "calcul") { MOISSEL = a.id; return detailMetric(2); }
}

/* ---------- prêt, charges, banque, occupants ---------- */
async function detailPret() {
  const d = await api("/api/pret"); const p = d.pret;
  if (!p) return pop("Prêt", "<p>Aucun tableau de prêt.</p>");
  pop("Mon prêt", `${pill("Taux fixe " + (d.taux !== null ? (d.taux / 100).toLocaleString("fr-FR") + " %" : "?") + " hors assurance", "violet")}
    <div class="preview">${info("Capital restant aujourd’hui", eur(p.restant))}${info("Échéances au tableau", p.nb)}${info("Total des échéances", eur(p.total.echeance))}${info("dont capital", eur(p.total.capital_rembourse))}${info("dont intérêts", eur(p.total.interets))}${info("dont assurance et frais", eur(p.total.assurance_frais))}</div>
    <p>Une seule sortie bancaire par échéance. Le capital réduit la dette et la trésorerie, mais n’est pas une charge déductible.</p>
    ${d.contrainte ? note(esc(d.contrainte), "yellow") : ""}
    <h3 class="section-gap">Par année</h3><div class="scroll"><table><thead><tr><th>Année</th><th>Couverture</th><th class="n">Capital</th><th class="n">Intérêts</th><th class="n">Assurance</th><th class="n">Total</th></tr></thead>
    <tbody>${p.annees.map((a) => `<tr><td>${a.annee}</td><td>${esc(a.couverture)}</td><td class="n">${eur(a.capital_rembourse)}</td><td class="n">${eur(a.interets)}</td><td class="n">${eur(a.assurance_frais)}</td><td class="n">${eur(a.echeance)}</td></tr>`).join("")}</tbody></table></div>
    ${p.changements.length ? `<p>Changements de mensualité : ${p.changements.map((c) => `${dateFr(c.date)} (${eurTxt(c.avant)} → ${eurTxt(c.apres)})`).join(", ")}</p>` : ""}
    <details class="classic"><summary>Toutes les échéances</summary><div class="scroll"><table><thead><tr><th>Date</th><th class="n">Capital</th><th class="n">Intérêts</th><th class="n">Assurance</th><th class="n">Échéance</th><th class="n">Reste</th><th>Page</th></tr></thead>
    <tbody>${p.lignes.map((r) => `<tr><td>${dateFr(r.date)}</td><td class="n">${eur(r.capital_rembourse)}</td><td class="n">${eur(r.interets)}</td><td class="n">${eur(r.assurance_frais)}</td><td class="n">${eur(r.echeance)}${r.equilibre ? "" : " (déséquilibre)"}</td><td class="n">${eur(r.capital_apres)}</td><td>${r.page || ""}</td></tr>`).join("")}</tbody></table></div></details>
    ${p.versions.length > 1 ? `<p class="mini muted">Tableaux conservés : ${p.versions.map((v) => `v${v.version} du ${dateFr(v.cree_le)}${v.actif ? " (actif)" : ""}`).join(", ")}</p>` : ""}`, { wide: true });
}
async function gererCharges() {
  const d = await api("/api/charges");
  pop("Charges et dépenses", `${d.charges.map((c) => mat(c.libelle, `${esc(c.frequence)}${c.annee ? " · " + c.annee : ""}${c.date ? " · " + dateFr(c.date) : ""} · ${esc(STATUTS[c.statut] || c.statut)}${c.note ? " · " + esc(c.note) : ""}`, c.poste === "copropriete" ? "immeuble" : "facture", c.immobilise ? "green" : "orange", "charge:" + c.id, `<b class="amount">${eur(c.montant)}</b>`)).join("")}
    <div class="wrap spaced">${btn("repartir", "Répartir une facture sur plusieurs postes", "facture", "link")}</div>
    <h3 class="section-gap">Ajouter une dépense</h3><div class="two"><label class="field">Libellé<input id="cl" placeholder="Ex. remplacement du chauffe-eau"></label>
    <label class="field">Poste<select id="cp"><option value="travaux">Travaux</option><option value="mobilier">Mobilier</option><option value="copropriete">Copropriété</option><option value="assurance_pno">Assurance</option><option value="taxe_fonciere">Taxe foncière</option><option value="cfe">CFE</option><option value="honoraires">Honoraires</option><option value="logiciel">Logiciel</option><option value="frais_bancaires">Frais bancaires</option><option value="autre">Autre</option></select></label>
    <label class="field">Montant (€)<input id="cm" inputmode="decimal"></label><label class="field">Date<input id="cd" type="date"></label></div>
    ${statusLine("chst")}${footer(btn("fermer", "Fermer") + btn("chargeok", "Ajouter", "plus", "primary"))}`);
}
async function rapprochement() {
  const d = await api("/api/banque");
  const libres = d.lignes.filter((l) => !l.paiement_id && l.montant > 0);
  window._releve = d.lignes;
  pop("Relevé bancaire", `<p>Importe l’extrait de compte de ta banque, au format Excel (.xlsx ou .xls) ou CSV. Lucarne vérifie ensuite que tout a été payé : loyers, échéances du prêt, copropriété, assurance, impôts. Rien n’est pointé sans ta confirmation.</p>
    <div class="wrap">${btn("csv", "Importer un relevé (Excel ou CSV)", "telecharger", "primary")}${d.lignes.length ? btn("verifpaie", "Vérifier les paiements", "verifie") + btn("nettoyer", "Ne garder que la location", "fermer") : ""}</div>
    <h3 class="section-gap">À rapprocher (${libres.length})</h3>
    ${libres.map((l) => `<div class="row"><span><b>${dateFr(l.date)} · ${esc(l.libelle)}</b><small>${l.suggestions.length ? "Correspondances : " : "Aucune correspondance évidente."}</small>
      <span class="wrap">${l.suggestions.map((s) => btn(`aff:${l.id}:${s.mois}`, cap(s.libelle) + " · " + s.motifs.join(", "))).join("")}${btn("ecarter:" + l.id, "Écarter")}</span></span><b class="amount">${eur(l.montant)}</b></div>`).join("") || "<p>Aucune ligne en attente.</p>"}
    ${statusLine("bkst")}`, { wide: true });
}
const ST_PAIE = { paye: ["Pointé", "green", "verifie"], trouve: ["Trouvé", "green", "verifie"], partiel: ["Incomplet", "orange", "information"],
  absent: ["Pas trouvé", "orange", "information"], plus: ["Plus que prévu", "yellow", "information"], hors_releve: ["Hors relevé", "grey", "horloge"], different: ["Montant différent", "yellow", "information"],
  coherent: ["Cohérent", "green", "verifie"], ecart: ["Écart", "yellow", "information"], info: ["À comparer", "grey", "information"] };
const stPaie = (s) => pill(...(ST_PAIE[s] || ["?", "grey"]).slice(0, 2));
const lignePaie = (l) => l ? `${dateFr(l.date)} · ${esc(l.libelle)} · ${eurTxt(l.montant)}` : "";
async function verifPaiements(message) {
  const v = await api("/api/banque/verifier");
  window._verif = v;
  if (v.vide) return pop("Vérifier les paiements", `<p>Importe d’abord un relevé.</p>${footer(btn("csv", "Importer un relevé", "telecharger", "primary"))}`);
  const r = v.resume;
  const titre = (t, ok, n) => `<div class="bar section-gap"><h3>${t}</h3>${n ? pill(`${ok} sur ${n}`, ok === n ? "green" : "orange") : ""}</div>`;
  pop("Tout a-t-il été payé ?", `${message ? note(esc(message), "green", "verifie") : ""}
    <p>Relevé du ${dateFr(v.du)} au ${dateFr(v.au)} · ${v.nb_lignes} opération(s). Il ne montre que ce compte : un paiement fait depuis un autre compte n’y apparaît pas.</p>
    ${titre("Loyers", r.loyers_ok, r.loyers)}
    ${v.attendu_actuel ? `<p class="mini">Virement attendu chaque mois : <b>${eurTxt(v.attendu_actuel.total)}</b> (${detailAttendu(v.attendu_actuel)}). ${btn("accessoires", "Modifier", "", "link")}</p>` : ""}
    ${v.habitude && v.habitude.avance ? `<p class="mini">Ton locataire vire d’habitude vers le ${v.habitude.jour} du mois précédent : un virement de fin de mois compte pour le mois suivant.</p>` : ""}
    ${v.loyers.map((x) => `<div class="row"><span><b>${esc(cap(x.libelle))} · ${eurTxt(x.attendu)}</b><small>${esc(x.texte)}${x.lignes.length ? "<br>" + x.lignes.map(lignePaie).join("<br>") : ""}</small></span><span class="end">${stPaie(x.statut)}</span></div>`).join("") || "<p>Aucun loyer attendu sur cette période.</p>"}
    ${v.sans_depenses ? `<p class="mini">Relevé limité aux versements reçus : les dépenses (prêt, syndic, impôts) ne sont pas vérifiées.</p>` : ""}
    ${v.jour_paiement_connu ? "" : `<p class="mini">Jour de paiement du loyer inconnu : Lucarne laisse dix jours. Indique-le dans « Mon dossier » pour plus de précision.</p>`}
    ${v.a_pointer.length ? `<div class="box padded"><p><b>${v.a_pointer.length} versement(s) trouvés</b>, pas encore pointés :</p>${v.a_pointer.map((x, i) => `<label class="toggle"><input type="checkbox" class="vpt" value="${i}" checked> ${dateFr(x.date)} · ${eurTxt(x.montant)} → loyer de ${esc(moisLib(x.mois))}${x.payeur === "caf" ? " (CAF)" : ""}<small> · ${esc(x.libelle)}</small></label>`).join("")}
      <div class="wrap">${btn("vpointer", "Pointer la sélection", "valider", "primary")}</div></div>` : ""}
    ${v.pret.length ? titre("Échéances du prêt", r.pret_ok, r.pret) + v.pret.map((x) => `<div class="row"><span><b>${dateFr(x.date)} · ${eurTxt(x.attendu)}</b><small>${x.ligne ? lignePaie(x.ligne) : "Aucun prélèvement de ce montant autour de cette date"}</small></span><span class="end">${stPaie(x.statut)}</span></div>`).join("") : ""}
    ${v.copro ? `<div class="bar section-gap"><h3>Copropriété</h3>${stPaie(v.copro.statut)}</div><p class="mini">${esc(v.copro.texte)}</p>
      <div class="preview">${v.copro.attendu !== null ? info(`Attendu (${v.copro.nb_mois} mois × ${eurTxt(v.copro.mensuel)})`, eur(v.copro.attendu)) : ""}${info("Payé au syndic dans ce relevé", eur(v.copro.paye))}</div>
      ${v.copro.lignes.map((l) => `<p class="mini">${lignePaie(l)}</p>`).join("")}` : ""}
    ${v.depenses.length ? titre("Autres dépenses connues", r.depenses_ok, r.depenses) + v.depenses.map((x) => `<div class="row"><span><b>${esc(x.libelle)} · ${eurTxt(x.attendu)}${x.date ? " · prévu le " + dateFr(x.date) : " par an"}</b><small>${x.ligne ? lignePaie(x.ligne) : (x.lignes || []).map(lignePaie).join("<br>") || (x.statut === "hors_releve" ? "Paiement annuel : sans doute à une autre période que ce relevé" : "Pas dans ce relevé (payé à une autre date ou depuis un autre compte ?)")}</small></span><span class="end">${stPaie(x.statut)}</span></div>`).join("") : ""}
    ${v.non_expliques.length ? `<details class="classic section-gap"><summary>${v.non_expliques.length} opération(s) que Lucarne n’explique pas</summary>${v.non_expliques.map((l) => `<p class="mini">${lignePaie(l)}</p>`).join("")}<p class="mini">Une dépense liée au logement ? Ajoute-la dans Budget → Charges.</p></details>` : ""}
    ${statusLine("vpst")}${footer(btn("banque", "Relevé bancaire", "banque") + (r.loyers_plus ? btn("accessoires", "Montant attendu", "edition") : "") + (r.loyers_a_voir ? btn("relance", "Préparer une relance", "message") : ""))}`, { wide: true });
}
async function importerCsv() {
  const [f] = await choisirFichiers(".csv,.xlsx,.xls,.txt,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  if (!f) return;
  let a;
  try { a = await api("/api/banque/apercu", undefined, { corps: await f.arrayBuffer(), entetes: { "Content-Type": "application/octet-stream" } }); } catch (e) { return erreur(e); }
  window._csv = a;
  const roles = [["date", "Date"], ["montant", "Montant (une colonne)"], ["credit", "Crédit"], ["debit", "Débit"], ["libelle", "Libellé"], ["ident", "Identifiant d’opération"]];
  const sel = (k) => `<select id="c_${k}"><option value="">—</option>${a.entetes.map((e, i) => `<option value="${i}"${a.suggestion[k] === i ? " selected" : ""}>${esc(e)}</option>`).join("")}</select>`;
  pop("Choisir les colonnes", `<p>${a.nb} ligne(s) lues · ${esc(a.format || "CSV")}${a.feuille ? " · feuille « " + esc(a.feuille) + " »" : ""}${a.separateur ? " · séparateur « " + esc(a.separateur === "\t" ? "tabulation" : a.separateur) + " »" : ""} · titres trouvés ligne ${a.ligne_titres || 1}.</p>
    <p class="mini">Les lignes d’information au-dessus des titres (titulaire, numéro de compte) ne sont pas gardées.</p>
    <div class="two">${roles.map(([k, l]) => `<label class="field">${l}${sel(k)}</label>`).join("")}</div>
    <div class="box padded"><label class="toggle"><input type="checkbox" id="flt"${(a.filtre.mots || []).length ? " checked" : ""}> Ne garder que les lignes de la location</label>
      <label class="field">Mots à chercher dans le libellé (séparés par des virgules)<input id="fltm" value="${esc((a.filtre.mots || []).join(", "))}" placeholder="Ex. DUPONT, CAF"></label>
      ${caseMontants(a.filtre)}
      <label class="toggle"><input type="checkbox" id="fltd"${a.filtre.depenses ? " checked" : ""}> Garder aussi les dépenses du logement (prêt, syndic, assurance, impôts)</label>
      <p class="mini">Les autres lignes de ton compte ne sont pas enregistrées dans Lucarne.</p></div>
    <div id="ap"></div>${statusLine("csvst")}
    ${footer(btn("banque", "Retour") + btn("csvvoir", "Aperçu", "loupe") + btn("csvok", "Importer", "valider", "primary"))}`, { wide: true });
}
const caseMontants = (f) => (f.attendus || []).length ? `<label class="toggle"><input type="checkbox" id="fltn"${f.montants !== false ? " checked" : ""}> Garder aussi les virements reçus de ${f.attendus.slice(0, 3).map(eurTxt).join(" ou ")}, même sans ce nom (payé depuis un autre compte)</label>` : "";
const lireFiltre = () => ({ mots: $("#fltm").value.split(",").map((x) => x.trim()).filter((x) => x.length >= 2), depenses: $("#fltd").checked, montants: $("#fltn") ? $("#fltn").checked : true });
const filtreReleve = () => $("#flt") && $("#flt").checked ? lireFiltre() : null;
const colonnes = () => Object.fromEntries(["date", "montant", "credit", "debit", "libelle", "ident"].map((k) => [k, $("#c_" + k).value]).filter(([, v]) => v !== "").map(([k, v]) => [k, +v]));
async function occupants() {
  const d = await api("/api/budget");
  pop("Occupants", `<p>Signataires, présents et payeurs sont distincts. Aucun nouveau bail n’est supposé et aucune date n’est inventée.</p>
    ${d.occupants.map((o) => mat(o.nom_usage || o.code, `${esc(o.role)} · identité ${o.identite_validee ? "validée" : "non validée"} · signataire : ${esc(o.signataire === "a_verifier" ? "à vérifier" : o.signataire)} · présent : ${esc(o.present === "a_verifier" ? "à vérifier" : o.present)}`, "accueil", o.identite_validee ? "green" : "grey", "occ:" + o.code)).join("")}`);
  window._occ = d.occupants;
}
function verifierOccupant(code) {
  const o = window._occ.find((x) => x.code === code);
  const sel = (id, v) => `<select id="${id}">${["oui", "non", "a_verifier"].map((x) => `<option value="${x}"${x === v ? " selected" : ""}>${x === "a_verifier" ? "à vérifier" : x}</option>`).join("")}</select>`;
  pop(o.nom_usage || o.code, `<p>${esc(o.role)}. Ne valide que ce qui est prouvé par une pièce.</p>
    <label class="field">Nom complet tel qu’au bail<input id="on" value="${esc(o.nom_usage || "")}"></label>
    <div class="two"><label class="field">Signataire du bail${sel("os", o.signataire)}</label><label class="field">Présent${sel("op", o.present)}</label><label class="field">Payeur${sel("opy", o.payeur)}</label></div>
    <label class="toggle"><input type="checkbox" id="ov2"${o.identite_validee ? " checked" : ""}> J’ai vérifié cette identité sur une pièce</label>${statusLine("ocst")}
    ${footer(btn("occupants", "Retour") + btn("occok:" + code, "Enregistrer", "valider", "primary"))}`);
}
function question(cle, libelle, valeur, suite) {
  window._suite = suite;
  pop("Une seule précision", `<label class="field">${esc(libelle)}<input id="qv" value="${esc(valeur || "")}" maxlength="200" autofocus></label>${statusLine("qst")}${footer(btn("fermer", "Plus tard") + btn("qok:" + cle, "Enregistrer", "valider", "primary"))}`, { focus: "#qv" });
}
async function saisirVentilation() {
  const d = await api("/api/budget");
  const att = d.mois.length ? d.mois[d.mois.length - 1].attendu : null;
  pop("Répartition du loyer", `<p>À confirmer avec le bail ou un accord écrit. Montant attendu actuel : ${eurTxt(att)} charges comprises.</p>
    <div class="two"><label class="field">Loyer hors charges (€)<input id="vh" inputmode="decimal" value="${esc(enSaisie(d.ventilation?.loyer_hc_cents))}"></label>
    <label class="field">Charges (€)<input id="vc" inputmode="decimal" value="${esc(enSaisie(d.ventilation?.charges_cents))}"></label></div>
    <label class="field">Applicable depuis le mois${champMois('id="vdep"', d.ventilation?.depuis && d.ventilation.depuis !== "0000-00" ? d.ventilation.depuis : (d.conditions.slice(-1)[0]?.depuis || ""))}</label>
    ${statusLine("vt")}${footer(btn("fermer", "Annuler") + btn("ventok", "Confirmer", "valider", "primary"))}`, { init: () => {
    const maj = () => { const a = lireEuros($("#vh").value), b = lireEuros($("#vc").value); $("#vt").textContent = a !== null && b !== null ? `Total ${eurTxt(a + b)}${att !== null && a + b !== att ? " : différent du montant attendu (" + eurTxt(att) + ")" : ""}` : ""; };
    $("#vh").oninput = $("#vc").oninput = maj; maj(); } });
}
async function quittance(mois) {
  const c = await api("/api/quittance?mois=" + encodeURIComponent(mois));
  if (c.manque.length) {
    const p = c.manque[0];
    if (typeof p === "string") return pop("Document impossible", `<p>${esc(p)}</p>`);
    if (p.cle === "loyer.ventilation") return pop("Avant la quittance", `<p>Il manque : ${esc(p.texte)}.</p><p>Le versement reste bien pointé.</p>${footer(btn("ventilation", "Confirmer la répartition", "valider", "primary"))}`);
    if (p.cle === "occupant.identite") return pop("Avant le document", `<p>Il manque : ${esc(p.texte)}.</p>${footer(btn("occupants", "Vérifier les occupants", "valider", "primary"))}`);
    return question(p.cle, p.texte, "", () => quittance(mois));
  }
  try { const f = await telecharger("/api/quittance.pdf?mois=" + encodeURIComponent(mois)); enregistrerFichier(f.octets, f.nom, "application/pdf");
    pop(c.nature === "quittance" ? "Quittance prête" : "Reçu prêt", note(`${esc(f.nom)} est téléchargé. Vérifie-le, puis transmets-le toi-même.`, "green", "verifie")); }
  catch (e) { erreur(e); }
}
async function historiqueVersements() {
  const d = await api("/api/budget");
  pop("Historique des versements", d.paiements.length ? d.paiements.map((p) => `<div class="row"><span><b>${dateFr(p.date_banque)} · ${esc(p.payeur)}</b><small>${p.affectations.map((a) => `${esc(cap(moisLib(a.mois)))} : ${eurTxt(a.montant)} (${esc(a.nature)})`).join(", ")}${p.annule ? ` · annulé (${esc(p.motif_annulation || "")})` : ""}</small></span><b class="amount">${eur(p.montant)}</b>${p.annule ? "" : btn("annulerv:" + p.id, "Annuler")}</div>`).join("") : "<p>Aucun versement pointé.</p>");
}

/* ---------- simulations ---------- */
let SIM = null;
async function comparer(param) {
  const d = SIM && param ? SIM : await api("/api/simulations");
  SIM = d;
  if (!d.disponible) return pop("Comparer les scénarios", "<p>Aucune simulation de référence.</p>");
  const r = param || d.reference, copie = !!param;
  if (r.suspendu) return pop("Comparer les scénarios", note(esc(r.message), "yellow"));
  const p = r.parametres, R = r.resultats;
  pop(`Budget ${p.annee}`, `${pill(copie ? "Copie modifiée · simulation" : "Simulation de référence", "yellow")}
    <p class="classic">Solde mensuel moyen après estimation des impôts et des frais annuels, avec un loyer de ${eurTxt(p.loyer_cc_cents)}. ${d.valide_pour_declaration ? "" : "Règles « À vérifier » : aucun chiffre n’est définitif."}</p>
    <div class="split">${["micro", "reel_sans_honoraires", "reel_avec_honoraires"].map((k) => { const x = R[k]; return `<div class="box scen"><small>${esc(x.nom)}</small><strong>${eur(x.solde_mensuel, true)}</strong><small>${x.solde_mensuel < 0 ? "par mois, à compléter de ta poche" : "par mois"}${x.applicable === false ? " · hors plafond" : ""}</small>${btn("formule:" + k, "Comment est-ce calculé ?", "", "link")}</div>`; }).join("")}</div>
    <div class="preview">${info("Gain du réel sans honoraires sur l’année", eur(r.gain_reel, true))}${info("Gain du réel avec honoraires", eur(r.gain_reel_honoraires, true))}
      ${["micro", "reel_sans_honoraires", "reel_avec_honoraires"].map((k) => info("Seuil d’équilibre · " + esc(R[k].nom), R[k].seuil_loyer_cents === null ? "non atteignable" : eur(R[k].seuil_loyer_cents) + " / mois")).join("")}</div>
    <p>Trois lignes à ne pas confondre : l’argent disponible (solde), le résultat servant à l’impôt (base) et le capital remboursé, qui réduit la dette sans être une charge.</p>
    <details class="classic"><summary>Hypothèses</summary><ul>${r.hypotheses.map((x) => `<li><small>${esc(x)}</small></li>`).join("")}</ul></details>
    <details class="classic"><summary>Règles utilisées et leur statut</summary>${d.regles.map((g) => `<p class="mini"><b>${esc(g.libelle)}</b> : ${esc(g.valeur)} · ${esc(g.periode)} · <b>${esc(g.statut)}</b> (vérifié le ${dateFr(g.verifie_le)}) · <a href="${esc(g.source)}" target="_blank" rel="noopener noreferrer">source ↗</a></p>`).join("")}</details>
    ${footer(btn("modsim", "Modifier une copie", "edition", "primary") + (copie ? btn("comparer", "Rétablir la référence", "horloge") + btn("gardersim", "Garder cette copie", "valider") : "") + (d.copies.length ? btn("copiessim", `Copies (${d.copies.length})`, "dossier") : ""))}
    ${note("Exemple de calcul à vérifier. Aucune déclaration n’est produite et le bail ne change pas.", "grey")}`, { wide: true });
  window._simr = r;
}
function formule(k) {
  const r = window._simr, x = r.resultats[k], p = r.parametres;
  const pct = (bp) => (bp / 100).toLocaleString("fr-FR") + " %";
  let f = info("Recettes (loyer × mois loués)", eur(x.recettes));
  if (x.abattement !== undefined) f += info(`Abattement (${pct(p.abattement_bp)}, minimum ${eurTxt(p.minimum_abattement_cents)})`, eur(-x.abattement));
  else {
    f += info("Frais (copropriété, taxe, assurance, CFE)", eur(-x.frais)) + info("Intérêts et assurance du prêt", eur(-x.interets_assurance));
    if (x.honoraires) f += info("Honoraires et logiciel", eur(-x.honoraires));
    if (x.travaux) f += info("Travaux", eur(-x.travaux));
    f += info("Résultat avant amortissement", eur(x.resultat_avant_amortissement)) + info("Amortissement utilisé", eur(-x.amortissement_utilise));
    if (x.amortissement_non_utilise) f += info("Amortissement non utilisé (isolé, sans report automatique)", eur(x.amortissement_non_utilise));
  }
  f += info("Base imposable", eur(x.base)) + info(`Impôt sur le revenu (${pct(p.tmi_bp)})`, eur(x.impot_revenu)) + info(`Prélèvements sociaux (${pct(p.prelevements_bp)})`, eur(x.prelevements));
  if (x.ajustement_arrondi) f += info("Ajustement d’arrondi", eur(x.ajustement_arrondi));
  const g = info("Recettes", eur(x.recettes)) + info("Frais", eur(-x.frais)) + (x.honoraires ? info("Honoraires et logiciel", eur(-x.honoraires)) : "") + (x.travaux ? info("Travaux", eur(-x.travaux)) : "") +
    info("Échéances du prêt", eur(-x.echeances)) + info("Impôt et prélèvements estimés", eur(-x.impot));
  pop(x.nom, `<h3>Ce qui sert à l’impôt</h3><div class="preview">${f}</div><div class="total">Impôt et prélèvements <b>${eur(x.impot)}</b></div>
    <h3 class="section-gap">Ce qui reste dans ta poche</h3><div class="preview">${g}</div><div class="total">Solde de l’année <b>${eur(x.solde_annuel, true)}</b></div><p>Soit ${eur(x.solde_mensuel, true)} par mois.</p>
    ${x.deficit_avant_amortissement < 0 ? note(`Déficit avant amortissement : ${eurTxt(x.deficit_avant_amortissement)}. Aucun impôt négatif n’est compté.`, "yellow") : ""}${footer(btn("comparer2", "Retour aux scénarios"))}`);
}
function modifierSim() {
  const p = window._simr.parametres;
  const champs = [["loyer_cc_cents", "Loyer mensuel charges comprises (€)", "e"], ["mois_loues", "Mois loués (vacance)", "n"], ["copro_mois_cents", "Copropriété par mois (€)", "e"],
    ["taxe_cents", "Taxe foncière (€)", "e"], ["pno_cents", "Assurance propriétaire (€)", "e"], ["cfe_cents", "CFE (€)", "e"], ["honoraires_cents", "Honoraires comptables (€)", "e"],
    ["frais_logiciel_cents", "Frais de logiciel (€)", "e"], ["travaux_cents", "Travaux d’entretien (€)", "e"], ["tmi_bp", "Tranche marginale (%)", "p"], ["prelevements_bp", "Prélèvements sociaux (%)", "p"],
    ["abattement_bp", "Abattement micro (%)", "p"], ["valeur_estimee_cents", "Valeur estimée du bien (€)", "e"], ["terrain_bp", "Part du terrain (%)", "p"], ["amortissement_bp", "Taux d’amortissement (%)", "p"],
    ["plafond_cents", "Plafond d’amortissement (€)", "e"], ["amortissement_mobilier_cents", "Amortissement du mobilier (€)", "e"]];
  const val = (k, t) => t === "e" ? enSaisie(p[k]) : t === "p" ? String(p[k] / 100).replace(".", ",") : String(p[k]);
  window._champsSim = champs;
  pop("Modifier une copie", `<p>La référence, le bail et les écritures ne changent pas.</p><div class="two">${champs.map(([k, l, t]) => `<label class="field">${l}<input id="s_${k}" inputmode="decimal" value="${esc(val(k, t))}"></label>`).join("")}</div>
    ${statusLine("simst")}${footer(btn("comparer2", "Annuler") + btn("simok", "Recalculer", "courbe", "primary"))}`, { wide: true });
}

/* ---------- réglages, GPT, sauvegarde ---------- */
async function reglages() {
  pop("Réglages", `${pill(ETAT.base === "demo" ? "Démo · données fictives" : "Mon dossier", ETAT.base === "demo" ? "yellow" : "green")}
    <div class="two"><label class="field">Nom de l’application<input id="rg_app" value="${esc(ETAT.nom_app)}" maxlength="40"></label><label class="field">Nom du logement<input id="rg_log" value="${esc(ETAT.bien)}" maxlength="80"></label></div>
    <label class="toggle"><input type="checkbox" id="rg_ct"${ETAT.contraste ? " checked" : ""}> Contraste renforcé</label>
    ${ETAT.base === "prive" ? `<label class="toggle"><input type="checkbox" id="rg_mq"${ETAT.masquer ? " checked" : ""}> Masquer les montants à l’écran</label>` : ""}
    <div class="wrap">${btn("rgok", "Enregistrer", "valider", "primary")}</div>${statusLine("rgst")}
    ${ETAT.web ? `<div class="spaced">${mat("Compte et synchronisation", window.LucarneWeb ? window.LucarneWeb.resume() : "", "cadenas", "green", "compteweb")}</div>` : ""}
    <div class="spaced">${mat("Mon profil et ce qui me concerne", "Coordonnées pour les courriers, logement, aides et obligations", "edition", "green", "tab:profil")}
    ${ETAT.web ? mat("Analyse avec GPT", ETAT.gpt_active ? "Activée · sur confirmation à chaque envoi" : "Désactivée · via ton relais Supabase", "cadenas", "green", "gpt") + mat("Sauvegarde et restauration", "Sauvegarde chiffrée, restauration testée, export lisible", "telecharger", "violet", "sauvegarde") : ETAT.distant ? note("Ouvert depuis un téléphone relié. Sauvegarde, restauration, import, option GPT et gestion des appareils se font sur l’ordinateur.", "grey", "cadenas") :
      mat("Téléphone", "Ouvrir Lucarne depuis ton téléphone · désactivé par défaut", "accueil", "green", "telephone") +
      mat("Analyse avec GPT", ETAT.gpt_active ? "Activée · sur confirmation à chaque envoi" : "Désactivée · voir le principe", "cadenas", "green", "gpt") +
      mat("Sauvegarde et restauration", "Sauvegarde chiffrée, restauration testée, export lisible", "telecharger", "violet", "sauvegarde")}
    ${mat("Changer de dossier", ETAT.base === "demo" ? "Importer ou ouvrir mon dossier" : "Ouvrir la démo ou importer", "dossier", "green", "dossiers")}
    ${mat("Mon dossier : vérifié ou incertain", "Toutes les valeurs, leur source et leur statut", "verifie", "green", "dossier")}
    ${mat("Confidentialité", "Ce qui reste sur l’appareil", "information", "grey", "confidentialite")}</div>`);
}
const RAISON_RELAIS = { essai: "Tu es en mode essai (sans compte) : le relais ne sert qu’une fois connecté à ton compte.",
  absente: "La fonction « lucarne-gpt » n’existe pas encore dans ton projet Supabase.",
  jwt: "La fonction existe mais Supabase bloque l’accès : désactive « Verify JWT with legacy secret » (étape 2), ou reconnecte-toi si ta session a expiré.",
  compte: "La fonction refuse ce compte : le secret LUCARNE_EMAIL doit être exactement l’adresse de ton compte Lucarne.",
  cle: "La fonction répond, mais le secret OPENAI_API_KEY n’est pas enregistré (étape 3).", reseau: "Supabase ne répond pas pour la fonction « lucarne-gpt » : elle n’est sans doute pas encore installée (sinon, vérifie ta connexion)." };
function etapesRelais(rel) {
  const base = rel.projet ? `https://supabase.com/dashboard/project/${rel.projet}` : null;
  const lien = (url, t) => `<a class="click link" href="${esc(base ? url : "https://supabase.com/dashboard/projects")}" target="_blank" rel="noopener">${esc(t)}</a>`;
  return `<div class="box padded spaced"><p><b>Pourquoi :</b> ${esc(RAISON_RELAIS[rel.raison] || `le relais répond avec une erreur (${rel.raison}).`)}</p>
    ${rel.raison === "essai" ? "" : `<ol class="classic">
      <li>${btn("copierelais", "Copier le code de la fonction", "copier", "out")} puis dans Supabase : ${lien(base + "/functions", "Edge Functions")} → <b>Deploy a new function</b> → <b>Via Editor</b>. Nom : <b>lucarne-gpt</b>. Efface le code d’exemple, colle, puis <b>Deploy</b>.</li>
      <li>Dans la fonction <b>lucarne-gpt</b> → <b>Details</b> : désactive <b>Verify JWT with legacy secret</b>, puis <b>Save</b>. La fonction vérifie elle-même que c’est bien ton compte.</li>
      <li>${lien(base + "/functions/secrets", "Edge Functions → Secrets")} : ajoute <b>OPENAI_API_KEY</b> (ta clé OpenAI, tapée par toi, jamais dans Lucarne) et <b>LUCARNE_EMAIL</b> (l’adresse de ton compte Lucarne).</li>
      <li>Reviens ici : ${btn("gpt", "Vérifier à nouveau", "horloge", "link")}</li></ol>`}${statusLine("relst")}</div>`;
}
async function fenetreGpt() {
  let rel = null;
  if (window.LucarneWeb) { try { rel = await window.LucarneWeb.verifierRelais(); } catch (e) { /* hors ligne */ } }
  const g = await api("/api/gpt");
  pop("Analyse avec GPT", `${pill(g.active ? "Activée" : "Désactivée", g.active ? "green" : "grey")}${g.cle ? (ETAT.web ? pill("Relais Supabase prêt", "green") : "") : pill(ETAT.web ? "Relais GPT absent" : "Aucune clé sur cet ordinateur", "yellow")}
    <p class="classic">Option facultative. L’application fonctionne entièrement sans elle. Si tu l’actives, avant <b>chaque</b> envoi tu vois le texte exact transmis, le destinataire (OpenAI), le motif et le coût maximal estimé. Tu peux corriger, annuler ou continuer sur l’appareil.</p>
    ${note("Jamais envoyés : ZIP, PDF d’origine, photos, historique complet, identité. Les noms, adresses, numéros, IBAN et références sont masqués sur l’appareil, mais les filtres peuvent se tromper : relis l’aperçu.", "green", "cadenas")}
    <div class="preview">${info("Modèle", esc(g.modele))}${info("Prix pour 1 million de jetons", `${dec(g.prix_entree)} $ entrée · ${dec(g.prix_sortie)} $ sortie`)}${info("Prix vérifiés le", dateFr(g.verifie_le))}${info("Dépensé ce mois-ci (estimation)", dec(g.depense) + "\u00a0€")}${info("Plafond interne mensuel", dec(g.plafond) + "\u00a0€")}</div>
    <label class="field">Plafond mensuel (€)<input id="gp_pl" inputmode="decimal" value="${esc(String(g.plafond).replace(".", ","))}"><small>Ce plafond ne compte que les appels lancés depuis Lucarne. Ce n’est pas une garantie de facturation d’OpenAI : fixe aussi une limite sur ton compte OpenAI.</small></label>
    ${g.cle ? "" : ETAT.web ? note("Ta clé OpenAI se range dans les secrets de ton projet Supabase, jamais dans le site : la fonction « lucarne-gpt » fait l’appel pour toi.", "yellow", "cle") + (rel ? etapesRelais(rel) : "")
      : note("Pour enregistrer ta clé (une fois) : ouvre le Terminal dans le dossier du projet et tape <b>python3 app/lancer.py --configurer-gpt</b>. Elle reste sur cet ordinateur (trousseau macOS) et n’est jamais montrée dans le navigateur.", "yellow", "cle")}
    ${g.active ? "" : `<label class="toggle"><input type="checkbox" id="gp_ok"> J’ai compris : chaque envoi sera vérifié et confirmé par moi.</label>`}
    ${statusLine("gpst")}${footer(btn("reglages", "Retour") + btn("gpplafond", "Enregistrer le plafond", "valider") + (g.active ? btn("gpoff", "Désactiver", "pause") : btn("gpon", "Activer", "valider", "primary")))}`);
}
async function apercuGpt(ap) {
  window._gpt = ap;
  pop("Vérifier avant envoi", `${pill("Rien n’est envoyé avant ta confirmation", "yellow")}
    ${ap.message ? note(esc(ap.message), "yellow") : ""}
    <div class="preview">${info("Destinataire", esc(ap.destinataire))}${info("Modèle", esc(ap.modele))}${info("Motif", esc(ap.motif))}${info("Coût maximal estimé", dec(ap.cout_max_eur) + "\u00a0€")}${info("Reste sur ton plafond du mois", dec(ap.budget_restant_eur) + "\u00a0€")}</div>
    <p class="mini">${esc(ap.conservation)}</p>
    ${ap.remplacements.length ? `<p class="mini">Masqué sur l’appareil : ${ap.remplacements.map((r) => esc(r.libelle)).join(", ")}.</p>` : ""}
    <details class="classic"><summary>Consignes envoyées avec le texte</summary><pre class="texte-envoye">${esc(ap.instructions)}</pre></details>
    <label class="field">Texte transmis (tu peux le corriger)<textarea id="gp_txt">${esc(ap.texte)}</textarea></label>
    ${ap.possible ? "" : note(esc(ap.raison), "orange")}${statusLine("gpenv")}
    ${footer(btn("gpannuler", "Annuler") + btn("gplocal", "Continuer sur l’appareil", "cadenas") + (ap.possible ? btn("gpenvoyer", "Envoyer à OpenAI", "papier", "primary") : ""))}`, { wide: true });
}
function resultatGpt(r) {
  if (r.motif === "copro") return resultatCopro(r);
  if (r.motif === "conseils") return resultatConseils(r);
  if (r.motif === "fiche") { return (async () => { try { const x = await api("/api/document/faits/gpt", { jeton: r.proposition.jeton }); await ouvrirDocument(r.document_id);
    const s2 = $("#faitst"); if (s2) s2.textContent = `${x.ajoutes} information(s) proposée(s) par GPT, vérifiée(s) dans la pièce : à confirmer.${r.proposition.alertes.length ? " " + r.proposition.alertes.join(" ") : ""}`; } catch (e) { erreur(e); } })(); }
  if (r.motif === "question") {
    CHAT.push({ gpt: true, texte: r.proposition.reponse + (r.proposition.incertitudes.length ? "\nIncertitudes : " + r.proposition.incertitudes.join(" ; ") : "") });
    fermer(); return aller("assistant");
  }
  const p = r.proposition;
  window._prop = { r, p };
  pop("Suggestions de GPT", `${pill("Suggestion à vérifier · rien n’est enregistré", "yellow")}
    <div class="preview">${info("Type proposé", esc(p.type_libelle))}${info("Année", p.annee ?? "—")}</div>
    ${p.alertes.map((a) => note(esc(a), "orange")).join("")}
    <h3>Montants proposés</h3>${p.montants.map((m, i) => `<label class="toggle"><input type="checkbox" class="gpm" value="${i}"${m.source_trouvee ? "" : " disabled"}> ${esc(m.libelle)} : ${eurTxt(m.montant_cents)}${m.page ? " · page " + m.page : ""} · ${m.source_trouvee ? "trouvé dans la pièce" : "<b>sans source</b>"}</label>`).join("") || "<p>Aucun.</p>"}
    ${p.incertitudes.length ? `<details class="classic"><summary>Incertitudes signalées</summary><ul>${p.incertitudes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
    ${statusLine("gpres")}${footer(btn("doc:" + r.document_id, "Ignorer") + btn("gpretenir", "Garder la sélection comme valeurs à vérifier", "valider", "primary"))}`);
}
async function sauvegardes() {
  pop("Sauvegarde et restauration", `<p>Dossier ouvert : <b>${ETAT.base === "demo" ? "Démo (fictif)" : "Mon dossier"}</b>.</p>
    <h3>Sauvegarde chiffrée</h3><p>Base complète, pièces, réglages et historique, chiffrés avec ton mot de passe dans ce navigateur. Sans ce mot de passe, personne ne peut la relire : note-le en lieu sûr.</p>
    <div class="two"><label class="field">Mot de passe (12 caractères ou plus)<input id="m1" type="password" autocomplete="new-password"></label><label class="field">Le retaper<input id="m2" type="password" autocomplete="new-password"></label></div>
    <div class="wrap">${btn("sav", "Créer la sauvegarde", "telecharger", "primary")}</div>
    <h3 class="section-gap">Restaurer</h3><p>La sauvegarde est déchiffrée et testée à part. Ton dossier actuel n’est remplacé qu’après confirmation, et il est gardé à côté.</p>
    <label class="field">Mot de passe de la sauvegarde<input id="m3" type="password" autocomplete="current-password"></label>
    <div class="wrap">${btn("res", "Choisir la sauvegarde…", "dossier")}</div>
    <h3 class="section-gap">Export complet lisible</h3><p>Tableaux CSV et pièces d’origine, lisibles sans l’application. Non chiffré : range-le en lieu sûr.</p>
    <div class="wrap">${btn("exp", "Exporter", "telecharger")}</div>${statusLine("svst")}`);
}
function dossiers() {
  pop("Changer de dossier", `${ETAT.prive && ETAT.base !== "prive" ? mat("Ouvrir mon dossier", "Ton dossier privé", "dossier", "green", "base:prive") : ""}
    ${ETAT.demo && ETAT.base !== "demo" ? mat("Ouvrir la démo", "Données fictives", "dossier", "yellow", "base:demo") : ""}
    ${ETAT.distant ? "" : mat("Importer mon dossier", "ZIP structuré, avec résumé avant import", "zip", "green", "importer")}
    ${ETAT.demo && !ETAT.distant ? mat("Réinitialiser la démo", "Efface les essais faits dans la démo", "edition", "violet", "demoreset") + mat("Supprimer la démo", "Ton dossier personnel n’est pas touché", "fermer", "orange", "demosuppr") : ""}`);
}
async function monDossier() {
  const d = await api("/api/dossier");
  const groupes = {};
  for (const v of d.valeurs) (groupes[v.cle.split(".")[0]] ||= []).push(v);
  const noms = { bien: "Le logement", achat: "L’achat", pret: "Le prêt", taxe_fonciere: "Taxe foncière", gestion: "Gestion et bail", administratif: "Administratif", simulation: "Hypothèses de simulation", bailleur: "Toi", loyer: "Loyer", occupants: "Occupants",
    dpe: "Diagnostic énergétique (DPE)", assurance: "Assurance", profil: "Ton profil", banque: "Relevés bancaires", compta: "Comptabilité" };
  const aff = (v) => v.valeur === null ? "À vérifier" : typeof v.valeur === "number" && /cents$/.test(v.cle) ? eur(v.valeur) : typeof v.valeur === "number" && /_bp$/.test(v.cle) ? (v.valeur / 100).toLocaleString("fr-FR") + " %" : esc(typeof v.valeur === "object" ? JSON.stringify(v.valeur) : String(v.valeur));
  pop("Mon dossier", `<p>Ce qui est vérifié et ce qui reste incertain, avec la source de chaque valeur.</p>${d.conflits.map((c) => note(esc(c.resolution || ""), "yellow")).join("")}
    ${Object.entries(groupes).map(([g, vs]) => `<details class="classic"${g === "gestion" ? " open" : ""}><summary>${esc(noms[g] || g)} (${vs.filter((v) => v.statut === "a_verifier").length} à vérifier)</summary>
      ${vs.map((v) => `<div class="row"><span>${esc(v.cle.split(".").slice(1).join(" · ").replace(/_/g, " "))}<small>${aff(v)} · ${v.doc_nom ? "pièce « " + esc(v.doc_nom) + " »" : esc(v.source || "")}${v.page ? " p." + v.page : ""}</small></span><span class="end">${pill(STATUTS[v.statut] || v.statut, v.statut === "a_verifier" ? "grey" : "green")}</span></div>`).join("")}</details>`).join("")}
    <h3 class="section-gap">Compléter une information</h3><div class="two"><label class="field">Information<select id="dc">
      <option value="administratif.siret_location">Numéro SIRET de la location</option><option value="gestion.bail_signe">Bail signé (oui / non)</option><option value="gestion.jour_exigibilite">Jour de paiement du loyer</option>
      <option value="gestion.depot_garantie_cents">Dépôt de garantie (€)</option><option value="taxe_fonciere.reglement_confirme">Taxe foncière payée le (date)</option>
      <option value="occupants.mois_changement">Mois du changement de colocataire (AAAA-MM)</option><option value="gestion.debut_indique">Mois de début de la location (AAAA-MM)</option></select></label>
      <label class="field">Valeur<input id="dv"></label></div>${statusLine("dst")}
    ${d.corrections.length ? `<details class="classic"><summary>Corrections (${d.corrections.length})</summary>${d.corrections.map((c) => `<p class="mini">${esc(c.le.replace("T", " "))} · ${esc(c.cle)} : ${esc(c.avant)} → ${esc(c.apres)} · ${esc(c.motif)}</p>`).join("")}</details>` : ""}
    ${footer(btn("dossierok", "Enregistrer (correction tracée)", "valider", "primary"))}`, { wide: true });
}

/* ---------- actions ---------- */
/* ---------- comptabilité au réel (préparation comptable) ---------- */
let COMPTA_AN = null;
const JLIB = { AN: "À-nouveaux", VT: "Loyers", BQ: "Banque", AC: "Dépenses", OD: "Opérations diverses" };
const POSTES_LIB = { travaux: "Travaux et réparations", mobilier: "Mobilier et équipement", copropriete: "Copropriété", assurance_pno: "Assurance", taxe_fonciere: "Taxe foncière",
  cfe: "CFE", honoraires: "Honoraires", logiciel: "Logiciel", frais_bancaires: "Frais bancaires", autre: "Autre" };
const optPostes = (sel) => Object.entries(POSTES_LIB).map(([k, t]) => `<option value="${k}"${k === sel ? " selected" : ""}>${t}</option>`).join("");
const lirePct = (t) => { const s = String(t ?? "").replace(/[\s%]/g, "").replace(",", "."); if (!/^\d+(\.\d{1,2})?$/.test(s)) return null; return Math.round(parseFloat(s) * 100); };
const pctTxt = (bp) => (bp / 100).toFixed(2).replace(".", ",").replace(",00", "") + "\u00a0%";
async function docsOptions(sel) {
  const d = await api("/api/documents?q=&cat=Tous");
  return `<option value="">Aucun pour l’instant</option>` + d.documents.map((x) => { const v = ["vente", "taxe", "pret"].includes(x.source) ? x.source : "doc:" + x.id;
    return `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(x.nom)}${x.periode ? " · " + esc(x.periode) : ""}</option>`; }).join("");
}
async function compta(miseAJour) {
  let c = await api("/api/compta" + (COMPTA_AN ? "?annee=" + COMPTA_AN : ""));
  if (miseAJour && c.active && c.exercice && c.exercice.statut === "ouvert" && c.biens.length && c.biens.every((x) => x.statut === "valide")) {
    try { await api("/api/compta/preparer", { annee: c.annee }); c = await api("/api/compta?annee=" + c.annee); } catch (e) { /* les brouillons restent tels quels */ }
  }
  if (c.active) COMPTA_AN = c.annee;
  window._compta = c;
  return c;
}
async function vCompta() {
  const c = await compta(true);
  const retour = `<div class="wrap">${btn("tab:budget", "Retour au budget", "budget", "link")}</div>`;
  if (!c.active) {
    const an = new Date().getFullYear(), choix = [an - 1, an, an + 1];
    $("#page").innerHTML = heading("Comptabilité au réel", false) + retour + `<section class="hero"><div class="copy"><div class="eyebrow">${icon("courbe")}Préparation comptable</div>
      <h2 class="serif">Seulement si tu passes au réel</h2><p>Au micro-BIC, il n’y a pas de comptabilité à tenir : tes loyers suffisent. Au réel, Lucarne prépare le journal, les amortissements et le dossier de fin d’année, que tu reportes toi-même ou confies à un comptable.</p>
      <div class="two"><label class="field">Première année au réel<select id="cdeb">${choix.map((a) => `<option value="${a}"${a === an + 1 ? " selected" : ""}>${a}</option>`).join("")}</select></label>
      <label class="field">Les loyers arrivent sur<select id="ctr"><option value="108">Mon compte personnel</option><option value="512">Un compte dédié à la location</option></select></label></div>
      <div class="wrap">${btn("cinit", "Commencer", "valider", "primary")}</div></div><div class="art" aria-hidden="true"><img src="identite/illustrations/quartier.svg" alt=""></div></section>
      ${note("Le choix du régime réel se fait auprès du service des impôts des entreprises, avec une preuve à conserver : voir Démarches. Lucarne ne déclare rien.", "yellow")}
      ${statusLine("cist")}`;
    return;
  }
  const r = c.resultat || {}, clos = c.exercice.statut === "cloture", fige = r.fige;
  const veAverif = !c.biens.length || c.biens.some((b) => b.statut !== "valide");
  let etape;
  if (clos) etape = ["Exercice clôturé", `L’exercice ${c.annee} est figé. Une correction se fait dans l’exercice suivant, par contrepassation.`, btn("cdossier", "Voir le dossier", "dossier", "primary")];
  else if (veAverif) etape = ["Confirmer la valeur d’entrée", "Elle sert de base à tous les amortissements : on la vérifie une fois, avec un justificatif.", btn("cvaleur", "Vérifier la valeur", "valider", "primary")];
  else if (!c.brouillons && !c.validees) etape = ["Aucune écriture pour l’instant", "Lucarne propose les écritures à partir des versements pointés, du prêt et des dépenses confirmées, à mesure qu’ils arrivent. Rien n’est validé sans toi.", btn("charges", "Voir les dépenses", "facture", "primary")];
  else if (c.brouillons) etape = [`${c.brouillons} écriture(s) à relire`, "Valide celles qui sont justes. Une écriture validée ne se modifie plus : elle se corrige par une écriture inverse.", btn("cjournal:brouillon", "Relire", "taches", "primary") + btn("cvalidertout", "Valider les prêtes", "valider", "plain")];
  else if (c.blocages.length) etape = ["Avant la clôture", c.blocages[0], btn("cdossier", "Voir le dossier", "dossier", "primary") + btn("cpreparer", "Mettre à jour", "horloge", "plain")];
  else etape = ["Prêt à clôturer", `Rien ne bloque la clôture de ${c.annee}.`, btn("ccloturer", "Clôturer", "cadenas", "primary")];
  const exos = c.exercices.map((e) => `<option value="${e.annee}"${e.annee === c.annee ? " selected" : ""}>${e.annee}${e.statut === "cloture" ? " · clôturé" : ""}</option>`).join("");
  const met = [["Résultat comptable", r.resultat_comptable, "courbe", "violet"], ["Résultat imposable", r.resultat_fiscal, "euros", "green"],
    ["Amortissements reportés", r.ard_fin, "horloge", "yellow"]];
  const finie = !c.blocages.some((b) => b.startsWith("L’année"));
  const afaire = [...(finie ? c.blocages.filter((b) => !b.includes("brouillon")).map((b) => mat(b, "Bloque la clôture", "information", "orange", "cdossier")) : []),
    ...c.points.filter((p) => !(p.type === "valeur_entree" && veAverif)).map((p) => mat(p.type === "montant_a_confirmer" ? "Montant à confirmer" : p.type === "valeur_entree" ? "Valeur d’entrée" : "À vérifier", esc(p.texte),
      p.type === "montant_a_confirmer" ? "facture" : "information", "yellow", p.type === "montant_a_confirmer" ? "charge:" + p.charge : p.type === "valeur_entree" ? "cvaleur" : "cjournal:"))];
  const biensBox = c.biens.map((b) => mat(b.libelle, `${eurTxt(b.valeur)}${b.duree ? " · " + b.duree + " ans" : " · non amortissable"} · depuis le ${dateFr(b.debut)} · ${esc(STATUTS[b.statut] || b.statut)}`,
    b.categorie === "mobilier" ? "etoile" : "immeuble", b.statut === "valide" ? "green" : "yellow", "cbien:" + b.id,
    `<span class="end">${pill(b.statut === "valide" ? "validé" : "à vérifier", b.statut === "valide" ? "green" : "yellow")}</span>`)).join("");
  $("#page").innerHTML = heading("Comptabilité au réel", false) + retour +
    `<div class="bar section"><h2>Exercice</h2><label class="select-wrap"><span class="vh">Choisir l’exercice</span><select id="can" class="select">${exos}</select></label></div>
    <section class="hero"><div class="copy"><div class="eyebrow">${icon("courbe")}Préparation comptable${fige ? "" : " · provisoire"}</div>
      <h2 class="serif">${esc(etape[0])}</h2><p>${esc(etape[1])}</p><div class="wrap">${etape[2]}</div></div>
      <div class="art" aria-hidden="true"><img src="identite/illustrations/quartier.svg" alt=""></div></section>
    <div class="grid">${met.map(([t, n, i, col]) => `<button type="button" class="box metric" data-a="cdossier">${tag(i, col)}<span>${t}<strong>${n === undefined ? "—" : eur(n, false)}</strong></span></button>`).join("")}</div>
    <p class="note">${fige ? "Montants figés à la clôture." : "Montants provisoires, brouillons compris."} Le résultat imposable n’est ni l’argent disponible ni l’impôt à payer.${!clos && !finie ? ` Clôture possible à partir du 1er janvier ${c.annee + 1}.` : ""}</p>
    ${afaire.length ? `<section class="box padded list section-gap"><div class="bar"><h2>À faire</h2></div>${afaire.join("")}</section>` : ""}
    <div class="halves section-gap"><section class="box padded list"><div class="bar"><h2>Écritures</h2>${btn("cjournal:", "Journal", "", "link")}</div>
      ${mat("Brouillons", c.brouillons ? "À relire et valider" : "Aucun brouillon", "edition", "yellow", "cjournal:brouillon", `<b class="amount">${c.brouillons}</b>`)}
      ${mat("Validées", "Ne se modifient plus", "verifie", "green", "cjournal:validee", `<b class="amount">${c.validees}</b>`)}
      ${c.alertes ? mat("Alertes", "Écritures à vérifier ou à contrepasser", "information", "orange", "cjournal:", `<b class="amount">${c.alertes}</b>`) : ""}
      <div class="wrap spaced">${clos ? "" : btn("cpreparer", "Mettre à jour", "horloge") + btn("cnouvelle", "Nouvelle écriture", "plus")}</div></section>
      <section class="box padded list"><div class="bar"><h2>Biens amortissables</h2>${btn("cvaleur", "Valeur d’entrée", "", "link")}</div>${biensBox || "<p>Aucun bien.</p>"}
      <div class="wrap spaced">${btn("cajoutbien", "Ajouter un bien", "plus")}${btn("cimmo", "Une dépense devient un bien", "facture")}</div></section></div>
    <div class="halves"><section class="box padded list"><div class="bar"><h2>Comptes</h2></div>
      ${mat("Balance", "Totaux par compte", "budget", "violet", "cbalance")}${mat("Grand livre", "Mouvements compte par compte, avec le solde", "fichier", "violet", "cgl:")}</section>
      <section class="box padded list"><div class="bar"><h2>Fin d’année</h2></div>
      ${mat("Dossier de travail", "Déclaration de résultat et report sur ta déclaration personnelle", "dossier", "green", "cdossier")}
      ${mat("Exporter", "Tableaux CSV ou synthèse PDF", "telecharger", "green", "cexport")}
      ${mat("Risque fiscal à la revente", "Effet des amortissements sur la plus-value", "courbe", "orange", "crevente")}
      ${clos ? mat("Rouvrir l’exercice", "Avec un motif conservé", "horloge", "grey", "crouvrir") : ""}</section></div>
    <div class="wrap spaced">${btn("creglages", "Réglages de la comptabilité", "reglages", "link")}</div>
    <details class="classic"><summary>Règles utilisées et leur statut</summary>${c.regles.map((g) => `<p class="mini"><b>${esc(g.libelle)}</b> · <b>${esc(g.statut)}</b> (vérifié le ${dateFr(g.verifie_le)}) · <a href="${esc(g.source)}" target="_blank" rel="noopener noreferrer">source ↗</a></p>`).join("")}</details>`;
  $("#can").addEventListener("change", (e) => { COMPTA_AN = +e.target.value; recharger(); });
}

async function valeurEntree() {
  const c = window._compta || await compta(), o = c.valeur_entree;
  const bati = (c.biens || []).find((b) => b.categorie === "bati"), mob = (c.biens || []).find((b) => b.categorie === "mobilier" && !b.charge_id);
  const docs = await docsOptions(bati ? bati.document : "vente");
  pop("Valeur d’entrée des biens", `${note(esc(o.explication), "yellow")}
    <div class="preview">${info("Acheté le", o.date_achat ? dateFr(o.date_achat) : "À vérifier")}${info("Prix de l’immeuble (acte)", eur(o.acquisition.immobilier))}${info("Mobilier (acte)", eur(o.acquisition.mobilier))}
      ${info("Valeur estimée", eur(o.venale.immobilier) + (o.venale.statut ? " · " + esc(STATUTS[o.venale.statut] || o.venale.statut) : ""))}</div>
    <fieldset class="field"><legend>Base retenue</legend>
      <label class="toggle"><input type="radio" name="vch" value="venale"> Valeur réelle au jour de la mise en location (justificatif d’estimation)</label>
      <label class="toggle"><input type="radio" name="vch" value="acquisition" checked> Prix d’achat documenté (prudent si aucune estimation)</label></fieldset>
    <div class="two"><label class="field">Valeur de l’immeuble (€)<input id="vimm" inputmode="decimal" value="${enSaisie(o.acquisition.immobilier)}"></label>
      <label class="field">Part du terrain (%)<input id="vter" inputmode="decimal" value="${dec(o.terrain_bp / 100)}"><small>Non amortissable</small></label>
      <label class="field">Mobilier (€)<input id="vmob" inputmode="decimal" value="${enSaisie(mob ? mob.valeur : o.acquisition.mobilier || 0)}"></label>
      <label class="field">Mise en location<input id="vdat" type="date" value="${esc(o.date_affectation || "")}"></label>
      <label class="field">Durée du bâti (ans)<input id="vdb" inputmode="numeric" value="${bati ? bati.duree : o.duree_bati}"></label>
      <label class="field">Durée du mobilier (ans)<input id="vdm" inputmode="numeric" value="${mob ? mob.duree : o.duree_mobilier}"></label></div>
    <label class="field">Justificatif<select id="vdoc">${docs}</select></label>
    <label class="toggle"><input type="checkbox" id="vok"> Je confirme cette base : elle détermine tous les amortissements.</label>
    ${statusLine("vst")}${footer(btn("fermer", "Annuler") + btn("cvaleurok", "Confirmer", "valider", "primary"))}`, { init: () => {
      $$("input[name=vch]").forEach((x) => x.addEventListener("change", () => { $("#vimm").value = enSaisie(x.value === "venale" ? o.venale.immobilier : o.acquisition.immobilier); }));
    } });
}
async function valeurEntreeOk() {
  const imm = lireEuros($("#vimm").value), mob = lireEuros($("#vmob").value || "0"), ter = lirePct($("#vter").value);
  if (!imm || imm <= 0) { $("#vst").textContent = "Valeur de l’immeuble illisible."; return; }
  if (mob === null || ter === null || ter >= 10000) { $("#vst").textContent = "Mobilier ou part du terrain illisible."; return; }
  if (!$("#vdat").value) { $("#vst").textContent = "Indique la date de mise en location."; return; }
  if (!$("#vok").checked) { $("#vst").textContent = "Coche la confirmation."; return; }
  try {
    await api("/api/compta/valeur-entree", { choix: $("input[name=vch]:checked").value, immobilier: imm, mobilier: mob, terrain_bp: ter, date_affectation: $("#vdat").value,
      duree_bati: +$("#vdb").value, duree_mobilier: +$("#vdm").value, document: $("#vdoc").value || null, confirme: true });
    fermer(); await recharger(); toast("Valeur d’entrée confirmée. Prépare maintenant les écritures.");
  } catch (e) { $("#vst").textContent = e.message; }
}

async function journalCompta(statut) {
  const d = await api(`/api/compta/ecritures?annee=${COMPTA_AN}${statut ? "&statut=" + statut : ""}`);
  const filtres = [["", "Toutes"], ["brouillon", "Brouillons"], ["validee", "Validées"]];
  pop(`Journal ${COMPTA_AN}`, `<div class="wrap tabs" role="group" aria-label="Filtrer">${filtres.map(([k, t]) => btn("cjournal:" + k, t, "", (statut || "") === k ? "primary" : "out", ` aria-pressed="${(statut || "") === k}"`)).join("")}</div>
    ${d.ecritures.length ? d.ecritures.map((e) => mat(`${dateFr(e.date)} · ${e.libelle}`, `${esc(e.journal_libelle)}${e.alerte ? " · ⚠ " + esc(e.alerte) : ""}${e.contrepassee_par ? " · contrepassée" : ""}${e.contrepasse ? " · contrepassation" : ""}`,
      e.statut === "validee" ? "verifie" : "edition", e.alerte ? "orange" : e.statut === "validee" ? "green" : "yellow", "cecr:" + e.id,
      `<span class="end"><b class="amount">${eur(e.total_debit)}</b> ${pill(e.statut === "validee" ? "validée" : e.equilibree ? "brouillon" : "déséquilibrée", e.statut === "validee" ? "green" : e.equilibree ? "yellow" : "orange")}</span>`)).join("")
      : `<div class="empty"><p>Aucune écriture.</p>${btn("cpreparer", "Préparer les écritures", "etoile", "primary")}</div>`}`, { wide: true });
  window._jstatut = statut;
}
async function ecritureCompta(id) {
  const e = await api("/api/compta/ecriture?id=" + id);
  const manuel = e.origine === "manuel" && e.statut === "brouillon";
  pop(e.libelle, `${pill(e.statut === "validee" ? "validée" : "brouillon", e.statut === "validee" ? "green" : "yellow")} ${pill(e.journal_libelle, "grey")}
    <p>${dateLongue(e.date)}${e.piece ? " · justificatif : " + esc(e.piece) : ""}${e.corrige_annee ? " · corrige l’exercice " + e.corrige_annee : ""}</p>
    ${e.alerte ? note(esc(e.alerte), "orange") : ""}
    <div class="preview">${e.lignes.map((l) => info(`${esc(l.compte)} · ${esc(l.intitule)}${l.libelle && l.libelle !== l.intitule ? "<br><small>" + esc(l.libelle) + "</small>" : ""}${l.mois ? "<br><small>Mois " + esc(l.mois) + "</small>" : ""}`,
      l.debit ? "Débit " + eur(l.debit) : "Crédit " + eur(l.credit))).join("")}</div>
    <div class="total">Débit ${eur(e.total_debit)} · crédit <b>${eur(e.total_credit)}</b></div>
    ${e.equilibree ? "" : note("Débit et crédit diffèrent : cette écriture ne peut pas être validée.", "orange")}
    ${e.statut === "validee" && !e.contrepassee_par && e.journal !== "AN" ? `<label class="field">Pourquoi corriger ?<input id="cpm" placeholder="Ex. facture saisie deux fois"></label>` : ""}
    ${statusLine("ecst")}${footer(btn("cjournal:" + (window._jstatut || ""), "Retour au journal") +
      (e.statut === "brouillon" && e.equilibree ? btn("cvalider:" + e.id, "Valider", "valider", "primary") : "") +
      (manuel ? btn("cmodif:" + e.id, "Modifier", "edition") + btn("csuppr:" + e.id, "Supprimer", "fermer") : "") +
      (e.statut === "validee" && !e.contrepassee_par && e.journal !== "AN" ? btn("ccontre:" + e.id, "Contrepasser", "horloge") : ""))}`, { wide: true });
}
function editeurEcriture(e) {
  const comptes = (window._compta || {}).comptes || [];
  const opt = (sel) => comptes.map((c) => `<option value="${c.compte}"${c.compte === sel ? " selected" : ""}>${c.compte} · ${esc(c.intitule)}</option>`).join("");
  const lignes = e ? e.lignes : [{ compte: "627", debit: 0, credit: 0 }, { compte: (window._compta.reglages || {}).tresorerie || "108", debit: 0, credit: 0 }];
  const ligne = (l) => `<div class="two ligne cl"><label class="field">Compte<select class="lc">${opt(l.compte)}</select></label>
    <label class="field">Débit (€)<input class="ld" inputmode="decimal" value="${l.debit ? enSaisie(l.debit) : ""}"></label><label class="field">Crédit (€)<input class="lr" inputmode="decimal" value="${l.credit ? enSaisie(l.credit) : ""}"></label></div>`;
  pop(e ? "Modifier l’écriture" : "Nouvelle écriture", `<p>Enregistrée en brouillon. Elle ne compte qu’une fois validée, et seulement si débit et crédit sont égaux.</p>
    <div class="two"><label class="field">Date<input id="ced" type="date" value="${esc(e ? e.date : COMPTA_AN + "-01-01")}"></label><label class="field">Libellé<input id="cel" value="${esc(e ? e.libelle : "")}" maxlength="160"></label></div>
    <div id="celignes" class="lignes">${lignes.map(ligne).join("")}</div>${btn("cligne", "Ajouter une ligne", "plus", "link")}
    ${statusLine("cest")}${footer(btn("fermer", "Annuler") + btn("cenreg:" + (e ? e.id : ""), "Enregistrer le brouillon", "valider", "primary"))}`, { init: () => {
      const calc = () => { let dd = 0, cc = 0; $$("#celignes .cl").forEach((x) => { dd += lireEuros($(".ld", x).value || "0") || 0; cc += lireEuros($(".lr", x).value || "0") || 0; });
        $("#cest").textContent = dd === cc ? (dd ? "Équilibrée." : "") : `Écart : ${eurTxt(dd - cc)} (débit ${eurTxt(dd)}, crédit ${eurTxt(cc)}).`; };
      $("#celignes").addEventListener("input", calc); calc();
      window._ajLigneCompta = () => { $("#celignes").insertAdjacentHTML("beforeend", ligne({ compte: "658", debit: 0, credit: 0 })); };
    } });
}
async function enregistrerEcriture(id) {
  const lignes = [];
  for (const x of $$("#celignes .cl")) {
    const d = lireEuros($(".ld", x).value || "0"), c = lireEuros($(".lr", x).value || "0");
    if (d === null || c === null) { $("#cest").textContent = "Un montant est illisible."; return; }
    if (!d && !c) continue;
    lignes.push({ compte: $(".lc", x).value, debit: d, credit: c });
  }
  const corps = { date: $("#ced").value, libelle: $("#cel").value.trim() || "Écriture", lignes };
  try { if (id) { await api("/api/compta/modifier", { id: +id, ...corps }); await ecritureCompta(+id); }
    else { const r = await api("/api/compta/saisir", corps); await ecritureCompta(r.id); }
    toast("Brouillon enregistré."); } catch (e) { $("#cest").textContent = e.message; }
}

async function balanceCompta() {
  const b = await api(`/api/compta/balance?annee=${COMPTA_AN}`);
  pop(`Balance ${COMPTA_AN}`, `<p>Brouillons compris. Solde positif : débiteur ; négatif : créditeur. Touche un compte pour voir ses mouvements.</p>
    ${b.lignes.map((l) => mat(`${l.compte} · ${l.intitule}`, `Débit ${eurTxt(l.debit)} · crédit ${eurTxt(l.credit)}`, l.compte[0] === "6" ? "facture" : l.compte[0] === "7" ? "cle" : l.compte[0] === "2" ? "immeuble" : "budget",
      l.compte[0] === "6" ? "orange" : l.compte[0] === "7" ? "green" : "violet", "cgl:" + l.compte, `<b class="amount">${eur(l.solde, true)}</b>`)).join("")}
    <div class="total">Débit ${eur(b.total_debit)} · crédit <b>${eur(b.total_credit)}</b></div>
    ${b.total_debit === b.total_credit ? note("Débit total égal au crédit total.", "green", "verifie") : note("Balance déséquilibrée : un brouillon n’est pas équilibré.", "orange")}`, { wide: true });
}
async function grandLivre(compte) {
  const g = await api(`/api/compta/grand-livre?annee=${COMPTA_AN}${compte ? "&compte=" + encodeURIComponent(compte) : ""}`);
  pop(compte ? `Compte ${compte}` : `Grand livre ${COMPTA_AN}`, g.comptes.length ? g.comptes.map((c) => `<h3 class="section-gap">${esc(c.compte)} · ${esc(c.intitule)}</h3>
    ${c.lignes.map((l) => mat(`${dateFr(l.date)} · ${l.libelle}`, `${l.debit ? "Débit" : "Crédit"} ${eurTxt(l.debit || l.credit)} · solde ${eurTxt(l.solde)}${l.statut === "brouillon" ? " · brouillon" : ""}`,
      l.statut === "brouillon" ? "edition" : "verifie", l.statut === "brouillon" ? "yellow" : "green", "cecr:" + l.eid, `<b class="amount">${eur(l.debit || -l.credit, true)}</b>`)).join("")}
    <div class="total">Solde <b>${eur(c.solde, true)}</b></div>`).join("")
    : "<p>Aucun mouvement.</p>", { wide: true });
}

async function dossierCompta() {
  const d = await api(`/api/compta/dossier?annee=${COMPTA_AN}`), r = d.resultat;
  const arr = (c) => (c / 100).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + "\u00a0€";
  pop(`Dossier de travail ${d.annee}`, `${pill(d.provisoire ? "Provisoire" : "Exercice clôturé", d.provisoire ? "yellow" : "green")}
    ${d.blocages.length ? note("Avant la clôture : " + d.blocages.map(esc).join(" "), "orange") : ""}
    <h3 class="section-gap">1. Déclaration de résultat</h3><p class="mini">${esc(d.declaration_resultat.formulaires)}</p>
    <div class="preview">${d.declaration_resultat.lignes.map(([k, v]) => info(esc(k), eur(v))).join("")}</div><p class="mini">${esc(d.declaration_resultat.note)}</p>
    <h3 class="section-gap">2. Report sur ta déclaration personnelle</h3><p class="mini">${esc(d.declaration_personnelle.formulaire)}</p>
    <div class="preview">${d.declaration_personnelle.cases.map(([k, v]) => info(esc(k), arr(v))).join("") || "<p>Rien à reporter.</p>"}</div><p class="mini">${esc(d.declaration_personnelle.note)}</p>
    ${r ? `<h3 class="section-gap">Reports pour les années suivantes</h3><div class="preview">${info("Amortissements différés", eur(r.ard_fin))}${info("Déficits reportables", eur(r.deficits_fin.reduce((a, x) => a + x[1], 0)))}
      ${r.regle_2027 ? info("Amortissement perdu (simulation règle 2027)", eur(r.amortissement_perdu)) : ""}</div>` : ""}
    <h3 class="section-gap">Biens amortissables</h3><div class="preview">${d.biens.map((b) => info(`${esc(b.libelle)}<br><small>${eurTxt(b.valeur)} · ${b.duree ? b.duree + " ans" : "non amortissable"} · dotation ${eurTxt(b.dotation)}</small>`, "net " + eur(b.vnc))).join("")}</div>
    <h3 class="section-gap">Pièces à réunir</h3>${d.pieces_manquantes.length ? d.pieces_manquantes.map((p) => `<p>• ${esc(p.quoi)} <small>(${esc(p.pourquoi)})</small></p>`).join("") : "<p>Rien ne manque.</p>"}
    ${note("Document de travail. Les cases et lignes sont à vérifier sur les notices de l’année. Aucune télédéclaration n’est faite par Lucarne.", "yellow")}
    ${statusLine("dost")}${footer(btn("cexpcsv", "CSV", "telecharger") + btn("cexppdf", "PDF", "telecharger") + (d.statut === "ouvert" ? btn("ccloturer", "Clôturer", "cadenas", d.blocages.length ? "out" : "primary") : btn("crouvrir", "Rouvrir", "horloge")))}`, { wide: true });
}
function cloturerCompta() {
  pop(`Clôturer ${COMPTA_AN} ?`, `<p>Les écritures de ${COMPTA_AN} seront figées et les soldes reportés sur ${COMPTA_AN + 1}. Une erreur découverte ensuite se corrigera dans l’exercice suivant, ou en rouvrant celui-ci avec un motif.</p>
    ${statusLine("clst")}${footer(btn("fermer", "Annuler") + btn("ccloturerok", "Clôturer", "cadenas", "primary"))}`);
}
function rouvrirCompta() {
  pop(`Rouvrir ${COMPTA_AN} ?`, `<p>Les à-nouveaux de ${COMPTA_AN + 1} seront retirés puis recalculés à la prochaine clôture. Le motif est conservé.</p>
    <label class="field">Motif<input id="rom" placeholder="Ex. facture de décembre retrouvée"></label>${statusLine("rost")}${footer(btn("fermer", "Annuler") + btn("crouvrirok", "Rouvrir", "horloge", "primary"))}`, { focus: "#rom" });
}
function exportCompta() {
  pop("Exporter", `<p>Exercice ${COMPTA_AN}. Les fichiers restent sur cet appareil jusqu’à ce que tu les partages toi-même.</p>
    ${mat("Tableaux CSV", "Journal, grand livre, balance, biens, récapitulatif, pièces à réunir", "telecharger", "green", "cexpcsv")}
    ${mat("Synthèse PDF", "À relire ou à transmettre à un comptable", "telecharger", "green", "cexppdf")}${statusLine("dost")}`);
}

async function reventeCompta() {
  const dflt = `${new Date().getFullYear() + 5}-06-30`;
  pop("Risque fiscal à la revente", `<p>Depuis 2025, les amortissements déduits au réel augmentent la plus-value taxable à la revente. Cette simulation compare les deux calculs.</p>
    <div class="two"><label class="field">Prix de vente de l’immeuble (€)<input id="rvp" inputmode="decimal" placeholder="250 000" autofocus><small>Hors mobilier</small></label>
      <label class="field">Date de vente envisagée<input id="rvd" type="date" value="${dflt}"></label></div>
    <label class="toggle"><input type="checkbox" id="rvf" checked> Frais d’achat au forfait de 7,5 %</label>
    <label class="toggle"><input type="checkbox" id="rvt"> Travaux au forfait de 15 % (plus de 5 ans de détention)</label>
    ${statusLine("rvst")}<div id="rvres"></div>${footer(btn("fermer", "Fermer") + btn("creventeok", "Calculer", "courbe", "primary"))}`, { focus: "#rvp" });
}
async function reventeCalcul() {
  const p = lireEuros($("#rvp").value);
  if (!p) { $("#rvst").textContent = "Indique un prix de vente."; return; }
  try {
    const r = await api("/api/compta/revente", { prix: p, date: $("#rvd").value, forfait_frais: $("#rvf").checked, forfait_travaux: $("#rvt").checked });
    const col = (x) => `${info("Plus-value", eur(x.plus_value))}${info("Impôt (19 %)", eur(x.impot_revenu))}${info("Prélèvements sociaux (17,2 %)", eur(x.prelevements))}${x.surtaxe ? info("Surtaxe", eur(x.surtaxe)) : ""}<div class="total">Total <b>${eur(x.total)}</b></div>`;
    $("#rvst").textContent = "";
    $("#rvres").innerHTML = `<p>${r.annees} ans de détention · abattements ${Math.round(r.sans_reintegration.abattement_ir * 100)} % (impôt) et ${dec((r.sans_reintegration.abattement_ps * 100).toFixed(1))} % (prélèvements).</p>
      <div class="scen"><div class="box padded"><h3>Sans les amortissements</h3>${col(r.sans_reintegration)}</div><div class="box padded"><h3>Avec ${eur(r.amortissements_deduits)} d’amortissements</h3>${col(r.avec_reintegration)}</div></div>
      <div class="total">Surcoût estimé à la revente <b>${eur(r.risque)}</b></div>
      ${note(r.hypotheses.map(esc).join(" ") + " " + esc(r.statut), "yellow")}`;
  } catch (e) { $("#rvst").textContent = e.message; }
}

async function reglagesCompta() {
  const c = window._compta || await compta(), g = c.reglages;
  pop("Réglages de la comptabilité", `<fieldset class="field"><legend>Les loyers arrivent sur</legend>
      <label class="toggle"><input type="radio" name="rtr" value="108"${g.tresorerie === "108" ? " checked" : ""}> Mon compte personnel (compte de l’exploitant)</label>
      <label class="toggle"><input type="radio" name="rtr" value="512"${g.tresorerie === "512" ? " checked" : ""}> Un compte dédié à la location</label></fieldset>
    <label class="toggle"><input type="checkbox" id="rrep"${g.reputes ? " checked" : ""}> Années au forfait : amortissements considérés comme déjà pratiqués (prudent)</label>
    <label class="toggle"><input type="checkbox" id="r27"${g.regle_2027 ? " checked" : ""}> Simuler la règle 2027 en cours de vote (2,5 %, 10 000 €, sans report)</label>
    ${note("Changer un réglage met à jour les brouillons à la prochaine préparation. Les écritures validées signalent l’écart et se corrigent par contrepassation.", "grey")}
    ${statusLine("rgst")}${footer(btn("fermer", "Annuler") + btn("creglagesok", "Enregistrer", "valider", "primary"))}`);
}

async function ajouterBien() {
  const docs = await docsOptions("");
  pop("Ajouter un bien amortissable", `<p>Un achat durable fait pendant les années au réel : mobilier, électroménager, gros travaux d’amélioration. Une petite dépense reste une charge.</p>
    <div class="two"><label class="field">Type<select id="abc"><option value="mobilier">Mobilier et équipement</option><option value="travaux">Agencements et travaux</option></select></label>
      <label class="field">Libellé<input id="abl" placeholder="Ex. lave-linge"></label><label class="field">Valeur (€)<input id="abv" inputmode="decimal"></label>
      <label class="field">Mise en service<input id="abd" type="date"></label><label class="field">Durée (ans)<input id="abn" inputmode="numeric" value="7"></label>
      <label class="field">Justificatif<select id="abj">${docs}</select></label></div>
    ${statusLine("abst")}${footer(btn("fermer", "Annuler") + btn("cajoutbienok", "Ajouter", "plus", "primary"))}`, { focus: "#abl" });
}
async function immobiliserDlg() {
  const d = await api("/api/charges");
  const ch = d.charges.filter((c) => ["travaux", "mobilier"].includes(c.poste) && !c.immobilise);
  pop("Une dépense devient un bien", `<p>Des travaux d’amélioration ou un meuble durable s’amortissent sur plusieurs années au lieu d’être déduits d’un coup. La dépense n’est alors plus comptée en charge.</p>
    ${ch.length ? `<label class="field">Dépense<select id="imc">${ch.map((c) => `<option value="${c.id}" data-p="${c.poste}">${esc(c.libelle)} · ${eurTxt(c.montant)}${c.date ? " · " + dateFr(c.date) : ""}</option>`).join("")}</select></label>
      <label class="field">Durée (ans)<input id="imn" inputmode="numeric" value="10"></label>${statusLine("imst")}${footer(btn("fermer", "Annuler") + btn("cimmook", "Inscrire comme bien", "valider", "primary"))}`
      : `<p>Aucune dépense de travaux ou de mobilier à inscrire.</p>${footer(btn("fermer", "Fermer"))}`}`);
}
async function detailBien(id) {
  const c = window._compta || await compta(), b = c.biens.find((x) => x.id === id);
  if (!b) return;
  pop(b.libelle, `${pill(b.statut === "valide" ? "validé" : "à vérifier", b.statut === "valide" ? "green" : "yellow")}
    <div class="preview">${info("Valeur", eur(b.valeur))}${info("Mise en service", dateFr(b.debut))}${info("Durée", b.duree ? b.duree + " ans" : "Non amortissable")}${info("Compte", esc(b.compte))}
      ${b.plan.reputes ? info("Réputé amorti pendant les années au forfait", eur(b.plan.reputes)) : ""}</div>
    ${b.duree ? `<h3 class="section-gap">Plan d’amortissement</h3><div class="scroll"><table><thead><tr><th>Année</th><th class="n">Dotation</th><th class="n">Cumul</th><th class="n">Valeur nette</th></tr></thead>
      <tbody>${b.plan.lignes.slice(0, 12).map((l) => `<tr><td>${l.annee}</td><td class="n">${eur(l.dotation)}</td><td class="n">${eur(l.cumul)}</td><td class="n">${eur(l.vnc)}</td></tr>`).join("")}</tbody></table></div>
      <p class="mini">Linéaire, au prorata du temps (mois de 30 jours). ${b.plan.lignes.length > 12 ? "Douze premières années affichées." : ""}</p>` : ""}
    ${statusLine("bist")}${footer(btn("fermer", "Fermer") + (b.charge_id || b.source === "proprietaire" ? btn("cbienretirer:" + b.id, "Retirer", "fermer") : btn("cvaleur", "Modifier la valeur d’entrée", "edition")))}`);
}

/* ---------- dépenses : détail, confirmation, facture répartie ---------- */
async function detailCharge(id) {
  const d = await api("/api/charges"), c = d.charges.find((x) => x.id === id);
  if (!c) return gererCharges();
  const incertain = !["documente", "declare", "confirme"].includes(c.statut);
  pop(c.libelle, `${pill(STATUTS[c.statut] || c.statut, incertain ? "yellow" : "green")}
    <div class="preview">${info("Montant", eur(c.montant))}${info("Poste", esc(POSTES_LIB[c.poste] || c.poste))}${info("Fréquence", esc(c.frequence))}${c.date ? info("Date", dateFr(c.date)) : ""}${c.annee ? info("Année", c.annee) : ""}${c.document ? info("Justificatif", esc(c.document)) : ""}</div>
    ${c.note ? `<p>${esc(c.note)}</p>` : ""}${c.immobilise ? note("Inscrite comme bien amortissable : elle n’est pas comptée en charge.", "green", "verifie") : ""}
    <h3 class="section-gap">${incertain ? "Confirmer avec le justificatif" : "Corriger le montant"}</h3>
    <div class="two"><label class="field">Montant réel (€)<input id="ccm" inputmode="decimal" value="${enSaisie(c.montant)}"></label>${c.frequence === "mensuelle" ? "" : `<label class="field">Date<input id="ccd" type="date" value="${esc(c.date || "")}"></label>`}</div>
    <label class="field">Justificatif<select id="ccj">${await docsOptions(c.document || "")}</select></label>
    ${statusLine("ccst")}${footer(btn("charges", "Retour") + (c.source === "proprietaire" ? btn("retirercharge:" + c.id, "Retirer", "fermer") : "") + btn("cconfirmer:" + c.id, incertain ? "Confirmer" : "Enregistrer", "valider", "primary"))}`);
}
function retirerCharge(id) {
  pop("Retirer cette dépense ?", `<p>Elle disparaît du budget et des prochaines écritures. Une écriture déjà validée signalera l’écart pour être contrepassée.</p>${footer(btn("charges", "Annuler") + btn("retirerchargeok:" + id, "Retirer", "fermer", "primary"))}`);
}
async function repartirFacture() {
  const docs = await docsOptions("");
  const ligne = (p) => `<div class="two ligne rl"><label class="field">Poste<select class="rp">${optPostes(p)}</select></label><label class="field">Montant (€)<input class="rm" inputmode="decimal"></label></div>`;
  pop("Répartir une facture", `<p>Une même facture peut concerner plusieurs postes : par exemple une réparation et un meuble. La somme des parts doit égaler le total.</p>
    <div class="two"><label class="field">Libellé<input id="rfl" placeholder="Ex. facture de l’artisan"></label><label class="field">Total de la facture (€)<input id="rft" inputmode="decimal"></label>
      <label class="field">Date<input id="rfd" type="date"></label><label class="field">Justificatif<select id="rfj">${docs}</select></label></div>
    <div id="rflignes" class="lignes">${ligne("travaux")}${ligne("mobilier")}</div>${btn("rfligne", "Ajouter un poste", "plus", "link")}
    ${statusLine("rfst")}${footer(btn("charges", "Retour") + btn("rfok", "Enregistrer", "valider", "primary"))}`, { focus: "#rfl", init: () => {
      const calc = () => { const t = lireEuros($("#rft").value); const s = $$("#rflignes .rm").reduce((a, x) => a + (lireEuros(x.value) || 0), 0);
        $("#rfst").textContent = t === null ? "" : s === t ? "Répartition complète." : `Reste à répartir : ${eurTxt(t - s)}`; };
      $("#rft").addEventListener("input", calc); $("#rflignes").addEventListener("input", calc);
      window._rfLigne = () => { $("#rflignes").insertAdjacentHTML("beforeend", ligne("autre")); };
    } });
}

/* ---------- budget : bilan de l'année ---------- */
function blocAnnee(a) {
  return `<section class="box padded"><div class="bar"><h2>Bilan ${a.annee}</h2><small>au ${dateFr(a.jusquau)}</small></div>
    ${info("Argent disponible", eur(a.disponible, true))}${info("Résultat servant à l’impôt", eur(a.fiscal.montant))}${info("Capital du prêt remboursé", eur(a.capital))}
    <p class="mini">${esc(a.explication)} Résultat : ${esc(a.fiscal.source)}.${a.estimations ? " Estimations non comptées : " + eurTxt(a.estimations) + "." : ""}</p>
    ${btn("tab:compta", "Comptabilité au réel", "courbe", "link")}</section>`;
}


/* ---------- téléphone (accès désactivé par défaut) ---------- */
async function fenetreTelephone() {
  const t = await api("/api/appareils");
  const apps = t.appareils.length ? t.appareils.map((x) => mat(x.nom, `Relié le ${dateFr(x.cree_le)}${x.vu_le ? " · vu le " + dateFr(x.vu_le) : ""}`, "accueil", "green", "appretirer:" + x.id,
    `<span class="end">${pill("Retirer", "grey")}</span>`)).join("") : "<p>Aucun téléphone relié.</p>";
  if (!t.actif) {
    return pop("Téléphone", `${pill("Désactivé", "grey")}
      <p class="classic">Lucarne reste sur cet ordinateur ; ton téléphone s’y connecte. Deux façons gratuites :</p>
      <h3>À la maison, sur le même Wi-Fi</h3><p>Ferme Lucarne, puis double-clique sur <b>Lancer avec téléphone.command</b>. Si le Mac demande d’autoriser les connexions entrantes pour Python, accepte. Rien à installer sur le téléphone.</p>
      <h3>Partout, avec Tailscale</h3><p>Installe l’application gratuite Tailscale sur le Mac et le téléphone, avec le même compte. Lance ensuite <b>python3 app/lancer.py --telephone tailscale</b> dans le Terminal, et suis l’instruction affichée.</p>
      ${note("Chaque téléphone est relié une fois avec un code à usage unique et reçoit sa propre clé, que tu peux retirer ici. Sauvegarde, restauration, import et option GPT restent sur l’ordinateur.", "green", "cadenas")}
      <h3 class="section-gap">Téléphones reliés</h3>${apps}`);
  }
  const i = t.info;
  pop("Téléphone", `${pill(i.mode === "wifi" ? "Activé · Wi-Fi de la maison" : "Activé · Tailscale", "green")}
    ${i.mode === "wifi" ? `<p>Sur le téléphone, connecté au même Wi-Fi, ouvre dans Safari :</p><div class="preview">${i.adresses.map((x) => info("Adresse", `<span class="mono">${esc(x)}</span>`)).join("")}</div>
      <p class="mini">Le certificat est créé par ton ordinateur, Safari affichera donc un avertissement la première fois : touche « Afficher les détails » puis « visiter ce site web ». Pour vérifier qu’il s’agit bien de ton Mac, l’empreinte SHA-256 du certificat est : <span class="mono">${esc(i.empreinte)}</span></p>`
      : `<p>Si ce n’est pas déjà fait, tape une fois dans le Terminal :</p><div class="preview"><span class="mono">${esc(i.commande)}</span></div><p class="mini">Ouvre ensuite sur le téléphone l’adresse en .ts.net indiquée par Tailscale.</p>`}
    <div class="wrap spaced">${btn("appcode", "Ajouter un téléphone", "plus", "primary")}</div><div id="appcodezone"></div>
    <h3 class="section-gap">Téléphones reliés</h3>${apps}${statusLine("apst")}`);
}
/* ---------- version 2.2 : profil et aides, copropriété, courriers calculés ---------- */
const STATUT_AIDE = { important: ["Important", "orange", "information"], a_verifier: ["À vérifier", "yellow", "loupe"], possible: ["Te concerne", "green", "verifie"] };
const lienExt = (l) => l ? `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.titre)} ↗</a>` : "";
const ACTION_AIDE = { regularisation: ["regul", "Préparer la régularisation"], relance: ["relance", "Préparer une relance"], copro: ["tab:copro", "Ma copropriété"] };

function carteAide(x) {
  const [lib, c, ic] = STATUT_AIDE[x.statut] || STATUT_AIDE.possible;
  const act = x.action && ACTION_AIDE[x.action];
  return `<div class="box padded aide">${`<div class="bar">${tag(ic, c + " small")}<h3>${esc(x.titre)}</h3>${pill(lib, c)}</div>`}
    <p class="classic">${esc(x.texte)}</p>
    <p class="mini">Pourquoi ça te concerne : ${x.pourquoi.map(esc).join(" · ")}</p>
    ${x.liens.length ? `<p class="mini">${x.liens.map(lienExt).join(" · ")}</p>` : ""}
    ${act ? `<div class="wrap">${btn(act[0], act[1], "valider", "primary")}</div>` : ""}</div>`;
}
async function vProfil() {
  const [p, pieces] = await Promise.all([api("/api/profil"), bandeauPieces()]);
  window._profil = p;
  const groupes = {};
  for (const c of p.champs) (groupes[c.groupe] ||= []).push(c);
  const champ = (c) => {
    const id = "pf_" + c.cle.replace(/\./g, "_");
    if (c.type === "choix") return `<label class="field">${esc(c.libelle)}<select id="${id}" data-cle="${esc(c.cle)}"><option value="">Non renseigné</option>${c.choix.map((o) => `<option value="${esc(o.valeur)}"${o.valeur === c.valeur ? " selected" : ""}>${esc(o.libelle)}</option>`).join("")}</select></label>`;
    return `<label class="field">${esc(c.libelle)}<input id="${id}" data-cle="${esc(c.cle)}" value="${esc(c.valeur ?? "")}"${c.type === "entier" ? ' inputmode="numeric"' : ""}${c.cle === "bailleur.email" ? ' type="email" autocomplete="email"' : ""}></label>`;
  };
  const conseils = p.conseils[0];
  $("#page").innerHTML = heading("Ce qui me concerne", false) + `
    <p class="classic">Obligations, aides et conseils choisis d’après ton profil. Ce qui ne te concerne pas est écarté, avec la raison. Les règles changent : chaque carte cite sa source (vérifiée le ${dateFr(p.verifie_le)}).</p>
    ${pieces ? `<div class="spaced">${pieces}</div>` : ""}
    ${p.manque.length ? note(`Complète ton profil pour affiner : ${p.manque.slice(0, 4).map((m) => esc(m.libelle.charAt(0).toLowerCase() + m.libelle.slice(1))).join(", ")}${p.manque.length > 4 ? "…" : "."}`, "yellow", "information") : ""}
    <div class="aides">${p.aides.map(carteAide).join("") || "<p>Rien d’urgent selon ton profil.</p>"}</div>
    ${p.ecartees.length ? `<details class="classic"><summary>${p.ecartees.length} sujet(s) écarté(s) : ne te concernent pas</summary>${p.ecartees.map((e) => `<p class="mini"><b>${esc(e.titre)}</b> · ${esc(e.raison)}</p>`).join("")}</details>` : ""}
    ${p.contacts.length ? `<p class="mini">Conseil gratuit près de chez toi : ${p.contacts.map(lienExt).join(" · ")}</p>` : ""}
    <section class="box padded section-gap"><div class="bar"><h2>Conseils personnalisés avec GPT</h2>${pill(ETAT.gpt_active ? "Sur confirmation" : "Désactivé", ETAT.gpt_active ? "green" : "grey")}</div>
      <p class="classic">GPT reçoit seulement un résumé de ton profil (montré en entier avant l’envoi), jamais tes pièces ni ton nom. Il doit dire, pour chaque conseil, sur quoi il s’appuie.</p>
      ${conseils ? `<p class="mini">Derniers conseils gardés le ${dateFr(conseils.cree_le)} :</p>${(conseils.contenu.conseils || []).map((c) => `<div class="row"><span><b>${esc(c.titre)}</b><small>${esc(c.explication)} · Pourquoi toi : ${esc(c.pourquoi_toi)}${c.lien ? " · " + lienExt(c.lien) : ""}</small></span>${pill(c.urgence === "haute" ? "urgent" : c.urgence === "faible" ? "plus tard" : "normal", c.urgence === "haute" ? "orange" : "grey")}</div>`).join("")}` : ""}
      <div class="wrap">${ETAT.gpt_active ? btn("gptconseils", "Demander des conseils", "etoile", "primary") : btn("gpt", "Voir l’option GPT", "cadenas")}</div>${statusLine("pfgpt")}</section>
    <section class="box padded section-gap"><h2>Mon profil</h2>
      ${Object.entries(groupes).map(([g, cs]) => `<h3 class="section-gap">${esc(g)}</h3><div class="two">${cs.map(champ).join("")}</div>`).join("")}
      ${statusLine("pfst")}<div class="wrap">${btn("profilok", "Enregistrer mon profil", "valider", "primary")}</div></section>`;
}
async function enregistrerProfil() {
  const valeurs = {};
  for (const c of window._profil.champs) {
    const el = $("#pf_" + c.cle.replace(/\./g, "_"));
    if (!el) continue;
    const v = el.value.trim();
    if ((v || null) !== (c.valeur === null || c.valeur === undefined ? null : String(c.valeur))) valeurs[c.cle] = v;
  }
  try { const r = await api("/api/profil/enregistrer", { valeurs }); await vProfil(); $("#pfst").textContent = r.modifies ? "Profil enregistré : les cartes ci-dessus sont à jour." : "Rien n’a changé."; $("#pfst").className = "statusline ok"; }
  catch (e) { $("#pfst").textContent = e.message; }
}

/* ---------- copropriété ---------- */
async function vCopro() {
  const c = await api("/api/copro");
  const docs = c.documents.map((d) => `<div class="box padded"><div class="bar">${tag("immeuble", "green small")}<h3>${esc(d.nom)}</h3>${pill(d.type_libelle, "green")}</div>
    ${d.analyse ? `<p class="classic">${esc(d.analyse.resume)}</p><p class="mini">Résumé gardé le ${dateFr(d.analyse.le)} · ${btn("analyse:" + d.analyse.id + ":" + d.id, "Voir l’analyse", "loupe", "link")}</p>`
      : `<p class="mini">Pas encore résumée.</p>`}
    <div class="wrap">${btn("doc:" + d.id, "Ouvrir la pièce", "fichier")}${ETAT.gpt_active ? btn("gptdoc:" + d.id + ":copro", d.analyse ? "Analyser à nouveau" : "Résumer avec GPT", "etoile", d.analyse ? "out" : "primary") : ""}</div></div>`).join("");
  $("#page").innerHTML = heading("Ma copropriété", false) + `
    ${c.copropriete === "non" ? note("Ton profil indique que le logement n’est pas en copropriété.", "grey") : ""}
    <p class="classic">Ajoute les procès-verbaux et convocations d’AG, appels de fonds, comptes annuels et budgets. Lucarne les lit sur l’appareil ; avec GPT (sur confirmation), il te les explique simplement, repère les sommes, les dates et ce qui est récupérable sur le locataire. Rien n’est enregistré sans ton choix.</p>
    <div class="wrap">${btn("pieces", "Ajouter un document de copropriété", "plus", "primary")}${ETAT.gpt_active ? "" : btn("gpt", "Activer l’analyse GPT", "cadenas")}</div>
    <div class="aides section-gap">${docs || "<p>Aucun document de copropriété pour l’instant.</p>"}</div>
    <section class="box padded list section-gap"><div class="bar"><h2>Échéances et démarches</h2>${btn("tab:demarches", "Toutes les démarches", "", "link")}</div>
      ${c.demarches.map((t) => mat(t.titre, t.echeance ? "Échéance le " + dateFr(t.echeance) : "Sans date", "calendrier", t.echeance ? "orange" : "green", "tache:" + t.id)).join("") || "<p>Aucune pour l’instant.</p>"}</section>
    <section class="box padded list"><div class="bar"><h2>Charges de copropriété</h2>${btn("charges", "Gérer", "", "link")}</div>
      ${c.copro_mois !== null ? info("Provision mensuelle connue", eur(c.copro_mois)) : ""}
      ${c.charges.map((x) => info(esc(x.libelle) + ` <small>${esc(x.frequence)} · ${esc(STATUTS[x.statut] || x.statut)}</small>`, eur(x.montant))).join("") || (c.copro_mois === null ? "<p>Aucune charge saisie.</p>" : "")}
      <p class="mini">Seule une partie des charges de copropriété est récupérable sur le locataire : le décompte annuel du syndic l’indique. ${btn("regul", "Régularisation des charges", "", "link")}</p></section>
    <details class="classic"><summary>Liens officiels (vérifiés le ${dateFr(c.verifie_le)})</summary>${c.liens.map((l) => `<p>${lienExt(l)}</p>`).join("")}</details>`;
}
function blocAnalyseCopro(p, choisir) {
  const coche = (cls, i, ok, txt) => choisir ? `<label class="toggle"><input type="checkbox" class="${cls}" value="${i}"${ok ? "" : " disabled"}> ${txt}</label>` : `<p>${txt}</p>`;
  const src = (ok, page) => `${page ? " · page " + page : ""} · ${ok ? "trouvé dans la pièce" : "<b>sans source dans le texte</b>"}`;
  const RES = { adoptee: ["adoptée", "green"], rejetee: ["rejetée", "grey"], reportee: ["reportée", "yellow"], inconnu: ["résultat inconnu", "grey"] };
  return `<div class="preview">${info("Document", esc(p.type_libelle || ""))}${info("Date", p.date_document ? dateFr(p.date_document) : "—")}</div>
    <p class="classic">${esc(p.resume)}</p>
    ${(p.alertes || []).map((a) => note(esc(a), "orange")).join("")}
    ${p.decisions.length ? `<h3>Décisions</h3>${p.decisions.map((d) => `<div class="row"><span><b>${esc(d.titre)}</b><small>${esc(d.explication)}${d.montant_cents !== null ? " · " + eurTxt(d.montant_cents) : ""}${src(d.extrait_trouve, d.page)}</small></span>${pill(RES[d.resultat][0], RES[d.resultat][1])}</div>`).join("")}` : ""}
    ${p.echeances.length ? `<h3>Dates à retenir</h3>${p.echeances.map((e, i) => choisir ? `<div class="row"><label class="toggle"><input type="checkbox" class="cpe" value="${i}"${e.passee ? "" : " checked"}> ${esc(e.libelle)}${src(e.extrait_trouve, e.page)}</label><input type="date" class="cped" data-i="${i}" value="${esc(e.date)}" aria-label="Date pour ${esc(e.libelle)}"></div>` : `<p>${esc(e.libelle)} · ${dateFr(e.date)}</p>`).join("")}<p class="mini">Une date cochée devient une démarche datée. Corrige-la si la pièce dit autre chose.</p>` : ""}
    ${p.regle_ag ? note(esc(p.regle_ag.texte) + " " + lienExt(p.regle_ag.lien), "yellow", "calendrier") + (choisir ? `<label class="field">Date de réception du procès-verbal (facultatif)<input type="date" id="cprec"></label>` : "") : ""}
    ${p.sommes.length ? `<h3>Sommes</h3>${p.sommes.map((s, i) => coche("cps", i, s.source_trouvee, `${esc(s.libelle)} : ${eurTxt(s.montant_cents)} · ${esc({ oui: "récupérable sur le locataire", non: "à ta charge", en_partie: "en partie récupérable", inconnu: "récupérable ? à vérifier" }[s.recuperable])}${src(s.source_trouvee, s.page)}`)).join("")}${choisir ? `<p class="mini">Une somme cochée est gardée sur la pièce comme valeur à vérifier, jamais comme paiement.</p>` : ""}` : ""}
    ${p.demarches.length ? `<h3>Démarches proposées</h3>${p.demarches.map((d, i) => `<div class="box padded">${choisir ? `<label class="toggle"><input type="checkbox" class="cpd" value="${i}" checked> <b>${esc(d.titre)}</b></label>` : `<b>${esc(d.titre)}</b>`}
      <p class="mini">${esc(d.pourquoi)}${d.lien ? " · " + lienExt(d.lien) : ""}</p>${d.message ? `<details class="classic"><summary>Message préparé${d.destinataire ? " · " + esc(d.destinataire.replace("_", " ")) : ""}</summary><pre class="texte-envoye">${esc(d.message)}</pre></details>` : ""}</div>`).join("")}` : ""}
    ${p.conseils.length ? `<h3>Conseils</h3><ul>${p.conseils.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    ${p.questions_syndic.length ? `<h3>Questions à poser au syndic</h3><ul>${p.questions_syndic.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
    ${p.incertitudes.length ? `<details class="classic"><summary>Incertitudes signalées</summary><ul>${p.incertitudes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}`;
}
function resultatCopro(r) {
  const p = r.proposition;
  window._prop = { r, p };
  pop("Ce que dit ce document", `${pill("Suggestion à vérifier · rien n’est enregistré", "yellow")}${blocAnalyseCopro(p, true)}
    <label class="toggle"><input type="checkbox" id="cpgarde" checked> Garder ce résumé sur la pièce</label>
    ${p.type_document ? `<label class="toggle"><input type="checkbox" id="cpclasse"> Classer la pièce comme « ${esc(p.type_libelle)} »</label>` : ""}
    ${statusLine("cpst")}${footer(btn("doc:" + r.document_id, "Ignorer") + btn("cpretenir", "Garder ma sélection", "valider", "primary"))}`, { wide: true });
}
async function retenirCopro() {
  const { p } = window._prop;
  const dates = Object.fromEntries($$(".cped").map((i) => [+i.dataset.i, i.value]));
  const choix = { garder: $("#cpgarde").checked, classer: $("#cpclasse") ? $("#cpclasse").checked : false,
    echeances: $$(".cpe:checked").map((c) => ({ i: +c.value, date: dates[+c.value] })), demarches: $$(".cpd:checked").map((c) => +c.value),
    sommes: $$(".cps:checked").map((c) => +c.value), reception_pv: $("#cprec") ? $("#cprec").value || null : null };
  try {
    const n = await api("/api/analyse/retenir", { jeton: p.jeton, choix });
    fermer(); if (TAB === "copro" || TAB === "documents") await recharger();
    return toast(`${n.analyse ? "Résumé gardé" : "Résumé non gardé"} · ${n.demarches} démarche(s) ajoutée(s) · ${n.valeurs} valeur(s) à vérifier.`);
  } catch (e) { $("#cpst").textContent = e.message; }
}
async function voirAnalyse(aid, docId) {
  const r = await api("/api/document?id=" + docId);
  const a = r.analyses.find((x) => x.id === aid);
  if (!a) return toast("Analyse introuvable.");
  pop("Analyse du " + dateFr(a.cree_le), `${pill("Analyse GPT gardée · à vérifier sur la pièce", "yellow")}${blocAnalyseCopro({ ...a.contenu, alertes: a.contenu.alertes || [] }, false)}
    ${statusLine("anst")}${footer(btn("doc:" + docId, "Ouvrir la pièce", "fichier") + btn("analysesuppr:" + aid, "Retirer ce résumé", "fermer"))}`, { wide: true });
}
function resultatConseils(r) {
  const p = r.proposition;
  window._prop = { r, p };
  pop("Conseils pour toi", `${pill("Suggestions à vérifier · rien n’est enregistré", "yellow")}
    ${p.alertes.map((a) => note(esc(a), "grey")).join("")}
    ${p.conseils.map((c) => `<div class="box padded"><div class="bar"><h3>${esc(c.titre)}</h3>${pill(c.urgence === "haute" ? "urgent" : c.urgence === "faible" ? "plus tard" : "normal", c.urgence === "haute" ? "orange" : "grey")}</div>
      <p class="classic">${esc(c.explication)}</p><p class="mini">Pourquoi toi : ${esc(c.pourquoi_toi)}${c.lien ? " · " + lienExt(c.lien) : ""}</p></div>`).join("") || "<p>Aucun conseil retenu.</p>"}
    ${p.questions.length ? `<h3>Questions pour affiner</h3><ul>${p.questions.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="mini">Réponds-y dans ton profil puis redemande des conseils.</p>` : ""}
    ${p.incertitudes.length ? `<details class="classic"><summary>Incertitudes</summary><ul>${p.incertitudes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
    ${statusLine("csst")}${footer(btn("fermer", "Ignorer") + btn("csretenir", "Garder ces conseils", "valider", "primary"))}`, { wide: true });
}

/* ---------- courriers calculés ---------- */
async function vLettres() {
  const l = await api("/api/lettres");
  $("#page").innerHTML = heading("Courriers calculés", false) + `
    <p class="classic">Lucarne calcule les sommes à partir de ton dossier, met en page le courrier avec tes coordonnées et celles du locataire, et te donne un PDF et un texte à copier. Rien n’est envoyé : tu relis, signes et envoies toi-même.</p>
    <div class="halves"><section class="box padded"><h2>Régularisation des charges</h2><p class="classic">Une fois par an, si ton bail prévoit des provisions : charges réelles récupérables contre provisions versées, détail par nature, solde.</p>${btn("regul", "Préparer", "euros", "primary")}</section>
      <section class="box padded"><h2>Rappel d’impayé</h2><p class="classic">Rappel amiable, puis mise en demeure si besoin : mois concernés, sommes attendues et reçues, total et délai.</p>${btn("relance", "Préparer", "message", "primary")}</section></div>
    <section class="box padded list section-gap"><div class="bar"><h2>Mes courriers</h2></div>
      ${l.lettres.map((c) => mat(c.titre, `Préparé le ${dateFr(c.cree_le)} · brouillon, à envoyer toi-même`, c.modele === "relance" ? "message" : "euros", c.modele === "relance" ? "orange" : "violet", "lettre:" + c.id)).join("") || "<p>Aucun courrier pour l’instant.</p>"}</section>`;
}
const moisOpts = (sel, debut) => {
  const out = [], d = new Date(); let a = d.getFullYear() + 1, m = 12;
  const fin = debut || `${d.getFullYear() - 4}-01`;
  for (let i = 0; i < 72; i++) { const k = `${a}-${String(m).padStart(2, "0")}`; if (k < fin) break; out.push(`<option value="${k}"${k === sel ? " selected" : ""}>${esc(cap(moisLib(k)))}</option>`); if (--m === 0) { m = 12; a--; } }
  return out.join("");
};
function ligneCharge(x, natures) {
  return `<div class="rl box padded"><div class="two"><label class="field">Nature<select class="rn">${Object.entries(natures).map(([k, v]) => `<option value="${k}"${k === x.nature ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></label>
    <label class="field">Montant récupérable pour la période (€)<input class="rm" inputmode="decimal" value="${esc(x.montant !== null && x.montant !== undefined ? enSaisie(x.montant) : "")}"></label></div>
    <label class="field">Intitulé sur le courrier<input class="rlib" value="${esc(x.libelle || "")}" maxlength="120"></label>
    <div class="two"><label class="field">Justificatif<input class="rj" value="${esc(x.justificatif || "")}" maxlength="120" placeholder="Ex. décompte du syndic 2026"></label>
    <label class="field">Calcul (facultatif)<input class="rc" value="${esc(x.calcul || "")}" maxlength="160"></label></div>${btn("rlsuppr", "Retirer cette ligne", "fermer", "link")}</div>`;
}
async function regulDlg(du, au) {
  let p;
  try { p = await api(`/api/regularisation${du ? `?du=${du}&au=${au}` : ""}`); } catch (e) { return erreur(e); }
  window._regul = p;
  if (p.forfait) return pop("Régularisation des charges", `${note("Ton bail prévoit un forfait de charges : il ne se régularise pas. Si c’est une erreur, corrige ton profil.", "yellow")}${footer(btn("tab:profil", "Mon profil", "edition", "primary"))}`);
  const manque = p.manque.map((m) => `<li>${esc(m.texte)} ${m.cle === "loyer.ventilation" ? btn("ventilation", "Confirmer", "", "link") : m.cle === "occupant.identite" ? btn("occupants", "Occupants", "", "link") : btn("tab:profil", "Compléter", "", "link")}</li>`).join("");
  pop("Régularisation des charges", `
    ${p.mode === "provisions" ? "" : `<div class="callout yellow">${icon("information")}<p>Ton bail prévoit-il des <b>provisions</b> sur charges (régularisées chaque année) ? ${btn("modecharges:provisions", "Oui, des provisions", "valider", "link")} ${btn("modecharges:forfait", "Non, un forfait", "", "link")}</p></div>`}
    <div class="two"><label class="field">Du<select id="rgdu">${moisOpts(p.du)}</select></label><label class="field">Au<select id="rgau">${moisOpts(p.au)}</select></label></div>
    ${btn("regulperiode", "Changer la période", "calendrier", "link")}
    ${p.en_cours ? note("La période n’est pas terminée : une régularisation se fait d’habitude une fois la période close.", "yellow") : ""}
    ${p.deja.length ? note(`Déjà préparée pour cette période le ${dateFr(p.deja[0].cree_le)}.`, "grey") : ""}
    ${manque ? `<div class="callout orange">${icon("information")}<div><p>Avant de créer le courrier, il manque :</p><ul>${manque}</ul></div></div>` : ""}
    <h3>Provisions versées</h3>
    <div class="preview">${info("Provisions appelées sur la période", p.provisions.nb ? `${eur(p.provisions.total)} <small>(${esc(p.provisions.texte)})</small>` : "À vérifier")}</div>
    <label class="toggle"><input type="checkbox" id="rgpsaisie"> Indiquer moi-même le total des provisions</label><label class="field" id="rgpzone" hidden>Total des provisions versées (€)<input id="rgps" inputmode="decimal"></label>
    <h3>Charges réelles récupérables</h3>
    <p class="mini">Seulement les charges récupérables sur le locataire, pour la période. Pour la copropriété : la part « récupérable » du décompte annuel du syndic.${p.repere_copro ? ` Repère : provisions de copropriété payées sur la période ≈ ${eurTxt(p.repere_copro)} (toutes charges, récupérables ou non).` : ""}</p>
    <div id="rglignes">${(p.suggestions.length ? p.suggestions : [{ nature: "copropriete", libelle: p.natures.copropriete, montant: null }]).map((x) => ligneCharge(x, p.natures)).join("")}</div>
    ${btn("rgligne", "Ajouter une charge", "plus", "link")}
    <h3>Paiement</h3>
    <div class="two"><label class="field">Date limite (au moins un mois après l’envoi)<input type="date" id="rgech"></label>
      <label class="field">Si tu dois rembourser<select id="rgremb"><option value="virement">Par virement</option><option value="deduction">Déduit du loyer suivant</option></select></label></div>
    <label class="toggle"><input type="checkbox" id="rgnp"> Ajuster la provision mensuelle</label><label class="field" id="rgnpzone" hidden>Nouvelle provision mensuelle (€)<input id="rgnpv" inputmode="decimal"></label>
    <details class="classic"><summary>Règles appliquées (à vérifier, ${dateFr(p.verifie_le)})</summary><ul>${p.regles.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p>${lienExt(p.lien)}</p></details>
    <div id="rgapercu"></div>${statusLine("rgst")}
    ${footer(btn("fermer", "Annuler") + btn("rgcalc", "Calculer", "euros") + btn("rgcreer", "Créer le courrier", "valider", "primary"))}`, { wide: true, init: (d) => {
      $("#rgpsaisie", d).addEventListener("change", (e) => { $("#rgpzone").hidden = !e.target.checked; });
      $("#rgnp", d).addEventListener("change", (e) => { $("#rgnpzone").hidden = !e.target.checked; });
    } });
}
function saisieRegul() {
  const lignes = [];
  for (const x of $$("#rglignes .rl")) {
    const m = lireEuros($(".rm", x).value);
    if (m === null) throw new Error("Montant illisible sur une ligne (laisse 0 si besoin).");
    lignes.push({ nature: $(".rn", x).value, libelle: $(".rlib", x).value.trim() || $(".rn", x).selectedOptions[0].text, montant: m, justificatif: $(".rj", x).value.trim(), calcul: $(".rc", x).value.trim() });
  }
  const c = { du: $("#rgdu").value, au: $("#rgau").value, lignes, remboursement: $("#rgremb").value };
  if ($("#rgech").value) c.echeance = $("#rgech").value;
  if ($("#rgpsaisie").checked) { const v = lireEuros($("#rgps").value); if (v === null) throw new Error("Total des provisions illisible."); c.provisions_cents = v; }
  if ($("#rgnp").checked) { const v = lireEuros($("#rgnpv").value); if (v === null) throw new Error("Nouvelle provision illisible."); c.nouvelle_provision = v; }
  return c;
}
function apercuLettre(r) {
  const d = r.donnees;
  const rows = d.type === "regularisation"
    ? d.lignes.map((x) => info(esc(x.libelle), eur(x.montant))).join("") + info("<b>Total des charges réelles</b>", eur(d.total_reel)) + info(`Provisions versées <small>(${esc(d.provisions.texte)})</small>`, eur(-d.provisions.total)) +
      `<div class="total">${d.solde > 0 ? "Reste à payer par le locataire" : d.solde < 0 ? "À rembourser au locataire" : "Solde"} <b>${eur(Math.abs(d.solde))}</b></div>`
    : d.lignes.map((x) => info(esc(x.libelle), eur(x.reste))).join("") + `<div class="total">Total dû <b>${eur(d.total)}</b></div>`;
  return `<h3 class="section-gap">Aperçu</h3><div class="preview">${rows}</div><details class="classic" open><summary>Texte du courrier</summary><pre class="texte-envoye">${esc(r.texte)}</pre></details>`;
}
async function relanceDlg() {
  const p = await api("/api/relance");
  window._relance = p;
  const manque = p.manque.map((m) => `<li>${esc(m.texte)} ${m.cle === "occupant.identite" ? btn("occupants", "Occupants", "", "link") : btn("tab:profil", "Compléter", "", "link")}</li>`).join("");
  pop("Rappel d’impayé", `
    ${note("Vérifie d’abord tes relevés : un versement peut simplement ne pas être pointé. " + (p.aide_au_bailleur ? "L’aide au logement t’étant versée, un impayé doit aussi être signalé à la CAF." : ""), "yellow")}
    ${manque ? `<div class="callout orange">${icon("information")}<div><p>Avant de créer le courrier, il manque :</p><ul>${manque}</ul></div></div>` : ""}
    <h3>Sommes non reçues</h3>
    ${p.mois.map((m) => `<label class="toggle"><input type="checkbox" class="rlm" value="${m.mois}"> ${esc(cap(m.libelle))} : reste ${eurTxt(m.reste)} <small>(attendu ${eurTxt(m.attendu)}, pointé ${eurTxt(m.recu)})</small></label>`).join("") || "<p>Aucun mois passé incomplet.</p>"}
    ${p.regularisations.length ? `<label class="field">Ajouter un solde de régularisation<select id="rlreg"><option value="">Non</option>${p.regularisations.map((x) => `<option value="${x.id}">${esc(x.titre)} · ${eurTxt(x.solde)}</option>`).join("")}</select></label>` : ""}
    <h3>Ton courrier</h3>
    <div class="two"><label class="field">Type<select id="rlniv"><option value="amiable">Rappel amiable (lettre simple ou e-mail)</option><option value="mise_en_demeure">Mise en demeure (recommandé avec accusé de réception)</option></select></label>
      <label class="field">Délai pour payer (jours)<input id="rldel" inputmode="numeric" value="8"></label></div>
    <label class="field" id="rlprecz" hidden>Date du rappel précédent<input type="date" id="rlprec" value="${esc((p.precedents[0] && p.precedents[0].date) || "")}"></label>
    <p class="mini">${p.liens.map(lienExt).join(" · ")}</p>
    <div id="rgapercu"></div>${statusLine("rgst")}
    ${footer(btn("fermer", "Annuler") + btn("rlcalc", "Calculer", "euros") + btn("rlcreer", "Créer le courrier", "valider", "primary"))}`, { wide: true, init: (d) => {
      $("#rlniv", d).addEventListener("change", (e) => { const m = e.target.value === "mise_en_demeure"; $("#rlprecz").hidden = !m; $("#rldel").value = m ? 15 : 8; });
    } });
}
function saisieRelance() {
  const c = { mois: $$(".rlm:checked").map((x) => x.value), niveau: $("#rlniv").value, delai_jours: parseInt($("#rldel").value, 10) || null };
  if ($("#rlreg") && $("#rlreg").value) c.regularisation = +$("#rlreg").value;
  if (c.niveau === "mise_en_demeure" && $("#rlprec").value) c.rappel_du = $("#rlprec").value;
  return c;
}
async function ouvrirLettre(id) {
  const r = await api("/api/lettre?id=" + id);
  window._lettre = r;
  pop(r.objet, `${pill("Brouillon · à relire, signer et envoyer toi-même", "yellow")}${apercuLettre(r)}${statusLine("ltst")}
    ${footer(btn("lettrecopier", "Copier le texte", "copier") + btn("lettrepdf:" + id, "Télécharger le PDF", "telecharger", "primary"))}`, { wide: true });
}
async function pdfLettre(id) {
  const f = await telecharger("/api/lettre.pdf?id=" + id);
  enregistrerFichier(f.octets, f.nom, "application/pdf");
}

function dlgAccessoires() {
  const d = window._budget;
  const acc = (d && d.accessoires) || [];
  const x = acc[0] || { libelle: "Garage", montant: null, depuis: "", jusqu_a: null };
  const cond = ((d && d.conditions) || []).slice(-1)[0] || null;
  const auj = new Date(), moisAuj = `${auj.getFullYear()}-${String(auj.getMonth() + 1).padStart(2, "0")}`;
  window._loyerAvant = cond ? { montant: cond.loyer_cc, depuis: cond.depuis } : null;
  pop("Montant attendu chaque mois", `<p>Ce que ton locataire doit te virer chaque mois. Lucarne s’en sert pour savoir quels mois sont payés en totalité et lesquels sont incomplets, dans le budget comme dans ton relevé.</p>
    <h3>Loyer</h3>
    <div class="two"><label class="field">Loyer charges comprises (€)<input id="lym" inputmode="decimal" value="${esc(cond ? enSaisie(cond.loyer_cc) : "")}" placeholder="845"></label>
      <label class="field">Ce montant s’applique depuis${champMois('id="lyd"', cond ? cond.depuis : moisAuj)}</label></div>
    <p class="mini">${cond ? `Actuellement ${eurTxt(cond.loyer_cc)} depuis ${esc(moisLib(cond.depuis))} (${esc(STATUTS[cond.statut] || cond.statut)}). Les mois d’avant gardent leur montant.` : "Aucun loyer connu."}</p>
    <h3 class="section-gap">Garage, parking ou cave en plus</h3>
    <div class="two"><label class="field">Intitulé<input id="acl" value="${esc(x.libelle)}" maxlength="60"></label><label class="field">Montant par mois (€, vide si rien)<input id="acm" inputmode="decimal" value="${esc(x.montant ? enSaisie(x.montant) : "")}" placeholder="25"></label>
      <label class="field">Garage payé depuis${champMois('id="acd"', x.depuis || (cond ? cond.depuis : moisAuj))}</label><label class="field">Jusqu’à (facultatif)${champMois('id="acf"', x.jusqu_a || "", true)}</label></div>
    <div class="total" id="lytot" aria-live="polite"></div>
    ${note("Le garage compte dans tes recettes et figure sur les quittances. Pense à l’écrire dans le bail (un avenant suffit) : c’est ta preuve si un paiement manque.", "grey", "information")}
    ${statusLine("acst")}${footer(btn("fermer", "Annuler") + btn("accok", "Enregistrer", "valider", "primary"))}`, { focus: "#lym", init: () => {
      const calc = () => { const l = lireEuros($("#lym").value), g = $("#acm").value.trim() ? lireEuros($("#acm").value) : 0;
        const dl = $("#lyd").value, dg = $("#acd").value;
        $("#lytot").innerHTML = !l || g === null ? "" : `Virement attendu chaque mois <b>${eurTxt(l + (g || 0))}</b>`
          + (g && dg && dl && dg > dl ? `<small class="mini">De ${esc(moisLib(dl))} à ${esc(moisLib(mois_prec(dg)))} : ${eurTxt(l)} seulement, le garage n’est compté qu’à partir de ${esc(moisLib(dg))}.</small>` : ""); };
      ["#lym", "#acm", "#lyd", "#acd"].forEach((id) => $(id).addEventListener("input", calc)); calc(); } });
}
async function handle22(k, v, el) {
  switch (k) {
    case "accessoires": window._budget = await api("/api/budget"); return dlgAccessoires();
    case "accok": { const l = lireEuros($("#lym").value), dep = $("#lyd").value, av = window._loyerAvant;
      if (!l || l <= 0) { $("#acst").textContent = "Indique le loyer charges comprises."; return; }
      if (!dep) { $("#acst").textContent = "Indique depuis quel mois ce loyer s’applique."; return; }
      const gs = $("#acm").value.trim(), g = gs ? lireEuros(gs) : 0;
      if (g === null || g < 0) { $("#acst").textContent = "Montant du garage illisible."; return; }
      if (g && !$("#acd").value) { $("#acst").textContent = "Indique le mois de début du garage."; return; }
      try {
        let revoir = false;
        if (!av || av.montant !== l || av.depuis !== dep) revoir = (await api("/api/loyer/montant", { montant: l, depuis: dep, confirme: true })).repartition_a_revoir;
        await api("/api/loyer/accessoires", { accessoires: g ? [{ libelle: $("#acl").value.trim() || "Garage", montant: g, depuis: $("#acd").value, jusqu_a: $("#acf").value || null }] : [] });
        window._budget = null; fermer(); await recharger();
        return toast(`Enregistré : ${eurTxt(l + g)} attendus chaque mois.${revoir ? " Le loyer a changé : reconfirme la répartition hors charges / charges avant la prochaine quittance." : ""}`);
      } catch (e) { $("#acst").textContent = e.message; return; } }
    case "accrecu": { const [mm, i] = [v.slice(0, 7), +v.slice(8)]; const d = await api("/api/budget"); const r = d.mois.find((x) => x.mois === mm); const x = r.accessoires[i];
      const auj = new Date().toISOString().slice(0, 10);
      return pop(`${x.libelle} de ${moisLib(mm)}`, `<p>Enregistrer un versement de <b>${eurTxt(x.montant)}</b> pour ${esc(moisLib(mm))} (par exemple payé en espèces) ?</p>
        <label class="field">Reçu le<input id="acrd" type="date" value="${auj}"></label>${statusLine("acrst")}
        ${footer(btn("loyermois:" + mm, "Retour") + btn(`accrecuok:${mm}:${i}`, "Enregistrer", "valider", "primary"))}`); }
    case "accrecuok": { const [mm, i] = [v.slice(0, 7), +v.slice(8)]; const d = await api("/api/budget"); const r = d.mois.find((x) => x.mois === mm); const x = r.accessoires[i];
      try { await api("/api/paiement", { confirme: true, paiement: { date_banque: $("#acrd").value, montant: x.montant, payeur: "locataire", libelle: x.libelle + " (reçu à la main)",
          affectations: [{ mois: mm, montant: x.montant, nature: "loyer" }] } });
        window._budget = null; await detailLoyerMois(mm); fond(); return toast(`${x.libelle} de ${moisLib(mm)} enregistré.`); } catch (e) { $("#acrst").textContent = e.message; return; } }
    case "copierelais": try { const t = await (await fetch("supabase/lucarne-gpt.txt", { cache: "no-store" })).text();
        if (!t.includes("Deno.serve")) throw new Error("Code introuvable");
        await navigator.clipboard.writeText(t); $("#relst").textContent = "Code copié : colle-le dans l’éditeur de Supabase."; return; }
      catch (e) { $("#relst").textContent = "Copie impossible ici : ouvre « supabase/lucarne-gpt.txt » sur le site et copie tout le texte."; return; }
    case "faitsok": { const valeurs = {};
      $$(".faitc:checked").forEach((c) => { const ch = $(`.faitv[data-fait="${CSS.escape(c.dataset.fait)}"]`); if (ch && ch.value.trim() !== "") valeurs[c.dataset.fait] = ch.value.trim(); });
      if (!Object.keys(valeurs).length) { $("#faitst").textContent = "Coche au moins une information (avec sa valeur)."; return; }
      try { const x = await api("/api/document/faits", { id: +v, valeurs, confirme: true }); window._budget = null;
        return pop("Ton dossier est à jour", `<p>Ce qui a changé :</p><ul>${x.changes.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>
          ${x.conseils.length ? `<h3>Ce que ça change pour toi</h3>${x.conseils.map((c) => mat(c.titre, esc((STATUT_AIDE[c.statut] || STATUT_AIDE.possible)[0]), (STATUT_AIDE[c.statut] || STATUT_AIDE.possible)[2], (STATUT_AIDE[c.statut] || STATUT_AIDE.possible)[1], "tab:profil")).join("")}` : ""}
          <p class="mini">Ces valeurs portent la mention « documenté » et renvoient à la pièce. Tu peux les corriger dans « Mon dossier ».</p>
          ${footer(btn("doc:" + v, "Retour à la pièce") + btn("tab:profil", "Ce qui te concerne", "etoile", "primary"))}`); } catch (e) { $("#faitst").textContent = e.message; return; } }
    case "faitsignorer": await api("/api/document/faits/ignorer", { id: +v }); await ouvrirDocument(+v); return toast("Rien n’a été repris de cette pièce.");
    case "faitsgpt": try { return apercuGpt(await api("/api/gpt/preparer", { motif: "fiche", document_id: +v })); } catch (e) { $("#faitst").textContent = e.message; return; }
    case "apprend": { const d = await api("/api/connaissance");
      return pop("Ce que tes pièces apprennent à Lucarne", d.pieces.length ? `<p>Ces pièces contiennent des informations utiles que ton dossier n’a pas encore. Ouvre-les pour confirmer.</p>
        ${d.pieces.map((x) => mat(x.nom, esc(x.titre + " · " + x.exemples.join(" · ")), "dossier", "yellow", "doc:" + x.id, pill(`${x.a_confirmer}`, "yellow"))).join("")}` : "<p>Ton dossier est à jour avec tes pièces.</p>"); }
    case "profilok": return enregistrerProfil();
    case "verifpaie": return verifPaiements();
    case "nettoyer": { const f = await api("/api/banque/filtre");
      return pop("Ne garder que les lignes de la location", `<p>Les lignes du relevé qui ne contiennent aucun de ces mots sont retirées de Lucarne. Les versements déjà pointés restent.</p>
        <label class="field">Mots à chercher dans le libellé (séparés par des virgules)<input id="fltm" value="${esc((f.mots || []).join(", "))}" placeholder="Ex. DUPONT, CAF"></label>
        ${caseMontants(f)}
        <label class="toggle"><input type="checkbox" id="fltd"${f.depenses ? " checked" : ""}> Garder aussi les dépenses du logement (prêt, syndic, assurance, impôts)</label>
        ${statusLine("nst")}${footer(btn("banque", "Retour") + btn("nettoyerok", "Retirer les autres lignes", "valider", "primary"))}`, { focus: "#fltm" }); }
    case "nettoyerok": { const filtre = lireFiltre();
      if (!filtre.mots.length) { $("#nst").textContent = "Indique au moins un nom."; return; }
      try { const x = await api("/api/banque/nettoyer", { filtre, confirme: true }); await rapprochement(); $("#bkst").textContent = `${x.retirees} ligne(s) sans rapport avec la location retirée(s).`; return fond(); } catch (e) { $("#nst").textContent = e.message; return; } }
    case "vpointer": { const lignes = $$(".vpt:checked").map((c) => window._verif.a_pointer[+c.value]);
      if (!lignes.length) { $("#vpst").textContent = "Coche au moins un versement."; return; }
      return pop("Pointer ces versements ?", `<p>${lignes.length} versement(s) du relevé deviendront des loyers pointés :</p>${lignes.map((x) => `<p class="mini">${dateFr(x.date)} · ${eurTxt(x.montant)} → ${esc(moisLib(x.mois))}${x.payeur === "caf" ? " (CAF)" : ""}</p>`).join("")}
        <p class="mini">Tu pourras annuler un versement depuis l’historique des versements.</p>${footer(btn("verifpaie", "Retour") + btn("vpointerok", "Pointer", "valider", "primary"))}`, { init: () => { window._apointer = lignes; } }); }
    case "vpointerok": try { const x = await api("/api/banque/pointer", { lignes: window._apointer, confirme: true }); await verifPaiements(`${x.pointes} versement(s) pointé(s).`); return fond(); } catch (e) { return erreur(e); }
    case "gptconseils": try { return apercuGpt(await api("/api/gpt/preparer", { motif: "conseils" })); } catch (e) { $("#pfgpt").textContent = e.message; return; }
    case "cpretenir": return retenirCopro();
    case "csretenir": try { await api("/api/analyse/retenir", { jeton: window._prop.p.jeton, choix: { garder: true } }); fermer(); if (TAB === "profil") await recharger(); return toast("Conseils gardés dans « Ce qui me concerne »."); } catch (e) { $("#csst").textContent = e.message; return; }
    case "analyse": { const [aid, did] = v.split(":"); return voirAnalyse(+aid, +did); }
    case "analysesuppr": try { await api("/api/analyse/retirer", { id: +v }); fermer(); await recharger(); return toast("Résumé retiré. La pièce reste intacte."); } catch (e) { return erreur(e); }
    case "regul": return regulDlg();
    case "regulperiode": return regulDlg($("#rgdu").value, $("#rgau").value);
    case "modecharges": try { await api("/api/profil/enregistrer", { valeurs: { "loyer.mode_charges": v } }); return regulDlg($("#rgdu").value, $("#rgau").value); } catch (e) { return erreur(e); }
    case "rgligne": $("#rglignes").insertAdjacentHTML("beforeend", ligneCharge({ nature: "autre", libelle: "", montant: null }, window._regul.natures)); return;
    case "rlsuppr": el.closest(".rl").remove(); return;
    case "rgcalc": case "rgcreer": try {
      const c = saisieRegul(); if (k === "rgcreer") c.creer = true;
      const r = await api("/api/regularisation/calculer", c);
      $("#rgapercu").innerHTML = apercuLettre(r);
      if (k === "rgcreer") { await pdfLettre(r.id); fermer(); if (TAB === "lettres") await recharger(); return toast("Courrier créé : PDF téléchargé. Retrouve-le dans Courriers calculés."); }
      $("#rgst").textContent = "Calcul à jour. Relis l’aperçu puis crée le courrier."; $("#rgst").className = "statusline ok"; return;
    } catch (e) { $("#rgst").textContent = e.message; $("#rgst").className = "statusline"; return; }
    case "relance": return relanceDlg();
    case "rlcalc": case "rlcreer": try {
      const c = saisieRelance(); if (k === "rlcreer") c.creer = true;
      const r = await api("/api/relance/calculer", c);
      $("#rgapercu").innerHTML = apercuLettre(r);
      if (k === "rlcreer") { await pdfLettre(r.id); fermer(); if (TAB === "lettres") await recharger(); return toast("Courrier créé : PDF téléchargé."); }
      $("#rgst").textContent = "Calcul à jour. Relis l’aperçu puis crée le courrier."; $("#rgst").className = "statusline ok"; return;
    } catch (e) { $("#rgst").textContent = e.message; $("#rgst").className = "statusline"; return; }
    case "lettre": return ouvrirLettre(+v);
    case "lettrepdf": try { await pdfLettre(+v); $("#ltst").textContent = "PDF téléchargé."; } catch (e) { $("#ltst").textContent = e.message; } return;
    case "lettrecopier": { let ok = false; try { await navigator.clipboard.writeText(window._lettre.texte); ok = true; } catch (e) { /* sélection manuelle */ }
      $("#ltst").textContent = ok ? "Texte copié. Rien n’est envoyé : colle-le où tu veux." : "Copie impossible ici : sélectionne le texte ci-dessus."; return; }
    case "courriers": return aller("lettres");
  }
}

const PAGES = () => ({ accueil: vAccueil, budget: vBudget, documents: vDocuments, demarches: vDemarches, assistant: vAssistant, compta: vCompta,
  profil: vProfil, copro: vCopro, lettres: vLettres });
const NAV_DE = { compta: "budget", lettres: "budget", copro: "documents", profil: "accueil" };
const TITRES = { compta: "Comptabilité", lettres: "Courriers calculés", copro: "Ma copropriété", profil: "Ce qui me concerne" };
async function fond() {
  try { await PAGES()[TAB](); } catch (e) { /* l’écran se recharge au prochain passage */ }
}

async function handle(a, el) {
  const [k, ...r] = a.split(":"); const v = r.join(":");
  switch (k) {
    case "tab": return aller(v);
    case "fermer": return fermer();
    case "demo": try { await api("/api/demo", {}); await rafraichirEtat(); return aller("accueil"); } catch (e) { return erreur(e); }
    case "base": await api("/api/base", { base: v }); fermer(); MOISSEL = null; await rafraichirEtat(); return aller("accueil");
    case "importer": return importer();
    case "importvis": $("#vis").open = !$("#vis").open; return;
    case "importnon": await api("/api/import/annuler", { jeton: window._import }); fermer(); return toast("Import annulé : rien n’a été enregistré.");
    case "importok": try { const x = await api("/api/import/valider", { jeton: window._import }); fermer(); MOISSEL = null; await rafraichirEtat(); await aller("accueil"); return toast(x.message); } catch (e) { return erreur(e); }
    case "ajouter": return ajouter();
    case "pieces": return ajouterPieces();
    case "lotnon": await api("/api/lot/annuler", { jeton: window._lot.jeton }); fermer(); return toast("Ajout annulé : rien n’a été enregistré.");
    case "lotok": {
      const choix = {};
      $$("[data-cle]").forEach((s) => { choix[s.dataset.cle] = { type: $(".lt", s)?.value, periode: $(".lp", s)?.value, ignorer: $(".li", s)?.checked }; });
      try { const x = await api("/api/lot/valider", { jeton: window._lot.jeton, choix }); fermer(); FILTRE = "Tous"; RECH = ""; await aller("documents");
        const ap = (x.apprend || []);
        if (ap.length) return pop("Ce que ces pièces apprennent à Lucarne", `<p>${x.ajoutes.length} pièce(s) classée(s). ${ap.some((a) => a.a_confirmer) ? "Lucarne y a trouvé des informations pour ton dossier : ouvre chaque pièce pour les confirmer." : "Ouvre-les pour saisir les informations utiles à ton dossier."}</p>
          ${ap.map((a) => mat(a.nom, esc(a.titre) + " · " + (a.a_confirmer ? `${a.a_confirmer} information(s) trouvée(s), à confirmer` : a.lisible ? "rien trouvé automatiquement : à saisir" : "pièce scannée : à saisir"), "dossier", a.a_confirmer ? "yellow" : "grey", "doc:" + a.id)).join("")}`);
        return toast(`${x.ajoutes.length} pièce(s) classée(s)${x.ignores.length ? ", " + x.ignores.length + " non ajoutée(s)" : ""}.`); } catch (e) { $("#lotst2").textContent = e.message; return; }
    }
    case "mois": return choisirMois();
    case "choixmois": MOISSEL = v; fermer(); await recharger(); $('[data-a="mois"]') && $('[data-a="mois"]').focus(); memo(); return toast(cap(moisLib(v)));
    case "metric": return detailMetric(+v);
    case "tache": return ouvrirTache(v);
    case "plustard": await api("/api/tache", { id: v, action: "plus_tard", jours: 7 }); fermer(); await recharger(); return toast("Reportée dans Démarches. La date et le brouillon sont conservés.");
    case "reprendre": await api("/api/tache", { id: v, action: "commencer" }); return ouvrirTache(v);
    case "rouvrir": await api("/api/tache", { id: v, action: "rouvrir" }); await recharger(); return ouvrirTache(v);
    case "reprise": await api("/api/tache", { id: v, action: "a_reprendre" }); fermer(); await recharger(); return toast("Gardée en cours, à reprendre quand le service répond.");
    case "fait": return confirmerFait(v);
    case "faitok": await api("/api/tache", { id: v, action: "deja_fait", note: $("#fn").value, preuve: $("#fp").value ? +$("#fp").value : null }); fermer(); await recharger(); return toast("Démarche terminée.");
    case "copier": {
      const [cid, tid] = v.split(":"); const t = $("#draft");
      await api("/api/courrier/modifier", { id: +cid, corps: t.value });
      let ok = false; try { await navigator.clipboard.writeText(t.value); ok = true; } catch (e) { t.focus(); t.select(); try { ok = document.execCommand("copy"); } catch (e2) {} }
      await api("/api/courrier/copie", { id: +cid, tache: tid });
      $("#copymsg").textContent = ok ? "Brouillon copié. Aucun message envoyé : colle-le où tu veux." : "Texte sélectionné. Choisis Copier sur ton appareil.";
      $("#copymsg").className = "statusline ok"; return;
    }
    case "ecran": fermer(); return v === "comparer" ? comparer() : aller(v);
    case "ask": return demander(v);
    case "act": { const [type, id] = v.split(":"); const ac = CHAT.flatMap((c) => c.action ? [c.action] : []).reverse().find((x) => x.type === type && String(x.id ?? "") === id); return action(ac || { type, id }); }
    case "effacerchat": CHAT = []; return vAssistant();
    case "confidentialite": return pop("Confidentialité", `<p class="classic">Lucarne fonctionne sur cet appareil. Les pièces, la base et les sauvegardes restent dans ton dossier de données, hors du programme. Aucun traceur, aucune mesure d’audience.</p>${note(ETAT.gpt_active ? "L’analyse GPT est activée : chaque envoi est montré et confirmé avant de partir." : "L’analyse GPT est désactivée : rien ne quitte l’appareil.", "green", "cadenas")}${footer(btn("gpt", "Analyse avec GPT", "cadenas"))}`);
    case "doc": return ouvrirDocument(+v);
    case "docpage": { const [id, pg] = v.split(":"); return ouvrirDocument(+id, +pg); }
    case "val": { const [ext, st] = v.split(":"); await api("/api/document/valeur", { ext: +ext, statut: st }); const id = +$("[data-a^='classer:']").dataset.a.split(":")[1]; await ouvrirDocument(id); $("#docst").textContent = st === "valide" ? "Valeur validée." : st === "plus_tard" ? "Gardée pour plus tard." : "Notée comme incertaine."; $("#docst").className = "statusline ok"; return; }
    case "corr": { const [ext, nb] = v.split(":"); window._docId = +$("[data-a^='classer:']").dataset.a.split(":")[1]; return corrigerValeur(+ext, nb === "1"); }
    case "corrok": { const [ext, nb] = v.split(":"); const val = nb === "1" ? lireEuros($("#cv").value) : $("#cv").value.trim(); if (val === null || val === "") { $("#cvst").textContent = "Valeur illisible."; return; }
      await api("/api/document/valeur", { ext: +ext, statut: "corrige", valeur: val }); await ouvrirDocument(window._docId); $("#docst").textContent = "Correction enregistrée, l’ancienne valeur reste dans l’historique."; return; }
    case "ajoutval": return ajouterValeur(+v);
    case "avok": { const m = lireEuros($("#av_v").value); if (m === null || !$("#av_k").value.trim()) { $("#avst").textContent = "Intitulé et montant nécessaires."; return; }
      await api("/api/document/valeur", { action: "ajouter", id: +v, cle: $("#av_k").value.trim(), valeur: m, page: +$("#av_p").value || null }); return ouvrirDocument(+v); }
    case "classer": return classerDoc(+v);
    case "clok": await api("/api/piece/classer", { id: +v, type: $("#cl_t").value, periode: $("#cl_p").value, nom: $("#cl_n").value }); await ouvrirDocument(+v); $("#docst").textContent = "Classement validé."; if (TAB === "documents") vDocuments(); return;
    case "filtre": FILTRE = v; memo(); return vDocuments().then(() => $(`[data-a="filtre:${CSS.escape(v)}"]`).focus());
    case "toutdocs": FILTRE = "Tous"; RECH = ""; return vDocuments();
    case "pointer": return saisirVersement(v || null);
    case "plusmois": return window._ajouterLigne && window._ajouterLigne();
    case "verifversement": return verifierVersement();
    case "okversement": try { await api("/api/paiement", { paiement: window._versement, confirme: true }); window._budget = null; fermer(); await recharger(); return toast("Versement pointé."); } catch (e) { $("#confv").textContent = e.message; return; }
    case "loyermois": return detailLoyerMois(v);
    case "toutmois": $("#moisListe").innerHTML = window._mois.map(window._ligneMois).join(""); el.remove(); return;
    case "quittance": return quittance(v);
    case "versements": return historiqueVersements();
    case "annulerv": return pop("Annuler ce versement ?", `<p>Il reste visible dans l’historique, marqué « annulé ».</p><label class="field">Motif<input id="am" maxlength="200"></label>${footer(btn("versements", "Retour") + btn("annulervok:" + v, "Annuler le versement", "", "primary"))}`);
    case "annulervok": await api("/api/paiement/annuler", { id: +v, motif: $("#am").value }); fermer(); await recharger(); return toast("Versement annulé, historique conservé.");
    case "ventilation": return saisirVentilation();
    case "ventok": { const x = lireEuros($("#vh").value), y = lireEuros($("#vc").value); if (x === null || y === null) { $("#vt").textContent = "Montants illisibles."; return; }
      try { await api("/api/valeur", { cle: "loyer.ventilation", valeur: { loyer_hc_cents: x, charges_cents: y, depuis: $("#vdep").value || "0000-00" }, statut: "confirme", motif: "Répartition confirmée par le propriétaire" }); fermer(); await recharger(); return toast("Répartition confirmée."); } catch (e) { $("#vt").textContent = e.message; return; } }
    case "occupants": return occupants();
    case "occ": return verifierOccupant(v);
    case "occok": try { await api("/api/occupant", { code: v, nom_usage: $("#on").value, identite_validee: $("#ov2").checked, signataire: $("#os").value, present: $("#op").value, payeur: $("#opy").value }); await occupants(); return toast("Occupant mis à jour."); } catch (e) { $("#ocst").textContent = e.message; return; }
    case "bailleur": { const b = (window._budget || await api("/api/budget")).bailleur; return question("bailleur.nom", "Ton nom, tel qu’il doit figurer sur les quittances", b.nom, () => question("bailleur.adresse", "Ton adresse postale", b.adresse, async () => { fermer(); window._budget = null; await recharger(); toast("Coordonnées enregistrées."); })); }
    case "qok": { const val = $("#qv").value.trim(); if (!val) { $("#qst").textContent = "Champ vide."; return; } await api("/api/valeur", { cle: v, valeur: val, statut: "confirme" }); return window._suite && window._suite(); }
    case "depot": { const d = window._budget || await api("/api/budget"); return pop("Dépôt de garantie", `<div class="preview">${info("Prévu au bail", eur(d.depot.prevu))}${info("Détenu d’après les versements pointés", eur(d.depot.detenu))}</div><p>Le dépôt a son propre suivi et n’entre pas dans les recettes. Pour le pointer, choisis « Dépôt de garantie reçu » en pointant un versement.</p>${footer(btn("pointer:", "Pointer un versement", "valider", "primary"))}`); }
    case "pret": return detailPret();
    case "charges": return gererCharges();
    case "chargeok": { const m = lireEuros($("#cm").value); if (!m || m < 0) { $("#chst").textContent = "Montant illisible."; return; }
      await api("/api/charge", { libelle: $("#cl").value, poste: $("#cp").value, montant: m, date: $("#cd").value, annee: $("#cd").value ? +$("#cd").value.slice(0, 4) : null }); await gererCharges(); $("#chst").textContent = "Dépense ajoutée."; return recharger(); }
    case "telephone": return fenetreTelephone();
    case "compteweb": return window.LucarneWeb && window.LucarneWeb.fenetreCompte(pop, { btn, note, info, footer, esc, statusLine, pill });
    case "appcode": try { const x = await api("/api/appareils/code", {}); $("#appcodezone").innerHTML = `<div class="total">Code à recopier sur le téléphone <b class="mono">${esc(x.code)}</b></div><p class="mini">Valable ${x.valable_minutes} minutes, une seule fois, cinq essais au plus.</p>`; } catch (e) { $("#apst").textContent = e.message; } return;
    case "appretirer": return pop("Retirer ce téléphone ?", `<p>Il devra être relié de nouveau avec un code pour ouvrir Lucarne.</p>${footer(btn("telephone", "Annuler") + btn("appretirerok:" + v, "Retirer", "fermer", "primary"))}`);
    case "appretirerok": try { await api("/api/appareils/retirer", { id: v, confirme: true }); await fenetreTelephone(); return toast("Téléphone retiré."); } catch (e) { return erreur(e); }
    case "retirercharge": return retirerCharge(+v);
    case "retirerchargeok": await api("/api/charge/annuler", { id: +v }); await gererCharges(); fond(); return toast("Dépense retirée.");
    case "charge": return detailCharge(+v);
    case "cconfirmer": { const m = lireEuros($("#ccm").value); if (!m || m <= 0) { $("#ccst").textContent = "Montant illisible."; return; }
      try { await api("/api/charge/confirmer", { id: +v, montant: m, date: $("#ccd") ? $("#ccd").value || null : null, document: $("#ccj").value || null });
        await detailCharge(+v); $("#ccst").textContent = "Montant enregistré ; l’ancienne valeur reste dans la note."; fond(); } catch (e) { $("#ccst").textContent = e.message; } return; }
    case "repartir": return repartirFacture();
    case "rfligne": window._rfLigne(); return;
    case "rfok": { const t = lireEuros($("#rft").value); const lignes = $$("#rflignes .rl").map((x) => ({ poste: $(".rp", x).value, montant: lireEuros($(".rm", x).value), libelle: $(".rp", x).selectedOptions[0].text })).filter((l) => l.montant);
      if (!t) { $("#rfst").textContent = "Indique le total de la facture."; return; }
      if (!$("#rfd").value) { $("#rfst").textContent = "Indique la date de la facture."; return; }
      try { await api("/api/charge/repartir", { total: t, date: $("#rfd").value, libelle: $("#rfl").value.trim() || "Facture", document: $("#rfj").value || null, lignes });
        await gererCharges(); fond(); return toast(`Facture répartie sur ${lignes.length} postes.`); } catch (e) { $("#rfst").textContent = e.message; return; } }
    case "cinit": try { await api("/api/compta/initialiser", { debut: +$("#cdeb").value, tresorerie: $("#ctr").value }); COMPTA_AN = null; await recharger(); return toast("Comptabilité commencée. Vérifie d’abord la valeur d’entrée."); }
      catch (e) { $("#cist").textContent = e.message; return; }
    case "cvaleur": return valeurEntree();
    case "cvaleurok": return valeurEntreeOk();
    case "cpreparer": try { const x = await api("/api/compta/preparer", { annee: COMPTA_AN }); fermer(); await recharger();
      return toast(`${x.crees} écriture(s) proposée(s), ${x.mises_a_jour} mise(s) à jour${x.alertes ? ", " + x.alertes + " alerte(s)" : ""}.`); } catch (e) { return erreur(e); }
    case "cjournal": return journalCompta(v);
    case "cecr": return ecritureCompta(+v);
    case "cvalider": try { await api("/api/compta/valider", { id: +v }); await ecritureCompta(+v); $("#ecst").textContent = "Écriture validée."; fond(); } catch (e) { $("#ecst").textContent = e.message; } return;
    case "cvalidertout": return pop("Valider les écritures prêtes ?", `<p>Seuls les brouillons équilibrés, sans alerte et datés au plus tard aujourd’hui sont validés. Ils ne pourront plus être modifiés, seulement contrepassés.</p>${statusLine("vtst")}${footer(btn("fermer", "Annuler") + btn("cvalidertoutok", "Valider", "valider", "primary"))}`);
    case "cvalidertoutok": try { const x = await api("/api/compta/valider-tout", { annee: COMPTA_AN, confirme: true }); fermer(); await recharger();
      return toast(`${x.validees.length} écriture(s) validée(s)${x.restantes.length ? ", " + x.restantes.length + " à relire" : ""}.`); } catch (e) { $("#vtst").textContent = e.message; return; }
    case "cnouvelle": return editeurEcriture(null);
    case "cmodif": return editeurEcriture(await api("/api/compta/ecriture?id=" + v));
    case "cligne": window._ajLigneCompta(); return;
    case "cenreg": return enregistrerEcriture(v);
    case "csuppr": return pop("Supprimer ce brouillon ?", `<p>Il n’a jamais été validé : il disparaît sans laisser de trace comptable.</p>${footer(btn("cecr:" + v, "Annuler") + btn("csupprok:" + v, "Supprimer", "fermer", "primary"))}`);
    case "csupprok": await api("/api/compta/supprimer", { id: +v }); await journalCompta(window._jstatut); fond(); return toast("Brouillon supprimé.");
    case "ccontre": { const m = ($("#cpm") ? $("#cpm").value : "").trim(); if (m.length < 3) { $("#ecst").textContent = "Indique en quelques mots pourquoi tu corriges."; return; }
      try { const x = await api("/api/compta/contrepasser", { id: +v, motif: m }); await ecritureCompta(x.id); $("#ecst").textContent = "Contrepassation enregistrée. Prépare à nouveau pour obtenir la version corrigée."; fond(); }
      catch (e) { $("#ecst").textContent = e.message; } return; }
    case "cbalance": return balanceCompta();
    case "cgl": return grandLivre(v);
    case "cdossier": return dossierCompta();
    case "cexport": return exportCompta();
    case "cexpcsv": try { const f = await telecharger(`/api/compta/export?annee=${COMPTA_AN}`); enregistrerFichier(f.octets, f.nom, "application/zip"); return toast("Tableaux CSV téléchargés."); } catch (e) { return erreur(e); }
    case "cexppdf": try { const f = await telecharger(`/api/compta/dossier.pdf?annee=${COMPTA_AN}`); enregistrerFichier(f.octets, f.nom, "application/pdf"); return toast("Synthèse PDF téléchargée."); } catch (e) { return erreur(e); }
    case "ccloturer": return cloturerCompta();
    case "ccloturerok": try { await api("/api/compta/cloturer", { annee: COMPTA_AN, confirme: true }); fermer(); await recharger(); return toast(`Exercice ${COMPTA_AN} clôturé.`); } catch (e) { $("#clst").textContent = e.message; return; }
    case "crouvrir": return rouvrirCompta();
    case "crouvrirok": try { await api("/api/compta/rouvrir", { annee: COMPTA_AN, motif: $("#rom").value, confirme: true }); fermer(); await recharger(); return toast(`Exercice ${COMPTA_AN} rouvert.`); } catch (e) { $("#rost").textContent = e.message; return; }
    case "crevente": return reventeCompta();
    case "creventeok": return reventeCalcul();
    case "creglages": return reglagesCompta();
    case "creglagesok": try { await api("/api/compta/reglages", { tresorerie: $("input[name=rtr]:checked").value, reputes: $("#rrep").checked, regle_2027: $("#r27").checked }); fermer(); await recharger(); return toast("Réglages enregistrés. Prépare à nouveau pour mettre à jour les brouillons."); }
      catch (e) { $("#rgst").textContent = e.message; return; }
    case "cajoutbien": return ajouterBien();
    case "cajoutbienok": { const val = lireEuros($("#abv").value); if (!val || !$("#abd").value) { $("#abst").textContent = "Valeur et date nécessaires."; return; }
      try { await api("/api/compta/bien", { categorie: $("#abc").value, libelle: $("#abl").value.trim() || null, valeur: val, debut: $("#abd").value, duree: +$("#abn").value, document: $("#abj").value || null });
        fermer(); await recharger(); return toast("Bien ajouté."); } catch (e) { $("#abst").textContent = e.message; return; } }
    case "cimmo": return immobiliserDlg();
    case "cimmook": try { const o = $("#imc").selectedOptions[0]; await api("/api/compta/immobiliser", { charge_id: +o.value, categorie: o.dataset.p, duree: +$("#imn").value }); fermer(); await recharger();
      return toast("Dépense inscrite comme bien amortissable."); } catch (e) { $("#imst").textContent = e.message; return; }
    case "cbien": return detailBien(+v);
    case "cbienretirer": return pop("Retirer ce bien ?", `<p>Ses amortissements ne seront plus proposés. Une dotation déjà validée signalera l’écart.</p>${footer(btn("cbien:" + v, "Annuler") + btn("cbienretirerok:" + v, "Retirer", "fermer", "primary"))}`);
    case "cbienretirerok": try { await api("/api/compta/bien/retirer", { id: +v }); fermer(); await recharger(); return toast("Bien retiré."); } catch (e) { return erreur(e); }
    case "banque": return rapprochement();
    case "csv": return importerCsv();
    case "csvvoir": try { const p = await api("/api/banque/importer", { jeton: window._csv.jeton, colonnes: colonnes(), filtre: filtreReleve(), apercu: true });
      $("#ap").innerHTML = `${p.total !== p.nb ? `<p class="mini"><b>${p.nb} ligne(s) gardée(s)</b> sur ${p.total}${p.par_montant ? `, dont ${p.par_montant} reconnue(s) par le montant seulement` : ""} : les autres ne seront pas enregistrées.</p>` : ""}<div class="scroll"><table><thead><tr><th>Date</th><th class="n">Montant</th><th>Libellé</th></tr></thead><tbody>${p.lignes.map((l) => `<tr><td>${dateFr(l.date)}</td><td class="n">${eur(l.montant)}</td><td>${esc(l.libelle)}</td></tr>`).join("")}</tbody></table></div>${p.erreurs.map((e) => `<p class="mini">${esc(e)}</p>`).join("")}`; } catch (e) { $("#csvst").textContent = e.message; } return;
    case "csvok": try { const x = await api("/api/banque/importer", { jeton: window._csv.jeton, colonnes: colonnes(), filtre: filtreReleve() });
      await verifPaiements(`${x.ajoutees} ligne(s) ajoutée(s), ${x.ignorees} déjà connue(s)${x.ecartees ? `, ${x.ecartees} sans rapport avec la location non gardée(s)` : ""}${x.erreurs.length ? `, ${x.erreurs.length} ignorée(s) (solde, totaux…)` : ""}.`); return fond(); } catch (e) { $("#csvst").textContent = e.message; return; }
    case "aff": { const [rid, m] = v.split(":"); const l = window._releve.find((x) => x.id === +rid);
      return pop("Confirmer l’affectation ?", `<p>${eurTxt(l.montant)} du ${dateFr(l.date)} (« ${esc(l.libelle)} ») → loyer de <b>${esc(moisLib(m))}</b>.</p><label class="field">Payeur<select id="bp"><option value="locataire">Locataire</option><option value="caf">CAF</option><option value="autre">Autre</option></select></label>${footer(btn("banque", "Retour") + btn(`affok:${rid}:${m}`, "Confirmer", "valider", "primary"))}`); }
    case "affok": { const [rid, m] = v.split(":"); const l = window._releve.find((x) => x.id === +rid);
      await api("/api/banque/affecter", { releve_id: +rid, payeur: $("#bp").value, affectations: [{ mois: m, montant: l.montant, nature: "loyer" }], confirme: true }); await rapprochement(); $("#bkst").textContent = "Versement rapproché."; return recharger(); }
    case "ecarter": await api("/api/banque/ecarter", { releve_id: +v }); return rapprochement();
    case "comparer": return comparer();
    case "comparer2": return comparer(window._simr === SIM?.reference ? null : window._simr);
    case "formule": return formule(v);
    case "modsim": return modifierSim();
    case "simok": { const q = { ...window._simr.parametres };
      for (const [kk, l, t] of window._champsSim) { const s = $("#s_" + kk).value; const val = t === "e" ? lireEuros(s) : t === "p" ? Math.round(parseFloat(s.replace(",", ".")) * 100) : parseInt(s, 10);
        if (val === null || Number.isNaN(val) || val < 0) { $("#simst").textContent = "Valeur illisible : " + l; return; } q[kk] = val; }
      try { return comparer(await api("/api/simulation", { parametres: q })); } catch (e) { $("#simst").textContent = e.message; return; } }
    case "gardersim": await api("/api/simulation/enregistrer", { nom: "Copie du " + new Date().toLocaleDateString("fr-FR"), parametres: window._simr.parametres }); SIM = null; return toast("Copie gardée. Le bail et les écritures ne changent pas.");
    case "copiessim": return pop("Copies enregistrées", SIM.copies.map((c) => btn("copie:" + c.id, c.nom + " · " + dateFr(c.cree_le), "courbe", "question")).join(""));
    case "copie": { const c = SIM.copies.find((x) => x.id === +v); return comparer(await api("/api/simulation", { parametres: c.parametres })); }
    case "reglages": return reglages();
    case "rgok": try { await api("/api/reglages", { nom_app: $("#rg_app").value, nom_logement: $("#rg_log").value, contraste: $("#rg_ct").checked, ...($("#rg_mq") ? { masquer: $("#rg_mq").checked } : {}) });
      await rafraichirEtat(); await recharger(); await reglages(); $("#rgst").textContent = "Réglages enregistrés."; $("#rgst").className = "statusline ok"; return; } catch (e) { return erreur(e); }
    case "gpt": return fenetreGpt();
    case "gpplafond": try { await api("/api/gpt/reglages", { plafond_eur_mois: $("#gp_pl").value }); await fenetreGpt(); $("#gpst").textContent = "Plafond enregistré."; return; } catch (e) { $("#gpst").textContent = e.message; return; }
    case "gpon": if (!$("#gp_ok").checked) { $("#gpst").textContent = "Coche d’abord la case pour confirmer."; return; }
      try { await api("/api/gpt/reglages", { active: true, confirme: true }); await rafraichirEtat(); await fenetreGpt(); $("#gpst").textContent = "Analyse GPT activée. Chaque envoi sera vérifié."; return; } catch (e) { $("#gpst").textContent = e.message; return; }
    case "gpoff": await api("/api/gpt/reglages", { active: false }); await rafraichirEtat(); await fenetreGpt(); $("#gpst").textContent = "Analyse GPT désactivée."; return;
    case "gptdoc": { const [id, motif] = v.split(":"); try { return apercuGpt(await api("/api/gpt/preparer", { motif: motif || "piece", document_id: +id })); }
      catch (e) { const s = $("#docst"); if (s) s.textContent = e.message; else erreur(e); return; } }
    case "gptq": { const q = CHAT[+v]?.texte; try { return apercuGpt(await api("/api/gpt/preparer", { motif: "question", question: q })); } catch (e) { return erreur(e); } }
    case "gpannuler": await api("/api/gpt/annuler", { jeton: window._gpt.jeton }); fermer(); return toast("Rien n’a été envoyé.");
    case "gplocal": await api("/api/gpt/annuler", { jeton: window._gpt.jeton }); fermer(); return toast("Rien n’a été envoyé. Tu continues sur l’appareil.");
    case "gpenvoyer": { el.disabled = true; $("#gpenv").textContent = "Envoi à OpenAI et attente de la réponse…";
      try { const x = await api("/api/gpt/envoyer", { jeton: window._gpt.jeton, texte: $("#gp_txt").value, confirme: true });
        return x.etat === "nouvel_apercu" ? apercuGpt(x.apercu) : resultatGpt(x); } catch (e) { $("#gpenv").textContent = e.message; return; } }
    case "gpretenir": { const { r: res, p } = window._prop; const sel = $$(".gpm:checked").map((c) => p.montants[+c.value]);
      await api("/api/gpt/retenir", { document_id: res.document_id, montants: sel }); await ouvrirDocument(res.document_id); $("#docst").textContent = `${sel.length} suggestion(s) gardée(s), à vérifier.`; return; }
    case "sauvegarde": return sauvegardes();
    case "sav": { const x = $("#m1").value, y = $("#m2").value; if (x.length < 12) { $("#svst").textContent = "12 caractères au moins."; return; } if (x !== y) { $("#svst").textContent = "Les deux mots de passe diffèrent."; return; }
      try { $("#svst").textContent = "Chiffrement…"; const f = await telecharger("/api/sauvegarde"); enregistrerFichier(await LMCrypto.chiffrer(f.octets, x), f.nom.replace(/\.zip$/, ".lmsauv")); $("#m1").value = $("#m2").value = "";
        $("#svst").textContent = "Sauvegarde chiffrée créée. Range-la hors de cet ordinateur."; $("#svst").className = "statusline ok"; } catch (e) { $("#svst").textContent = e.message; } return; }
    case "res": { const mdp = $("#m3").value; if (!mdp) { $("#svst").textContent = "Indique d’abord le mot de passe."; return; }
      const [f] = await choisirFichiers(".lmsauv"); if (!f) return;
      let clair; try { clair = await LMCrypto.dechiffrer(await f.arrayBuffer(), mdp); } catch (e) { $("#svst").textContent = e.message; return; }
      let x; try { x = await api("/api/restauration/apercu", undefined, { corps: clair, entetes: { "Content-Type": "application/zip" } }); } catch (e) { $("#svst").textContent = e.message; return; }
      window._rest = x; const l = (kk, lib) => info(lib, `${x.resume[kk]}${x.actuel ? ` (actuel : ${x.actuel[kk]})` : ""}`);
      return pop("Sauvegarde vérifiée", `<p>Dossier ${x.base === "demo" ? "Démo" : "personnel"} du ${esc(x.cree_le.replace("T", " "))}. Intégrité contrôlée, restauration d’essai réussie.</p>
        <div class="preview">${l("paiements", "Versements")}${l("documents", "Pièces")}${l("corrections", "Corrections")}${l("rappels", "Rappels")}${l("taches_faites", "Démarches faites")}${l("courriers", "Messages")}</div>
        ${note(x.actuel ? "Remplacer ton dossier actuel par cette sauvegarde ? L’actuel est gardé à côté, renommé." : "Aucun dossier de ce type ici : il sera créé.", "yellow")}${footer(btn("resnon", "Annuler") + btn("resok", "Restaurer", "valider", "primary"))}`); }
    case "resnon": await api("/api/restauration/annuler", { jeton: window._rest.jeton }); fermer(); return toast("Restauration annulée.");
    case "resok": try { await api("/api/restauration/valider", { jeton: window._rest.jeton, base: window._rest.base, confirme: true }); fermer(); MOISSEL = null; await rafraichirEtat(); await aller("accueil"); return toast("Restauration terminée."); } catch (e) { return erreur(e); }
    case "exp": try { const f = await telecharger("/api/export"); enregistrerFichier(f.octets, f.nom, "application/zip"); $("#svst").textContent = "Export téléchargé."; } catch (e) { $("#svst").textContent = e.message; } return;
    case "dossiers": return dossiers();
    case "demoreset": return pop("Réinitialiser la démo ?", `<p>Les essais faits dans la démo sont effacés. Ton dossier personnel n’est pas touché.</p>${footer(btn("fermer", "Annuler") + btn("demoresetok", "Réinitialiser", "", "primary"))}`);
    case "demoresetok": await api("/api/demo", { reinitialiser: true }); fermer(); MOISSEL = null; await rafraichirEtat(); return aller("accueil");
    case "demosuppr": return pop("Supprimer la démo ?", `<p>Les données fictives sont effacées. Ton dossier personnel n’est pas touché.</p>${footer(btn("fermer", "Annuler") + btn("demosupprok", "Supprimer", "", "primary"))}`);
    case "demosupprok": await api("/api/demo/supprimer", { confirme: true }); fermer(); await rafraichirEtat(); return ETAT.base ? aller("accueil") : accueilVierge();
    case "dossier": return monDossier();
    case "dossierok": { const cle = $("#dc").value; let val = $("#dv").value.trim(); if (!val) { $("#dst").textContent = "Valeur vide."; return; }
      if (cle.endsWith("_cents")) { val = lireEuros(val); if (val === null) { $("#dst").textContent = "Montant illisible."; return; } }
      if (cle === "gestion.jour_exigibilite") { val = parseInt(val, 10); if (!(val >= 1 && val <= 31)) { $("#dst").textContent = "Jour entre 1 et 31."; return; } }
      if ((cle.endsWith("mois_changement") || cle.endsWith("debut_indique")) && !/^\d{4}-(0[1-9]|1[0-2])$/.test(val)) { $("#dst").textContent = "Format AAAA-MM attendu."; return; }
      try { await api("/api/valeur", { cle, valeur: val, statut: "confirme" }); await monDossier(); $("#dst").textContent = "Enregistré, ancienne valeur conservée dans les corrections."; return; } catch (e) { $("#dst").textContent = e.message; return; } }
    default: return handle22(k, v, el);
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (!b || b.disabled) return;
  e.preventDefault();
  handle(b.dataset.a, b).catch(erreur);
});

demarrer().catch((e) => { $("#page").innerHTML = `<p class="note">${esc(e.message)}</p>`; });
}
