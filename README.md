# Aronastan

A private assistant for one person: schedule, lessons, goals, to-dos, reminders, workouts, a private page, a video of the day, aim training and Aronai, the AI. One page (`index.html`) and one Cloudflare Worker.

This is the `aronastan` branch of the Metanoia repository. It is a separate app: its own address, database, search index, login and look. `main` stays Metanoia. **Never merge one branch into the other**: `wrangler.jsonc` points to different resources. To bring one fix across, use `git cherry-pick`.

## Files

| File | Role |
| --- | --- |
| `index.html` | The app |
| `core.js` | Pure logic: merging devices, planning, one sentence to an event, calendar links |
| `guide.js` | The help Aronai uses to answer questions about the app: update it with the interface |
| `corps.js`, `corps/` | 3D body of the Gym tab, muscles of each exercise (licence in `corps/LICENCE.txt`) |
| `tools.js` | Mental tools: the quiet line of each page, the thinking traps, the six steps, the words that call for a person first |
| `aimcore.js` | Aim training without a screen: sensitivity, crosshair codes, difficulty, coach, plan of the day |
| `rifle.js` | The rifle in the hand: original shape, eight skins painted by a shader, picker previews |
| `maps.js` | Places of Valorant's maps: names and points from a public list, own charts, quiz, pictures for lessons |
| `level.js` | The Saltworks, an original level: rooms, obstacles, where to stand |
| `fight.js` | The enemies: finding their way, seeing, hearing, aiming, hiding, and the rounds. No drawing, covered by the tests |
| `body.js` | How a person stands, runs, crouches, aims and falls: 16 bones from a few numbers |
| `scene.js` | What the arena looks like: materials, baked and live shadows, people, smoke (WebGL 2) |
| `sound.js` | What it sounds like: shots, located steps, echoes (Web Audio) |
| `rifle.js` | The rifle in the hands, its reload and its eight skins |
| `aim.js` | The arena itself: raw mouse, the eleven drills, the rounds, the screens |
| `arena/` | Shapes, materials, light and sounds, made for this app (`arena/LICENCE.txt`), loaded when a drill opens |
| `arena-src/` | The scripts that made `arena/`. Not deployed |
| `images.js` | The 150 pictures and their lines, drawn by the app |
| `widget/` | iPhone widget script (Scriptable), muscle layers and pictures |
| `worker.mjs` | API: identity, data (D1), calendars, notifications |
| `lib/ai.mjs` | Aronai's prompts: chat, questions, plan, lesson, ideas, quizzes, feedback |
| `lib/teach.mjs` | Lessons: the steps, the arithmetic, the proofreading, the tutor |
| `lib/mind.mjs` | The private page: PIN, moments, plan, panic coach, evening question |
| `lib/video.mjs`, `lib/channels.mjs` | Video of the day: YouTube feeds, the choice, his taste; the list of channels |
| `lib/erase.mjs` | Erasing every trace of something, backups included |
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
4. He never opens his files: Aronai has read them. `ai/lesson` prepares a script for the screen: short lines, pictures as data, questions. One model writes it, then a second pass solves every question again without seeing the answers; what does not match is not asked. The models never do arithmetic: they write `{{sqrt(2*ln(8)/2)}}` and `calc()` works it out.
5. The script is stored in `texts` as `v-<lesson>`, its plain text under the lesson's own id: quizzes, explanations and search use it. For a file, `pagesOf()` gives the exact pages; long ones are taught in parts.
6. The page shows it line by line and draws the pictures. What he writes is judged by `ai/tutor`. Nothing talks and nothing listens: he asked for an app without a voice.

A file is a source, not a test: lessons ask about it only when “Question me about this file” is ticked (`plan.quiz`).

## The private page

Its entries are in the tables `mind` and `mind_set`, never in the app's own data, exports or local copy. `POST /api/mind/open` checks the PIN (salted hash, five tries, then growing waits) and gives a session of 20 minutes, sent in the `X-Mind` header and kept in memory only. Files added there are locked with it. A forgotten PIN is replaced within ten minutes of a new sign-in. The panic button needs neither PIN nor connection. Words that suggest danger always put 988 and emergency numbers before any exercise, whatever the model answers. The methods it may use are listed with their source in `METHODS`. When he writes about eating that hurts, the models give no food or exercise advice (`CARE`) and the page shows who treats it (`careCard`). The owner chose that Aronai's normal chat may use this page (`mindNote`).

### Mental tools

`tools.js` holds about 25 small tools with their steps, reason and source; a line never claims more than its source. `MindTools.pick(place, slot)` gives each page its own line for six hours, in grey under the title: he wants to see them without them being the point. “Take a thought apart” is cognitive restructuring in six screens. It runs without AI; `mind/reframe` only suggests two fair versions. `mind/thought` writes without the PIN, like the panic button, and nothing is read back without it.

