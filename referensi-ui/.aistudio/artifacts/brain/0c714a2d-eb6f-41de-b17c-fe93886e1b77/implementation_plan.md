# Ikan Asap Nusa Pesisir — Implementation Plan

A coastal culinary storefront, geospatial delivery validation system, and multi-role operations prototype for **Ikan Asap Nusa Pesisir** in Dusun Tuing, Riau Silip District, Bangka Regency, Indonesia. Built with natural Indonesian copy, IDR (`Rp`) pricing, real Leaflet OpenStreetMap mapping with an offline coastal fallback, and seamless multi-role switching backed by `localStorage`.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> The following architectural and UX choices were confirmed during clarification and guide the entire build:

- **Confirmed Persistence Strategy**: Interactive React state synchronized with `localStorage` persistence, pre-seeded from the Dusun Tuing SQL dataset (`outlets`, `menu_items`, `users`, `orders`, `deliveries`) so Customer orders, Admin confirmations/stock edits, and Courier status updates sync instantly across all three roles and survive reloads.
- **Confirmed Map Engine**: Real Leaflet + OpenStreetMap interactive map centered on the Dusun Tuing mainland coast (`-1.605, 106.125`), paired with an automatic SVG/Canvas coastal tile fallback if external map tiles are blocked in an offline or restricted sandbox.
- **Confirmed Payment Flow**: Clicking **"Buat Pesanan"** opens a concise payment method selection step (**QRIS**, **Transfer Bank**, and **Bayar di Tempat / COD**) before submitting the order into `PENDING` status for Admin verification.
- **Culinary Photography Strategy**: To prevent broken external image links in preview sandboxes, realistic culinary photographs for the 4 smoked fish dishes and the smokehouse hero banner will be generated as local project assets rather than hotlinked from external URLs.

---

## 1. Overview & Core Concept

- **What It Does**: Connects coastal fishermen's daily smoked fish catch in Dusun Tuing directly to local buyers through a unified web app with three live operational views:
  1. **Pelanggan (Customer)**: Browse live morning catch stock, build an order in a sticky cart, validate delivery distance inside the Dusun Tuing service polygon on an interactive map, choose a payment method, and track orders across 5 stages.
  2. **Admin Usaha (Business Admin)**: Monitor daily revenue and order KPIs, verify `PENDING` payments to `PAID`, assign couriers (`Tugaskan Kurir`), manage daily menu items/catch stock, and tune delivery coverage boundaries and km tariffs.
  3. **Kurir (Courier)**: View active delivery assignments and accumulated `delivery_fee` earnings on mobile-first task cards with one-tap call/copy customer contacts, an embedded mini route map, and step-by-step status progression (`PICKUP` → `ON_DELIVERY` → `DELIVERED`).
- **Target Audience**: Local residents and visitors in Riau Silip / Dusun Tuing ordering fresh mangrove-wood smoked fish, the smokehouse owner/admin managing morning catch stock and dispatch, and local motorbike couriers fulfilling coastal deliveries.
- **Key Value**: Eliminates manual WhatsApp order confusion by pairing live fisherman catch inventory with automated point-in-polygon delivery validation and transparent distance-based shipping fees (`Rp10.000` base + `Rp2.000/km`).

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Multi-Role Preview & Authentication**:
   - A compact role-switcher bar (`Mode Pratinjau: Pelanggan | Admin Usaha | Kurir`) directly below the main header lets evaluators jump between all three workflows without login friction.
   - Clicking **"Masuk / Daftar"** in the header opens a clean modal supporting Phone Number (`Nomor Telepon`) and Password (`Kata Sandi`) login/registration, plus quick demo profile switching.
2. **Customer Ordering & Geospatial Checkout**:
   - Hero banner with *"Hangatnya Asap, Aslinya Pesisir Dusun Tuing"*, smokehouse operating hours (`07.00 – 17.00 WIB`), and quick-scroll CTA to the catalog.
   - 2-column layout on desktop: left 2x2 menu grid (Pari, Tenggiri, Tongkol, Paket Keluarga + Sambal Terasi Tuing) with real-time stock counts and `+` / `-` buttons synced to a sticky right-hand cart and checkout panel.
   - Interactive Leaflet map showing the **Outlet Dusun Tuing** marker, translucent green **Zona Layanan (`coverage_area`)** polygon, and a draggable/clickable customer pin (with quick Dusun Tuing landmark presets for rapid testing). Moving the pin dynamically computes route distance (`distance_km`), validates whether the point lies inside `coverage_area`, and updates the delivery fee (`delivery_fee`) and total.
   - Clicking **"Buat Pesanan"** opens the QRIS / Transfer Bank / COD confirmation step, creates a `PENDING` order, decrements catch stock, and scrolls cleanly to the **5-Stage Order Tracking Timeline**.
