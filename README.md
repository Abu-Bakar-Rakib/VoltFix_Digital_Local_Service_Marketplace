# ⚡ VoltFix — Digital Local Service Marketplace

[![CI Pipeline](https://github.com/Abu-Bakar-Rakib/VoltFix_Digital_Local_Service_Marketplace/actions/workflows/ci.yml/badge.svg)](https://github.com/Abu-Bakar-Rakib/VoltFix_Digital_Local_Service_Marketplace/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Python: >=3.11](https://img.shields.io/badge/Python->=3.11-blue.svg)](https://python.org)
[![Django: 5.2](https://img.shields.io/badge/Django-5.2-green.svg)](https://djangoproject.com)
[![DRF: 3.16](https://img.shields.io/badge/DRF-3.16-red.svg)](https://www.django-rest-framework.org)
[![React: 18](https://img.shields.io/badge/React-18-cyan.svg)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6.svg)](https://www.typescriptlang.org)
[![Admin Panel](https://img.shields.io/badge/Django_Admin-Active-0C4B33.svg)](http://localhost:8000/admin/)

> **VoltFix** is a full-stack **digital local service marketplace** connecting homeowners and businesses with verified local specialists across **17 household & commercial categories** — including electrical, plumbing, AC & HVAC, carpentry, appliance repair, painting, cleaning, pest control, solar/inverter, EV charger installation, and 24/7 emergency handyman services. Built with a **Django 5.2 & Django REST Framework backend** and **React 18 + TypeScript frontend**, it features Haversine geospatial search, interactive Leaflet/Google mapping, atomic double-booking & schedule conflict prevention, provider-managed direct hourly billing vs. fixed open-request quotes, **DB-configurable platform rules (`SystemSettings`: default 10% commission, cash due `7-day` grace + `৳500` auto-suspension, `৳0` min / `৳5,000` daily max Mobile Banking withdrawals with single-pending lock & Admin approval + TrxID)**, **SSLCommerz** Sandbox/Live gateway integration, locked itemized invoicing, real-time chat & calendar-grouped notifications, bilingual **EN/বাংলা** localization (`Noto Sans Bengali`), and role-based administration.

---

## 📋 Table of Contents
1. [Problem Statement](#-problem-statement)
2. [System Architecture](#-system-architecture)
3. [Use Case Diagram](#-use-case-diagram)
4. [Platform Panels (Customer, Service Provider & Admin)](#-platform-panels-customer-service-provider--admin)
5. [Database Schema & ER Diagram](#-database-schema--er-diagram)
6. [Roles & Permissions](#-roles--permissions)
7. [Key Functional Highlights](#-key-functional-highlights)
8. [API Specification](#-api-specification)
9. [Real-Time & Live Sync](#-real-time--live-sync)
10. [Seed Test Accounts & Admin Setup](#-seed-test-accounts--admin-setup)
11. [Architecture & System Diagrams (`diagram/`)](#-architecture--system-diagrams-diagram)
12. [UI & Screenshots Walkthrough](#-ui--screenshots-walkthrough)
13. [Local Development & Setup](#-local-development--setup)
14. [Testing & Quality Assurance](#-testing--quality-assurance)
15. [Security, Privacy & Performance](#-security-privacy--performance)

---

## 🎯 Problem Statement:

Finding reliable, certified household and office repair specialists in emergency and routine situations is plagued by:
- **Unverified Credentials:** Customers risk safety hazards and poor workmanship by hiring unvetted contractors without verified NIDs or trade certifications.
- **Opaque Pricing & Hidden Surcharges:** Absence of upfront labor/parts estimates and binding quotes causes billing disputes.
- **Scheduling Conflicts & Ghosting:** Manual scheduling leads to overlapping bookings, delayed arrivals, and missed emergency windows.
- **Privacy Risks:** Customer contact numbers and home addresses are often leaked before a booking is confirmed or accepted.

**VoltFix solves these challenges** through an end-to-end digital local service marketplace featuring:
1. **Admin NID & License Verification (`PENDING` ➔ `APPROVED` ➔ `REJECTED`)** with optional application photo (initials avatar default) before a service provider can log in or appear in search results.
2. **Geospatial Proximity Search (Bounding-Box + Haversine)** with word-boundary, category-aware matching across all 17 trade categories.
3. **Double-Booking & Schedule Conflict Prevention** using atomic database transactions, interval overlap checks, and a dedicated provider **Confirmed Schedule** for future-day jobs.
4. **Conditional Privacy Masking:** Public profiles and search cards expose area/city only (no documents, email, phone, or exact coordinates). Booking customers and Admins always see the customer's own booking address and contact details, while assigned/candidate providers see street addresses and customer phone numbers masked as `[Protected]` until the booking advances to `ACCEPTED`.
5. **Direct Hourly Billing vs. Bid Quotes, Configurable Commission & Admin-Approved Withdrawals:** Customers pay the agreed quote (or provider-set post-work bill on direct hourly jobs) with zero added customer surcharge; online SSLCommerz payments deduct platform commission automatically (default `10%`, configurable in Admin **System Settings**) and credit the provider's withdrawable online balance, while cash jobs stay in hand and track **Commission Due** (`7-day` / `168h` grace + `৳500` auto-suspension + withdrawal lock). Online Mobile Banking withdrawals (`bKash` / `Nagad` / `Rocket`) enforce configurable rules (`৳0` min, `৳5,000` daily max across `PENDING + COMPLETED`, and single-pending lock) and enter `PENDING` status (funds held) until an Admin approves with a **Payout TrxID** or rejects (returning funds to withdrawable balance).
6. **Per-Booking Chat, Calendar-Day Notifications & Bilingual UX (`EN`/`বাংলা`):** Photo sharing, read receipts, `Today / Yesterday / Date` (`Asia/Dhaka`) notification grouping, and outside-click safe popups.
7. **System-Wide Multi-Turn AI Assistant (`POST /api/chat/assistant`):** Available across Public, Customer, and Service Provider pages (hidden on `/admin` & when `ChatDrawer` is open) with animated floating launcher, mouse/touch drag-to-move with viewport clamping, auto-cycling bilingual welcome/assist teaser bubbles, **English / বাংলা / Banglish** understanding, multi-turn `history` carry-over, sanitized specialist preview cards, live `SystemSettings` rules, Customer booking/invoice lookup, Service Provider live withdraw/due diagnosis, prompt-injection protection, and optional `GEMINI_API_KEY` (`GEMINI_MODEL`) support.

---

## 🏛️ System Architecture

VoltFix is built following strict separation of concerns, high modularity, and layered architectural boundaries:

```mermaid
graph TD
    subgraph Client ["Client Layer (Frontend)"]
        UI["React 18 + Vite (Tailwind CSS)"]
        Router["React Router v6 (Role Protected)"]
        Query["TanStack Query v5 (Caching & Sync)"]
        Forms["React Hook Form + Zod Resolvers"]
        Maps["Leaflet + OpenStreetMap Integration"]
        SocketClient["REST Polling + Socket.io Client Hooks"]
    end

    subgraph Gateway ["Reverse Proxy & Web Server"]
        Nginx["Nginx / Vite Dev Proxy (:80 / :5173)"]
    end

    subgraph API ["Backend Layer (Django 5.2 + Django REST Framework)"]
        Middleware["Security Stack: CORS, Rate-Limit, JWT / Session Auth"]
        RouterLayer["Django REST API Routes (/api/*)"]
        Controllers["Views & Serializers (DRF Validation)"]
        Services["Business Logic (Bookings, Invoices, System Assistant, Payouts)"]
        AdminPortal["Django Admin Portal (/admin/)"]
        Repos["Django ORM / Model Managers"]
        Assistant["VoltFix System Assistant Engine (chat/assistant.py + Optional Gemini)"]
    end

    subgraph Data ["Data & Storage Layer"]
        Database[("Relational Database (SQLite / Relational Schema, 25 Models)")]
        MediaStorage[("Local Validated Media Storage (backend/uploads/)")]
    end

    UI --> Nginx
    Nginx --> Router
    Router --> Query
    Query --> Forms
    Forms --> Maps
    SocketClient --> Nginx

    Nginx --> Middleware
    Middleware --> RouterLayer
    RouterLayer --> Controllers
    Controllers --> Services
    Controllers --> Assistant
    Services --> Repos
    Assistant --> Repos
    AdminPortal --> Repos
    Repos --> Database
    Services --> MediaStorage
```

### Layered Architecture & Repository Structure
- **Backend Apps (`backend/`):** Pure **Django 5.2 + DRF** modular architecture (`accounts`, `electricians`, `bookings`, `invoices`, `chat`, `reviews`) plus core settings/routing/uploads in `backend/voltfix/` (with zero legacy Node/Express/Prisma files).
- **Frontend Modules (`frontend/src/`):** React 18 + TypeScript pages (`pages/`), role-aware components (`components/`), typed Axios API services (`services/`), contexts (`contexts/`), Bangladesh `Asia/Dhaka` (`GMT+6`) date/time utilities (`utils/dateTime.ts`), and bounded numeric input normalization (`utils/numberInput.ts`).
- **Admin & Real-Time Sync:** Built-in Django Admin portal (`:8000/admin/`) alongside React Admin console (`/admin`) and live background REST polling + optional Socket.io channel hooks.

```text
VoltFix/
├── .github/workflows/ci.yml        # GitHub Actions (Django test + Frontend Vite build)
├── backend/                        # Django 5.2 + DRF API & Admin
│   ├── accounts/                   # Custom User, JWT cookies, AuditLog, Admin endpoints, seed_voltfix
│   ├── bookings/                   # Direct/Open bookings, Quotes, Schedule conflict checks
│   ├── chat/                       # Booking chat, file attachments, Multi-turn AI Assistant (assistant.py)
│   ├── electricians/               # Categories (17), Profiles, Geo search, Services, Schedule
│   ├── invoices/                   # Invoices, SSLCommerz gateway, SystemSettings, Payouts, Withdrawals
│   ├── reviews/                    # Reviews, Verification queue, Disputes, Reports
│   ├── voltfix/                    # settings.py, urls.py, uploads.py, throttles/response
│   ├── uploads/                    # Validated user avatars, NIDs, disputes, chat media
│   ├── package.json                # Root workspace scripts wrapping python manage.py (:8000)
│   └── requirements.txt            # Python backend dependencies
├── frontend/                       # React 18 + TypeScript + Tailwind + Vite
│   └── src/
│       ├── components/             # BookingWizard, ChatDrawer, HomeAssistantWidget, InvoiceModal, Wallet, Maps
│       ├── contexts/               # AuthContext, ChatContext, LanguageContext, SocketContext, ThemeContext
│       ├── pages/                  # Home, Search, Customer/Provider/Admin Dashboards, BookingDetail, Settings
│       ├── services/               # Typed Axios REST API modules (/api/*)
│       ├── test/                   # Vitest + React Testing Library suite (20 files / 89 tests)
│       └── utils/                  # dateTime (Asia/Dhaka + Bangla), bookingUtils, geocoding, numberInput
└── diagram/                        # Architecture, ERD, DFD, Use Case & Panel diagrams
```

---

## 🧩 Use Case Diagram

```mermaid
flowchart LR
    Customer(["👤 Customer"])
    Provider(["🔧 Service Provider"])
    Admin(["🛡️ Admin"])

    subgraph Platform ["VoltFix Marketplace Platform"]
        UC1["Register & Sign In (Email + Password, min 8 chars)"]
        UC2["Search 17 Categories, Paginated List & Map"]
        UC3["Book Direct (Hourly) or Post Open Bid Request"]
        UC4["Track Scheduled Status / Route Preview & Work Timer"]
        UC5["Review & Pay Final Invoice (Online / Cash)"]
        UC6["Real-Time Chat & Read-Only History"]
        UC7["Rate, Review & File Disputes"]
        UC8["View Previous Activity & Saved Specialists"]

        UC9["Apply with Category, Skills, NID & Optional Photo"]
        UC10["Sign In (Email + Password + NID after Approval)"]
        UC11["Manage Confirmed Schedule (Future) & Job Map"]
        UC12["Accept / Quote (Edit/Withdraw) / Advance Status"]
        UC13["Bill Worked Hours, Lock Invoices, Pay Cash Due & Request Online Withdrawals"]

        UC14["Monitor Analytics, 10% Commission Ledger & Approve/Reject Withdrawals (TrxID)"]
        UC15["Inspect & Approve/Reject Provider NID & License"]
        UC16["Manage Users (Role Filter) & Due Suspensions"]
        UC17["Resolve Disputes, Categories, System Settings & Audit Logs"]
        UC18["Manage Profile Avatar & Django Admin Portal"]
    end

    Customer --> UC1
    Customer --> UC2
    Customer --> UC3
    Customer --> UC4
    Customer --> UC5
    Customer --> UC6
    Customer --> UC7
    Customer --> UC8

    Provider --> UC9
    Provider --> UC10
    Provider --> UC11
    Provider --> UC12
    Provider --> UC13
    Provider --> UC4
    Provider --> UC6
    Provider --> UC8

    Admin --> UC14
    Admin --> UC15
    Admin --> UC16
    Admin --> UC17
    Admin --> UC18
```

---

## 🖥️ Platform Panels (Customer, Service Provider & Admin)

### 1. Customer Panel (`/dashboard`, `/search`, `/service-providers/:id`, `/bookings/:id`, `/previous-activity`, `/settings`)
- **Service Discovery Across 17 Categories & Map Fallback:** Search verified specialists across all 17 categories using horizontally scrollable pills, word-boundary matching (e.g., `AC`, `TV`, `CCTV`), **"Showing X of Y specialists"** pagination (`Load More`), rating/radius/price sorting, **Save / Saved** favorites (`GET /api/service-providers/favorites`), or post an **Open Request** (with Category selector, optional Budget, `dd/mm/yyyy` calendar validation, and Saved Address / profile phone prefill). Maps include **Set Location** presets and a **fixed center pin** fallback whenever device GPS is unavailable.
- **Privacy-Safe Specialist Profile (`/service-providers/:id`):** Displays verified credentials, hourly rate, **"New"** badge when `0` reviews (computed strictly from verified reviews), area/city-only location (no street/house exposure), live Online status, **Book Specialist** / **Save**, **Weekly Hours** (`Asia/Dhaka`), and **Customer Reviews**.
- **Booking Wizard & Live Tracking (`/bookings/:id`):** Step 1 requires explicit service selection (`Next` blocked until selected); Step 3 prefills only the user's Saved Addresses / phone; Step 4 lets the customer choose an explicit `dd/mm/yyyy` date & time slot (no forced +1h overwrite) while validating against booked provider slots and displaying `Base Rate` cleanly. On `/bookings/:id`, compact **Job Request Details** cards combine Provider + Contact Phone in one box and Problem + Scheduled Date/Time + Service Address in one box (with duplicate OTP clutter removed), show an honest **Scheduled** state until the provider taps **On The Way** (switching to a clearly labeled **Sample preview** route view), pair with `JobProgressTracker`, **Work Timer**, 1-hour auto-discard countdown (`PENDING` direct requests), live status/quote polling, and **invoice-gated payments** via **SSLCommerz** (Sandbox/Live bKash/Nagad/Rocket/Card with `VoltFix` merchant name and `validationserverAPI` + `verify_sign` IPN checks) or **Cash (`COD`)** with read-only locked invoices and clean total-only PDF receipts showing Booking Reference, Payment Method, and real Transaction ID.
- **Previous Activity, Bangla Typography & System AI Assistant:** Inline **Previous Activity** tab & `/previous-activity` page with read-only chat history and `Book Again`, conversation-list messaging with last-message previews, **Today / Yesterday / `18 Dec 2026`** (`Asia/Dhaka`, **আজ / গতকাল** plus `সকাল`/`দুপুর`/`বিকাল`/`সন্ধ্যা`/`রাত` pure Bangla time rendered in `Noto Sans Bengali`) notification & tracker formatting, static footer pages (`/about`, `/terms`, `/privacy`, `/help`), and the draggable, mobile-responsive **VoltFix System Assistant** with session memory, live booking/rate cards, and animated bilingual welcome popups.

### 2. Service Provider Panel (`/service-provider/dashboard`, `/bookings/:id`, `/settings`)
- **Verified Onboarding & Triple-Factor Login:**
  - Application at `/register?role=SERVICE_PROVIDER` includes a required **Primary Category** selector (17 categories), Skills, hourly rate validation (`>= ৳100/hr`), **optional profile photo** (initials avatar default), NID, and a transparent **"How it works for service providers"** guide stating the **10% commission** policy—with full top error summary and field-level validation (no silent submit).
  - Providers require **Admin approval** before login, then sign in with **Email + Password + registered NID number**.
- **Provider Options Sidebar & Schedule Separation:**
  - **Assigned Jobs:** Shows active accepted/in-progress jobs (`Rate ৳X/hr · Bill after work` for direct jobs, `Quoted ৳X` for bids — **no premature `"You receive"` / net earnings on accept**; final net earning shows only after completion and payment). On `/bookings/:id`, **Job Request Details** displays **Customer** name + Customer Phone in one unified box and Description + Scheduled Time + Service Address in one box.
  - **Confirmed Schedule:** Dedicated tab positioned directly before `New Requests`, strictly displaying **future-day accepted bookings (tomorrow onwards in `Asia/Dhaka`)** with locked time slots so overlapping bookings are blocked automatically while keeping present-day jobs cleanly in **Assigned Jobs**.
  - **New Requests:** Direct pending booking requests (with 1-hour accept/reject timer) and Open Bid Requests (empty-start quote input, inline `> ৳0` validation, commission preview, confirm dialog, plus **Edit** & **Withdraw** before customer acceptance).
  - **Previous Activity & Job Map:** Newest-first completed/cancelled job history (`WorkDurationTimer` + invoice totals) and interactive **Job Map** (`5`–`50 km` radius filtering, GPS + fixed center pin).
- **Wallet, Commission Due (`PayDueModal`), Admin-Reviewed Withdrawals (`WithdrawModal`) & Read-Only Billing (`InvoiceModal`):**
  - **Wallet & Earnings:** Displays **Total Earnings (After Commission)** broken down cleanly into **Cash (after commission)**, **Online (after commission)**, deductions/withdrawn, and **Withdrawable (Online)**, plus **Commission Due (Cash)**, ledger rows (`Deducted`/`Due`/`Paid`/`Waived`/`Reversed`), `7-day` (`168h`) grace countdown & suspension banners, and a single **Pay Due** button opening `PayDueModal` (pay full or partial due via **Main Balance**, **Mobile Banking** `bKash`/`Nagad`/`Rocket`, or **Card**).
  - **Withdrawals Tab (`/service-provider/dashboard?tab=withdrawals`):** Dedicated sidebar tab showing **Online Withdrawable Balance**, **Total Withdrawn** (strictly summing `COMPLETED`/`PAID` payouts — excluding `PENDING` and `REJECTED`), **Withdrawal Transaction Records** (`#WD-...` with Admin TrxID/status), and the **Withdraw** button opening `WithdrawModal` (**Mobile Banking only**: `bKash`, `Nagad`, `Rocket`; enforces DB-configured rules — default min `৳0`, daily max `৳5,000` across `PENDING + COMPLETED`, and single active `PENDING` request lock; submits as `PENDING` holding funds until Admin review; locked if suspended due to unpaid `≥ ৳500` cash due past grace).
  - **Direct Hourly vs. Bid Billing (Read-Only After Issue):** For completed **Direct Bookings**, providers issue a final invoice by entering decimal **Hours Worked** (`step="any"`, calculated from hourly rate — hidden for `FIXED` pricing) or custom Labor/Parts amounts without any "agreed quote" lock; **Open Request Bids** keep separate accepted-quote verification. Once issued, invoices lock read-only (`INVOICE_LOCKED`) and display live payment status (`Unpaid` / `Paid` + `TrxID`).

### 3. Admin Panel (`/admin` & Django Admin `/admin/`)
- **Vertical Left Modules Sidebar (clean UI, zero duplicate section headers or clutter):**
  - **Overview:** Live KPI cards reconciled directly with ledger & paid invoice records (**Total Revenue** = sum of paid invoices, **Platform Earnings** = sum of `CommissionLedger` commission, **Total Bookings**, **Registered Users**) + interactive **Business Analytics** (`AdminBusinessAnalytics`) with **Daily (`7D`/`14D`/`30D`)**, **Month-wise (`Jan`–`Dec`)**, and **Year-wise** selectors, **Revenue vs. Bookings** toggle, clickable drill-downs, **Booking Funnel**, **Payment Channels** (matching total revenue), **Top Categories**, and **Business Health**.
  - **Commission Ledger:** Reconciles **Commission Collected (Online)**, **Commission Due Outstanding (Cash)**, **Total Collected**, and **Commission This Month (`Asia/Dhaka`)**, plus per-job commission rows (`Deducted` / `Due` / `Paid` / `Waived` / `Reversed`), legacy-job markers, and **Provider Commission Due & Suspended Accounts** with audited manual **Mark Paid** / **Waive** actions.
  - **Withdrawals (with live Pending count badge):** Dedicated payout approval queue listing provider, amount, Mobile Banking method/number, date, status (`PENDING` / `PAID` / `REJECTED`), and Payout TrxID. **Approve** prompts for TrxID and dispatches via `payout_service.send()` (`COMPLETED`/`PAID`); **Reject** prompts for reason and immediately returns held funds to the provider's withdrawable balance.
  - **Verification Queue:** Inspect pending applicants' profile photo, NID number, Trade License, skills, primary category, and hourly rate — then **Approve** or **Deny** with reason.
  - **User Directory, Dispute Desk, Categories & Audit Logs:** Manage directory users with an interactive **`ROLE`** header dropdown filter (`Customer`, `Service Provider`, `Admin` with per-role counts) and `Suspend`/`Activate` controls, manage bookings, resolve disputes, create/toggle all **17** service categories, and review immutable chronological `AuditLog` entries.
  - **System Settings (placed directly before Django Admin Portal):** Admin-only configuration panel backed by the DB `SystemSettings` singleton to update **Commission Percentage** (default `10%`, locked onto new `Invoice.commissionRate`), **Online Withdraw Minimum** (`৳0`), **Daily Max Online Withdraw** (`৳5,000`), **Single-Pending Withdrawal Lock** (`ON`), **Commission Due Limit** (`৳500`), and **Due Grace Hours** (`168h`) — applied immediately to new bookings/invoices/withdrawals without altering historical ledgers.
- **Tools & Portal:** Preview full-size admin avatar (manage photo in `/settings`), configure **System Settings**, or open **Django Admin** (`http://localhost:8000/admin/`).

---

## 🗄️ Database Schema & ER Diagram

The Django backend normalizes the platform across **25 core relational models** (including `SystemSettings`):

```mermaid
erDiagram
    User ||--o| ElectricianProfile : "owns profile"
    User ||--o{ Address : "saves"
    User ||--o{ RevokedToken : "blacklists"
    User ||--o{ Booking : "creates as customer"
    User ||--o{ Review : "writes"
    User ||--o{ Message : "sends"
    User ||--o{ Notification : "receives"
    User ||--o{ Favorite : "bookmarks"
    User ||--o{ Dispute : "files"
    User ||--o{ Report : "submits"
    User ||--o{ AuditLog : "records"

    ElectricianProfile ||--o{ VerificationDocument : "submits"
    ElectricianProfile ||--o{ Service : "offers"
    ElectricianProfile ||--o{ AvailabilitySlot : "schedules"
    ElectricianProfile ||--o{ TimeOff : "blocks"
    ElectricianProfile ||--o{ Booking : "assigned to"
    ElectricianProfile ||--o{ Quote : "submits"
    ElectricianProfile ||--o{ CommissionLedger : "tracked in"
    ElectricianProfile ||--o{ WithdrawalRequest : "withdraws via"

    Category ||--o{ Service : "categorizes"

    Booking ||--o{ BookingPhoto : "attaches"
    Booking ||--o{ BookingStatusHistory : "tracks"
    Booking ||--o{ Quote : "receives"
    Booking ||--o| Invoice : "billed by"
    Booking ||--o{ CommissionLedger : "accounts for"
    Booking ||--o| Review : "rated via"
    Booking ||--o{ Message : "discusses in"
    Booking ||--o{ Dispute : "disputed in"

    Invoice ||--o{ Payment : "settled via"
    Payment ||--o| CommissionLedger : "creates"

    User {
        uuid id PK
        string email UK
        string name
        string phone
        string avatarUrl
        enum role "CUSTOMER | SERVICE_PROVIDER | ADMIN"
        boolean isVerified
        boolean isActive
        datetime createdAt
    }

    ElectricianProfile {
        uuid id PK
        uuid userId FK
        string bio
        int experienceYears
        json skills
        float serviceRadiusKm
        float latitude
        float longitude
        string city
        boolean isOnline
        enum verificationStatus "PENDING | APPROVED | REJECTED"
        boolean isSuspended
        datetime dueGraceDeadline
        float hourlyRate
        float ratingAverage
        int reviewCount
    }

    CommissionLedger {
        uuid id PK
        uuid bookingId FK
        uuid paymentId FK
        float grossAmount
        float commissionRate
        float commissionAmount
        float settledAmount
        float walletSettledAmount
        float netPayout
        enum status "DEDUCTED | DUE | SETTLED | WAIVED | REVERSED"
    }

    WithdrawalRequest {
        uuid id PK
        string referenceCode UK
        uuid electricianId FK
        float amount
        float nettedDueAmount
        enum method "BKASH | NAGAD | ROCKET"
        string accountNumber
        enum status "PENDING | COMPLETED | FAILED | REJECTED"
        string payoutTransactionId
        string reviewNote
        datetime createdAt
    }

    SystemSettings {
        int id PK
        float commissionPercentage
        float minOnlineWithdraw
        float dailyMaxOnlineWithdraw
        boolean blockMultiplePendingWithdrawals
        float commissionDueLimit
        float dueGraceHours
        datetime updatedAt
    }

    VerificationDocument {
        uuid id PK
        uuid electricianProfileId FK
        enum documentType "GOVERNMENT_ID | TRADE_LICENSE | INSURANCE_CERTIFICATE | OTHER"
        string documentNumber
        string documentUrl
        enum verificationStatus "PENDING | APPROVED | REJECTED"
    }

    Booking {
        uuid id PK
        string bookingNumber UK
        uuid customerId FK
        uuid electricianId FK
        uuid serviceId FK
        datetime scheduledAt
        int estimatedDurationMin
        enum bookingType "DIRECT | OPEN_REQUEST"
        enum status "PENDING | ACCEPTED | ON_THE_WAY | IN_PROGRESS | COMPLETED | CANCELLED | DISPUTED"
        boolean isEmergency
        float addressLat
        float addressLng
    }

    Invoice {
        uuid id PK
        uuid bookingId FK
        string invoiceNumber UK
        float laborCost
        float partsCost
        float tax
        float platformFee
        float commissionRate
        float totalAmount
        enum status "ISSUED | APPROVED | PAID | DISPUTED"
    }

    Payment {
        uuid id PK
        uuid invoiceId FK
        float amount
        enum method "BKASH | NAGAD | CARD | CASH | ..."
        enum status "PENDING | COMPLETED | FAILED | REFUNDED"
        datetime acknowledgedAt
    }

    Review {
        uuid id PK
        uuid bookingId UK,FK
        uuid customerId FK
        uuid electricianId FK
        int rating
        string comment
        string electricianReply
    }

    Message {
        uuid id PK
        uuid bookingId FK
        uuid senderId FK
        string content
        string attachmentUrl
        boolean isRead
    }
```

---

## 👥 Roles & Permissions

| Role | Access Scope | Protected Actions |
|---|---|---|
| **`CUSTOMER`** | Consumer Portal | Browse verified specialists, create direct or open bookings, upload damage photos, approve invoices, real-time chat, review completed jobs, save favorites, submit disputes. |
| **`SERVICE_PROVIDER`** | Professional Dashboard | Manage hourly rates & service catalog, set weekly schedules & time-off dates, toggle live availability, submit ID/trade licenses, accept/reject booking requests, advance dispatch status, submit labor+parts invoices, reply to reviews. |
| **`ADMIN`** | Platform Governance | Review and approve/reject service provider credentials, audit dispute evidence, manage service categories, inspect platform-wide audit logs, monitor platform revenue and booking metrics. |

---

## ⚡ Key Functional Highlights

### 1. Geospatial Specialist Discovery (Bounding-Box + Haversine)
- **Bounding Box Pre-filtering:** Computes a minimum/maximum latitude and longitude bounding box based on the search center and radius in kilometers (`electricians/geo.py`).
- **Accurate Distance Sorting:** Computes spherical Haversine distance (`calculate_distance_km`), supports `"Showing X of Y specialists"` pagination (`Load More`), word-boundary category search (so queries like `AC`, `TV`, or `CCTV` match cleanly), and `"<1 km away"` formatting.

### 2. Double-Booking Prevention & Schedule Lifecycle
- **Future Slot Locking & Conflict Checking:** Before creating a booking (`POST /api/bookings/direct` / `/open-request`) or accepting one (`ACCEPTED`), atomic `select_for_update()` transactions verify no overlapping active job (`ACCEPTED`, `ON_THE_WAY`, `IN_PROGRESS`) conflicts with `(scheduledAt - buffer)` through `(scheduledAt + duration + 30m buffer)`. Providers view locked future slots in their dedicated **Confirmed Schedule** tab (strictly tomorrow onwards in `Asia/Dhaka`).
- **Atomic State Transitions:**
  $$\text{PENDING} \longrightarrow \text{ACCEPTED} \longrightarrow \text{ON\_THE\_WAY} \longrightarrow \text{IN\_PROGRESS} \longrightarrow \text{COMPLETED}$$
  *(With branch states: `CANCELLED` — including automatic 1-hour timeout discard for unanswered `DIRECT` bookings — and `DISPUTED`)*.
- **1-Hour Unaccepted Booking Auto-Discard:** Any `DIRECT` booking remaining `PENDING` for 1 hour without provider acceptance or rejection is automatically discarded (`CANCELLED`, `cancelledBy = None`), removed from both customer and provider active queues, logged in `BookingStatusHistory`, notified to both users, and blocked from late acceptance (`BOOKING_EXPIRED`).
- **Honest Progress & Reminders:** Future jobs show a calm **Scheduled** notice until the provider taps **On The Way** (unlocking the **Sample preview** route map), and upcoming scheduled bookings trigger automated reminders (`dispatch_scheduled_job_reminders`).

### 3. Conditional Privacy Safeguard
- **Public Surfaces:** Search cards, public specialist profiles, and hero showcase cards display **area/city only** (no NID/license documents, email, phone number, house/road street address, or exact coordinates).
- **Booking Privacy:** Exact street address, customer phone, and precise coordinates remain visible to the booking's **Customer** owner and **Admin** immediately upon creation, while remaining strictly masked (`[Protected]`) from **Providers** until the booking advances to `ACCEPTED` or later (`provider` phone likewise masked until confirmed).

### 4. Interactive 4-Step Booking Wizard
1. **Service Selection:** Requires explicit selection from the provider's active service catalog (`Next` stays disabled with guidance until chosen, or offers a fallback to Request Service if catalog is empty).
2. **Problem Details & Photos:** Detailed problem notes with validated multi-photo upload (`jpg`/`png`/`webp`, max `5 MB`).
3. **Location, Map Pin Drop & Address Auto-Fill:** Prefills from the logged-in user's Saved Addresses / profile phone (zero fake placeholder data) and supports OpenStreetMap Nominatim reverse-geocoding via map click, pin drag, presets, or GPS.
4. **Schedule & Priority:** Lets the customer pick their explicit `dd/mm/yyyy` calendar date & time slot (`Asia/Dhaka`), blocks conflicting provider time slots live, toggles **Normal** vs. **⚡ 24/7 Emergency Dispatch**, and displays the specialist's `Base Rate` cleanly.

### 5. Dual-Engine Interactive Mapping & Fixed Center Pin Fallback
- **Zero-Config OpenStreetMap / Leaflet:** Fully operational out-of-the-box with free OpenStreetMap tiles, zero API key requirements, responsive mobile heights, and mouse-wheel zoom (`scrollWheelZoom`).
- **Official Google Maps Platform Integration:** Includes dark-mode styled vector tiles, radius circles, custom glowing electrician markers, and booking InfoWindows using `@googlemaps/js-api-loader`.
- **Fixed Center Pin & Preset Fallback:** Both the Customer Search map (`ElectricianMap`) and Provider **Job Map** (`CustomerWorkMap`) provide streamlined GPS controls and switch to a **fixed center pin** mode (zoom/pan with mouse and click **Set**) whenever device location permission is denied, while `LocationPickerMap` offers preset neighborhoods, map pinning, and automatic street address fill.

### 6. Unified Bangladesh Standard Time (`Asia/Dhaka`, GMT+6)
- **End-to-End BD Formatting:** All customer, provider, and admin timestamps, booking date pickers, chat timestamps, notifications, weekly schedule `Today` checks, and PDF receipts format and parse strictly in `Asia/Dhaka` (`GMT+6`, e.g. `30 Nov 2026, 05:30 PM`; in **বাংলা**, formatted purely with Bengali digits and `সকাল`/`দুপুর`/`বিকাল`/`সন্ধ্যা`/`রাত` rendered in crisp `Noto Sans Bengali`).

### 7. Bilingual Localization (English & বাংলা)
- **Native Internationalization:** Instant language switching between **English (EN)** and **বাংলা (BN)** across the platform without page reload.
- **Universal Language Switcher:** Available in the sticky Navbar, mobile drawer menu, and platform footer.
- **Localized Workflows:** Fully localized Search & Map filters, service categories, technician cards, urgent 24/7 emergency dispatch, and the 4-step Booking Wizard.
- **Persistent Preferences:** User language choice is automatically remembered in `localStorage` and updates the document `lang` attribute.

### 8. Dual Themes (Dark & Light Mode)
- **1-Click Theme Toggle:** Seamless switching between **Dark** and **Light** themes via the Sun/Moon toggle button in the Navbar, Mobile Drawer, and Footer.
- **Class-Based Tailwind CSS:** Instant reactivity using the `dark` class strategy on `document.documentElement` without layout shifts or reloading.
- **Persistent Choice:** Automatically remembers your preferred theme in `localStorage` and honors system `prefers-color-scheme`.
- **Refined Aesthetics:** Dark mode provides high-contrast neon volt accents over deep slate surfaces, while Light mode delivers clean, crisp typography with elegant glassmorphism.

### 9. Configurable Commission Model, Cash Due Governance (`7-Day` Grace) & Admin-Reviewed Withdrawals
- **Zero Customer Fee Markup:** Customers pay the agreed quote (`OPEN_REQUEST`) or provider-billed final work total (`DIRECT`) without any added platform surcharge (`1.0×` customer total).
- **Direct Hourly vs. Bid Separation & Invoice Lock:** Accepting a direct booking does not credit or preview `"You receive"` earnings prematurely. After completing a direct job, the provider issues one read-only locked invoice (`INVOICE_LOCKED` after issue) by entering decimal **Hours Worked** (`step="any"`, hidden for `FIXED` pricing) or custom labor/parts amounts; net earnings finalize only after customer payment, while **Paid** status displays transaction `TrxID`.
- **Online vs. Cash Commission & Hold/Approval Withdrawals:** Platform commission (default `10%`, configurable in Admin **System Settings** and locked per-invoice on `Invoice.commissionRate`) is deducted automatically on completed SSLCommerz online payments (`100 - rate`% credited to **Online Withdrawable Balance**), while Cash (`CASH` / `COD`) payments stay in the provider's hand (never withdrawable) and record **Commission Due** in `CommissionLedger`. Online withdrawals (`BKASH`, `NAGAD`, `ROCKET`; default min `৳0`, daily max `৳5,000` across `PENDING + COMPLETED`, single active `PENDING` lock) submit as `PENDING`, hold funds from withdrawable balance, and finalize (`COMPLETED`/`PAID` with Payout TrxID via `payout_service.send()`) only after Admin approval (or return funds on rejection).
- **7-Day Grace Period, Suspension & Withdraw Lock:** Reaching `commissionDueLimit` (default `৳500`; warning at `৳400`) triggers an automated notification and a **`7-day` (`dueGraceHours = 168`)** countdown. Unsettled balances `>= ৳500` past the 7-day deadline auto-suspend search visibility, job acceptance, quoting, and **online balance withdrawals** while keeping wallet access, active chat, and **Pay Due** (`PayDueModal` via **Main Balance**, **Mobile Banking**, or **Card**) open for immediate auto-reactivation and withdrawal unlock once paid below `৳500`.

---

## 📡 API Specification

All backend REST endpoints are served under `/api/*` (check `/api/health` for server readiness).

### Authentication & Notifications (`/api/auth`, `/api/notifications`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/auth/register` | Register `CUSTOMER` or `SERVICE_PROVIDER` (admin role escalation blocked; optional provider photo) | No |
| `POST` | `/api/auth/login` | Authenticate with email/password (plus NID & admin approval for providers; `5/min` throttled) | No |
| `POST` | `/api/auth/refresh` | Rotate HttpOnly refresh token and issue fresh 30-min access JWT | Cookie |
| `POST` | `/api/auth/logout` | Blacklist refresh token (`RevokedToken`) and clear cookie | Authenticated |
| `GET` / `PATCH` | `/api/auth/me` | Fetch or update currently authenticated user's profile (`PATCH` / `/api/auth/me/avatar`) | Bearer |
| `POST` | `/api/auth/forgot-password` & `/reset-password` | Request email/console password reset link and confirm token reset | No |
| `GET` / `POST` | `/api/notifications/` & `/read-all` | List user notifications (including `7-day` due warnings, withdrawals & job reminders) or mark read | Bearer |

### Admin Console (`/api/admin`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/admin/analytics` | Live KPIs (matching paid invoices & ledger commission) plus Daily/Month-wise/Year-wise trends, funnel breakdown, payment mix & top categories | Admin |
| `GET` / `POST` | `/api/admin/commissions` & `/mark-paid` | Reconcile platform commission, cash due outstanding, reversals, and manual mark-paid / waive actions | Admin |
| `GET` / `POST` | `/api/admin/withdrawals` & `/:id/review` | List provider `WithdrawalRequest` queue and Approve (with Payout TrxID via `payout_service.send()`) or Reject (returns held balance) | Admin |
| `GET` / `PATCH` | `/api/admin/settings` | Read or update persisted `SystemSettings` (`commissionPercentage`, `minOnlineWithdraw`, `dailyMaxOnlineWithdraw`, `blockMultiplePendingWithdrawals`, `commissionDueLimit`, `dueGraceHours`) | Admin |
| `GET` / `POST` | `/api/admin/bookings` & `/:id/reassign` / `/cancel` | List all platform bookings and admin-reassign or cancel bookings | Admin |
| `GET` | `/api/admin/verifications` | List pending service provider applications with NID & trade license documents | Admin |
| `POST` | `/api/admin/verifications/:profileId` | Approve or reject a provider application (syncs `isVerified` & documents) | Admin |
| `GET` / `PATCH` | `/api/admin/users` & `/:id/status` | List verified/approved directory users and activate or suspend accounts | Admin |
| `GET` / `POST` | `/api/admin/disputes` & `/:id/resolve` | List and resolve/reject booking disputes with notes | Admin |
| `GET` | `/api/admin/audit-logs` | Fetch recent chronological administrative audit logs | Admin |
| `POST` | `/api/admin/avatar` | Upload validated admin avatar file (`jpg`/`png`/`webp`) | Admin |
| `GET` / `POST` / `PATCH` | `/api/admin/categories` & `/:id` | List, create, update, or toggle availability across service categories | Admin |

### Search & Profiles (`/api/service-providers`, `/api/search`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/search` | Search verified, non-suspended specialists with Haversine radius, word-boundary query, category, rating, and sorting | No |
| `GET` | `/api/service-providers/:id` & `/:id/booked-slots` | Fetch sanitized public profile (`area/city` only, reviews, catalog) and locked future time slots | No |
| `GET` | `/api/service-providers/favorites` | List customer's saved favorite specialists | Customer |
| `POST` / `DELETE` | `/api/service-providers/:id/favorite` | Save or remove a specialist from favorites | Customer |
| `GET` / `PATCH` | `/api/service-providers/me/profile` | View/update service provider profile (also syncs due grace/suspension & scheduled reminders) | Service Provider |
| `POST` / `PATCH` / `DELETE` | `/api/service-providers/me/services` & `/:id` | Manage provider service catalog (`FIXED`, `HOURLY`, `INSPECTION`) | Service Provider |
| `POST` | `/api/service-providers/me/availability` & `/me/time-off` | Update weekly recurring availability slots and time-off dates | Service Provider |
| `POST` | `/api/service-providers/me/toggle-online` | Toggle service provider online/offline status | Service Provider |
| `POST` | `/api/service-providers/me/documents` | Upload validated NID or trade certification documents for admin review | Service Provider |

### Bookings & Quotes (`/api/bookings`, `/api/quotes`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/bookings/direct` & `/open-request` | Create direct booking or open bid request with atomic schedule-conflict checks | Customer |
| `GET` | `/api/bookings/my` & `/open-requests` | List participant bookings (auto-discards stale >1h direct requests) or area open requests | Customer / Pro |
| `GET` | `/api/bookings/:id` | Get booking detail for participant/Admin only (`401`/`403` otherwise; own address visible to Customer/Admin, masked from Providers until `ACCEPTED`) | Authenticated |
| `PATCH` | `/api/bookings/:id/status` | Advance status (`ACCEPTED`, `ON_THE_WAY`, `IN_PROGRESS`, `COMPLETED`) with suspension & overlap guards | Provider / Admin |
| `POST` | `/api/bookings/:id/cancel` | Reject `PENDING` or cancel prior to `IN_PROGRESS` (reverses paid/due commission if applicable) | Authenticated |
| `POST` / `PATCH` / `DELETE` | `/api/quotes/:bookingId` & `/:quoteId` | Submit, edit, or withdraw provider quotes (`OPEN_REQUEST` only; blocked if suspended) | Service Provider |
| `POST` | `/api/quotes/:bookingId/accept/:quoteId` | Customer accepts quote, locks `estimatedPrice`, and checks provider schedule conflicts | Customer |

### Invoices & Payments (`/api/invoices`, `/api/payments`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` / `GET` | `/api/invoices/:bookingId` | Provider issues itemized invoice (locks read-only once issued: `INVOICE_LOCKED`, stores `commissionRate`); participants view invoice | Authenticated |
| `PATCH` | `/api/invoices/:id/approve` | Customer approves invoice | Customer |
| `POST` | `/api/payments/` | Submit Cash (`COD`) payment for `COMPLETED` invoiced booking (server-enforced invoice total) | Customer |
| `POST` | `/api/payments/sslcommerz/init` & `/success` | Initiate SSLCommerz Live/Sandbox gateway (`VoltFix` merchant name, LAN/proxy origin aware, dev sandbox gated behind `ALLOW_SANDBOX_PAYMENTS`/`DEBUG`) & verify via `validationserverAPI` | Customer / Gateway |
| `POST` / `GET` | `/api/payments/sslcommerz/ipn` & `/:id/query-status` / `/refund` | Handle MD5 `verify_sign` IPN callbacks, query gateway transaction status, and trigger Admin SSLCommerz refunds | Gateway / Auth / Admin |
| `POST` | `/api/payments/:id/acknowledge` | Provider acknowledges cash receipt, creating `CommissionLedger` `DUE` entry & syncing `7-day` grace | Service Provider |
| `GET` | `/api/payments/earnings` | Fetch provider `totalBalance`, `withdrawableBalance`, `totalWithdrawn` (`COMPLETED` only), `cashNetEarned`, `onlineNetEarned`, cash due breakdown, `CommissionLedger`, & `withdrawalHistory` | Service Provider |
| `POST` | `/api/payments/commission-due/pay` | Pay full or partial cash commission due from **Main Balance** (`WALLET_BALANCE`), **Mobile Banking**, or **Card** | Service Provider |
| `POST` / `GET` | `/api/payments/withdraw` & `/withdrawals` | Submit `PENDING` Mobile Banking withdrawal (`BKASH`/`NAGAD`/`ROCKET`) enforcing DB rules (`minOnlineWithdraw`, `dailyMaxOnlineWithdraw`, single-pending lock, suspension guard) & list withdrawal history | Service Provider |

### Real-Time Chat & AI Assistant (`/api/chat`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/chat/assistant` | Multi-turn, role-aware EN/বাংলা/Banglish assistant returning live category rates, specialist preview cards, `SystemSettings` rules, Customer booking tracking, Provider withdraw/due diagnosis & optional Gemini output (`5/min` + `30/day` anon throttle) | No |
| `GET` | `/api/chat/unread` | Fetch total and per-booking unread message counts | Authenticated |
| `GET` | `/api/chat/:bookingId` | Fetch chat history for an authorized booking participant | Authenticated |
| `POST` | `/api/chat/:bookingId` | Send text message or validated photo attachment (locked before `ACCEPTED`: `BOOKING_NOT_ACCEPTED`) | Authenticated |
| `POST` | `/api/chat/:bookingId/read` | Mark all unread messages as read (participant/Admin verified) | Authenticated |

### Reviews, Ratings & Disputes (`/api/reviews`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/reviews` | Submit explicit star rating (1–5, no default) and optional comment after completion | Customer |
| `GET` | `/api/reviews/service-provider/:id` | List verified reviews for a service provider | No |
| `POST` | `/api/reviews/:id/reply` | Service provider submits public reply to customer review | Service Provider |
| `POST` | `/api/reviews/disputes` | Customer or provider files a booking dispute with proof attachment for Admin review | Authenticated |

---

## 🔌 Real-Time & Live Sync

VoltFix keeps dashboards, quotes, tracking states, notifications, and booking chats synchronized out-of-the-box via background REST polling + window-focus refresh, alongside optional Socket.io client event hooks (`SocketContext.tsx` on `/socket.io`):

| Channel | Payload | Description |
|---|---|---|
| `join_booking` / `leave_booking` | `{ bookingId }` | Client subscribes/unsubscribes to a specific booking room |
| `send_message` | `{ bookingId, message, senderId }` | Broadcasts new message to chat participants |
| `typing` / `message_read` | `{ bookingId, ... }` | Typing indicators and read receipts |
| `notification` | `{ userId, title, body, type }` | Real-time status, quote, reminder & due-warning alerts |

---

## 🔑 Seed Test Accounts & Admin Setup

`python manage.py seed_voltfix` populates demo categories, verified service providers, customers, and sample history. For security, **no admin password is hardcoded in `seed_voltfix.py`** — it reads `SEED_ADMIN_EMAIL` (default `admin@voltfix.com`) and `SEED_ADMIN_PASSWORD` from the environment, skips creation with a warning if `SEED_ADMIN_PASSWORD` is unset, and never resets an existing admin's password.

| Role | Name | Email | Password / Setup | Details & Access |
|---|---|---|---|---|
| **Admin** | System Administrator | `admin@voltfix.com` | Set `SEED_ADMIN_PASSWORD` in `backend/.env` before seeding, or run `python manage.py createsuperuser` *(local dev example: `Admin@12345`)* | Full platform governance, 10% Commission Ledger, verification queue, disputes, metrics (`/admin` and Django Admin `/admin/`) |
| **Service Provider** | Tariqul Islam (Master Electrician) | `tariqul.electric@gmail.com` | `Electrician@123` *(or `SEED_DEMO_PASSWORD`)* | Verified service provider, **Confirmed Schedule**, quotes, hours-based direct billing, Wallet & Pay Due (`/service-provider/dashboard`) |
| **Customer** | Arif Chowdhury | `arif.chowdhury@gmail.com` | `Customer@123` *(or `SEED_DEMO_PASSWORD`)* | Active customer profile, Saved Specialists, booking wizard, live tracking, reviews (`/dashboard`) |

> 💡 **Quick Sign-In Options:** On `/login`, click **"As Customer"** or **"As Service Provider"** to autofill demo customer/provider credentials without auto-submitting. For **Admin** access, sign in with your configured admin email & password (`admin@voltfix.com`) to open `/admin`.

---

## 📊 Architecture & System Diagrams (`diagram/`)

High-resolution architectural and workflow diagrams are available in [`diagram/`](diagram/):

| Diagram | File | Description |
|---|---|---|
| **Use Case Diagram** | [`diagram/use_case_diagram.png`](diagram/use_case_diagram.png) | Customer, Service Provider, and Admin actors with system boundary & core use cases |
| **Entity Relationship Diagram (ERD)** | [`diagram/erd.png`](diagram/erd.png) | Normalized Django ORM entity relationships across backend domain modules |
| **Activity Diagram** | [`diagram/activity_diagram.png`](diagram/activity_diagram.png) | End-to-end booking, 1-hour auto-discard, work timer, invoicing & settlement |
| **Data Flow Diagram (DFD)** | [`diagram/dfd.png`](diagram/dfd.png) | External entities, core processes (`P1`–`P6`), and data stores (`D1`–`D5`) |
| **Customer Panel** | [`diagram/customer_panel.png`](diagram/customer_panel.png) | Discovery, 4-step wizard, live tracking, invoice-gated pay & review flow |
| **Service Provider Panel** | [`diagram/service_provider_panel.png`](diagram/service_provider_panel.png) | Triple-factor auth, Job Map, 1h response window, work timer & billing |
| **Admin Panel** | [`diagram/admin_panel.png`](diagram/admin_panel.png) | Dynamic Business Analytics, Verification Queue, User Directory & Disputes |

---

## 🖥️ UI & Screenshots Walkthrough

1. **Homepage & Household Service Carousel:**
   - Features rapid service search, a continuous right-to-left **Browse by Household Service** carousel (with drag-to-scroll and hover pause), and role-aware hero actions.
2. **Geospatial Search & Interactive Leaflet Map:**
   - Visualizes verified specialists across **17 scrollable category pills**, `"Showing X of Y specialists"` pagination (`Load More`), `"New"` badge for 0 reviews, custom map markers, **View Profile** + **Book Direct** actions, **Use Device Location**, and **fixed center pin** placement when GPS permission is denied.
3. **Service Provider Profile (`/service-providers/:id`):**
   - Privacy-safe view showing area/city only (never street/house), verified badge, `"New"` or review-computed rating, experience, service radius, skill pills, hourly rate, **Save** / **Book Specialist** actions, **Weekly Hours** (`Asia/Dhaka`), and **Customer Reviews**.
4. **4-Step Booking Wizard:**
   - Guided flow: Step 1 (Explicit Service Selection), Step 2 (Problem Details & Photos), Step 3 (Saved Addresses / profile phone prefill + Map Pin with Nominatim reverse-geocoding), Step 4 (`dd/mm/yyyy` schedule slot-conflict guard, Emergency Dispatch toggle, and `Base Rate` summary).
5. **Real-Time Per-Booking Chat Drawer & Calendar Notifications:**
   - Conversation-list preview with last-message snippets and unread badges, locked chat until `ACCEPTED`, photo attachments, and `Today / Yesterday / 18 Dec 2026` (`Asia/Dhaka`, **আজ / গতকাল** in বাংলা) notification grouping.
6. **Service Provider Operations Dashboard (`/service-provider/dashboard`):**
   - **Assigned Jobs** (`Rate ৳X/hr · Bill after work` for direct jobs / `Quoted ৳X` for bids — earnings finalize after completion & payment), dedicated **Confirmed Schedule** (future-day slots before `New Requests`), **New Requests** (Direct Requests + Open Bid quotes with confirm/edit/withdraw), **Previous Activity**, **Wallet & Earnings** (**Total Earnings (After Commission)** with Cash vs. Online net breakdown, **Commission Due**, `7-day` grace warnings, **Pay Due** popup), dedicated **Withdrawals** tab (**Online Withdrawable Balance**, **Total Withdrawn** for paid payouts only, **Withdraw** popup for `bKash`/`Nagad`/`Rocket` with daily cap & pending lock, and `#WD-...` records), and **Job Map**.
7. **Customer Hub (`/dashboard`), Live Detail (`/bookings/:id`) & Billing (`InvoiceModal`):**
   - Compact **Job Request Details** cards (Customer/Provider Name + Phone in one box, Description + Scheduled Time + Service Address in one box), honest **Scheduled** status until **On The Way** (**Sample preview** route), real-time **Work Timer**, invoice- and completion-gated **Pay** flow (SSLCommerz / Sandbox Mobile Banking & Cards / Cash, with read-only locked invoices, decimal `Hours Worked` for hourly direct jobs, `Unpaid` / `Paid` + `TrxID`, and clean total-only Paid PDF receipts), un-preselected star reviews (`ReviewModal`), Saved Specialists, and `/previous-activity`.
8. **Admin Control Panel (`/admin`):**
   - Platform KPIs reconciled with paid invoices & ledger entries + interactive **Business Analytics**, **Commission Ledger** (online collected, cash due outstanding, reversals, suspended providers, manual mark-paid/waive), **Withdrawals** approval queue (pending badge, Approve w/ TrxID + Reject w/ reason), Verification Queue, User Directory, Dispute Desk, all **17 Categories**, Audit Logs, and **System Settings** (placed directly before **Django Admin Portal**).
9. **Mobile-Friendly & Responsive Layout:**
   - Compact 2-column mobile dashboard navigation, touch-friendly preset modals (replacing browser prompts), responsive maps, wrap-safe filter/action bars, horizontal-scroll tables, scroll-safe dialogs, iOS safe-area bottom navigation clearance (`MobileBottomBar`), and safe-area chat drawer composer.
10. **Visual User Profile & Navigation Menu:**
   - Outside-click dismissible notification, chat, and profile dropdowns with links to **Dashboard**, **Previous Activity**, **Account Settings**, and **Log Out**.
11. **Account Settings Hub (`/settings`):**
    - Profile details/photo management, provider **Rates, Profile, Working Days, Service Catalog & Time-Off** settings, and a unified **Preferences** card combining Theme, English/বাংলা Language, SMS Message, Email Notification, and Account Roles & Access.

---

## 🚀 Local Development & Setup

### Prerequisites
- Python >= 3.11 (with `pip`)
- Node.js >= 20.0.0
- npm >= 10.0.0

### 1. Clone, Configure & Install Dependencies
```bash
# Clone the repository
git clone https://github.com/Abu-Bakar-Rakib/VoltFix_Digital_Local_Service_Marketplace.git
cd VoltFix_Digital_Local_Service_Marketplace

# Install root workspace tools + frontend dependencies
npm install
cd frontend && npm install --legacy-peer-deps && cd ..

# Install Django backend dependencies
cd backend
pip install -r requirements.txt

# Configure local environment variables (required: DJANGO_SECRET_KEY)
cp .env.example .env
# In backend/.env for local dev, set e.g.:
# DJANGO_SECRET_KEY=your-local-dev-secret-at-least-32-chars
# DJANGO_DEBUG=True
# SECURE_SSL_REDIRECT=False
# DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1
# ALLOW_SANDBOX_PAYMENTS=True
# SSLCOMMERZ_STORE_ID=your-store-id
# SSLCOMMERZ_STORE_PASSWD=your-store-password
# SSLCOMMERZ_IS_LIVE=False
# MIN_WITHDRAWAL_AMOUNT=0
# DAILY_MAX_WITHDRAWAL_AMOUNT=5000
# WITHDRAWAL_REVIEW_THRESHOLD=0
# DUE_GRACE_HOURS=168
# GEMINI_API_KEY=your-optional-gemini-api-key
# GEMINI_MODEL=gemini-2.0-flash
# SEED_ADMIN_EMAIL=admin@voltfix.com
# SEED_ADMIN_PASSWORD=Admin@12345
cd ..
```

### 2. Initialize Database, Seed & Idempotent Maintenance Commands
```bash
cd backend

# Run Django database migrations
python manage.py migrate

# Seed database with initial Admin (if SEED_ADMIN_PASSWORD set), Categories, Electricians, and Customers
python manage.py seed_voltfix

# Optional idempotent cleanup/migration helpers (safe to re-run):
python manage.py fix_sqa_data
python manage.py migrate_commission_model --dry-run
python manage.py migrate_commission_model

cd ..
```

### 3. Start Development Servers
Launch both servers together from the root workspace or separately in two terminals:
```bash
# Option A — Root workspace (launches Django :8000 + Vite :5173 concurrently)
npm run dev

# Option B — Separate terminals
# Terminal 1 — Django backend (port 8000)
cd backend && python manage.py runserver 0.0.0.0:8000

# Terminal 2 — Vite frontend (port 5173; prefix VITE_HTTPS=true for LAN geolocation/HTTPS)
cd frontend && npm run dev
```

- **Backend API & Django Admin:** `http://127.0.0.1:8000`
- **Django Admin Portal:** `http://127.0.0.1:8000/admin/` *(Sign in with your `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` or superuser)*
- **Frontend Web UI:** `http://localhost:5173`
- **Frontend Admin Dashboard:** `http://localhost:5173/admin`
- **API Health Check:** `http://127.0.0.1:8000/api/health`

---

## 🧪 Testing & Quality Assurance

VoltFix includes automated test suites for both **Django REST Framework** and **Vitest + React Testing Library**:

```bash
# Run backend Django test suite (94 tests; requires DJANGO_SECRET_KEY in backend/.env or environment)
cd backend
python manage.py test

# Run frontend TypeScript check, Vite build, and Vitest suite (20 files / 89 tests)
cd frontend
npx tsc --noEmit && npm run build && npx vitest run
```

### Test Coverage Highlights:
- ✅ **Authentication, Security & Verification (`accounts`):** Role-escalation block (`ADMIN` blocked from public register), min-8 + common password enforcement, `5/min` login throttling, refresh token rotation + `RevokedToken` blacklisting, upload header verification (`jpg`/`png`/`webp`/`pdf`), and Admin NID approval workflow.
- ✅ **Booking Lifecycle, Schedule Conflicts & Reminders (`bookings`):** Direct & Open Request creation, quote submit/edit/withdraw/accept validation, future-slot overlap prevention (`409 SCHEDULE_CONFLICT`), upcoming job reminders, 1-hour auto-discard (`BOOKING_EXPIRED`), participant-only booking detail & provider contact masking (with customer's own `PENDING` address preserved), and lock enforcement.
- ✅ **System Chatbot, Chat & Security (`chat`):** Multi-turn `history` topic/area carry-over, **EN / বাংলা / Banglish** keyword & category matching, greetings/thanks/farewell handling, live `SystemSettings` rule reflection, Customer-scoped booking/invoice tracking, Provider-scoped live withdrawal blocker diagnosis, public card PII exclusion, prompt-injection blocking, attachment validation, and anon throttling.
- ✅ **Configurable Commission, Cash Due (`7-Day` Grace), Withdrawals & `SystemSettings` (`invoices`):** Read-only locked invoices (`INVOICE_LOCKED`), `৳0` zero-cost invoices, server-authoritative totals, SSLCommerz `validationserverAPI` + `verify_sign` IPN & dev sandbox gating (`ALLOW_SANDBOX_PAYMENTS`), Cash acknowledgement -> `CommissionLedger` `DUE` entry, `৳400` warn / `৳500` `7-day` (`168h`) grace countdown / auto-suspension + withdrawal block / auto-reactivation, partial due payoff via **Main Balance** / **Mobile Banking** / **Card**, `PENDING` `bKash`/`Nagad`/`Rocket` withdrawals excluding cash-in-hand (enforcing `min 0`, `৳5,000/day` cap, single-pending lock, `Total Withdrawn` counting `COMPLETED` payouts only, Admin approve w/ TrxID & reject refund), Admin `SystemSettings` dynamic rule updates without altering historical invoices/ledgers, refund reversals, and idempotent `migrate_commission_model` + `seed_voltfix` checks (`94` Django tests total).
- ✅ **Frontend Unit & UI Tests (`20` files / `89` Vitest tests):** Covers `AssistantWidget` (role-aware starter chips, multi-turn `history`, preview cards, `sessionStorage` persistence, EN/BN teaser popups, mouse/touch drag & mobile `MobileBottomBar` viewport clamping), `AdminWithdrawalsTab` (`Approve TrxID` / `Reject` dialogs & `SystemSettings` tab), `bookingUtils` (commission split, Direct vs. Bid helpers, future-only `Confirmed Schedule` filtering, 1-hour auto-discard countdown), `walletAndReceipt` (customer total-only receipt, provider net split, decimal hours billing, `PayDueModal`, and `WithdrawModal`), `bookingSchedule` (slot conflict blocking in Step 4), `search` (all 17 category pills, `"Showing X of Y"`, Bangla localization, `Load More`, `EmptyState`), `notificationDate` (`Today / Yesterday / date` & Bangla in `Asia/Dhaka`), `dateTime` (`formatBanglaTime12h`), `numberInput`, `geocoding`, `workTimer`, `authRefresh`, `LanguageContext`, `StarRating`, `JobProgressTracker`, `ReviewModal`, `AdminBusinessAnalytics`, and `ElectricianMap`.
- ✅ **CI Pipeline (GitHub Actions):** Automated backend (`python manage.py test` with CI test env vars) and frontend (`npm run build`) workflow in [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

---

## 🛡️ Security, Privacy & Performance

- **Environment-First Secrets & Fail-Closed Production Defaults:** `DJANGO_SECRET_KEY` is mandatory (no insecure fallback), `DJANGO_DEBUG` and `ALLOW_SANDBOX_PAYMENTS` default to `False`, `SECURE_SSL_REDIRECT` + `SECURE_HSTS_SECONDS` + `HttpOnly`/`Secure`/`SameSite=Lax` cookies activate in production, `custom_404`/`custom_500` return clean JSON responses when `DJANGO_DEBUG=False`, and the DRF Browsable API is disabled in production.
- **RBAC, Throttling & Token Rotation:** DRF defaults to `IsAuthenticated`; access JWTs expire in `30` minutes with `7`-day rotating/blacklisted refresh tokens (`RevokedToken`), per-endpoint throttling (`login: 5/min`, `ai_anon: 5/min`, `ai_daily: 30/day`, `ai_user: 60/min`), and strict participant/admin ownership checks across bookings, invoices, payments, SystemSettings, and chat.
- **Validated Media Uploads (`voltfix/uploads.py`):** Verifies actual image/PDF binary headers, enforces a `5 MB` cap, rejects `.svg`/HTML/executables, saves randomized filenames, and serves uploads with `X-Content-Type-Options: nosniff`.
- **Privacy Masking & Immutable Audit Trail:** Public search/profile responses strip PII/documents/exact coordinates, booking street addresses & customer phone numbers stay masked (`[Protected]`) from providers until `ACCEPTED` (while visible to the booking Customer owner and Admin), popups close cleanly on outside clicks, and administrative actions record immutable `AuditLog` entries.

---

## 👨‍💻 Author

**Abu Bakar Rakib**  
- Email: [rakibcdp@gmail.com](mailto:rakibcdp@gmail.com)

---

## 📄 License
This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
---
##  Contribution
- If anyone interested to contribute, please PR with your contributions.....
