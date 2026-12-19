/* Chiffrement des sauvegardes dans le navigateur : AES-GCM 256, clé dérivée du mot de passe (PBKDF2-SHA-256).
   Format : "LMSAUV1\n" + longueur (4 octets) + en-tête JSON + données chiffrées (le tag GCM contrôle l'intégrité). */
(function (g) {
  const MAGIE = new TextEncoder().encode("LMSAUV1\n");
  const ITER = 600000;
  const b64 = (u) => btoa(String.fromCharCode(...u));
  const deb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function cle(mdp, sel, iter) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(mdp), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: sel, iterations: iter }, base,
      { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function chiffrer(octets, mdp) {
    const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await cle(mdp, sel, ITER);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, octets));
    const ent = new TextEncoder().encode(JSON.stringify({ v: 1, kdf: "PBKDF2-SHA256", iter: ITER, sel: b64(sel), iv: b64(iv) }));
    const out = new Uint8Array(MAGIE.length + 4 + ent.length + ct.length);
    out.set(MAGIE, 0);
    new DataView(out.buffer).setUint32(MAGIE.length, ent.length);
    out.set(ent, MAGIE.length + 4);
    out.set(ct, MAGIE.length + 4 + ent.length);
    return out;
  }
  async function dechiffrer(octets, mdp) {
    const u = new Uint8Array(octets);
    for (let i = 0; i < MAGIE.length; i++) if (u[i] !== MAGIE[i]) throw new Error("Ce fichier n’est pas une sauvegarde chiffrée de l’application.");
    const n = new DataView(u.buffer, u.byteOffset).getUint32(MAGIE.length);
    if (n > 4096) throw new Error("En-tête de sauvegarde invalide.");
    const ent = JSON.parse(new TextDecoder().decode(u.slice(MAGIE.length + 4, MAGIE.length + 4 + n)));
    const k = await cle(mdp, deb64(ent.sel), ent.iter);
    try {
      return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(ent.iv) }, k, u.slice(MAGIE.length + 4 + n)));
    } catch (e) {
      throw new Error("Mot de passe incorrect ou fichier abîmé. Ton dossier actuel n’a pas été touché.");
    }
  }
  g.LMCrypto = { chiffrer, dechiffrer };
})(typeof window !== "undefined" ? window : globalThis);
