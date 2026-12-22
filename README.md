# Harbor Bank - Bank Management System

Academic Object-Oriented Design project (MCLDP, TP01). A complete web application (React + Express + SQLite) that
demonstrates three design patterns in a real, working workflow:

| Pattern | Where it is used |
|---|---|
| **Singleton** | `DatabaseConnectionManager`: one shared manager for the whole backend process |
| **Observer** | Event subscriptions: only subscribers of an event are notified when it approaches or changes |
| **Adapter** | `PaymentAdapter`: the bank talks to an external payment service through its own interface |

> Simulation only. No real bank or real money is involved.

## 1. Quick start

Requirements: **Node.js 20 or newer** (tested on 22).

```bash
# 1) install everything
npm run install:all

# 2) run the tests (optional but recommended)
npm test

# 3a) development: two terminals
npm run backend        # API on http://localhost:4000 (creates + seeds the SQLite database on first start)
npm run frontend       # React on http://localhost:5173  <- open this one

# 3b) or single-server mode
npm run build          # builds the React app
npm run backend        # now http://localhost:4000 serves the API AND the website
```

Demo accounts (created automatically on the first start):

| Role | Username | Password |
|---|---|---|
| Administrator | `admin` | `Admin@123` |
| Customer | `alice`, `bob`, `carol` | `User@123` |

`backend/.npmrc` sets `ignore-scripts=true` on purpose: `better-sqlite3` ships prebuilt binaries for Windows, macOS and
Linux, so no C++ compiler or Python is needed. If `npm install` ever complains about `node-gyp`, make sure that file exists.

Reset the demo data at any time with `npm run seed`. Environment variables (all optional): `PORT`, `DB_PATH`,
`JWT_SECRET`, `EVENT_CHECK_CRON`.

## 2. Project structure

```
backend/src
  config/            settings
  database/          schema.js (SQLite tables, constraints, indexes), seed.js (demo data)
  patterns/
    singleton/       DatabaseConnectionManager.js
    adapter/         PaymentGateway.js (target), PaymentAdapter.js, LegacyBankSwitch.js (adaptee)
    observer/        Observer.js, EventSubject.js, UserObserver.js
  models/            SQL access (parameterised queries) - always through the Singleton
  services/          business rules (BankService, EventService, NotificationService, AuthService, ...)
  controllers/       thin HTTP handlers
  routes/            URL -> controller, with authentication / role middleware
  middleware/        JWT authentication, role check, error handler, login rate limit
  jobs/              eventChecker.js (node-cron scheduled job)
  utils/             validators, errors
  container.js       builds the services and wires the patterns
backend/tests/       32 automated tests
frontend/src
  components/ pages/ services/ hooks/ styles/
docs/                UML.md (class, sequence, use case, ER diagrams), TEST_RESULTS.md
```

## 3. The three design patterns

### 3.1 Singleton - `DatabaseConnectionManager`

*Professor's scenario:* the first user to reach the application makes the backend create the database connection
manager; every later user reuses it; the database is shared by all users.

*Implementation* (`patterns/singleton/DatabaseConnectionManager.js`):
- The instance is stored in a **private static field** (`#instance`).
- The constructor needs a private `Symbol` token that only `getInstance()` has, so `new DatabaseConnectionManager()`
  throws. Accidental second instances are impossible.
- `getInstance()` creates the instance the first time (at server boot, i.e. when the first request path needs the
  database) and returns the same object afterwards. It increments `accessCount` so reuse can be observed.
- Every model gets the database through `models/db.js`, which calls `getInstance()`. No other file opens SQLite.
- The manager opens SQLite with WAL mode, `foreign_keys = ON` and a busy timeout, creates the schema, and offers
  `prepare()` (parameterised statements) and `runInTransaction()` (immediate transactions for critical operations).

*Proof in the running app:* the admin dashboard has a "Database connection manager" card (API: `GET /api/system/singleton`).
Log in with several users and refresh: the **instance id stays identical**, **constructor calls = 1**, and **accesses** keep growing.

**Important precision.** The Singleton guarantees **one `DatabaseConnectionManager` instance per backend process**.
It does **not** mean one physical connection shared by "all users in the world", and it would not span several server
processes (each process would have its own manager). Inside the process all requests share that one manager, and SQLite
itself serialises writers on the one database file, which is what keeps data consistent.

*Controlled access:* users never touch the database. They call the API; JWT authentication + role middleware decide
what is allowed (admins manage users, customers, accounts, events; customers see only their own data); all SQL is
parameterised; deposits, withdrawals and transfers run inside one `BEGIN IMMEDIATE` transaction, so concurrent requests
cannot overdraw an account (tested with 10 parallel withdrawals).

### 3.2 Observer - event subscriptions and notifications

*Professor's scenario:* the admin creates "Ramadan" with a start date; users subscribe; seven days before, **only** the
subscribers are notified; the same logic works for any event.

| Role in the pattern | Class |
|---|---|
| Observer (interface) | `Observer` - `update(event, notification)` |
| Concrete observer | `UserObserver` - one per subscribed user, builds and **stores** the notification |
| Subject | `EventSubject` - one per event; `attach`, `detach`, `notifyObservers` |
| Application logic | `EventService` - keeps the `eventId -> EventSubject` registry in sync with the database |
| Storage / delivery | `NotificationService` + `notifications` table |
| Trigger | `jobs/eventChecker.js` (node-cron, every hour and once at start-up) |

