# Metanoia

Planning, révisions et examens pour un étudiant : emploi du temps, chapitres, préparation d'examens, questions d'entraînement, musculation et Noia, l'assistante. Une page (`index.html`) et un Worker Cloudflare.

## Structure

| Fichier | Rôle |
| --- | --- |
| `index.html` | L'application |
| `core.js` | Logique pure : fusion entre appareils, planning à rebours, agenda universitaire |
| `guide.js` | Mode d'emploi que Noia utilise pour répondre sur l'appli : à mettre à jour avec l'interface |
| `corps.js` | Corps en 3D du volet Muscu : zones, muscles de chaque exercice, décompte de la semaine, affichage WebGL sans dépendance |
| `widget/` | Script des widgets iPhone (appli Scriptable), calques des muscles et images du jour |
| `lib/widgets.mjs` | Liens secrets, données des widgets et agenda abonné (`/api/w/…`, sans connexion) |
| `corps/` | Corps en 3D, planche au crayon (`peau.webp`), carte des muscles (`zones.png`) et images des muscles (licence dans `corps/LICENCE.txt`) |
| `images.js` | Les 150 images : phrases et dessins, générés par l'appli |
| `worker.mjs` | API : identité, données (D1), agendas ICS, notifications |
| `lib/model.mjs` | Les deux fournisseurs d'IA, Groq et Workers AI, qui se relaient |
| `lib/read.mjs` | Lecture complète des documents : notes par partie, puis bilan |
| `lib/workout.mjs` | Séances décrites à Noia : consigne et contrôle de fidélité |
| `lib/docs.mjs`, `lib/vectors.mjs` | Bibliothèque : recherche par mots (FTS5) et par le sens (Vectorize) |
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

Ajouter `GROQ_API_KEY=…` à `.dev.vars` pour essayer l'IA en local. Workers AI et Vectorize demandent `npx wrangler login` ; sans eux, Groq et la recherche par mots suffisent.

## Déployer

Un push sur `main` déploie automatiquement (Workers Builds). À la main : `npx wrangler deploy`. Les tables D1 se créent au premier appel.

- `GROQ_API_KEY` : secret (`npx wrangler secret put GROQ_API_KEY`). `ASK_MODEL` remplace `openai/gpt-oss-120b` et `VISION_MODEL` remplace `qwen/qwen3.8-27b` (photos d'emploi du temps) si besoin. Offre gratuite en décembre 2026 : 100 demandes et 200 000 jetons par jour **pour chaque modèle**, 8 000 jetons par minute.
- Secours, tous facultatifs : `GEMINI_API_KEY` (aistudio.google.com, gratuit ; Google peut lire et réutiliser ce que reçoit l'offre gratuite ; `GEMINI_MODEL` remplace `gemini-3.8-flash`), `OPENROUTER_API_KEY` (openrouter.ai, 50 demandes gratuites par jour, 1 000 après un achat de 10 $ de crédit ; mêmes réserves), `OPENROUTER_PAID` à `1` pour utiliser ce crédit en tout dernier recours.
- Le relais est `lib/model.mjs` : une IA épuisée se repose jusqu'à l'heure qu'elle annonce (table `meta`, clés `ia:…`) et la suivante répond dans la même demande. `/api/engines` alimente la carte des réglages avancés.
- Workers AI (`AI`) : inclus, 10 000 neurones gratuits par jour. Lire 100 pages en prend environ 4 000. `READ_PER_DAY` (260 par défaut) limite les lectures par jour, une partie de document ou une page scannée comptant pour une ; un très long document en utilise au plus 55 %, puis continue le lendemain.
- Vectorize (`VECTORS`) : l'index doit exister avant le déploiement, `npx wrangler vectorize create metanoia --dimensions=1024 --metric=cosine`.
- `ACCESS_TEAM` et `ACCESS_AUD` (`wrangler.jsonc`) désignent l'application Cloudflare Access qui protège le Worker. Si elle est recréée, mettre à jour `ACCESS_AUD`, sinon l'API répond 401 et l'appli reste en local.

## Donner l'accès à quelqu'un

Dans Cloudflare Zero Trust : ajouter la méthode de connexion **One-time PIN**, l'autoriser pour l'application Metanoia, puis ajouter l'adresse e-mail à une règle *Allow*. Chaque adresse a ses propres données.

## Apparence

Les couleurs sont des variables CSS en haut de `index.html` : un bloc clair, un bloc sombre (`data-theme="dark"`). Réglages, « Apparence » : automatique, clair ou sombre, gardé dans le navigateur (`metanoia-theme`). Un petit script en tête de page applique le choix avant l'affichage. Règles : police du système, un seul rouge (`--accent` pour les fonds, `--ink` pour le texte), pas de capitales ni de contours. Au planning, un cours prend la couleur de sa formation, le travail personnel est gris, un examen rouge.

## Widgets iPhone

Les adresses `/api/w/<lien>/…` sont en lecture seule et répondent sans connexion : le lien, tiré au hasard (256 bits), tient lieu d'accès et seule son empreinte est enregistrée. Cloudflare Access protège tout le site : l'application Access « metanoia » a donc un chemin public, `/api/w/*` (réglage « overrides » de sa destination). Rien d'autre ne doit être ouvert.

## Données

- Chaque appareil garde une copie locale. En cas de modifications simultanées, les deux versions sont fusionnées élément par élément.
- Le serveur garde une version par jour pendant 30 jours (Réglages, Synchronisation et sauvegarde). L'export JSON contient tout sauf les images, le texte des chapitres et les documents de Noia.
- Groq et Workers AI (et les secours branchés) reçoivent : la question, les derniers échanges, les semaines utiles du planning (salles et enseignants inclus), les matières et l'avancement ; pour les imports, le texte de l'emploi du temps ou le plan du cours ; les photos d'emploi du temps ; pour les questions, les explications et l'écrit, le texte du chapitre et le plan rédigé ; les documents de Noia et les chapitres importés, en entier. Pour créer ou modifier une séance de muscu : les routines et la liste des exercices. Jamais les séances de musculation enregistrées ni les notes d'événements.
- Documents de Noia : le navigateur extrait le texte (les photos et pages scannées sont lues par l'IA), le serveur le garde en extraits. Il lit ensuite tout le document : empreinte de chaque passage (Vectorize, sous un identifiant anonyme), notes sur chaque partie, puis bilan. Une étape par appel à `docs/:id/learn` ; la tâche planifiée termine si l'appli est fermée. Le modèle n'est pas réentraîné (c'est du RAG) : à chaque question, un petit modèle propose les mots à chercher, les recherches par mots et par le sens sont combinées, et les passages exacts, les notes ou le bilan sont joints. Le fichier d'origine n'est pas conservé. `wrangler d1 export` ne prend pas en charge l'index FTS5 : supprimer les tables `library` et `notebook` et la ligne `schema` de `meta` avant un export, puis relancer l'appli (elle les recrée) et exécuter `INSERT INTO library(library) VALUES('rebuild')` et `INSERT INTO notebook(notebook) VALUES('rebuild')`.
- Désactiver l'IA dans Réglages arrête ces envois.
- Limite : 10 demandes d'IA par minute et par personne, hors lecture des documents.
