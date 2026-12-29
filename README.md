# Aronastan

A private assistant for one person: schedule, spoken lessons, goals, to-dos, reminders, workouts, a private page and Aronai, the AI. One page (`index.html`) and one Cloudflare Worker.

This is the `aronastan` branch of the Metanoia repository. It is a separate app: its own address, database, search index, login and look. `main` stays Metanoia. **Never merge one branch into the other**: `wrangler.jsonc` points to different resources. To bring one fix across, use `git cherry-pick`.

## Files

| File | Role |
| --- | --- |
| `index.html` | The app |
| `core.js` | Pure logic: merging devices, planning, one sentence to an event, calendar links |
| `guide.js` | The help Aronai uses to answer questions about the app: update it with the interface |
| `corps.js`, `corps/` | 3D body of the Gym tab, muscles of each exercise (licence in `corps/LICENCE.txt`) |
| `images.js` | The 150 pictures and their lines, drawn by the app |
| `widget/` | iPhone widget script (Scriptable), muscle layers and pictures |
| `worker.mjs` | API: identity, data (D1), calendars, notifications |
| `lib/ai.mjs` | Aronai's prompts: chat, questions, plan, lesson, ideas, quizzes, feedback |
| `lib/teach.mjs` | Spoken lessons: the script, the arithmetic, the proofreading, the tutor, his voice to text |
| `lib/mind.mjs` | The private page: PIN, moments, plan, panic coach, evening question |
| `lib/files.mjs`, `lib/preview.mjs` | Attached files of any type, link previews |
| `lib/read.mjs`, `lib/docs.mjs`, `lib/vectors.mjs` | Files: full reading, search by words and by meaning |
| `lib/workout.mjs` | Workouts described to Aronai |
| `lib/model.mjs` | The two AI providers, Groq and Workers AI, which take over from each other |
| `lib/widgets.mjs` | Secret links, widget data and calendar subscription |
| `test.mjs` | Offline tests |

Some internal names are still French (`cours`, `examen`, `lire`, `chapitre`…): they are stored in the data and shared with Metanoia, so keep them.

## How learning works

1. The box sends what to learn to `ai/questions`, with a quick look at the attached files.
2. The answers go to `ai/plan`, which returns lessons. The plan is edited in the page. Nothing is saved before “Approve and schedule”.
3. Each lesson becomes a chapter with a planned length (`mins`). The planner places Learn, Explain, Practice and Reviews outside work hours. (Internally the tasks keep their names: `resumer` is Explain.)
4. Nobody reads a lesson. `ai/lesson` prepares a script: spoken lines, pictures as data, questions. One model writes it, another rephrases the lines so that they sound natural, then the first one solves every question again without seeing the answers; what does not match is not asked. The models never do arithmetic: they write `{{sqrt(2*ln(8)/2)}}` and `calc()` works it out.
5. The script is stored in `texts` as `v-<lesson>`, its plain text under the lesson's own id: quizzes, explanations and search use it. For a file, `pagesOf()` gives the exact pages; long ones are taught in parts.
6. The page plays it with the voices of the device (`speechSynthesis`, free and offline) and draws the pictures. His answers go through `ai/hear` (Whisper, 16 kHz WAV) and `ai/tutor`.

A file is a source, not a test: lessons ask about it only when “Question me about this file” is ticked (`plan.quiz`).

## The private page

Its entries are in the tables `mind` and `mind_set`, never in the app's own data, exports or local copy. `POST /api/mind/open` checks the PIN (salted hash, five tries, then growing waits) and gives a session of 20 minutes, sent in the `X-Mind` header and kept in memory only. Files added there are locked with it. A forgotten PIN is replaced within ten minutes of a new sign-in. The panic button needs neither PIN nor connection. Words that suggest danger always put 988 and emergency numbers before any exercise, whatever the model answers. The methods it may use are listed with their source in `METHODS`. The owner chose that Aronai's normal chat may use this page (`mindNote`).

The cron runs every minute for reminders, the evening question and the five-minute action.

## Develop

Node 22.5+ and Wrangler 4.

```
node test.mjs
echo 'DEV_USER=me@example.com' > .dev.vars     # local identity, ignored outside localhost
npx wrangler dev
```

## Deploy

A push to `aronastan` deploys automatically (Workers Builds). By hand: `npx wrangler deploy`. Tables create themselves on the first call.

- `GROQ_API_KEY`: optional secret, faster answers and photo reading. Without it, Workers AI does the work.
- Workers AI: 10,000 free neurons a day **for the whole Cloudflare account**, so Metanoia and Aronastan share them. `READ_PER_DAY` (260) limits how many document parts are read per day.
- `ACCESS_TEAM` and `ACCESS_AUD` name the Cloudflare Access application that protects the Worker. If it is recreated, update `ACCESS_AUD`, otherwise the API answers 401. Only members of the Cloudflare account can sign in. `/api/w/*` is public for widgets: a random 256-bit link gives read-only access.

## Data

Each device keeps a local copy, merged item by item. The server keeps one version a day for 30 days. Groq and Workers AI receive the question, the useful weeks of the schedule, open to-dos, topics, the lessons and the files added. Turning AI off in Settings stops it. Limit: 10 AI requests a minute.
