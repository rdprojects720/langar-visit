# Langar Visit Management

React (Vite) frontend on **Firebase Hosting** · Node/Express API · **MongoDB Atlas** (free M0 cluster).

```
Browser (Firebase Hosting)  ──HTTPS──▶  API (Express, free host e.g. Render)  ──▶  MongoDB Atlas M0
```

Firestore and Firebase Auth are no longer used, so there are **no read quotas**. Login is handled by the API
(Badge ID or email + password, 30-day token), all business rules and transactions run on the server.

```
langar-app/
├─ client/      React app (api.js talks to the API; no database code in the browser)
├─ server/      Express + MongoDB API
│  └─ src/routes/   auth, admin, master, sewadars, entries, kitchen, dashboard (+reports)
├─ firebase.json    Hosting only
└─ render.yaml      optional one-click API deploy
```

## Roles
| Role | Created by | Can do |
|---|---|---|
| **Admin** | created automatically on the API's first start | Create Satsang Centers + their Incharge login, Departments, cross-center overview |
| **Incharge** | Admin | Everything in own center: Kadhavs, Plots, Boilers, Trolleys, Programmes, Sewadars + permissions |
| **Sewadar** | Incharge | Entries / views per module (`none / view / entry`), permanent or temporary |

First password = **Badge ID**; the app forces a new password at first login.
**Forgot password:** Incharge (or Admin) taps the key icon next to the person. Their password goes back to the Badge ID and they must choose a new one. (No e-mail or SMS is needed.)

---

## Set it up (about 20 minutes)

### 1. MongoDB Atlas (free)
1. https://cloud.mongodb.com → create a free **M0** cluster (pick the region nearest your users, e.g. Mumbai).
2. **Database Access** → add a database user (username + password).
3. **Network Access** → *Add IP address* → **Allow access from anywhere** (`0.0.0.0/0`). Free hosts have no fixed IP, so this is needed; the password protects it.
4. **Database → Connect → Drivers** → copy the connection string and put your password in it. If the password has symbols such as `@ # /`, URL-encode them.

You do **not** create collections or indexes: the API creates them on start.

### 2. Run the API
Local test:
```bash
cd server
cp .env.example .env        # fill MONGODB_URI, JWT_SECRET, CLIENT_ORIGIN
npm install
npm run dev                 # http://localhost:8080  (check /health)
```
Free hosting on **Render** (no card needed):
1. Push this repo to GitHub → Render → *New → Web Service* → pick the repo.
2. Root Directory `server` · Build `npm install` · Start `npm start` · Instance type **Free**.
3. Environment variables (same names as `server/.env.example`):
   `MONGODB_URI`, `MONGODB_DB=langar`, `JWT_SECRET` (long random string), `CLIENT_ORIGIN` (your Firebase URLs, comma separated), `ADMIN_BADGE_ID`, optional `ADMIN_PASSWORD`.
4. Deploy. Open `https://YOUR-API.onrender.com/health`, it must say `"database":"connected"`.

On the very first start the API creates the Admin (`ADMIN_BADGE_ID`, default `ADMIN001`). If `ADMIN_PASSWORD` is empty the first password is the Badge ID.
**Log in and change it straight away**; until then anyone who knows the Badge ID could sign in. Setting `ADMIN_PASSWORD` avoids that window.

> **Free-tier sleep:** Render's free service sleeps after ~15 min without traffic and takes up to about a minute to wake. The app starts waking it as soon as the login page opens, and shows a "server is waking up" note. To avoid it during a visit, add a free pinger (UptimeRobot / cron-job.org) that opens `https://YOUR-API.onrender.com/health` every 10 minutes.
> Any host that runs Node 20+ works the same way (Railway, Koyeb, Fly.io, a small VPS). Google Cloud Run needs a billing account.

### 3. Deploy the frontend to Firebase Hosting
```bash
cd client
# edit .env.production:  VITE_API_URL=https://YOUR-API.onrender.com   (no trailing slash)
npm install
npm run build
cd ..
firebase deploy --only hosting
```
Then make sure `CLIENT_ORIGIN` on the API contains your Hosting address(es), e.g.
`https://langar-visit.web.app,https://langar-visit.firebaseapp.com` (change the project id in `.firebaserc` if needed).

Log in as the Admin → create a Center + Incharge → log in as the Incharge → Setup (programme, kadhavs, plots, boilers, trolleys, sewadars).

---

## How the flow works
- Every entry stores **Meal type**, current **Programme**, user and time. A `requestId` makes every save retry-safe (double-tap never duplicates).
- **Atta/Parsada:** receive atta → send for ghan → ghan made → pack parsada into Box/Trolley → each packed unit becomes a **Ready to Send** container.
- **Kadhav:** pick kadhav (busy ones disabled), Dal/Sabji, Kg → *Cooking done* → fill N containers → **Ready to Send**.
- **Boiler:** cook rice → *Cooking done* → fill Rice Trolleys → **Ready to Send**.
- **Dispatch:** pick plot → tick ready containers → Send. Move between plots, return, close.
- **Undo:** Incharge any entry; Sewadar own entries within 30 minutes. Refused if later steps depend on it.
- **Dashboard / Reports / Records**, themes, programme picker, Excel import: unchanged.

## What changed compared with the Firestore version
- All logic moved from the browser to `server/src` (the browser can no longer bypass stock/capacity/permission checks).
- Every create/undo is one **MongoDB transaction**: counts, container states and the entry itself change together, and two people acting at once are handled safely (verified by the test suite below).
- Container numbers (`Parsada Box #3`) come from a counter, so a number is never reused after an undo; they restart after *Clear programme*.
- Sewadar permissions no longer silently inherit Parsada from Atta; each section is set explicitly.
- Reports with "All programmes" were labelled with the current programme's name; fixed.

## Tests
`server/test/e2e.mjs` runs 128 checks (login/roles, every entry type, undo rules, concurrency, clear programme, reports).
It needs a MongoDB **replica set** (Atlas always is) and an empty test database:
```bash
cd server && MONGODB_URI=... MONGODB_DB=langar_test JWT_SECRET=... PORT=8099 node src/index.js &
node test/e2e.mjs
```

## Atlas M0 limits (fine for this app)
512 MB storage, ~100 operations/second, 500 connections, no read quota. A programme with thousands of entries is a few MB.
Atlas M0 has no automatic backups: use *Database → Collections → Export* (or `mongodump`) before big events.