Flow: a user subscribes -> a row is saved in `event_subscriptions` **and** a `UserObserver` is attached to that event's
`EventSubject`. The scheduled job calls `EventService.checkUpcomingEvents()`; for each upcoming event it computes the days
left and, when a configured threshold (e.g. `7,3`) is reached, calls `subject.notifyObservers(...)`. Because each subject
only holds *its own* observers, users who did not subscribe can never be notified. Other triggers use the same mechanism:
an admin **update** of the name/date/description (`update` notification), the **start** of the event (status becomes
`started`), and **deletion** (`cancelled`).

*No duplicates:* every scheduled notification carries a `dedupe_key` (`start_date|threshold`) and the database has a unique
index on `(user_id, event_id, dedupe_key)` with `INSERT OR IGNORE`. Running the job ten times sends it once. If the admin moves
the date, the key changes and the new reminders are allowed. If a threshold was missed (server down), the tightest reached
threshold is sent at the next check.

*Persistence:* subscriptions and notifications are real database records; after a restart the subjects are rebuilt from
`event_subscriptions`. Nothing is hard-coded or faked.

*Demo in 1 minute:* sign in as `alice`, open **Available events**, see that she is subscribed to *Platform Maintenance*
(7 days away) and *Ramadan*, then open **Notifications**: the maintenance reminder is already there; bob (subscribed only
to Ramadan) has none. As admin, open **Manage events**, pick a future date in "Automatic notification check" (for
example 4 days before Ramadan, `2027-02-04`) and click **Run check now** to see the Ramadan reminder reach only its subscribers.

### 3.3 Adapter - `PaymentAdapter`

*Problem:* the bank speaks one language (`process({type, fromAccountNumber, amount: 12.5, ...}) -> {success, message}`) but the
external payment switch speaks another (`submitOperation({OP_CODE:'TRF', SRC_ACCT, AMT_MINOR:1250, ...}) -> {RESP_CODE:'00'}`).

*Solution:*
- `PaymentGateway` is the **target** interface the application depends on.
- `LegacyBankSwitch` is the **adaptee** (simulated external service, different method names, units and codes).
- `PaymentAdapter` implements `PaymentGateway`, **translates the request** (type -> operation code, euros -> minor units,
  field names) and **the response** (`RESP_CODE '00'` -> `success: true`, other codes -> a readable refusal).
- `BankService` receives a `PaymentGateway` and never imports `LegacyBankSwitch` (a test checks this). Deposits, withdrawals
  and transfers all go through the adapter; swapping the external service only requires a new adapter.

If the service refuses an operation (for example more than 10,000.00 in one operation), the transaction is stored as
`failed`, **no balance changes**, and the user sees the reason. Try a deposit of 20,000 to see it.

## 4. Features

Authentication (hashed passwords with bcrypt, JWT, real logout by token revocation, login rate limit), registration,
profile and password change; customers CRUD (admin); users management (admin); savings/current accounts with
activate/deactivate; deposit, withdrawal, transfer and filtered history; dashboard per role (customers, accounts,
transactions, deposited, withdrawn, recent transactions, upcoming events, notification statistics); events
management, subscriptions, notification center (read / read all); responsive UI for desktop and mobile.

## 5. API overview

All routes are under `/api` and need `Authorization: Bearer <token>` except `health`, `auth/login`, `auth/register`.

| Area | Routes |
|---|---|
| Auth | `POST /auth/login`, `POST /auth/register`, `POST /auth/logout`, `GET /auth/me`, `PUT /auth/profile`, `PUT /auth/password` |
| Users (admin) | `GET/POST /users`, `PUT/DELETE /users/:id` |
| Customers (admin) | `GET/POST /customers`, `GET/PUT/DELETE /customers/:id` |
| Accounts | `GET/POST /accounts`, `GET /accounts/:id`, `PATCH /accounts/:id/status` (admin) |
| Transactions | `GET /transactions`, `POST /transactions/deposit|withdraw|transfer`, `GET /transactions/:id` |
| Events | `GET /events`, `GET /events/:id`, `POST/PUT/DELETE` (admin), `GET /events/:id/subscribers` (admin), `POST/DELETE /events/:id/subscribe`, `GET /events/my/subscriptions`, `POST /events/check` (admin) |
| Notifications | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `POST /notifications/read-all` |
| Other | `GET /dashboard`, `GET /system/singleton` (admin), `GET /health` |

## 6. Database (SQLite)

Tables: `users`, `customers`, `accounts`, `transactions`, `events`, `event_subscriptions`, `notifications`, `revoked_tokens`
(the admin is a `users` row with `role = 'admin'`). Primary/foreign keys, `CHECK` constraints (balance >= 0, amount > 0,
valid transaction shapes), unique constraints and indexes are in `backend/src/database/schema.js`. ER diagram: `docs/UML.md`.

## 7. UML and tests

- UML class, sequence, use case and ER diagrams: [`docs/UML.md`](docs/UML.md) (Mermaid, rendered by GitHub).
- Test scenarios and results (32/32 passing): [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md). Run them with `npm test`.

## 8. Publishing on GitHub

```bash
git init && git add . && git commit -m "Bank Management System"
git branch -M main
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```
`node_modules`, build output and the local database are ignored by `.gitignore`. Make the repository **public**, or add
your professor as a collaborator (Settings -> Collaborators) if it is private.
