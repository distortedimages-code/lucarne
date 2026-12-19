"use strict";
/* Lucarne, version web : connexion, moteur Python dans le navigateur (Pyodide) et synchronisation du dossier.
   Le dossier (bases SQLite, pièces, réglages) est rangé dans Supabase sous forme d'objets nommés par leur empreinte,
   et un « manifeste » versionné dit quelle version de chaque fichier est la bonne. Une publication ne passe que si
   personne d'autre n'a publié entre-temps : sinon, la page recharge la dernière version au lieu d'écraser. */
(() => {
const $ = (s) => document.querySelector(s);
const enc = new TextEncoder();
const RACINE = "/donnees";
const BUCKET = "lucarne";
const EXCLUS = /^(jeton|cle_gpt|tls\/|etat\.\d)/;  // gpt_depenses.json est synchronisé : un seul plafond pour tous tes appareils
const CFG_CLE = "lucarne-config";
const APPAREIL_CLE = "lucarne-appareil";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function config() {
  const c = window.LUCARNE_CONFIG || {};
  let l = {};
  try { l = JSON.parse(localStorage.getItem(CFG_CLE) || "{}"); } catch (e) { l = {}; }
  return { url: (c.supabaseUrl || l.url || "").trim(), cle: (c.supabaseCle || l.cle || "").trim(), fixe: !!(c.supabaseUrl && c.supabaseCle) };
}
function appareil() {
  let a = null;
  try { a = localStorage.getItem(APPAREIL_CLE); } catch (e) { /* navigation privée */ }
  if (!a) {
    const ua = navigator.userAgent;
    a = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Macintosh/.test(ua) ? "Mac" : "Ordinateur";
    a += " " + Math.random().toString(36).slice(2, 6);
    try { localStorage.setItem(APPAREIL_CLE, a); } catch (e) { /* tant pis */ }
  }
  return a;
}
async function sha256(octets) {
  const h = await crypto.subtle.digest("SHA-256", octets);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function traduire(e) {
  const m = String((e && (e.message || e.error_description || e.msg)) || e || "");
  if (/Invalid login credentials/i.test(m)) return "Adresse ou mot de passe incorrect.";
  if (/Email not confirmed/i.test(m)) return "Adresse pas encore confirmée : ouvre le lien reçu par e-mail.";
  if (/User already registered/i.test(m)) return "Un compte existe déjà avec cette adresse : connecte-toi.";
  if (/Signups not allowed/i.test(m)) return "Les nouvelles inscriptions sont fermées sur ce projet.";
  if (/rate limit|too many/i.test(m)) return "Trop d’essais : patiente quelques minutes.";
  if (/Password should be/i.test(m)) return "Mot de passe trop court ou trop simple (10 caractères au moins).";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Pas de connexion à Supabase : vérifie le réseau.";
  if (/relation .*does not exist|Could not find the function|schema cache/i.test(m)) return "Le script d’installation n’a pas encore été passé dans Supabase.";
  if (/Bucket not found/i.test(m)) return "Le rangement « lucarne » n’existe pas : passe le script d’installation dans Supabase.";
  return m || "Erreur inconnue";
}

/* ---------------------------------------------------------------- cache des objets (immuables) */
const Cache = {
  db: null,
  ouvrir(nom) {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((ok) => {
      let r;
      try { r = indexedDB.open(nom, 1); } catch (e) { return ok(null); }
      r.onupgradeneeded = () => r.result.createObjectStore("objets");
      r.onsuccess = () => { this.db = r.result; ok(this.db); };
      r.onerror = () => ok(null);
    });
  },
  async lire(h) {
    if (!this.db) return null;
    return new Promise((ok) => {
      const t = this.db.transaction("objets").objectStore("objets").get(h);
      t.onsuccess = () => ok(t.result ? new Uint8Array(t.result) : null);
      t.onerror = () => ok(null);
    });
  },
  async ecrire(h, o) {
    if (!this.db) return;
    return new Promise((ok) => {
      const t = this.db.transaction("objets", "readwrite");
      t.objectStore("objets").put(o.slice().buffer, h);
      t.oncomplete = () => ok();
      t.onerror = () => ok();
    });
  },
  async vider() {
    if (!this.db) return;
    return new Promise((ok) => { const t = this.db.transaction("objets", "readwrite"); t.objectStore("objets").clear(); t.oncomplete = () => ok(); t.onerror = () => ok(); });
  },
};

/* ---------------------------------------------------------------- dépôts */
class DepotSupabase {
  constructor(url, cle) {
    this.sb = window.supabase.createClient(url, cle, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "lucarne-auth" } });
    this.essai = false;
  }
  retour() { return location.href.split("#")[0].split("?")[0]; }
  async session() { const { data, error } = await this.sb.auth.getSession(); if (error) throw new Error(traduire(error)); this.s = data.session; return data.session; }
  get uid() { return this.s && this.s.user.id; }
  get email() { return this.s && this.s.user.email; }
  async connecter(email, mdp) { const { data, error } = await this.sb.auth.signInWithPassword({ email, password: mdp }); if (error) throw new Error(traduire(error)); this.s = data.session; return data.session; }
  async inscrire(email, mdp) {
    const { data, error } = await this.sb.auth.signUp({ email, password: mdp, options: { emailRedirectTo: this.retour() } });
    if (error) throw new Error(traduire(error));
    this.s = data.session;
    return data;
  }
  async oubli(email) { const { error } = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: this.retour() }); if (error) throw new Error(traduire(error)); }
  async nouveauMdp(mdp) { const { error } = await this.sb.auth.updateUser({ password: mdp }); if (error) throw new Error(traduire(error)); }
  async deconnecter() { await this.sb.auth.signOut(); this.s = null; }
  surRecuperation(f) { this.sb.auth.onAuthStateChange((evt) => { if (evt === "PASSWORD_RECOVERY") f(); }); }
  async etat() {
    const { data, error } = await this.sb.from("lucarne_dossier").select("version,manifeste,appareil,maj_le").maybeSingle();
    if (error) throw new Error(traduire(error));
    return data || { version: 0, manifeste: {} };
  }
  chemin(h) { return `${this.uid}/objets/${h}`; }
  async lireObjet(h) {
    const { data, error } = await this.sb.storage.from(BUCKET).download(this.chemin(h));
    if (error) throw new Error(traduire(error));
    return new Uint8Array(await data.arrayBuffer());
  }
  async deposer(h, o) {
    const { error } = await this.sb.storage.from(BUCKET).upload(this.chemin(h), new Blob([o], { type: "application/octet-stream" }),
      { upsert: false, contentType: "application/octet-stream", cacheControl: "31536000" });
    if (error && !(String(error.statusCode) === "409" || /exists|Duplicate/i.test(error.message || ""))) throw new Error(traduire(error));
  }
  async retirer(hs) { if (hs.length) await this.sb.storage.from(BUCKET).remove(hs.map((h) => this.chemin(h))); }
  async publier(attendu, manifeste, app) {
    const { data, error } = await this.sb.rpc("lucarne_publier", { p_attendu: attendu, p_manifeste: manifeste, p_appareil: app });
    if (error) throw new Error(traduire(error));
    return data;
  }
}

