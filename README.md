# ⚡ VoltFix — Digital Local Service Marketplace

[![CI Pipeline](https://github.com/Abu-Bakar-Rakib/VoltFix_Digital_Local_Service_Marketplace/actions/workflows/ci.yml/badge.svg)](https://github.com/Abu-Bakar-Rakib/VoltFix_Digital_Local_Service_Marketplace/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Python: >=3.11](https://img.shields.io/badge/Python->=3.11-blue.svg)](https://python.org)
[![Django: 5.2](https://img.shields.io/badge/Django-5.2-green.svg)](https://djangoproject.com)
[![DRF: 3.16](https://img.shields.io/badge/DRF-3.16-red.svg)](https://www.django-rest-framework.org)
[![React: 18](https://img.shields.io/badge/React-18-cyan.svg)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6.svg)](https://www.typescriptlang.org)
[![Admin Panel](https://img.shields.io/badge/Django_Admin-Active-0C4B33.svg)](http://localhost:5000/admin/)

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
11. [UI & Screenshots Walkthrough](#-ui--screenshots-walkthrough)
12. [Local Development & Setup](#-local-development--setup)
13. [Testing & Quality Assurance](#-testing--quality-assurance)
14. [Security, Privacy & Performance](#-security-privacy--performance)

---

## 🎯 Problem Statement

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
        SocketServer["Real-Time Notification & Messaging Gateway (:5000)"]
    end

    subgraph Data ["Data & Storage Layer"]
        Database[("Relational Database (SQLite / MySQL Engine, 31 Tables)")]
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
- **Routes (`/src/routes`):** Declarative route definitions mapping URI endpoints and HTTP verbs to controller actions with authentication and role-guard middlewares.
- **Controllers (`/src/controllers`):** Request parsing, Zod schema validation, response formatting, and HTTP status code dispatch.
- **Services (`/src/services`):** Pure business logic, transactional lifecycle management, conflict checking, rating recalculations, and privacy filters.
- **Repositories (`/src/repositories`):** Normalized data access through Prisma ORM with spatial query execution and dual-mode data persistence.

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

    Admin --> UC14
    Admin --> UC15
    Admin --> UC16
    Admin --> UC17
    Admin --> UC18
```

---

## 🖥️ Platform Panels (Customer, Service Provider & Admin)

### 1. Customer Panel (`/dashboard`, `/bookings/:id`, `/previous-activity`, `/settings`)
- **Service Discovery & Favorites:** Search verified specialists across all household & commercial trades by category, rating, hourly rate, and geospatial radius, bookmark trusted pros via **Save / Saved** (`GET /api/electricians/favorites`), or post an **Open Request** for competitive quotes.
- **Live Order Tracking & Controls:** Track job progress (`PENDING` ➔ `ACCEPTED` ➔ `ON_THE_WAY` ➔ `IN_PROGRESS` ➔ `COMPLETED`), view live GPS arrival distance on the map, **Reschedule** `PENDING`/`ACCEPTED` bookings, and receive dispatch alerts (both dispatch alerts and **Call Specialist** / **Call Customer** buttons are hidden once completed or cancelled).
- **Invoicing, Payments, Reviews & Disputes:** Review itemized labor/parts invoices, settle fees (bKash, Nagad, card, or cash), submit star ratings/reviews, file disputes (`POST /api/reviews/disputes`) on `IN_PROGRESS`/`COMPLETED` orders, or cancel active bookings prior to `IN_PROGRESS`.
- **Previous Activity & Read-Only Chat History:** Browse completed and cancelled orders in `/previous-activity` and open **Chat History** in read-only mode (no new messages can be sent once a booking is completed or cancelled).
- **Account Settings & Password Reset:** Update full name and phone number persistently via `PATCH /api/auth/me`, reset passwords via signed tokens (`/api/auth/forgot-password` & `/api/auth/reset-password`), and switch between English/বাংলা and Light/Dark themes.

### 2. Service Provider Panel (`/electrician/dashboard`, `/bookings/:id`, `/settings`)
- **Verified Onboarding & Triple-Factor Login:**
  - Registration requires **NID number**, a **profile picture**, and optional **Trade License / Certification** (`ElectricianProfile` and `VerificationDocument` start in `PENDING` status; `User.isVerified = False`).
  - Providers cannot sign in until an **Admin** approves their application; thereafter, login requires **Email + Password + registered NID number**.
- **Workbench Queue & Open Bids Board:** Accept or decline direct booking requests, or submit competitive price quotes on open customer requests.
- **Current-Day Interactive Work Map:** Displays only **today's** active assigned jobs and open bid requests (excluding previous days' work and completed jobs) with stable zoom controls.
- **Services, Schedule & Earnings Tab:** Manage offered services (`FIXED`, `HOURLY`, `INSPECTION`) across all household categories, configure weekly availability slots and time-off dates, and view gross earnings, 10% platform commission, and net take-home totals.
- **Job Management & Billing:** Advance dispatch status (`ACCEPTED` ➔ `ON_THE_WAY` ➔ `IN_PROGRESS` ➔ `COMPLETED`), **Reschedule** or **Cancel** bookings when needed (before `IN_PROGRESS`/`COMPLETED`), generate itemized invoices, file disputes if needed, and acknowledge customer payments.

### 3. Admin Panel (`/admin` & Django Admin `/admin/`)
- **Vertical Left Modules Sidebar:**
  - **Overview:** Live KPI cards for **Total Revenue**, **Platform Earnings** (10% commission), **Total Bookings** (with completed count), and **Registered Users** (verified customers & approved specialists), with **Export CSV**.
  - **Verification Queue:** Inspect pending service provider applicants with their **profile photo**, **NID number**, **Trade License / Certification**, city, experience, and skills — then **Approve** or **Deny** with a rejection reason. Approving syncs `ElectricianProfile`, `VerificationDocument`, `User.isVerified = True`, and sends an in-app notification.
  - **User Directory:** Search, **Export CSV**, and manage **verified/approved** customers, service providers, and admins (`Suspend Access` / `Activate`). Unverified/pending providers remain strictly in the Verification Queue until approved.
  - **Dispute Desk:** Review and resolve or reject customer/provider booking disputes with resolution notes.
  - **Categories:** Create new household/commercial service categories and toggle active/inactive availability (`/api/admin/categories`).
  - **Audit Logs:** Inspect chronological system and admin action logs.
- **Tools & Portal:** Upload an admin avatar file or set a photo URL (`/api/admin/avatar`), click the header avatar to preview it full-size, or launch the **Django Admin Portal** (`http://localhost:5000/admin/`).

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
        float taxAmount
        float totalAmount
        enum status "PENDING_APPROVAL | APPROVED | PAID | REJECTED"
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
  *(With branch states: `CANCELLED` and `DISPUTED`)*.
- **Audited History:** Every transition generates a persistent `BookingStatusHistory` record with actor ID, source status, destination status, timestamp, and optional reason.

### 3. Conditional Privacy Safeguard
- In compliance with privacy standards, a customer's specific street address, apartment unit, and telephone number are completely masked (`***-***-XXXX` and `Area visible upon booking acceptance`) until the electrician officially accepts the booking.

### 4. Interactive 4-Step Booking Wizard
1. **Service Selection:** Choose from category-filtered services (inspection, hourly wiring, emergency breaker fix) with transparent pricing.
2. **Problem Details & Photos:** Detailed problem notes with multi-photo upload support.
3. **Location & Interactive Map Pin Drop:** Select saved address or drop an interactive pin on the map to set exact coordinates, with one-click "Use My GPS" assistance.
4. **Schedule & Priority:** Select scheduled date/time slot, toggle **Normal** vs. **⚡ 24/7 Emergency Dispatch**, review total breakdown, and confirm.

### 5. Dual-Engine Interactive Mapping (Google Maps & OpenStreetMap)
- **Zero-Config OpenStreetMap / Leaflet:** Fully operational out-of-the-box with free OpenStreetMap tiles, zero API key requirements, and zero usage limits.
- **Official Google Maps Platform Integration:** Includes dark-mode styled vector tiles, radius circles, custom glowing electrician markers, and booking InfoWindows using `@googlemaps/js-api-loader`.
- **In-App Provider Switcher & Key Manager:** Seamlessly switch between Google Maps and OpenStreetMap via the floating header badge on the map, with an in-app dialog to paste and test your Google Cloud API Key on the fly.

### 6. Bilingual Localization (English & বাংলা)
- **Native Internationalization:** Instant language switching between **English (EN)** and **বাংলা (BN)** across the platform without page reload.
- **Universal Language Switcher:** Available in the sticky Navbar, mobile drawer menu, and platform footer.
- **Localized Workflows:** Fully localized Search & Map filters, service categories, technician cards, urgent 24/7 emergency dispatch, and the 4-step Booking Wizard.
- **Persistent Preferences:** User language choice is automatically remembered in `localStorage` and updates the document `lang` attribute.

### 7. Dual Themes (Dark & Light Mode)
- **1-Click Theme Toggle:** Seamless switching between **Dark** and **Light** themes via the Sun/Moon toggle button in the Navbar, Mobile Drawer, and Footer.
- **Class-Based Tailwind CSS:** Instant reactivity using the `dark` class strategy on `document.documentElement` without layout shifts or reloading.
- **Persistent Choice:** Automatically remembers your preferred theme in `localStorage` and honors system `prefers-color-scheme`.
- **Refined Aesthetics:** Dark mode provides high-contrast neon volt accents over deep slate surfaces, while Light mode delivers clean, crisp typography with elegant glassmorphism.

---

## 📡 API Specification

Interactive Swagger / OpenAPI 3.0 documentation is available at `http://localhost:5000/api/docs`.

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
| `GET` | `/api/admin/analytics` | Fetch platform revenue, commission, booking, and verified user metrics | Admin |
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
| `GET` | `/api/bookings` | List user's bookings (filtered by role and status) | Customer / Pro |
| `GET` | `/api/bookings/:id` | Get booking detail with privacy masking if not accepted | Authenticated |
| `PATCH` | `/api/bookings/:id/status` | Advance status (`ACCEPTED`, `ON_THE_WAY`, `COMPLETED`, etc.) | Pro / Customer |
| `POST` | `/api/bookings/:id/cancel` | Cancel booking according to cancellation policy | Authenticated |
| `POST` | `/api/bookings/:id/reschedule` | Reschedule booking to a new conflict-free time slot | Authenticated |

### Invoices & Billing (`/api/invoices`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/invoices` | Electrician creates itemized invoice (labor + parts + tax) | Electrician |
| `GET` | `/api/invoices/:id` | Fetch invoice details for a booking | Authenticated |
| `PATCH` | `/api/invoices/:id/approve` | Customer approves invoice for settlement | Customer |

### Real-Time Chat (`/api/chat`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `GET` | `/api/chat/:bookingId/messages`| Fetch chat history for an authorized booking | Authenticated |
| `POST` | `/api/chat/:bookingId/messages`| Send text message or photo attachment | Authenticated |
| `POST` | `/api/chat/:bookingId/read` | Mark all unread messages as read | Authenticated |

### Reviews, Ratings & Disputes (`/api/reviews`)
| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/reviews` | Submit rating (1-5) and comment strictly after `COMPLETED` | Customer |
| `GET` | `/api/reviews/electrician/:id` | List verified reviews for a service provider | No |
| `POST` | `/api/reviews/:id/reply` | Service provider submits public reply to customer review | Electrician |
| `POST` | `/api/reviews/disputes` | Customer or provider files a booking dispute for Admin review | Authenticated |

---

## 🔌 Real-Time Socket.io Gateway

VoltFix exposes a bidirectional Socket.io gateway on port `5000`:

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

## 🖥️ UI & Screenshots Walkthrough

1. **Homepage & Emergency Hero Banner:**
   - Features rapid search by zip code/city, service category tiles, and an instant **"Need an Emergency Electrician?"** rapid dispatch button.
2. **Geospatial Search & Interactive Leaflet Map:**
   - Visualizes verified electricians with custom electric pin markers and dynamic radius circles. Includes sidebar filters for distance, ratings, price brackets, and emergency availability.
3. **Electrician Profile & Credentials Verification Badge:**
   - Displays master credentials, license numbers, hourly rates, verified customer reviews, portfolio gallery, and weekly availability slots.
4. **4-Step Booking Wizard:**
   - Guided flow preventing user drop-off: Step 1 (Service Selection), Step 2 (Problem Details & Photos), Step 3 (Address & Map Pin), Step 4 (Time Slot & Emergency Dispatch).
5. **Real-Time Per-Booking Chat Drawer:**
   - Slide-over live messaging panel supporting photo sharing, live typing indicators, and read receipts.
6. **Electrician Operations Dashboard:**
   - Real-time schedule calendar, incoming job requests, today's route dispatch, and earnings metrics.
7. **Customer Hub:**
   - Booking timeline tracking, quote comparison, invoice approval modal, and post-service review modal with star ratings.
8. **Admin Control Panel (`/admin`):**
   - High-level platform KPIs, electrician document verification queue with review actions, user account management, dispute mediation, and platform audit trail.
9. **Visual User Profile & Navigation Menu:**
   - Visual user avatar badge (`[CU] Customer User \n CUSTOMER v` or `SERVICE PROVIDER v`), role indicator, and interactive profile dropdown containing direct links to **Dashboard**, **Settings**, and secure **Log Out**.
10. **Settings Hub (`/settings`):**
    - Account profile overview, appearance theme toggle (Dark / Light mode), localization language selector (English / বাংলা), real-time notification preferences, and account switching.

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
From the root directory, launch both backend and frontend concurrently:
```bash
npm run dev
```

- **Backend API & Django Admin:** `http://localhost:5000`
- **Django Admin Portal:** `http://localhost:5000/admin/` *(Login: `admin@voltfix.com` / `Admin@12345`)*
- **Frontend Web UI:** `http://localhost:5173`
- **Frontend Admin Dashboard:** `http://localhost:5173/admin` *(Login: `admin@voltfix.com` / `Admin@12345`)*
- **API Health Check:** `http://localhost:5000/api/health`

---

## 🧪 Testing & Quality Assurance

VoltFix includes comprehensive automated test suites using **Jest** and **Supertest** covering authentication, double-booking prevention, and review validation:

```bash
# Run backend test suites
cd backend
npm test
```

### Test Coverage Highlights:
- ✅ **Authentication:** Customer & Electrician registration, password hashing verification, JWT access & refresh token rotation, login rate limiting, protected route access denial.
- ✅ **Booking Lifecycle & Double-Booking Prevention:** Successful booking creation, interval overlap detection (rejecting double bookings on identical time slots), status progression (`PENDING` ➔ `ACCEPTED` ➔ `IN_PROGRESS` ➔ `COMPLETED`).
- ✅ **Reviews & Ratings:** Review submission rejection before `COMPLETED` status, review submission acceptance post-completion, automatic recalculation of electrician's average rating and total review count, prevention of duplicate reviews for the same booking.

---

## 🛡️ Security, Privacy & Performance

- **OWASP Compliance:** Configured with `helmet` for HTTP security headers, parameterized queries via Prisma ORM to prevent SQL injection, and strict input validation via Zod on every endpoint.
- **Rate Limiting:** Prevents brute-force authentication attacks using `express-rate-limit` (100 requests per 15-minute window for standard endpoints; 10 requests per 15-minute window for authentication endpoints).
- **Secure Token Rotation:** Refresh tokens are transported via `httpOnly`, `sameSite: 'lax'` secure cookies; access tokens expire every 15 minutes.
- **Privacy Masking:** Customer contact details are sealed behind role and status checks, mitigating off-platform circumvention and protecting personal information.
- **Structured Logging:** Centralized logging with `pino` providing machine-readable JSON logs for auditing and observability.

---

## 👨‍💻 Author

**Abu Bakar Rakib**  
- Email: [rakibcdp@gmail.com](mailto:rakibcdp@gmail.com)

---

## 📄 License
This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
