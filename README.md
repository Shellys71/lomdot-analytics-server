# Lomdot analytics server

Receives lomda data from Moodle and learner hierarchy from the main app, and saves it to MongoDB for analysis in Tableau.

```
Moodle ──(attempts, answers, lomdot)──┐
                                      ├──► this server ──► MongoDB ──► Tableau
Main app ──(users + hierarchy)────────┘
```

An **entry** (כניסה) is one Moodle attempt. A learner who resumes stays in the same attempt. A learner who finishes and comes back starts a new attempt. This depends on the Moodle settings Force new attempt = "When previous attempt completed, passed or failed" and Number of attempts = Unlimited.

## Requirements

- Node.js 20 or later
- MongoDB 6 or later

## Setup

```bash
npm install
cp .env.example .env     # then fill in MONGO_URI and API_KEYS
npm run build
npm start
```

For development with auto-reload: `npm run dev`.

**Closed network:** run `npm ci` on a machine with access to the npm registry (or an internal mirror) and copy the folder, including `node_modules`, to the server. Set `MONGOMS_DISABLE_POSTINSTALL=1` during install to skip the test MongoDB download.

### Settings (`.env`)

| Setting | Required | Default | Meaning |
|---|---|---|---|
| `MONGO_URI` | yes | | MongoDB connection string, including the database name |
| `API_KEYS` | yes | | Allowed keys, comma-separated, at least 16 characters each. Give Moodle and the main app a key each. |
| `PORT` | no | `3000` | Port to listen on |
| `MAX_BATCH_SIZE` | no | `1000` | Most records in one request |
| `BODY_LIMIT` | no | `5mb` | Largest request body |

Generate a key: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

The server refuses to start if a setting is missing or invalid, and lists every problem.

## API

Every `/api/v1` request needs the header `x-api-key: <key>` and `Content-Type: application/json`.

A body can be one record, an array of records, or `{ "items": [ ... ] }`.

| Method | Path | Sent by | Key (same key = same record) |
|---|---|---|---|
| `POST` | `/api/v1/attempts` | Moodle | `userId` + `lomdaId` + `attempt` |
| `POST` | `/api/v1/answers` | Moodle | `userId` + `lomdaId` + `attempt` + `index` |
| `POST` | `/api/v1/lomdot` | Moodle | `lomdaId` |
| `POST` | `/api/v1/users` | Main app | `userId` |
| `GET` | `/api/health` | Anyone (no key) | 200 when the database is connected, 503 otherwise |

### Rules

- **Sending a record again is safe.** It updates the stored record, never duplicates it, so senders can retry freely.
- **Late, older attempt updates are skipped.** An attempt update with an earlier `lastActivityAt` than the stored one is ignored and counted in `ignoredStale`.
- **A batch is all-or-nothing on validation.** If any record is invalid, nothing is saved and the response lists each bad record by position.
- **An empty grade stays empty.** `score` missing or `""` is stored as `null` (ungraded lomda). A real `0` stays `0`.
- **Times** may be ISO text (`2026-12-10T08:00:00Z`) or Unix timestamps in seconds (as Moodle stores them) or milliseconds.
- **Durations** may be seconds (`1530`) or a SCORM timespan (`0000:25:30.50`).
- **IDs** may be numbers or text. They are stored as text.

### Attempt

```json
{
  "userId": "1234",
  "lomdaId": "57",
  "attempt": 2,
  "startedAt": 1765353600,
  "lastActivityAt": 1765354200,
  "totalTimeSec": "0000:25:30.50",
  "status": "passed",
  "score": "85",
  "lastLocation": "p05-quiz"
}
```

| Field | Required | Meaning |
|---|---|---|
| `userId` | yes | `cmi.core.student_id`, same key as in the users data |
| `lomdaId` | yes | Moodle activity ID (course module) |
| `attempt` | yes | Attempt number, 1 or more |
| `startedAt` | no | First launch of the attempt (זמן כניסה) |
| `lastActivityAt` | yes | Last time Moodle saved data in the attempt (זמן יציאה). Newer wins. |
| `totalTimeSec` | no | `cmi.core.total_time` (משך זמן שימוש) |
| `status` | yes | `incomplete`, `completed`, `passed`, `failed`, `browsed` or `not attempted` |
| `score` | no | `cmi.core.score.raw`, 0–100 (ציון) |
| `lastLocation` | no | `cmi.core.lesson_location`, where the learner stopped |