3. **Admin Operations & Tariff Tuning**:
   - Top row of 4 tabular KPI cards (`Pendapatan Hari Ini`, `Perlu Diproses`, `Porsi Terjual`, `Kurir Aktif`).
   - Tabbed operational workspace:
     - **Antrean Pesanan & Kurir**: Verify customer pin on a quick map preview modal, confirm `PENDING` → `PAID`, and dispatch a courier (`Tugaskan Kurir`).
     - **Stok Tangkapan & Menu**: Morning stock adjustment controls (`+5`, `-1`, direct edit), price editing, and form to add new smoked fish dishes.
     - **Zona Layanan & Tarif Ongkir**: Live Leaflet preview of the Dusun Tuing outlet coordinates and `coverage_area` polygon boundary, with inputs to adjust base fare and per-km rate and immediately preview impact.
4. **Courier Field Execution**:
   - Summary header showing active tasks and total `delivery_fee` earnings.
   - Mobile-first task cards with customer name, phone number (one-tap `Salin` and `Hubungi` actions), address, items, distance, fee, embedded mini route map from Outlet Dusun Tuing to customer pin, and a primary progression button stepping through:
     1. **"Ambil Paket di Outlet (`PICKUP`)"**
     2. **"Mulai Antar ke Pelanggan (`ON_DELIVERY`)"**
     3. **"Konfirmasi Pesanan Diterima (`DELIVERED`)"**

### Visual Identity & Theme

- **Aesthetic Direction**: *Coastal Maritime & Traditional Smokehouse* — crisp maritime navy framing paired with warm sand-cream surfaces and ember-amber calls to action, tightly spaced so dense operational data and culinary imagery stay balanced without excess whitespace.
- **Color Palette & Tokens**:
  - Header & Navigation (`--navy`): Deep Navy Blue `#0B1F3A`
  - Page Canvas (`--cream`): Clean Sand Cream `#FAF8F5`
  - Primary Ink & High-Contrast Text (`--ink`): Charcoal Gray `#1E293B`
  - Primary CTA & Active Highlights (`--amber`): Warm Smoked Amber `#D97706` (hover `#B45309`)
  - Structural Surfaces: Crisp `#FFFFFF` cards with single-level hairline borders (`#E2E8F0`), zero nested cards within cards, and zero thick left accent borders.
  - Semantic Status Colors (always paired with explicit Indonesian text labels and icons): Emerald `#15803D` (In-Zone / Delivered), Amber `#D97706` (Pending / Pickup / On Delivery), Crimson `#DC2626` (Out-of-Zone / Low Stock / Cancelled).
- **Typography & Hierarchy**:
  - *Display*: `Fraunces` (editorial warmth for the hero headline and section titles, `text-wrap: balance`).
  - *UI & Body*: `Plus Jakarta Sans` (clean, legible Indonesian labels, 14px–16px body, single-line `whitespace-nowrap` buttons and tabs).
  - *Numeric Data*: `JetBrains Mono` / `tabular-nums` on all Rupiah prices, stock quantities, route distances (`km`), coordinates, and KPI totals.
- **Zero-Pill & Top Bar Discipline**:
  - Top bar strictly follows a single-row 3-zone layout (Brand title — Navigation links — `Masuk / Daftar` action). The `Mode Pratinjau` role switcher sits cleanly in a dedicated toolbar strip directly beneath the header.
  - Metadata (operating hours, stock availability, route distances) renders as clean unboxed inline typography separated by `·` rather than pill-badge clusters.

---

## 3. Key Product Decisions & Trade-Offs

- **Local Generated Culinary Assets vs. External Unsplash Hotlinks**:
  - *Chosen Approach*: Generate 5 bespoke photorealistic assets (hero smokehouse banner + 4 signature dishes) via the image generation pipeline.
  - *Why*: External hotlinks frequently break or get blocked in sandboxed preview environments; local assets with styled fallback containers guarantee zero broken images.
  - *Alternatives Considered*: Hotlinking remote stock URLs (rejected due to reliability and sandbox constraints).