/* Mode essai : tout reste dans ce navigateur, rien n'est synchronisé. Même interface que Supabase. */
class DepotLocal {
  constructor() { this.essai = true; this.s = { user: { id: "essai", email: "mode essai" } }; this.cle = "lucarne-essai-etat"; }
  async session() { return this.s; }
  get uid() { return "essai"; }
  get email() { return "mode essai, sur cet appareil seulement"; }
  surRecuperation() {}
  async deconnecter() {}
  async etat() { try { return JSON.parse(localStorage.getItem(this.cle)) || { version: 0, manifeste: {} }; } catch (e) { return { version: 0, manifeste: {} }; } }
  async lireObjet(h) { const o = await Cache.lire(h); if (!o) throw new Error("Objet absent"); return o; }
  async deposer(h, o) { await Cache.ecrire(h, o); }
  async retirer() {}
  async publier(attendu, manifeste, app) {
    const e = await this.etat();
    if (e.version !== attendu) return null;
    const n = { version: attendu + 1, manifeste, appareil: app, maj_le: new Date().toISOString() };
    localStorage.setItem(this.cle, JSON.stringify(n));
    return n.version;
  }
}

/* ---------------------------------------------------------------- synchronisation */
let depot = null, py = null, web = null;
const Sync = {
  version: 0, manifeste: {}, file: Promise.resolve(), minuteur: null, enAttente: false, dernier: null, verifie: 0, erreur: null,
  fs() { return py.FS; },
  ecrireFS(chemin, o) {
    const p = RACINE + "/" + chemin;
    this.fs().mkdirTree(p.slice(0, p.lastIndexOf("/")));
    this.fs().writeFile(p, o);
  },
  lister() {
    const FS = this.fs(), out = {};
    const parcourir = (d, rel) => {
      let noms;
      try { noms = FS.readdir(d); } catch (e) { return; }
      for (const n of noms) {
        if (n === "." || n === "..") continue;
        const p = d + "/" + n, r = rel ? rel + "/" + n : n;
        const st = FS.stat(p);
        if (FS.isDir(st.mode)) parcourir(p, r);
        else if (!EXCLUS.test(r) && !/\.tmp$/.test(n)) out[r] = p;
      }
    };
    parcourir(RACINE, "");
    return out;
  },
  async objet(h) {
    let o = await Cache.lire(h);
    if (o) return o;
    o = await depot.lireObjet(h);
    if (await sha256(o) !== h) throw new Error("Fichier reçu altéré : rechargement nécessaire.");
    await Cache.ecrire(h, o);
    return o;
  },
  async charger(progres) {
    const e = await depot.etat();
    const entrees = Object.entries(e.manifeste || {});
    let i = 0;
    for (const [chemin, h] of entrees) {
      if (progres) progres(++i, entrees.length);
      this.ecrireFS(chemin, await this.objet(h));
    }
    this.version = e.version; this.manifeste = e.manifeste || {}; this.verifie = Date.now(); this.dernier = e.maj_le || null;
  },
  /* La version distante a changé (autre appareil) : on remplace les fichiers locaux. */
  async rafraichir(force) {
    if (this.enAttente) return false;
    const e = await depot.etat();
    this.verifie = Date.now();
    if (!force && e.version === this.version) return false;
    const m = e.manifeste || {};
    for (const [chemin, h] of Object.entries(m)) if (this.manifeste[chemin] !== h) this.ecrireFS(chemin, await this.objet(h));
    for (const [chemin, p] of Object.entries(this.lister())) if (!m[chemin]) { try { this.fs().unlink(p); } catch (x) { /* déjà parti */ } }
    this.version = e.version; this.manifeste = m; this.dernier = e.maj_le || null;
    return true;
  },
  planifier() {
    this.enAttente = true; afficherEtat();
    clearTimeout(this.minuteur);
    this.minuteur = setTimeout(() => this.publier(), 1200);
  },
  publier() {
    clearTimeout(this.minuteur);
    this.file = this.file.then(() => this._publier()).catch((e) => { this.erreur = e.message; afficherEtat(); });
    return this.file;
  },
  async _publier() {
    if (!this.enAttente) return;
    this.enAttente = false;
    const fichiers = this.lister(), nouveau = {}, octets = {};
    for (const [chemin, p] of Object.entries(fichiers)) {
      if (/\/pieces\//.test(chemin) && this.manifeste[chemin]) { nouveau[chemin] = this.manifeste[chemin]; continue; } // pièce : immuable
      const o = this.fs().readFile(p);
      const h = await sha256(o);
      nouveau[chemin] = h; octets[h] = o;
    }
    const anciens = new Set(Object.values(this.manifeste)), nouveaux = new Set(Object.values(nouveau));
    const identique = Object.keys(nouveau).length === Object.keys(this.manifeste).length && Object.entries(nouveau).every(([k, v]) => this.manifeste[k] === v);
    if (identique) { this.erreur = null; afficherEtat(); return; }
    afficherEtat("Synchronisation…");
    for (const [h, o] of Object.entries(octets)) if (!anciens.has(h)) { await depot.deposer(h, o); await Cache.ecrire(h, o); }
    const v = await depot.publier(this.version, nouveau, appareil());
    if (v === null || v === undefined) return conflit();
    const perimes = [...anciens].filter((h) => !nouveaux.has(h));
    this.version = v; this.manifeste = nouveau; this.dernier = new Date().toISOString(); this.erreur = null;
    afficherEtat();
    try { await depot.retirer(perimes); } catch (e) { /* ménage facultatif */ }
  },
  async avantEcriture() {
    if (Date.now() - this.verifie < 30000) return;
    try { if (await this.rafraichir()) toastWeb("Dossier mis à jour depuis un autre appareil."); } catch (e) { /* hors ligne : on continue, la publication signalera */ }
  },
};
function conflit() {
  const d = $("#dlg");
  if (d.open) d.close();
  d.innerHTML = `<div class="bar headline"><h2 class="serif" id="dlgTitle">Modifié ailleurs</h2></div>
    <p>Ton dossier a été modifié sur un autre appareil pendant que tu travaillais ici. Pour ne rien écraser, ta dernière action n’a pas été enregistrée.</p>
    <footer><button type="button" class="primary" id="cfRecharger">Recharger la dernière version</button></footer>`;
  d.showModal();
  $("#cfRecharger").onclick = () => location.reload();
}
function toastWeb(m) { const t = $("#toast"); if (t) { t.textContent = m; setTimeout(() => { if (t.textContent === m) t.textContent = ""; }, 4000); } }
function heure(iso) { if (!iso) return ""; const d = new Date(iso); return d.toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); }
function afficherEtat(texte) {
  const b = $("#badgeSync");
  if (!b || !depot) return;
  const t = texte || (Sync.erreur ? "Non synchronisé" : Sync.enAttente ? "Enregistrement…" : depot.essai ? "Mode essai" : "");
  b.hidden = !t; b.textContent = t;
  b.className = "pill " + (Sync.erreur ? "orange" : depot.essai ? "yellow" : "grey");
  if (Sync.erreur) b.title = Sync.erreur;
}