### Answer

```json
{ "userId": "1234", "lomdaId": "57", "attempt": 2, "index": 0,
  "questionId": "q01", "type": "choice", "response": "b", "result": "wrong",
  "answeredAt": 1765353900 }
```

`index` is the `n` in `cmi.interactions.n`. Optional: `type`, `response`, `result`, `answeredAt`.

### Lomda

```json
{ "lomdaId": "57", "lomdaName": "עזרה ראשונה – יסודות", "packageName": "lomda-first-aid-basics",
  "revision": 3, "moodleCourseId": "12", "moodleCourseName": "קורס מדריכים",
  "uploadedAt": "2026-11-01", "deployedAt": "2026-11-15" }
```

Required: `lomdaId`, `lomdaName`, `moodleCourseId`.

### User

```json
{ "userId": "1234", "unit": "יחידה א", "section": "מדור 1", "course": "קורס 10", "branch": "ענף ב" }
```

`unit` = יחידה, `section` = מדור, `course` = קורס, `branch` = ענף. Any other field (names, emails) is dropped.

### Responses

| Status | When | Body |
|---|---|---|
| 200 | Saved | `{ "received": 2, "saved": 2, "ignoredStale": 0 }` (users also return `attemptsBackfilled`) |
| 400 | Invalid record, invalid JSON, empty body | `{ "error": "...", "errors": [{ "index": 1, "issues": [{ "field": "score", "message": "..." }] }] }` |
| 401 | Missing or wrong API key | `{ "error": "..." }` |
| 413 | Too many records or body too large | `{ "error": "..." }` |
| 500 | Server error (safe to retry) | `{ "error": "Internal server error" }` |

Example:

```bash
curl -X POST http://localhost:3000/api/v1/attempts \
  -H "x-api-key: $KEY" -H "Content-Type: application/json" \
  -d '{"userId":"1234","lomdaId":"57","attempt":1,"lastActivityAt":1765354200,"status":"incomplete"}'
```

## Data in MongoDB

| Collection | One document per | Notes for Tableau |
|---|---|---|
| `attempts` | Learner × lomda × attempt (= entry) | Flat. Carries `unit`, `section`, `course`, `branch` as they were when the attempt was first saved, plus `isFinished` (completed / passed / failed) and `isGraded` (has a grade). |
| `answers` | Answered question | `isCorrect` is true, false or null |
| `lomdot` | Lomda | Join to `attempts` on `lomdaId` for names and dates |
| `users` | Learner | Current hierarchy |

**Hierarchy history:** a new attempt copies the learner's current hierarchy, and later moves don't change it. If an attempt arrives before the main app has sent its learner, the hierarchy is filled in when the learner arrives.

Metrics in Tableau:

- **Entries per lomda:** count of `attempts`
- **Users per lomda:** distinct `userId`
- **Average entries per user:** entries ÷ users
- **Median duration:** median of `totalTimeSec`, leaving out values above the agreed cutoff

## Tests

```bash
npm run typecheck
npm test
```

- `tests/schemas.test.ts` and `tests/api.test.ts` need no database.
- `tests/db.integration.test.ts` needs MongoDB. It uses `MONGO_URI_TEST` if set, for example `MONGO_URI_TEST=mongodb://localhost:27017 npm test`. Otherwise it downloads an in-memory MongoDB, which needs internet the first time. With neither available, it is skipped. It creates and drops its own temporary database.

## Project structure

```
src/
  index.ts             start-up: settings, database, indexes, server
  app.ts               Express app and routes (used by the tests)
  config/              settings and database connection
  middleware/          API key check, errors
  schemas/             validation and clean-up of incoming records
  models/              MongoDB collections and indexes
  services/            saving logic
  routes/              endpoints
tests/
```
