# Metanoia

Planning, révisions et examens pour un étudiant : emploi du temps, chapitres, préparation d'examens, questions d'entraînement, musculation et Noia, l'assistante. Une page (`index.html`) et un Worker Cloudflare.

## Structure

| Fichier | Rôle |
| --- | --- |
| `index.html` | L'application |
| `core.js` | Logique pure : fusion entre appareils, planning à rebours, agenda universitaire |
| `guide.js` | Mode d'emploi que Noia utilise pour répondre sur l'appli : à mettre à jour avec l'interface |
| `images.js` | Les 150 images : phrases et dessins, générés par l'appli |
| `worker.mjs`, `lib/` | API : identité, données (D1), Groq, agendas ICS, notifications |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installation, hors connexion, notifications |
| `build.mjs` | Copie l'application dans `public/` (lancé par Wrangler) |
| `test.mjs` | Tests hors ligne |

`index.html` s'ouvre aussi directement dans un navigateur : planning, examens et recherches locales, sans synchronisation ni IA.

## Développer

Node 22.5+ et Wrangler 4.

```
node test.mjs
echo 'DEV_USER=moi@exemple.fr' > .dev.vars     # identité locale, ignorée hors de localhost
npx wrangler dev
```

Ajouter `GROQ_API_KEY=…` à `.dev.vars` pour essayer l'IA en local.

## Déployer

Un push sur `main` déploie automatiquement (Workers Builds). À la main : `npx wrangler deploy`. Les tables D1 se créent au premier appel.

- `GROQ_API_KEY` : secret (`npx wrangler secret put GROQ_API_KEY`). `ASK_MODEL` remplace `openai/gpt-oss-120b` et `VISION_MODEL` remplace `qwen/qwen3.8-27b` (photos d'emploi du temps) si besoin.
- `ACCESS_TEAM` et `ACCESS_AUD` (`wrangler.jsonc`) désignent l'application Cloudflare Access qui protège le Worker. Si elle est recréée, mettre à jour `ACCESS_AUD`, sinon l'API répond 401 et l'appli reste en local.

## Donner l'accès à quelqu'un

Dans Cloudflare Zero Trust : ajouter la méthode de connexion **One-time PIN**, l'autoriser pour l'application Metanoia, puis ajouter l'adresse e-mail à une règle *Allow*. Chaque adresse a ses propres données.

## Données

- Chaque appareil garde une copie locale. En cas de modifications simultanées, les deux versions sont fusionnées élément par élément.
- Le serveur garde une version par jour pendant 30 jours (Réglages, Synchronisation et sauvegarde). L'export JSON contient tout sauf les images, le texte des chapitres et les documents de Noia.
- Groq reçoit : la question, les derniers échanges, les semaines utiles du planning (salles et enseignants inclus), les matières et l'avancement ; pour les imports, le texte de l'emploi du temps ou le plan du cours ; les photos d'emploi du temps ; pour les questions, les explications et l'écrit, le texte du chapitre et le plan rédigé. Jamais les séances de musculation enregistrées ni les notes d'événements.
- Documents de Noia : le navigateur extrait le texte (les photos et scans sont lus par Groq), le serveur le garde en extraits indexés (D1, FTS5) avec leur type et leur matière. Le modèle n'est pas réentraîné : à chaque question, les passages utiles sont recherchés et joints. Le fichier d'origine n'est pas conservé. `wrangler d1 export` ne prend pas en charge l'index FTS5 : supprimer la table `library` avant un export, puis relancer l'appli (elle la recrée) et exécuter `INSERT INTO library(library) VALUES('rebuild')`.
- Désactiver l'IA dans Réglages arrête ces envois.
- Limite : 10 demandes d'IA par minute et par personne.