/* ---------------------------------------------------------------- moteur */
async function demarrerMoteur(msg) {
  msg("Préparation du moteur (la première fois, environ 15 Mo à télécharger)…");
  py = await window.loadPyodide({ indexURL: new URL("pyodide/", location.href).href });
  const z = await fetch("moteur.zip?v=3acad34ac8", { cache: "no-cache" });
  if (!z.ok) throw new Error("Fichier moteur.zip introuvable sur le site.");
  py.unpackArchive(await z.arrayBuffer(), "zip", { extractDir: "/lucarne" });
  py.runPython("import sys; sys.path[:0] = ['/lucarne/app', '/lucarne/app/vendor']");
  web = py.pyimport("lm.web");
  py.FS.mkdirTree(RACINE);
}
function appeler(methode, chemin, requete, octets, entetes) {
  const r = web.appeler(methode, chemin, requete || "", octets || null, JSON.stringify(entetes || {}));
  return JSON.parse(r);
}

/* Relais GPT : la clé OpenAI reste dans les secrets Supabase ; la page envoie le corps exact déjà relu. */
const Relais = {
  url() { return config().url.replace(/\/+$/, "") + "/functions/v1/lucarne-gpt"; },
  async entetes() { const s = await depot.session(); return { Authorization: "Bearer " + (s ? s.access_token : ""), apikey: config().cle }; },
  async verifier() {
    let present = false, raison = "essai";
    if (!depot.essai) {
      try {
        const r = await fetch(this.url(), { headers: await this.entetes(), cache: "no-store" });
        let j = {};
        try { j = await r.json(); } catch (e) { j = {}; }
        present = r.ok && !!j.cle;
        raison = present ? "" : r.ok ? "cle" : ({ 404: "absente", 401: "jwt", 403: "compte" }[r.status] || "erreur " + r.status);
      } catch (e) { present = false; raison = "reseau"; }
    }
    appeler("POST", "/api/gpt/relais", "", enc.encode(JSON.stringify({ present, raison })), {});
    return { present, raison, projet: (config().url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/) || [])[1] || null };
  },
  async envoyer(e) {
    const fin = (c) => appeler("POST", "/api/gpt/fin", "", enc.encode(JSON.stringify({ envoi: e.envoi, ...c })), {});
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), (e.delai + 70) * 1000);
    let r;
    try {
      r = await fetch(this.url(), { method: "POST", headers: { ...(await this.entetes()), "Content-Type": "application/json" }, body: e.corps, signal: ctrl.signal, cache: "no-store" });
    } catch (err) {
      return fin({ perdu: true });  // envoyée peut-être : comptée au maximum, par prudence
    } finally { clearTimeout(t); }
    let j = {};
    try { j = await r.json(); } catch (err) { j = {}; }
    if (r.status === 504 || j.peutEtreEnvoye) return fin({ perdu: true });
    if (!r.ok) return fin({ relais_erreur: (j.erreur || `réponse ${r.status}`) + (r.status === 404 ? " (fonction « lucarne-gpt » introuvable)" : "") });
    return fin({ statut: j.statut, reponse: j.corps || "" });
  },
};

