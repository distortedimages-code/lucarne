# Lucarne

Suivi d’un appartement en location meublée : loyers, prêt, charges, pièces, démarches et préparation comptable.

Cette version web fait tourner le moteur de Lucarne directement dans le navigateur (Pyodide).
Le dossier de chaque compte est rangé dans son propre projet Supabase, accessible seulement avec son mot de passe.
Ce dépôt ne contient aucune donnée personnelle : seulement l’interface, le moteur et la configuration publique (`config.js`).

Bibliothèques incluses : Pyodide (MPL 2.0) et supabase-js (MIT), voir `licences/`.

## Fichiers Supabase

- `supabase/installation.sql` : à exécuter une fois dans le SQL Editor (table, règles d’accès, stockage privé).
- `supabase/functions/lucarne-gpt/index.ts` : relais GPT facultatif (fonction Edge). La clé OpenAI se range dans les
  secrets Supabase (`OPENAI_API_KEY`), jamais dans ce dépôt ; `LUCARNE_EMAIL` limite le relais à ton compte.
