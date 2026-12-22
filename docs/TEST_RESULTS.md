# Test scenarios and results

Run with `npm test` (Node's built-in test runner, real HTTP calls against the Express app, in-memory SQLite).
Last run: **32 tests, 32 passed, 0 failed.**

| # | Scenario | Result |
|---|---|---|
| 1 | Adapter: is a PaymentGateway and translates request to the legacy format | pass |
| 2 | Adapter: translates legacy responses (approved and declined) | pass |
| 3 | Adapter: BankService only talks to the injected gateway (spy) | pass |
| 4 | Adapter in the real workflow: transfer succeeds through the adapter | pass |
| 5 | Adapter: a refused operation is stored as failed and does not move money | pass |
| 6 | Adapter: legacy switch is never imported by the banking service | pass |
| 7 | Customers: admin creates, lists, updates, views and deletes | pass |
| 8 | Accounts: admin creates for a customer, user opens own, owner isolation | pass |
| 9 | Deposit: positive amounts only, owner only | pass |
| 10 | Withdrawal: cannot exceed the balance | pass |
| 11 | Transfer: validations, atomicity and balances | pass |
| 12 | Concurrency: parallel withdrawals never overdraw the account | pass |
| 13 | History + balance consistency: ledger sums match balances; users only see their own | pass |
| 14 | Dashboard: admin totals and user view differ by role | pass |
| 15 | Profile: update and change password | pass |
| 16 | Observer classes: UserObserver is an Observer, subject keeps its own list | pass |
| 17 | Admin creates events (validation included); users cannot | pass |
| 18 | Users browse, subscribe, cannot subscribe twice, and unsubscribe | pass |
| 19 | 7-day threshold: ONLY subscribers of Ramadan are notified; nobody else | pass |
| 20 | Duplicate scheduled notifications are prevented | pass |
| 21 | Second threshold (3 days) fires once when the date approaches; simulated date | pass |
| 22 | Start date reached: status becomes started and subscribers are told once | pass |
| 23 | Event update notifies only that event subscribers | pass |
| 24 | Notifications are persisted, owned by the user, and can be marked as read | pass |
| 25 | Subscriptions survive a restart: subjects are rebuilt from the database | pass |
| 26 | Deleting an event notifies its subscribers and keeps their notification | pass |
| 27 | Singleton: constructor cannot be called directly | pass |
| 28 | Singleton: first initialization creates the instance, later calls reuse it | pass |
| 29 | Singleton: many users/requests share the same instance and database | pass |
| 30 | Access control: unauthenticated and regular users cannot run admin operations | pass |
| 31 | Auth: wrong password rejected, logout revokes the token, passwords are hashed | pass |
| 32 | Security: SQL injection strings are treated as plain data | pass |

## What each group proves

**Singleton** (`tests/singleton.test.js`): the constructor cannot be called directly; the first `getInstance()` creates the
instance and later calls return the same object; two different users hitting the API leave `constructorCalls = 1` and the
same `instanceId` (`GET /api/system/singleton`), while `accessCount` grows; both users' data lives in the same database;
a regular user gets `403` on every admin route and anonymous calls get `401`.

**Observer** (`tests/observer.test.js`): an admin creates events; users subscribe/unsubscribe; at 7 days only the Ramadan
subscriber is notified (an unsubscribed user and a subscriber of another event get nothing); running the check twice never
duplicates; the 3-day threshold fires once; reaching the start date sets the status to `started` and notifies once;
updating an event notifies only its subscribers; notifications are persisted, owned by their user, can be marked as read;
subjects are rebuilt from the database after a restart; deleting an event notifies subscribers and keeps their message.

**Adapter** (`tests/adapter.test.js`): `PaymentAdapter` is a `PaymentGateway`; it converts a standard request into the legacy
message (e.g. `12.5` -> `AMT_MINOR 1250`, `transfer` -> `TRF`) and the legacy response back; `BankService` calls only the
injected gateway (spy test); a real transfer goes through the adapter; an operation above the limit is refused by the
external service, stored as a `failed` transaction and moves no money.

**Banking** (`tests/banking.test.js`): customer CRUD, account creation and ownership isolation, deposit/withdrawal rules,
transfer validation and atomicity, 10 parallel withdrawals can never overdraw the account, and the ledger of completed
transactions equals every account balance.
