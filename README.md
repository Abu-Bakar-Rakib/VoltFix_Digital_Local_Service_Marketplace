# ⚡ VoltFix — Digital Local Service Marketplace

[![CI Pipeline](https://github.com/Abu-Bakar-Rakib/VoltFix_Digital_Local_Service_Marketplace/actions/workflows/ci.yml/badge.svg)](https://github.com/Abu-Bakar-Rakib/VoltFix_Digital_Local_Service_Marketplace/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Python: >=3.11](https://img.shields.io/badge/Python->=3.11-blue.svg)](https://python.org)
[![Django: 5.2](https://img.shields.io/badge/Django-5.2-green.svg)](https://djangoproject.com)
[![DRF: 3.16](https://img.shields.io/badge/DRF-3.16-red.svg)](https://www.django-rest-framework.org)
[![React: 18](https://img.shields.io/badge/React-18-cyan.svg)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6.svg)](https://www.typescriptlang.org)
[![Admin Panel](https://img.shields.io/badge/Django_Admin-Active-0C4B33.svg)](http://localhost:8000/admin/)

> **VoltFix** is a full-stack **digital local service marketplace** connecting homeowners and businesses with verified, background-checked local specialists across all household and commercial trades — including electrical, plumbing, AC & HVAC, carpentry, appliance repair, painting, cleaning, pest control, and general handyman services. Built with a **Django 5.2 & Django REST Framework backend** and **React + TypeScript frontend**, it features real-time geospatial search, interactive Leaflet/Google mapping, conflict-free transactional booking, itemized digital invoicing, dispute mediation, and role-based administration.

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
9. [Real-Time Socket.io Gateway](#-real-time-socketio-gateway)
10. [Seed Test Accounts](#-seed-test-accounts)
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
1. **Admin NID & License Verification (`PENDING` ➔ `APPROVED` ➔ `REJECTED`)** before a service provider can log in or appear in search results.
2. **Geospatial Proximity Search (`ST_Distance_Sphere`)** with bounding-box prefiltering for sub-second lookups.
3. **Double-Booking Prevention** using atomic database transactions and interval overlap checks.
4. **Conditional Privacy Masking:** Exact street addresses and telephone numbers remain strictly hidden until the booking status advances to `ACCEPTED`.
5. **Itemized Digital Invoices:** Labor and parts breakdowns requiring explicit customer sign-off before payment execution.
6. **Per-Booking Real-Time Chat & Live Notifications:** Zero platform leakage with photo sharing, read receipts, and live socket alerts.
7. **Homepage AI Assistant Bot (`POST /api/chat/assistant`):** Bilingual (`EN`/`BN`) floating robot assistant on the landing page with live category/specialist context, quick-action navigation, and optional Gemini (`GEMINI_API_KEY`) support.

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
        SocketClient["Socket.io Client (Chat & Alerts)"]
    end

    subgraph Gateway ["Reverse Proxy & Web Server"]
        Nginx["Nginx Reverse Proxy / Static Host (:80)"]
    end

    subgraph API ["Backend Layer (Django 5.2 + Django REST Framework)"]
        Middleware["Security Stack: CORS, Rate-Limit, JWT / Session Auth"]
        RouterLayer["Django REST API Routes (/api/*)"]
        Controllers["Views & Serializers (DRF Validation)"]
        Services["Business Logic (Disputes, Bookings, Verifications)"]
        AdminPortal["Django Admin Portal (/admin/)"]
        Repos["Django ORM / Model Managers"]
        SocketServer["Real-Time Notification & Messaging Gateway (:8000)"]
    end

    subgraph Data ["Data & Storage Layer"]
        Database[("Relational Database (SQLite / MySQL Engine, 19 Models)")]
        Cloudinary[("Cloudinary / Local Media Uploads Storage")]
    end

    UI --> Nginx
    Nginx --> Router
    Router --> Query
    Query --> Forms
    Forms --> Maps
    SocketClient <--> SocketServer

    Nginx --> Middleware
    Middleware --> RouterLayer
    RouterLayer --> Controllers
    Controllers --> Services
    Services --> Repos
    Services --> SocketServer
    AdminPortal --> Repos
    Repos --> Database
    Services --> Cloudinary
```

### Layered Architecture Structure
- **Backend Apps (`backend/`):** Modular Django 5.2 + DRF apps (`accounts`, `electricians`, `bookings`, `invoices`, `chat`, `reviews`) plus core settings/routing in `backend/voltfix/`.
- **Frontend Modules (`frontend/src/`):** React 18 + TypeScript pages (`pages/`), role-aware components (`components/`), typed Axios API services (`services/`), contexts (`contexts/`), Bangladesh `Asia/Dhaka` (`GMT+6`) date/time utilities (`utils/dateTime.ts`), and bounded numeric input normalization (`utils/numberInput.ts`).
- **Real-Time & Admin:** Built-in Django Admin portal (`/admin/`) and WebSocket/Socket.io real-time gateway on port `8000`.

---

## 🧩 Use Case Diagram

```mermaid
flowchart LR
    Customer(["👤 Customer"])
    Provider(["🔧 Service Provider"])
    Admin(["🛡️ Admin"])

    subgraph Platform ["VoltFix Marketplace Platform"]
        UC1["Register & Sign In (Email + Password)"]
        UC2["Search & Filter Verified Specialists / Map"]
        UC3["Create Direct Booking or Open Bid Request"]
        UC4["Track Live Arrival & Job Progress"]
        UC5["Review & Pay Itemized Invoices"]
        UC6["Real-Time Chat & Read-Only History"]
        UC7["Rate, Review & File Disputes"]
        UC8["View Previous Activity (Completed / Cancelled)"]

        UC9["Register with NID, Photo & Trade License"]
        UC10["Sign In (Email + Password + NID after Approval)"]
        UC11["View Current-Day Jobs on Interactive Map"]
        UC12["Accept / Bid / Advance Status / Cancel Job"]
        UC13["Create Invoices & Acknowledge Payments"]

        UC14["Monitor Platform Revenue & Analytics Overview"]
        UC15["Inspect & Approve/Reject Provider NID & License"]
        UC16["Manage Verified User Directory & Suspend/Activate"]
        UC17["Resolve Customer/Provider Disputes & Audit Logs"]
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

### 1. Customer Panel (`/dashboard`, `/electricians/:id`, `/bookings/:id`, `/previous-activity`, `/settings`)
- **Service Discovery, Manual Location & Favorites:** Search verified specialists across all household & commercial trades by category, rating, hourly rate, and geospatial radius, bookmark trusted pros via **Save / Saved** (`GET /api/electricians/favorites`), or post an **Open Request** (with an inline **Set Location** map picker) for competitive quotes. Every map panel also includes a **Set Location** (`MapPin`) selector (area presets, click/drag pin, and Lat/Lng entry) as a fallback whenever device GPS is unavailable.
- **Compact Specialist Profile (`/electricians/:id`):** Displays verified credentials, hourly rate, **Save** / **Book Specialist** actions, live Online/24-7 Emergency status, **Weekly Hours** (`Today` highlight in `Asia/Dhaka` time), and **Customer Reviews** from verified completed jobs.
- **Live Order Tracking, Work Timer & Invoice-Gated Payments:** Track job progress (`PENDING` ➔ `ACCEPTED` ➔ `ON_THE_WAY` ➔ `IN_PROGRESS` ➔ `COMPLETED`) via a compact horizontal/mobile vertical `JobProgressTracker`, watch the live **Work Timer** (`IN_PROGRESS` ➔ frozen total duration on `COMPLETED`, controllable only by the provider), view a minimized **Live Arrival Tracker** (collapsible map with **Call** and **Chat** actions right beside the counterpart name when minimized, and automatic hide on `COMPLETED`), and receive instant dispatch/rejection alerts (**Instant Dispatch Alerts** shown once after booking without re-triggering on refresh, plus **Rejected by Specialist** notice cards right in **Present Tasks**). Unaccepted direct bookings show a **1-hour response window** countdown and are **automatically discarded** for both customer and provider if the provider neither accepts nor rejects within 1 hour. **Chat** remains disabled until accepted, **Cancel** locks once work starts (`IN_PROGRESS`), and **Pay** stays disabled until the provider marks the job `COMPLETED` **and** issues an invoice (`৳0` zero-charge invoices supported; internal provider payout figures stay hidden from customer payment/receipt views). Once paid, provider invoice editing locks and disappears automatically, and customers can leave a normal review with no preselected star rating.
- **Inline Previous Activity & Read-Only Chat History:** Switch to the inline **Previous Activity** tab inside `/dashboard` (or visit `/previous-activity`) to browse settled completed and cancelled/rejected orders and open **Chat History** in read-only mode.
- **Account Settings & Password Reset:** Update full name and phone number persistently via `PATCH /api/auth/me`, reset passwords via signed tokens (`/api/auth/forgot-password` & `/api/auth/reset-password`), and manage Theme and English/বাংলা Language toggles (plus SMS Message, Email Notification, and **Account Roles & Access** for non-admin accounts) in one unified **Preferences** card.

### 2. Service Provider Panel (`/electrician/dashboard`, `/bookings/:id`, `/settings`)
- **Verified Onboarding & Triple-Factor Login:**
  - Registration requires **NID number**, a **profile picture**, and optional **Trade License / Certification** (`ElectricianProfile` and `VerificationDocument` start in `PENDING` status; `User.isVerified = False`).
  - Providers cannot sign in until an **Admin** approves their application; thereafter, login requires **Email + Password + registered NID number**.
- **Focused Provider Workspace & Collapsible Overview Stats:** Toggle **Overview Stats** in the top bar (Total Earnings, Customer Rating, Assigned Jobs, Hourly Rate) and navigate cleanly across **Assigned Jobs** (showing provider-to-customer distance in km, **Accept Job** + **Reject** reason modal for `PENDING` jobs, and locked **Chat** prior to acceptance), **Open Bids Board**, inline **Previous Activity** (with `All`/`Completed`/`Cancelled` filters and search), and **Job Map**.
- **Current-Day Interactive Job Map & Nearby Distance Controls:** Displays **today's** (`Asia/Dhaka`) active assigned jobs and open bid requests with a pulsing emerald **Your location** marker matching the customer panel, an on-map **GPS** button (actual device location), and mouse-wheel zoom (`scrollWheelZoom`). Whenever location permission is unavailable or denied, a **fixed center pin** overlay lets the provider zoom/pan with their mouse and click **Set** to pin their exact position. The **Nearby Jobs** panel lets providers quickly set and save their service distance (`5 km`, `10 km`, `15 km`, `25 km`, `50 km`) and filter matching jobs.
- **Unified Account Settings (`/settings#rates`):** Hourly rate, service radius, bio, **Service Catalog** (`FIXED`, `HOURLY`, `INSPECTION`), **Weekly Working Days & Hours** (presets + individual `Sun`–`Sat` toggles), and **Time-Off** scheduling are all managed together under **Account Settings**.
- **Job Management, Live Timer & Billing:** Advance dispatch status (`ACCEPTED` ➔ `ON_THE_WAY` ➔ `IN_PROGRESS` ➔ `COMPLETED`) with automatic start/stop **Work Timer**, **Accept** / **Reject** `PENDING` requests within the **1-hour window** (unanswered requests automatically discard from both queues after 1 hour: `BOOKING_EXPIRED`) or **Cancel** prior to `IN_PROGRESS`, issue or update itemized invoices (including `৳0` invoices before payment; hidden and locked once payment is settled), file disputes if needed, and acknowledge customer payments.

### 3. Admin Panel (`/admin` & Django Admin `/admin/`)
- **Vertical Left Modules Sidebar:**
  - **Overview:** Live KPI cards for **Total Revenue**, **Platform Earnings** (10% commission), **Total Bookings**, and **Registered Users**, plus an interactive **Business Analytics** suite (`AdminBusinessAnalytics`) featuring **Daily (`7D`/`14D`/`30D`)**, **Month-wise (`Jan`–`Dec`)**, and **Year-wise** selectors/charts, **Revenue vs. Bookings** toggle, clickable month/year filtering that updates every visual, **Booking Funnel** donut chart, **Payment Channels** & **Top Service Categories** breakdowns, **Business Health** metrics (`Completion Rate`, `Avg Order Value`, `Action Queue`), **Refresh**, and **Export CSV**.
  - **Verification Queue:** Inspect pending service provider applicants with their **profile photo**, **NID number**, **Trade License / Certification**, city, experience, and skills — then **Approve** or **Deny** with a rejection reason. Approving syncs `ElectricianProfile`, `VerificationDocument`, `User.isVerified = True`, and sends an in-app notification.
  - **User Directory:** Search, **Export CSV**, and manage **verified/approved** customers, service providers, and admins (`Suspend Access` / `Activate`). Unverified/pending providers remain strictly in the Verification Queue until approved.
  - **Dispute Desk:** Review and resolve or reject customer/provider booking disputes with resolution notes.
  - **Categories:** Create new household/commercial service categories and toggle active/inactive availability (`/api/admin/categories`).
  - **Audit Logs:** Inspect chronological system and admin action logs.
- **Tools & Portal:** Upload an admin avatar file or set a photo URL (`/api/admin/avatar`), click the header avatar to preview it full-size, or launch the **Django Admin Portal** (`http://localhost:8000/admin/`).

---

## 🗄️ Database Schema & ER Diagram

The Django backend normalizes the platform across **19 core relational models**:

```mermaid
erDiagram
    User ||--o| ElectricianProfile : "owns profile"
    User ||--o{ Address : "saves"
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

    Category ||--o{ Service : "categorizes"

    Booking ||--o{ BookingPhoto : "attaches"
    Booking ||--o{ BookingStatusHistory : "tracks"
    Booking ||--o{ Quote : "receives"
    Booking ||--o| Invoice : "billed by"
    Booking ||--o| Review : "rated via"
    Booking ||--o{ Message : "discusses in"
    Booking ||--o{ Dispute : "disputed in"

    Invoice ||--o{ Payment : "settled via"

    User {
        uuid id PK
        string email UK
        string name
        string phone
        string avatarUrl
        enum role "CUSTOMER | ELECTRICIAN | ADMIN"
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
        float hourlyRate
        float ratingAverage
        int reviewCount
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
| **`CUSTOMER`** | Consumer Portal | Browse verified electricians, create direct or open bookings, upload damage photos, approve invoices, real-time chat, review completed jobs, save favorites, submit disputes. |
| **`ELECTRICIAN`** | Professional Dashboard | Manage hourly rates & service catalog, set weekly schedules & time-off dates, toggle live availability, submit ID/trade licenses, accept/reject booking requests, advance dispatch status, submit labor+parts invoices, reply to reviews. |
| **`ADMIN`** | Platform Governance | Review and approve/reject electrician credentials, audit dispute evidence, manage service categories, inspect platform-wide audit logs, monitor platform revenue and booking metrics. |

---

## ⚡ Key Functional Highlights

### 1. Geospatial Electrician Discovery (`ST_Distance_Sphere`)
- **Bounding Box Pre-filtering:** Computes a minimum/maximum latitude and longitude bounding box based on the search center and radius in kilometers before computing exact spherical distance.
- **Accurate Distance Sorting:** Employs MySQL `ST_Distance_Sphere(POINT(lng, lat), POINT(e_lng, e_lat))` (with automatic Haversine mathematical fallback in offline mode) to yield distance in kilometers with zero query degradation.

### 2. Double-Booking Prevention & Status Lifecycle
- **Conflict Checking:** Before a booking is accepted or created, the system checks for any overlapping booking where `scheduledAt` falls within `(existing.scheduledAt - new.duration)` and `(existing.scheduledAt + existing.duration)` under active statuses (`PENDING`, `ACCEPTED`, `ON_THE_WAY`, `IN_PROGRESS`).
- **Atomic State Transitions:**
  $$\text{PENDING} \longrightarrow \text{ACCEPTED} \longrightarrow \text{ON\_THE\_WAY} \longrightarrow \text{IN\_PROGRESS} \longrightarrow \text{COMPLETED}$$
  *(With branch states: `CANCELLED` — including automatic 1-hour timeout discard for unanswered `DIRECT` bookings — and `DISPUTED`)*.
- **1-Hour Unaccepted Booking Auto-Discard:** Any `DIRECT` booking remaining `PENDING` for 1 hour without provider acceptance or rejection is automatically discarded (`CANCELLED`, `cancelledBy = None`), removed from both customer and provider active queues, logged in `BookingStatusHistory`, notified to both users, and blocked from late acceptance (`BOOKING_EXPIRED`).
- **Audited History:** Every transition generates a persistent `BookingStatusHistory` record with actor ID, source status, destination status, timestamp, and optional reason.

### 3. Conditional Privacy Safeguard
- In compliance with privacy standards, a customer's specific street address, apartment unit, and telephone number are completely masked (`***-***-XXXX` and `Area visible upon booking acceptance`) until the electrician officially accepts the booking.

### 4. Interactive 4-Step Booking Wizard
1. **Service Selection:** Choose from category-filtered services (inspection, hourly wiring, emergency breaker fix) with transparent pricing.
2. **Problem Details & Photos:** Detailed problem notes with multi-photo upload support.
3. **Location, Map Pin Drop & Address Auto-Fill:** Select a saved address or set coordinates via map click, pin drag, **Set Location** presets, or GPS — automatically reverse-geocoding the **Street Address** and **City / Area** (via OpenStreetMap Nominatim) while keeping inputs freely editable.
4. **Schedule & Priority:** Select scheduled date/time slot, toggle **Normal** vs. **⚡ 24/7 Emergency Dispatch**, review total breakdown, and confirm.

### 5. Dual-Engine Interactive Mapping & Fixed Center Pin Fallback
- **Zero-Config OpenStreetMap / Leaflet:** Fully operational out-of-the-box with free OpenStreetMap tiles, zero API key requirements, responsive mobile heights, and mouse-wheel zoom (`scrollWheelZoom`).
- **Official Google Maps Platform Integration:** Includes dark-mode styled vector tiles, radius circles, custom glowing electrician markers, and booking InfoWindows using `@googlemaps/js-api-loader`.
- **Fixed Center Pin & Preset Fallback:** Both the Customer Search map (`ElectricianMap`) and Provider **Job Map** (`CustomerWorkMap`) provide streamlined GPS controls and switch to a **fixed center pin** mode (zoom/pan with mouse and click **Set**) whenever device location permission is denied, while `LocationPickerMap` offers preset neighborhoods, map pinning, and automatic street address fill.

### 6. Unified Bangladesh Standard Time (`Asia/Dhaka`, GMT+6)
- **End-to-End BD Formatting:** All customer, provider, and admin timestamps, booking date pickers, chat timestamps, notifications, weekly schedule `Today` checks, and PDF receipts format and parse strictly in `Asia/Dhaka` (`GMT+6`, e.g. `30 Nov 2026, 05:30 PM`).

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

---

## 📡 API Specification

Interactive Swagger / OpenAPI 3.0 documentation is available at `http://localhost:8000/api/docs`.

### Authentication (`/api/auth`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/auth/register` | Register customer or service provider (NID + profile photo + optional trade license) | No |
| `POST` | `/api/auth/login` | Authenticate with email/password (plus NID number & admin approval for providers) | No |
| `POST` | `/api/auth/refresh-token` | Exchange refresh token for fresh access token | Cookie |
| `POST` | `/api/auth/logout` | Invalidate current refresh token and clear cookie | Cookie |
| `GET` / `PATCH` | `/api/auth/me` | Fetch or update currently authenticated user's name and phone | Bearer |
| `POST` | `/api/auth/forgot-password` | Request password reset token | No |
| `POST` | `/api/auth/reset-password` | Reset password using verified token | No |

### Admin Console (`/api/admin`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/admin/analytics` | Fetch platform KPIs plus Daily/Month-wise/Year-wise series, funnel breakdown, payment mix & top categories (supports `?view=&year=&month=`) | Admin |
| `GET` | `/api/admin/verifications` | List pending service provider applications with NID & trade license documents | Admin |
| `POST` | `/api/admin/verifications/:profileId` | Approve or reject a provider application (syncs `isVerified` & documents) | Admin |
| `GET` | `/api/admin/users` | List verified/approved directory users | Admin |
| `PATCH` | `/api/admin/users/:id/status` | Activate or suspend a user account | Admin |
| `GET` | `/api/admin/disputes` | List booking disputes | Admin |
| `POST` | `/api/admin/disputes/:id/resolve` | Resolve or reject a dispute with notes | Admin |
| `GET` | `/api/admin/audit-logs` | Fetch recent administrative audit logs | Admin |
| `POST` | `/api/admin/avatar` | Upload admin avatar file or set avatar URL | Admin |
| `GET` / `POST` | `/api/admin/categories` | List all service categories or create a new category | Admin |
| `PATCH` | `/api/admin/categories/:id` | Update category details or toggle active status | Admin |

### Search & Profiles (`/api/electricians`, `/api/search`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/search` | Search verified specialists with geo-radius, category, rating, price, and sorting | No |
| `GET` | `/api/electricians/:id` | Fetch specialist public profile, services, and reviews | No |
| `GET` | `/api/electricians/favorites` | List customer's saved favorite specialists | Customer |
| `POST` / `DELETE` | `/api/electricians/:id/favorite` | Save or remove a specialist from favorites | Customer |
| `PATCH` | `/api/electricians/me/profile` | Update specialist bio, radius, coordinates, experience | Electrician |
| `POST` | `/api/electricians/me/services` | Add a new service to catalog (`FIXED`, `HOURLY`, `INSPECTION`) | Electrician |
| `PATCH` / `DELETE` | `/api/electricians/me/services/:id` | Update or remove a service | Electrician |
| `POST` | `/api/electricians/me/availability` | Update weekly recurring availability slots | Electrician |
| `POST` | `/api/electricians/me/time-off` | Register unavailable time-off dates | Electrician |
| `POST` | `/api/electricians/me/toggle-online` | Toggle specialist availability online/offline | Electrician |
| `POST` | `/api/electricians/me/documents` | Upload trade certification or photo ID for admin review | Electrician |

### Bookings & Lifecycle (`/api/bookings`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/bookings` | Create direct booking or open request with conflict checks | Customer |
| `GET` | `/api/bookings` *(or `/my`)* | List user's bookings (auto-discards stale >1h unanswered direct bookings first) | Customer / Pro |
| `GET` | `/api/bookings/:id` | Get booking detail with privacy masking if not accepted | Authenticated |
| `PATCH` | `/api/bookings/:id/status` | Advance status (`ACCEPTED`, `ON_THE_WAY`, `IN_PROGRESS`, `COMPLETED`); rejects expired >1h `PENDING` direct bookings (`BOOKING_EXPIRED`) | Provider / Admin |
| `POST` | `/api/bookings/:id/cancel` | Reject `PENDING` or cancel prior to `IN_PROGRESS` (`BOOKING_LOCKED` after work starts); sends notification | Authenticated |

### Invoices & Payments (`/api/invoices`, `/api/payments`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/invoices/:bookingId` *(or `/create`)* | Electrician issues or updates itemized invoice (supports `৳0`; locked after payment: `ALREADY_PAID`) | Electrician |
| `GET` | `/api/invoices/:bookingId` | Fetch invoice details for a booking | Authenticated |
| `PATCH` | `/api/invoices/:id/approve` | Customer approves invoice for settlement | Customer |
| `POST` | `/api/payments/` | Settle payment via bKash/Nagad/Rocket/Card/Cash (requires `COMPLETED` status + issued invoice: `INVOICE_REQUIRED`) | Customer |
| `POST` | `/api/payments/:paymentId/acknowledge` | Service provider acknowledges payment receipt | Electrician |

### Real-Time Chat (`/api/chat`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/chat/:bookingId` | Fetch chat history for an authorized booking | Authenticated |
| `POST` | `/api/chat/:bookingId` | Send text message or photo attachment (locked before `ACCEPTED`: `BOOKING_NOT_ACCEPTED`) | Authenticated |
| `POST` | `/api/chat/:bookingId/read` | Mark all unread messages as read | Authenticated |

### Reviews, Ratings & Disputes (`/api/reviews`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/reviews` | Submit explicit star rating (1–5, no default) and optional comment after completion | Customer |
| `GET` | `/api/reviews/electrician/:id` | List verified reviews for a service provider | No |
| `POST` | `/api/reviews/:id/reply` | Service provider submits public reply to customer review | Electrician |
| `POST` | `/api/reviews/disputes` | Customer or provider files a booking dispute for Admin review | Authenticated |

---

## 🔌 Real-Time Socket.io Gateway

VoltFix exposes a bidirectional Socket.io gateway on port `8000`:

| Event Channel | Payload | Description |
|---|---|---|
| `join_booking` | `{ bookingId }` | Authenticated client joins room for specific booking |
| `leave_booking`| `{ bookingId }` | Leaves chat room |
| `send_message` | `{ bookingId, message, senderId }` | Broadcasts new message to chat participants |
| `typing` | `{ bookingId, isTyping, userName }` | Real-time typing indicators |
| `message_read` | `{ bookingId, messageIds }` | Emits read receipts |
| `notification` | `{ userId, title, body, type }` | Real-time pop-up notification pushed to client |

---

## 🔑 Seed Test Accounts

The platform includes pre-seeded accounts configured via `python manage.py seed_voltfix`:

| Role | Name | Email | Password | Details & Access |
|---|---|---|---|---|
| **Admin** | System Administrator | `admin@voltfix.com` | `Admin@12345` | Full platform governance, license verifications, disputes, metrics (`/admin` and Django Admin at `/admin/`) |
| **Service Provider** | Tariqul Islam (Master Electrician) | `tariqul.electric@gmail.com` | `Electrician@123` | Verified service provider, dispatch calendar, quotes, invoice creation (`/electrician/dashboard`) |
| **Customer** | Arif Chowdhury | `arif.chowdhury@gmail.com` | `Customer@123` | Active customer profile, bookings, quote approvals, reviews (`/dashboard`) |

> 💡 **Quick Sign-In Options:** On the frontend sign-in page (`/login`), click **"As Customer"** or **"As Service Provider"** to autofill credentials into the form with one click. Automatic submission is turned off so you can inspect your credentials before clicking **Sign In**. For the **Admin Dashboard**, enter `admin@voltfix.com` / `Admin@12345` to navigate directly to `/admin`.

---

## 📊 Architecture & System Diagrams (`diagram/`)

High-resolution architectural and workflow diagrams are available in [`diagram/`](diagram/):

| Diagram | File | Description |
|---|---|---|
| **Use Case Diagram** | [`diagram/use_case_diagram.png`](diagram/use_case_diagram.png) | Customer, Service Provider, and Admin actors with system boundary & core use cases |
| **Entity Relationship Diagram (ERD)** | [`diagram/erd.png`](diagram/erd.png) | All 19 normalized Django ORM models across 5 domain modules |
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
   - Visualizes verified electricians with custom electric pin markers and dynamic radius circles, **View Profile** + **Book Direct** actions on every card, a streamlined **Use Device Location** control, mouse-wheel zoom, and **fixed center pin** placement when GPS permission is denied. Includes sidebar filters for distance, ratings, price brackets, and emergency availability.
3. **Specialist Profile (`/electricians/:id`):**
   - Compact view displaying verified badge, rating, experience, service radius, skill pills, hourly rate, **Save** / **Book Specialist** actions, live Online/24-7 Emergency status, **Weekly Hours** (`Today` highlighted in Bangladesh `Asia/Dhaka` time), and **Customer Reviews** from verified completed jobs.
4. **4-Step Booking Wizard:**
   - Guided flow preventing user drop-off: Step 1 (Service Selection), Step 2 (Problem Details & Photos), Step 3 (Address & Map Pin with GPS, **Set Location** presets, and automatic OpenStreetMap street address fill), Step 4 (BD `GMT+6` Date/Time Slot & Emergency Dispatch).
5. **Real-Time Per-Booking Chat Drawer:**
   - Slide-over live messaging panel (locked until the provider accepts the booking) supporting photo sharing, live typing indicators, read receipts, and `Asia/Dhaka` timestamps.
6. **Service Provider Operations Dashboard (`/electrician/dashboard`):**
   - Collapsible **Overview Stats** bar, **Assigned Jobs** (showing provider-to-customer distance, **Accept Job** + **Reject** modal, live/stopped **Work Timer**, and chat locked before acceptance), **Open Bids Board**, inline **Previous Activity**, and current-day **Job Map** with on-map **GPS**, mouse-zoom + **fixed center pin** fallback, draggable base marker, and **Nearby Jobs** distance presets (`5`–`50 km`).
7. **Customer Hub (`/dashboard`) & Live Tracking Detail (`/bookings/:id`):**
   - Single consolidated active booking card, **Rejected by Specialist** alert notices in Present Tasks, minimized **Live Arrival Tracker** (collapsible map with **Call** and **Chat** buttons beside the counterpart name when minimized), real-time **Work Timer** (`IN_PROGRESS` ➔ `COMPLETED`), cancellation locked after work starts, invoice- and completion-gated **Pay** flow (bKash, Nagad, Rocket, Card, or Cash, hiding internal provider payout amounts from customer views), un-preselected star review modal (`ReviewModal`), Quotes & Bids, Open Request form, and inline **Previous Activity**.
8. **Admin Control Panel (`/admin`):**
   - Platform KPIs with interactive **Business Analytics** (Daily trend, clickable Month-wise & Year-wise bar charts, Booking Funnel donut, Payment Channels & Top Categories breakdowns, and Completion Rate / Avg Order Value strip), electrician document verification queue, user account management, dispute mediation, categories, and platform audit trail.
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

### 1. Clone & Install Dependencies
```bash
# Clone the repository
git clone https://github.com/voltfix/voltfix.git
cd VoltFix

# Install frontend dependencies
npm install

# Install Django backend dependencies
cd backend
pip install -r requirements.txt
cd ..
```

### 2. Initialize Database & Seed Sample Data
```bash
cd backend

# Run Django database migrations
python manage.py makemigrations
python manage.py migrate

# Seed database with initial Admin, Categories, Electricians, and Bookings
python manage.py seed_voltfix

cd ..
```

### 3. Start Development Servers
Launch the Django backend and Vite frontend in separate terminals:
```bash
# Terminal 1 — Django backend (port 8000)
cd backend && python manage.py runserver

# Terminal 2 — Vite frontend (port 5173)
cd frontend && npm run dev
```

- **Backend API & Django Admin:** `http://127.0.0.1:8000`
- **Django Admin Portal:** `http://127.0.0.1:8000/admin/` *(Login: `admin@voltfix.com` / `Admin@12345`)*
- **Frontend Web UI:** `http://localhost:5173`
- **Frontend Admin Dashboard:** `http://localhost:5173/admin` *(Login: `admin@voltfix.com` / `Admin@12345`)*
- **API Health Check:** `http://127.0.0.1:8000/api/health`

---

## 🧪 Testing & Quality Assurance

VoltFix includes automated test suites for both **Django REST Framework** and **Vitest + React Testing Library**:

```bash
# Run backend Django test suite
cd backend
python manage.py test

# Run frontend TypeScript check, Vite build, and Vitest suite
cd frontend
npx tsc --noEmit && npm run build && npm test -- --run
```

### Test Coverage Highlights:
- ✅ **Authentication & Verification:** Customer & Service Provider registration, password hashing, JWT authentication, and approval flows.
- ✅ **Booking Lifecycle, Guards & Double-Booking Prevention:** Booking creation, interval overlap detection, status progression (`PENDING` ➔ `ACCEPTED` ➔ `ON_THE_WAY` ➔ `IN_PROGRESS` ➔ `COMPLETED`), 1-hour auto-discard of unanswered direct bookings (`BOOKING_EXPIRED`), provider-only work completion, locked cancellation after `IN_PROGRESS`, locked chat before acceptance, and customer notifications on provider rejection (`29` Django tests total across backend apps, including `/api/admin/analytics` period breakdowns).
- ✅ **Invoice Issuance, Guards & Payments:** Dispatch endpoint (`POST`/`GET /api/invoices/:bookingId`), `৳0` zero-cost invoice support, invoice-required payment gate (`INVOICE_REQUIRED`), post-payment invoice lock (`ALREADY_PAID`), settlement via bKash, Card, and Cash (`COD`), auto-disbursement tracking, and provider earnings totals.
- ✅ **Reviews, Ratings & Disputes:** Explicit `1–5` star rating requirement (`INVALID_RATING`), optional comments, rating recalculation, and dispute resolution.
- ✅ **Frontend Unit & UI Tests (`10` files / `32` Vitest tests):** Covers `bookingUtils` (quote matching & 1-hour auto-discard countdown/flags), `numberInput` (leading-zero stripping & realistic bounds), `geocoding` (Nominatim formatting/fallbacks), `workTimer` (live `IN_PROGRESS` stopwatch & frozen `COMPLETED` duration), `dateTime` (`Asia/Dhaka` GMT+6 formatting), `LanguageContext`, `StarRating`, `JobProgressTracker`, `ReviewModal` (no predefined star, required rating validation), and `AdminBusinessAnalytics` (Daily, Month-wise, Year-wise, and breakdown filtering).
- ✅ **CI Pipeline (GitHub Actions):** Automated backend (`python manage.py test`) and frontend (`tsc`, `vite build`, `vitest`) workflow in [`.github/workflows/ci.yml`](.github/workflows/ci.yml).

---

## 🛡️ Security, Privacy & Performance

- **SQL & Input Safety:** Django ORM parameterized queries prevent SQL injection, paired with DRF serializer validation and React Hook Form + Zod frontend schemas.
- **Token & Session Security:** PyJWT access/refresh tokens (`accounts/authentication.py`), Django Admin session isolation, and origin-restricted CORS (`django-cors-headers`).
- **Privacy Masking:** Customer contact numbers and street addresses are sealed behind booking-acceptance and role checks, preventing off-platform leakage prior to job acceptance.
- **Outside-Click Safe Popups & Audit Trail:** Header notification/chat/profile popups close cleanly on outside click or route navigation, and administrative actions record immutable `AuditLog` entries.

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
