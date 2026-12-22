# UML diagrams

All diagrams are written in [Mermaid](https://mermaid.js.org/) and render directly on GitHub.
To export an image, paste a block into <https://mermaid.live>. They mirror the real source files
(file paths are given under each diagram).

## 1. Class diagram (the three design patterns)

```mermaid
classDiagram
  direction LR

  %% ---------------- SINGLETON ----------------
  class DatabaseConnectionManager {
    -static instance : DatabaseConnectionManager
    -static constructed : number
    -db : SQLite handle
    -meta : instanceId, createdAt, accessCount
    -constructor(token, dbPath)
    +static getInstance(dbPath) DatabaseConnectionManager
    +prepare(sql) Statement
    +exec(sql)
    +runInTransaction(fn)
    +getInfo()
  }
  DatabaseConnectionManager --> DatabaseConnectionManager : unique instance
  class Models {
    UserModel
    CustomerModel
    AccountModel
    TransactionModel
    EventModel
    NotificationModel
  }
  Models ..> DatabaseConnectionManager : getInstance()

  %% ---------------- ADAPTER ----------------
  class PaymentGateway {
    <<interface - Target>>
    +process(request) PaymentResult
  }
  class PaymentAdapter {
    <<Adapter>>
    -adaptee : LegacyBankSwitch
    +process(request) PaymentResult
    +toLegacyMessage(request)
    +fromLegacyResponse(response)
  }
  class LegacyBankSwitch {
    <<Adaptee - external service>>
    +submitOperation(OP_CODE, SRC_ACCT, DST_ACCT, AMT_MINOR, ...) RESP_CODE
  }
  class BankService {
    -gateway : PaymentGateway
    +deposit(actor, data)
    +withdraw(actor, data)
    +transfer(actor, data)
  }
  PaymentGateway <|.. PaymentAdapter
  PaymentAdapter o--> LegacyBankSwitch : adapts
  BankService --> PaymentGateway : uses only the interface

  %% ---------------- OBSERVER ----------------
  class Observer {
    <<interface>>
    +update(event, notification) boolean
  }
  class UserObserver {
    +userId
    -notificationService
    +update(event, notification) boolean
    +getNotifications()
  }
  class EventSubject {
    <<Subject>>
    +event
    -observers : Map userId to Observer
    +attach(observer)
    +detach(userId)
    +isAttached(userId)
    +getObservers()
    +setState(patch)
    +notifyObservers(notification)
  }
  class EventService {
    -subjects : Map eventId to EventSubject
    +getSubject(eventId)
    +subscribe(eventId, userId)
    +unsubscribe(eventId, userId)
    +create(adminId, data)
    +update(id, data)
    +remove(id)
    +checkUpcomingEvents(asOf)
  }
  class NotificationService {
    +create(data) boolean
    +listForUser(userId)
    +markRead(id, userId)
    +markAllRead(userId)
    +unreadCount(userId)
  }
  class EventChecker {
    <<scheduled job, node-cron>>
    +runEventCheck()
  }
  Observer <|.. UserObserver
  EventSubject o--> "0..*" Observer : observers
  UserObserver --> NotificationService : stores notifications
  EventService --> "1..*" EventSubject : one per event
  EventService --> NotificationService
  EventChecker ..> EventService : checkUpcomingEvents()
```

Source files:

| Pattern | Files |
|---|---|
| Singleton | `backend/src/patterns/singleton/DatabaseConnectionManager.js` |
| Adapter | `backend/src/patterns/adapter/PaymentGateway.js`, `PaymentAdapter.js`, `LegacyBankSwitch.js` + `services/BankService.js` |
| Observer | `backend/src/patterns/observer/Observer.js`, `EventSubject.js`, `UserObserver.js` + `services/EventService.js`, `services/NotificationService.js`, `jobs/eventChecker.js` |

## 2. Sequence diagram: notification for "Ramadan" (Observer)

```mermaid
sequenceDiagram
  participant Job as EventChecker (cron)
  participant ES as EventService
  participant S as EventSubject "Ramadan"
  participant O as UserObserver (subscribers only)
  participant NS as NotificationService
  participant DB as SQLite

  Job->>ES: checkUpcomingEvents(today)
  ES->>S: getSubject(eventId)
  Note over ES,S: days until start = 7, threshold 7 reached
  ES->>S: notifyObservers({type: reminder, daysBefore: 7})
  loop each subscribed user
    S->>O: update(event, notification)
    O->>NS: create(userId, eventId, ...)
    NS->>DB: INSERT OR IGNORE (unique index blocks duplicates)
  end
  Note over S: Users who did not subscribe have no observer here, so nothing is sent
```

## 3. Sequence diagram: transfer through the Adapter

```mermaid
sequenceDiagram
  participant C as TransactionController
  participant B as BankService
  participant A as PaymentAdapter
  participant L as LegacyBankSwitch
  participant DB as SQLite (via Singleton)

  C->>B: transfer(actor, {from, toNumber, amount})
  B->>DB: BEGIN IMMEDIATE, load + validate accounts
  B->>A: process({type: transfer, amount: 12.50, ...})
  A->>L: submitOperation({OP_CODE: TRF, AMT_MINOR: 1250, ...})
  L-->>A: {RESP_CODE: 00, AUTH_ID}
  A-->>B: {success: true, gatewayReference}
  B->>DB: debit, credit, insert transaction, COMMIT
  B-->>C: transaction
```

## 4. Use case diagram

```mermaid
flowchart LR
  Admin([Administrator])
  User([Customer / User])

  subgraph System[Bank Management System]
    direction TB
    UC1(Sign in / out)
    UC2(Manage profile)
    UC3(Manage users)
    UC4(Manage customers)
    UC5(Manage bank accounts)
    UC6(Deposit, withdraw, transfer)
    UC7(View transaction history)
    UC8(Monitor all transactions)
    UC9(Create / update / delete events)
    UC10(View event subscribers)
    UC11(Browse events)
    UC12(Subscribe / unsubscribe to events)
    UC13(Read notifications)
    UC14(View dashboard)
    UC15(Receive automatic event reminders)
  end

  Admin --- UC1 & UC2 & UC3 & UC4 & UC5 & UC6 & UC8 & UC9 & UC10 & UC14
  User --- UC1 & UC2 & UC6 & UC7 & UC11 & UC12 & UC13 & UC14 & UC15
  UC15 -. triggered by scheduled job .-> UC9
```

## 5. Entity relationship diagram

```mermaid
erDiagram
  USERS ||--o| CUSTOMERS : "has profile"
  CUSTOMERS ||--o{ ACCOUNTS : owns
  ACCOUNTS ||--o{ TRANSACTIONS : "from_account"
  ACCOUNTS ||--o{ TRANSACTIONS : "to_account"
  USERS ||--o{ TRANSACTIONS : created_by
  USERS ||--o{ EVENT_SUBSCRIPTIONS : subscribes
  EVENTS ||--o{ EVENT_SUBSCRIPTIONS : "has subscribers"
  USERS ||--o{ NOTIFICATIONS : receives
  EVENTS ||--o{ NOTIFICATIONS : "triggers"
  USERS ||--o{ EVENTS : "created_by (admin)"

  USERS {
    int id PK
    text username UK
    text password_hash
    text role "admin | user"
    text full_name
    text email
    int is_active
  }
  CUSTOMERS {
    int id PK
    int user_id FK, UK
    text full_name
    text email UK
    text phone
    text address
  }
  ACCOUNTS {
    int id PK
    text account_number UK
    int customer_id FK
    text type "savings | current"
    real balance "CHECK >= 0"
    int is_active
  }
  TRANSACTIONS {
    int id PK
    text reference UK
    text type "deposit | withdrawal | transfer"
    int from_account_id FK
    int to_account_id FK
    real amount "CHECK > 0"
    text status "completed | failed"
    text gateway_ref
    text failure_reason
    int created_by FK
  }
  EVENTS {
    int id PK
    text name
    text description
    text start_date
    text notify_days "e.g. 7,3"
    text status "upcoming | started"
    int created_by FK
  }
  EVENT_SUBSCRIPTIONS {
    int id PK
    int event_id FK
    int user_id FK
  }
  NOTIFICATIONS {
    int id PK
    int user_id FK
    int event_id FK
    text type "reminder | update | started | cancelled"
    int days_before
    text title
    text message
    text dedupe_key "unique per user+event"
    int is_read
  }
  REVOKED_TOKENS {
    text jti PK
    int expires_at
  }
```

Constraints worth noting: `UNIQUE(event_id, user_id)` on `event_subscriptions` (no duplicate subscription) and the
partial unique index `(user_id, event_id, dedupe_key)` on `notifications` (a scheduled notification exists only once).