The cron runs every minute for reminders, the evening question, the five-minute action and the video of the day.

## Video of the day

1. `lib/channels.mjs` lists channels chosen by hand. The cron reads their public YouTube feeds, a few at a time (playlists `UULP` and `UULF`, which leave Shorts out).
2. Once a day the model names channels and searches that fit him, then picks among real videos. It sees titles, channels, dates and first lines only. Each pick is checked with YouTube (`oembed`) before it is shown. `HARD` and `DARK` filter titles.
3. Without AI, the choice is made from his taste alone, so there is always a video.
4. What he pastes from his other AIs (`PROFILE_PROMPT` in `index.html`) is kept in `taste` and summed up into one profile.

`YOUTUBE_API_KEY` is optional: with it, the searches run on the whole of YouTube instead of the list.

## Aim training

`aimcore.js` has no screen and is covered by the tests; `aim.js` draws and listens. The camera turns 0.07° per count at sensitivity 1 and the field of view is 103°, as in Valorant. A level is a speed of aim: `allow()` gives the time for a target from Fitts' law, `stair()` moves the level to about 80% success, `fit()` reads the level of a run from all its tries. `coach()` turns the numbers of the last runs into the one fault that costs the most. Figures, arena and sounds are drawn here: nothing comes from the game. It needs Pointer Lock with `unadjustedMovement` (Chrome, Edge); elsewhere it warns that the system's acceleration is mixed in.

The Saltworks is drawn from `arena/world.bin.gz`, built on the boxes of `level.js`: those boxes alone stop feet and bullets, so the decor never decides a duel. Move a box in `level.js` and the decor must be rebuilt with `arena-src/world.py`, which also bakes the light again (about 25 minutes). `Fight.LEVELS` holds the five levels of the enemies: reaction, turning speed, precision, share of shots at the head, how often they come looking. What a bullet meets is the pose that was on screen (`Body.pose`), head included. Results go in `state.aim.fights`, and `AimCore.report` hands them to Aronai.

## Erasing

`traces()` in `core.js` finds a word in every list of the app, `wipe()` removes it, `lib/erase.mjs` does the same in the tables and in each daily backup. The page asks for a confirmation with the full list. Entries of the private page are only searched after the PIN.

## Develop

Node 22.5+ and Wrangler 4.

```
node test.mjs
echo 'DEV_USER=me@example.com' > .dev.vars     # local identity, ignored outside localhost
npx wrangler dev
```

## Deploy

A push to `aronastan` deploys automatically (Workers Builds). By hand: `npx wrangler deploy`. Tables create themselves on the first call.

- `YOUTUBE_API_KEY`: optional secret, see “Video of the day”.
- AI keys, all optional secrets. Without any, Workers AI does the work alone.
  - `GROQ_API_KEY`: fast. Free plan in December 2026: 100 requests and 200,000 tokens a day **for each model**, 8,000 tokens a minute.
  - `GEMINI_API_KEY` (aistudio.google.com): free, long texts and photos. Google may read and reuse what the free tier receives. `GEMINI_MODEL` replaces `gemini-3.8-flash`.
  - `OPENROUTER_API_KEY` (openrouter.ai): free models, 50 requests a day, 1,000 once $10 of credit has been bought. `OPENROUTER_MODEL` replaces the first free model tried; `openrouter/free` follows.
  - `OPENROUTER_PAID` set to `1`: last resort on the credit of that account (`openai/gpt-oss-120b`), only when everything else is out. Set a spending limit on the key.
- The relay is `lib/model.mjs`: an AI that is out of quota rests until the time it announces (table `meta`, keys `ia:…`), the next one answers in the same request. Calls marked `secret` (Mind page, panic button, video profile) never go to Gemini, and go to OpenRouter only with hosts that keep nothing (`data_collection: deny`). `/api/engines` feeds the card in Advanced settings.
- Workers AI: 10,000 free neurons a day **for the whole Cloudflare account**, so Metanoia and Aronastan share them. `READ_PER_DAY` (260) limits how many document parts are read per day.
- `ACCESS_TEAM` and `ACCESS_AUD` name the Cloudflare Access application that protects the Worker. If it is recreated, update `ACCESS_AUD`, otherwise the API answers 401. Only members of the Cloudflare account can sign in. `/api/w/*` is public for widgets: a random 256-bit link gives read-only access.

## Data

Each device keeps a local copy, merged item by item. The server keeps one version a day for 30 days. Groq and Workers AI receive the question, the useful weeks of the schedule, open to-dos, topics, the lessons and the files added. Turning AI off in Settings stops it. Limit: 10 AI requests a minute.