/* Interface utilisée par app.js à la place du réseau. */
const LucarneWeb = {
  async api(chemin, corps, brut) {
    const [p, q] = chemin.split("?");
    const methode = corps === undefined && !brut ? "GET" : "POST";
    if (methode === "POST") await Sync.avantEcriture();
    let octets = null, entetes = {};
    if (brut) { octets = new Uint8Array(brut.corps); entetes = brut.entetes || {}; }
    else if (corps !== undefined) octets = enc.encode(JSON.stringify(corps));
    let r = appeler(methode, p, q, octets, entetes);
    if (p === "/api/gpt/envoyer" && r.statut < 400 && r.json.etat === "relais") r = await Relais.envoyer(r.json);
    if (methode === "POST" && r.statut < 400) Sync.planifier();
    if (r.statut >= 400) { if (p === "/api/gpt/envoyer") Sync.planifier(); const e = new Error((r.json && r.json.erreur) || "Erreur"); e.code = r.statut; throw e; }
    return r.json;
  },
  async telecharger(chemin) {
    const [p, q] = chemin.split("?");
    const r = appeler("GET", p, q, null, {});
    if (r.statut >= 400) throw new Error((r.json && r.json.erreur) || "Erreur");
    const bin = atob(r.fichier), o = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
    return { octets: o, nom: r.nom || "fichier", mime: r.mime };
  },
  brancherPieces(racine) {
    for (const el of racine.querySelectorAll("[data-piece]")) {
      let f;
      try { f = this._piece(el.dataset.piece); } catch (e) { continue; }
      if (el.tagName === "IFRAME") el.src = f + "#page=" + (el.dataset.page || 1);
      else if (el.tagName === "IMG") el.src = f;
      else if (el.tagName === "A") el.href = f;
    }
  },
  _urls: {},
  _piece(h) {
    if (this._urls[h]) return this._urls[h];
    const r = appeler("GET", "/api/piece/" + h, "", null, {});
    if (r.statut >= 400) throw new Error("Pièce absente");
    const bin = atob(r.fichier), o = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i);
    return (this._urls[h] = URL.createObjectURL(new Blob([o], { type: r.mime || "application/octet-stream" })));
  },
  verifierRelais() { return Relais.verifier(); },
  resume() {
    return esc(depot.essai ? "Mode essai : rien n’est synchronisé" : `${depot.email} · ${Sync.erreur ? "non synchronisé" : "synchronisé"}${Sync.dernier ? " · " + heure(Sync.dernier) : ""}`);
  },
  fenetreCompte(pop, h) {
    const lignes = h.info("Compte", esc(depot.email)) + h.info("Cet appareil", esc(appareil())) + h.info("Version du dossier", String(Sync.version)) +
      h.info("Dernier enregistrement", esc(heure(Sync.dernier) || "—"));
    pop("Compte et synchronisation", `${h.pill(depot.essai ? "Mode essai" : Sync.erreur ? "Non synchronisé" : "Synchronisé", depot.essai ? "yellow" : Sync.erreur ? "orange" : "green")}
      <div class="preview">${lignes}</div>
      ${Sync.erreur ? h.note(esc(Sync.erreur), "orange") : ""}
      ${depot.essai ? h.note("Tes essais restent dans ce navigateur. Pour retrouver le dossier sur tes autres appareils, connecte-toi à ton compte.", "yellow") :
        h.note("Chaque modification est enregistrée dans ton projet Supabase. Ouvre Lucarne sur un autre appareil avec le même compte pour la retrouver.", "green", "cadenas")}
      ${depot.essai ? "" : `<label class="field">Nouveau mot de passe<input id="cpNouveau" type="password" autocomplete="new-password" minlength="10"></label>`}
      ${h.statusLine("cpSt")}
      ${h.footer(`<button type="button" class="out" data-w="sync">Synchroniser maintenant</button>` + (depot.essai ? "" : `<button type="button" class="out" data-w="mdp">Changer le mot de passe</button>`) +
        `<button type="button" class="primary" data-w="sortir">${depot.essai ? "Quitter le mode essai" : "Se déconnecter"}</button>`)}`);
    const d = $("#dlg");
    d.querySelectorAll("[data-w]").forEach((b) => b.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const st = $("#cpSt");
      try {
        if (b.dataset.w === "sync") { Sync.enAttente = true; await Sync.publier(); await Sync.rafraichir(); st.textContent = Sync.erreur ? Sync.erreur : "Dossier à jour."; }
        if (b.dataset.w === "mdp") { const m = $("#cpNouveau").value; if (m.length < 10) { st.textContent = "10 caractères au moins."; return; } await depot.nouveauMdp(m); $("#cpNouveau").value = ""; st.textContent = "Mot de passe changé."; }
        if (b.dataset.w === "sortir") { await Sync.publier(); await depot.deconnecter(); if (depot.essai) sessionStorage.removeItem("lucarne-mode"); location.reload(); }
      } catch (e) { st.textContent = e.message; }
    }));
  },
};