- **Real Leaflet + OSM with Vector Coastal Fallback**:
  - *Chosen Approach*: Mount a genuine Leaflet map centered at Dusun Tuing (`-1.605, 106.125`) with a custom error-resilient coastal vector/grid layer underneath OSM tiles.
  - *Why*: Delivers authentic drag-and-drop pin placement, polygon rendering, and route polylines whether online or in an offline preview iframe.
  - *Alternatives Considered*: Static image map (rejected because interactive pin dragging and admin coverage inspection require real lat/lng projection).
- **Single Shared State Store + `localStorage` Sync**:
  - *Chosen Approach*: Central React Context store hydrated from the Dusun Tuing SQL seed and persisted to `localStorage` (`nusa_pesisir_state_v1`), with a "Reset Data Demo" utility in the footer/settings.
  - *Why*: Enables instant cross-role verification—an order placed in Customer mode immediately appears in Admin mode, and assigning Budi Kurir immediately updates the Courier task queue.

---

## 4. Technical Architecture & Data Strategy

### System & Component Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    AppStateProvider (React Context)                     │
│  Seeded from SQL Schema + Persisted in localStorage (nusa_pesisir_v1)   │
│  Entities: outlet | coveragePolygon | tariff | users | menu | orders    │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────┐       ┌───────────────┐       ┌───────────────┐
│  Header +     │       │ Preview Role  │       │ Auth Modal    │
│  3-Zone Nav   │       │ Switcher Bar  │       │ (Phone/Pass)  │
└───────────────┘       └───────┬───────┘       └───────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────┐       ┌───────────────┐       ┌───────────────┐
│ CUSTOMER VIEW │       │  ADMIN VIEW   │       │ COURIER VIEW  │
│               │       │               │       │               │
│ • Hero Banner │       │ • 4 KPI Cards │       │ • Earnings &  │
│ • 4-Item Menu │       │ • Order Queue │       │   Task Header │
│   + Live Stock│       │   + Map Modal │       │ • Mobile Task │
│ • Sticky Cart │       │   + Dispatch  │       │   Cards +     │
│ • Leaflet Geo │       │ • Daily Catch │       │   Call/Copy   │
│   Checkout    │       │   Stock Table │       │ • Mini Route  │
│ • Payment Step│       │ • Coverage &  │       │   Leaflet Map │
│ • 5-Stage     │       │   Tariff Form │       │ • 3-Stage CTA │
│   Tracker     │       │               │       │   Progression │
└───────────────┘       └───────────────┘       └───────────────┘
```

### Data Model & Geospatial Rules

- **Outlet (`outlets`)**: `Dapur Utama Nusa Pesisir Dusun Tuing`, phone `081299887766`, center `[-1.605, 106.125]`, `coverage_area` polygon enclosing Dusun Tuing mainland & coastal road corridor (`[-1.588, 106.108]` to `[-1.622, 106.142]`).
- **Menu Items (`menu_items`)**:
  1. `Ikan Asap Pari (Porsi)` — `Rp35.000`, stock `20`
  2. `Ikan Asap Tenggiri (Porsi)` — `Rp45.000`, stock `15`
  3. `Ikan Asap Tongkol (Porsi)` — `Rp30.000`, stock `25`
  4. `Paket Keluarga Ikan Asap + Sambal Terasi Tuing` — `Rp95.000`, stock `10`
- **Geospatial Calculations**:
  - *Point-in-Polygon*: Ray-casting algorithm checking whether the customer's `[lat, lng]` pin falls inside `coverage_area`.
  - *Route Distance*: Haversine great-circle distance multiplied by a coastal road winding factor (`1.28x`) to produce realistic `distance_km` values.
  - *Delivery Fee*: `tariff.baseFare + Math.round(distanceKm * tariff.perKmRate)` (default `Rp10.000 + Rp2.000/km`), rounded to nearest `Rp500`.

### Interactive Component & State Mapping

- **Cart & Checkout**: `+`/`-` controls validate against `menuItem.stock`; placing an order opens the payment dialog (QRIS / Transfer Bank / COD), then atomically appends to `orders`, deducts `stock`, clears the cart, and focuses the active 5-stage order tracker.
- **Admin Dispatch**: Confirming payment updates `order_status` from `PENDING` to `PAID`. Selecting a courier and clicking **"Tugaskan Kurir"** creates/updates a `deliveries` record with `delivery_status: 'PICKUP'` (with an explicit field confirmation state so the courier sees it ready for pickup/delivery).
- **Courier Progression**: Each task card's primary action button advances `delivery_status` sequentially (`ASSIGNED/PICKUP` → `ON_DELIVERY` → `DELIVERED`), immediately updating the Customer's 5-stage order tracking timeline and Admin's KPIs.