/* ---------------------------------------------------------------- écran de connexion */
function boutons(liste) {
  $("#cxBoutons").innerHTML = liste.map(([id, t, c]) => `<button type="button" class="${c || "out"}" id="${id}">${t}</button>`).join("");
}
function message(t, ok) { const m = $("#cxMsg"); m.textContent = t || ""; m.className = "statusline" + (ok ? " ok" : ""); }
function ecranConnexion(etape) {
  $("#chargement").hidden = true;
  $("#connexion").hidden = false;
  const c = config();
  $("#cxConfig").hidden = etape !== "config";
  $("#cxIdent").hidden = etape === "config";
  $("#cxMdpZone").hidden = etape === "oubli";
  $("#cxNote").textContent = "Lucarne garde ton dossier dans ton propre projet Supabase. Personne d’autre ne peut l’ouvrir sans ton mot de passe.";
  if (etape === "config") {
    $("#cxTitre").textContent = "Relier Lucarne à Supabase";
    $("#cxIntro").textContent = "Une seule fois sur cet appareil : l’adresse du projet et sa clé publique (Supabase → Project Settings → API).";
    $("#cxUrl").value = c.url; $("#cxCle").value = c.cle;
    boutons([["cxRelier", "Continuer", "primary"], ["cxEssai", "Essayer sans compte"]]);
  } else if (etape === "oubli") {
    $("#cxTitre").textContent = "Mot de passe oublié";
    $("#cxIntro").textContent = "Tu vas recevoir un lien par e-mail pour en choisir un nouveau.";
    boutons([["cxEnvoyer", "Envoyer le lien", "primary"], ["cxRetour", "Retour"]]);
  } else if (etape === "nouveau") {
    $("#cxTitre").textContent = "Nouveau mot de passe";
    $("#cxIntro").textContent = "Choisis un mot de passe d’au moins 10 caractères.";
    $("#cxEmail").closest("label").hidden = true;
    $("#cxMdp").autocomplete = "new-password";
    boutons([["cxEnregistrer", "Enregistrer", "primary"]]);
  } else {
    $("#cxTitre").textContent = "Bienvenue";
    $("#cxIntro").textContent = "Connecte-toi pour retrouver ton dossier sur tous tes appareils.";
    boutons([["cxConnecter", "Se connecter", "primary"], ["cxCreer", "Créer mon compte"], ["cxOubli", "Mot de passe oublié", "link"], ["cxEssai", "Essayer sans compte", "link"]]
      .concat(c.fixe ? [] : [["cxReglage", "Changer de projet Supabase", "link"]]));
  }
  const h = $("#cxTitre");
  if (h) h.focus({ preventScroll: true });
}
async function surBouton(id) {
  const email = $("#cxEmail").value.trim(), mdp = $("#cxMdp").value;
  try {
    if (id === "cxRelier") {
      const url = $("#cxUrl").value.trim().replace(/\/+$/, ""), cle = $("#cxCle").value.trim();
      if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) return message("Adresse attendue : https://xxxx.supabase.co");
      if (cle.length < 20) return message("Clé publique incomplète.");
      if (/service_role|sb_secret_/i.test(cle) || /"role"\s*:\s*"service_role"/.test(atobSur(cle.split(".")[1] || ""))) return message("Ceci est une clé secrète : ne l’utilise jamais dans une page. Prends la clé « anon » ou « publishable ».");
      localStorage.setItem(CFG_CLE, JSON.stringify({ url, cle }));
      return lancer();
    }
    if (id === "cxEssai") { sessionStorage.setItem("lucarne-mode", "essai"); return lancer(); }
    if (id === "cxReglage") return ecranConnexion("config");
    if (id === "cxOubli") return ecranConnexion("oubli");
    if (id === "cxRetour") return ecranConnexion("identification");
    if (!depot) return;
    if (id === "cxEnvoyer") { if (!email) return message("Indique ton adresse."); await depot.oubli(email); return message("Si un compte existe, un lien vient d’être envoyé.", true); }
    if (id === "cxEnregistrer") { if (mdp.length < 10) return message("10 caractères au moins."); await depot.nouveauMdp(mdp); message("Mot de passe enregistré.", true); return ouvrir(); }
    if (!email || !mdp) return message("Adresse et mot de passe nécessaires.");
    if (mdp.length < 10) return message("Mot de passe : 10 caractères au moins.");
    if (id === "cxConnecter") { message("Connexion…", true); await depot.connecter(email, mdp); return ouvrir(); }
    if (id === "cxCreer") {
      message("Création du compte…", true);
      const r = await depot.inscrire(email, mdp);
      if (r.session) return ouvrir();
      return message("Compte créé. Ouvre le lien reçu par e-mail pour le confirmer, puis connecte-toi.", true);
    }
  } catch (e) { message(e.message); }
}
function atobSur(s) { try { return atob(s.replace(/-/g, "+").replace(/_/g, "/")); } catch (e) { return ""; } }

/* ---------------------------------------------------------------- démarrage */
async function ouvrir() {
  $("#connexion").hidden = true;
  $("#chargement").hidden = false;
  const msg = (t) => { $("#chMsg").textContent = t; };
  try {
    await Cache.ouvrir(depot.essai ? "lucarne-essai" : "lucarne-" + depot.uid);
    if (!py) await demarrerMoteur(msg);
    msg("Récupération de ton dossier…");
    await Sync.charger((i, n) => msg(`Récupération de ton dossier… ${i}/${n}`));
    web.demarrer(RACINE);
    window.LucarneWeb = LucarneWeb;
    Relais.verifier().catch(() => {});
    document.addEventListener("visibilitychange", async () => {
      if (document.visibilityState === "visible") {
        try { if (await Sync.rafraichir()) { toastWeb("Dossier mis à jour depuis un autre appareil."); $("#dlg").open || document.querySelector('[data-a="tab:accueil"]')?.click(); } } catch (e) { /* hors ligne */ }
      } else if (Sync.enAttente) Sync.publier();
    });
    window.addEventListener("pagehide", () => { if (Sync.enAttente) Sync.publier(); });
    afficherEtat();
    $("#chargement").remove();
    $("#connexion").remove();
    const s = document.createElement("script");
    s.src = "app.js?v=3acad34ac8";
    document.body.appendChild(s);
  } catch (e) {
    $("#chargement").hidden = true;
    $("#connexion").hidden = false;
    ecranConnexion("identification");
    message("Ouverture impossible : " + traduire(e));
  }
}
async function lancer() {
  if (sessionStorage.getItem("lucarne-mode") === "essai") { depot = new DepotLocal(); return ouvrir(); }
  const c = config();
  if (!c.url || !c.cle) return ecranConnexion("config");
  try { depot = new DepotSupabase(c.url, c.cle); } catch (e) { ecranConnexion("config"); return message("Projet Supabase injoignable : vérifie l’adresse et la clé."); }
  let recuperation = false;
  depot.surRecuperation(() => { recuperation = true; ecranConnexion("nouveau"); });
  let s = null;
  try { s = await depot.session(); } catch (e) { ecranConnexion("identification"); return message(e.message); }
  if (recuperation || /type=recovery/.test(location.hash)) return ecranConnexion("nouveau");
  if (s) return ouvrir();
  ecranConnexion("identification");
}
document.addEventListener("click", (e) => { const b = e.target.closest("#cxBoutons button"); if (b) { e.preventDefault(); surBouton(b.id); } });
document.addEventListener("submit", (e) => { if (e.target.id === "cxForm") { e.preventDefault(); const p = $("#cxBoutons .primary"); if (p) surBouton(p.id); } });
window.LucarneWebInterne = { Sync, Relais, appeler, get depot() { return depot; } };  // pour les essais automatisés
lancer();
})();
