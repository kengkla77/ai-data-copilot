# AI Data & Document Copilot

> A full-stack, bilingual (**Thai / English**) enterprise AI SaaS platform featuring **Natural Language Text-to-SQL Analytics** and **Multimodal Invoice & Receipt Extraction**—engineered with a **4-layer Read-Only SQL Guardrail** and real-time **FinOps AI Telemetry**.

![Next.js 16](https://img.shields.io/badge/Next.js-16.5%20App%20Router-000000?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5%20Strict-3178C6?logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6%20ORM-2D3748?logo=prisma)
![MySQL 8.0](https://img.shields.io/badge/MySQL-8.0%20Docker-4479A1?logo=mysql&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google%20Gemini-3.5%20Flash--Lite-4285F4?logo=googlegemini&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)

---

## Executive Summary

Business teams frequently juggle two high-friction bottlenecks: waiting on analysts to write ad-hoc SQL queries against sales databases, and manually keying Thai/English tax invoices and receipts into accounting systems. At the same time, giving an LLM direct access to a production SQL database introduces severe SQL injection, cross-tenant leakage, and runaway-cost risks.

**AI Data & Document Copilot** solves both workflows in a single production-grade Next.js 16 application while demonstrating enterprise security and FinOps engineering:

- **Ask data questions in Thai or English** and receive validated SQL, interactive charts, and CSV-exportable tables in seconds—without exposing auth tables or write permissions to the AI plane.
- **Upload Thai/English tax invoices (PDF) or hardware receipts (JPEG/PNG)** to extract structured vendor, date, VAT, category, and line items with human-in-the-loop editing before persisting to MySQL.
- **Monitor every AI invocation** with token accounting, estimated USD spend, latency tracking, and guardrail block audits.

---

## Key Features

### 1. Natural Language Text-to-SQL Copilot (`/copilot`)
- **Dataset-Aware Context Injection**: Dynamically injects the selected dataset's schema, distinct regions/categories/segments, date range, and sample rows into Gemini Structured Outputs (`{ sql, chartType, xAxis, yAxis, summary }`).
- **Auto-Rendered Recharts Visualizations**: Automatically plots `Bar`, `Line`, `Area`, `Pie`, or `KPI` cards based on the model's chart config, with 1-click chart-type overrides and CSV export.
- **Full SQL Transparency**: Collapsible **"View Generated SQL"** drawer lets engineers compare the raw Model SQL against the **Guardrail-Scoped SQL** (showing derived-table `dataset_id` isolation and enforced `LIMIT`).
- **1-Click Sample Prompts**: Built-in Thai and English sample questions (e.g., *"สรุปยอดขายแยกตามหมวดหมู่ (Category) เรียงจากมากไปน้อย"*, *"Top 5 สินค้าขายดีที่สุด"*) for instant testing.

### 2. Smart Multimodal Document Parser (`/documents`)
- **PDF & Image Extraction (`POST /api/parse-doc`)**: Encodes uploaded JPEG, PNG, WEBP, HEIC, or PDF files to base64 `inlineData` for `gemini-3.5-flash-lite` Structured Outputs, normalizing Thai Buddhist Era (`พ.ศ.`) dates to ISO `YYYY-MM-DD` and extracting 7% Thailand VAT.
- **Human-in-the-Loop Review**: Populates an editable review form (`vendorName`, `invoiceDate`, `totalAmount`, `taxAmount`, `category`, and dynamic line `items`) before persisting to `InvoiceDocument` via a Zod-validated Server Action (`saveParsedInvoiceAction`).
- **1-Click Built-In Sample Documents**: Includes realistic generated sample files under `public/samples/` (**Thai Cloud Tax Invoice `.PDF`** and **English Hardware Receipt `.JPEG`**) loadable with one click.

### 3. Bilingual UX (`TH | EN`) & 1-Click Demo Login (`/login`)
- **Instant `TH | EN` Switcher**: Zero-reload client-side language toggle persisted to `localStorage` and cookies, backed by `Plus Jakarta Sans`, `IBM Plex Sans Thai`, and `JetBrains Mono` (`tabular-nums`) typography.
- **Zero-Friction Recruiter Demo**: Prominent **"1-Click Demo Login (Recruiter / Guest)"** (`DEMO_USER`) and **"1-Click Admin Login"** (`ADMIN`) backed by HMAC-SHA256 signed HTTP-only session cookies.

### 4. Admin AI Usage & Cost Telemetry (`/admin/usage`)
- Tracks every Gemini request in `ai_usage_logs` (`promptTokens`, `completionTokens`, `totalTokens`, estimated `cost` in USD, `latency` in ms, and `SUCCESS` / `BLOCKED` / `ERROR` status).
- Displays KPI summary cards, stacked token-consumption charts by feature, recent latency trends, and a full audit log table.

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Framework** | **Next.js 16.5** (App Router, Turbopack, Cache Components) | Full-stack React 19 RSC, Server Actions, Route Handlers |
| **Language & Validation** | **TypeScript 5 (Strict)** + **Zod 4** | End-to-end type safety and runtime payload/env validation |
| **Styling & Charts** | **Tailwind CSS 4**, **Recharts**, **Lucide Icons** | Responsive SaaS UI, `tabular-nums` alignment, interactive BI charts |
| **Typography** | `Plus Jakarta Sans` + `IBM Plex Sans Thai` + `JetBrains Mono` | Harmonized bilingual TH/EN readability & crisp SQL code blocks |
| **AI Engine** | **Google Gemini (`@google/genai`)** (`gemini-3.5-flash-lite`) | JSON Schema Structured Outputs & Multimodal Image/PDF parsing |
| **ORM & Database** | **Prisma 6 ORM** + **MySQL 8.0** (Docker Compose) + **`mysql2`** | Dual-plane connection architecture (RW Prisma + RO `mysql2` pool) |
| **Auth** | Custom **HMAC-SHA256 Signed HTTP-Only Cookie** + `bcryptjs` | Lightweight stateless sessions with role badges (`ADMIN`, `DEMO_USER`) |

---

## Architecture & 4-Layer SQL Injection Defense

Text-to-SQL systems must assume LLM output is untrusted input. This project enforces **defense-in-depth** across four independent layers so prompt injection or hallucinated SQL cannot mutate data, leak credentials, or cross dataset boundaries:

```text
+-----------------------------------------------------------------------------+
|  Next.js 16 Frontend (App Router • TH/EN Switcher • Recharts • Server UI)   |
+------------------------+------------------------------------+---------------+
                         |                                    |
        POST /api/chat   |                   POST /api/parse-doc (FormData)
                         v                                    v
+----------------------------------------+   +--------------------------------+
|  Gemini 3.5 Flash-Lite (@google/genai) |   |  Gemini 3.5 Flash-Lite Vision  |
|  Structured Outputs (JSON Schema)      |   |  Multimodal PDF/Image -> JSON  |
|  -> { sql, chartType, xAxis, yAxis,    |   |  -> { vendorName, invoiceDate, |
|       summary }                        |   |       totalAmount, tax, items }|
+-------------------+--------------------+   +----------------+---------------+
                    |                                         |
                    v                                         | (Human Review
+----------------------------------------+                    |  -> Save Action)
|  Layer 1 & 2: sql-guard.ts             |                    |
|  • String-literal segmentation         |                    |
|  • Rejects comments & stacked queries  |                    |
|  • SELECT / WITH...SELECT only         |                    |
|  • Blocks DDL/DML/SLEEP/system schemas |                    |
|  • CTE-aware table allowlist           |                    |
|  • Derived-table dataset_id isolation  |                    |
|  • Automatic LIMIT capping (<= 200)    |                    |
+-------------------+--------------------+                    |
                    |                                         |
                    v                                         v
+----------------------------------------+   +--------------------------------+
|  Layer 3: Isolated mysql2 Pool         |   |  Main Prisma 6 Client (RW)     |
|  User: `ai_readonly`                   |   |  User: `copilot_app`           |
|  • multipleStatements: false           |   |  • Users & Auth                |
|  • Per-query timeout: 5,000 ms         |   |  • ChatSession & ChatMessage   |
|  • GRANT SELECT ONLY on:               |   |  • InvoiceDocument writes      |
|    datasets, sales_records,            |   |  • AiUsageLog telemetry        |
|    invoice_documents                   |   +----------------+---------------+
+-------------------+--------------------+                    |
                    |                                         |
                    +--------------------+--------------------+
                                         v
                    +-----------------------------------------+
                    |  Layer 4: MySQL 8.0 (Docker • utf8mb4)  |
                    |  • Enforces table-level GRANT isolation |
                    |  • Server max_execution_time = 10s      |
                    |  • MAX_USER_CONNECTIONS = 10            |
                    +-----------------------------------------+
```

### Breakdown of the 4 Security Layers

1. **Layer 1 — Lexical & Semantic SQL Validation (`src/lib/ai/sql-guard.ts`)**:
   - Segments quoted string literals safely before scanning (avoiding false positives on Thai/English text filters while rejecting unclosed quotes).
   - Rejects all SQL comments (`--`, `/* */`, `#`), stacked multi-statements (`;`), locking clauses (`FOR UPDATE`), DoS functions (`SLEEP`, `BENCHMARK`), file primitives (`INTO OUTFILE`, `LOAD_FILE`), and DDL/DML keywords (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `GRANT`, etc.).
   - Enforces a CTE-aware table allowlist limited strictly to approved business tables (`datasets`, `sales_records` in dataset chat) and explicitly blocks `users`, `chat_sessions`, `chat_messages`, `ai_usage_logs`, `_prisma_migrations`, and `INFORMATION_SCHEMA`.
2. **Layer 2 — Hard Dataset Isolation & Row Capping (`src/lib/ai/sql-guard.ts`)**:
   - Rewrites every `FROM` / `JOIN` reference to `sales_records` and `datasets` into a dataset-scoped derived subquery (`(SELECT * FROM sales_records WHERE dataset_id = '<id>')`), guaranteeing cross-dataset data leakage is impossible even if the model omits or alters `WHERE` clauses.
   - Injects `LIMIT 100` when absent and hard-caps any larger limit to `LIMIT 200`.
3. **Layer 3 — Isolated Read-Only Driver Pool (`src/lib/db/readonly-pool.ts`)**:
   - Uses a dedicated `mysql2/promise` pool authenticated as `ai_readonly` with `multipleStatements: false` and a strict 5-second per-query execution timeout.
4. **Layer 4 — Database-Engine Least-Privilege Isolation (`docker/mysql/`)**:
   - MySQL 8.0 grants `ai_readonly` **only `SELECT`** on `datasets`, `sales_records`, and `invoice_documents` (`MAX_USER_CONNECTIONS 10`, `max_execution_time = 10000`). Any query touching `users` or attempting mutations is rejected directly by MySQL with `ER_TABLEACCESS_DENIED_ERROR`.
   - Verified automatically via `npm run db:verify-security` (`scripts/verify-db-security.ts`).

---

## Project Structure

```text
ai-data-copilot/
├── docker/mysql/
│   ├── my.cnf                           # UTF-8mb4 Thai/EN collation & query limits
│   ├── init/01-create-users.sql         # Bootstraps copilot_app & ai_readonly users
│   └── grant-readonly.sql               # Least-privilege SELECT-only table grants
├── prisma/
│   ├── schema.prisma                    # 7 MySQL models (User, Dataset, SalesRecord, etc.)
│   └── seed.ts                          # Idempotent Thai/English mock data (120 sales, 12 invoices)
├── public/samples/
│   ├── sample-tax-invoice-th.pdf        # 1-click sample Thai B2B tax invoice
│   └── sample-receipt-en.jpg            # 1-click sample English hardware receipt
├── scripts/
│   ├── grant-readonly.ts                # Applies idempotent ai_readonly grants via mysql2
│   └── verify-db-security.ts            # Automated test proving sql-guard & MySQL isolation
├── src/
│   ├── actions/                         # Server Actions (auth, datasets, invoices, chat)
│   ├── app/
│   │   ├── (auth)/login/                # 1-Click Demo Login + Credentials sign-in
│   │   ├── (dashboard)/                 # Authenticated shell: Overview, Copilot, Documents, Admin
│   │   └── api/
│   │       ├── chat/route.ts            # Text-to-SQL engine (Gemini Structured Outputs + ai_readonly)
│   │       ├── parse-doc/route.ts       # Multimodal invoice/receipt extractor
│   │       └── health/route.ts          # Dual-pool DB connectivity health check
│   ├── components/                      # Modular UI: auth, layout, i18n, overview, copilot, documents, admin
│   └── lib/
│       ├── ai/                          # Gemini client, JSON/Zod schemas, prompts, sql-guard
│       ├── auth/                        # Signed cookie session & user resolver
│       ├── db/                          # Singleton Prisma RW client & ai_readonly mysql2 pool
│       └── i18n/                        # Bilingual EN / TH dictionaries
├── docker-compose.yml
├── .env.example
└── package.json
```

---

## Local Setup & Quick Start

### Prerequisites
- **Node.js** `>= 20.9.0` (tested on `v20.16.0`) and **npm**
- **Docker Desktop** (for MySQL 8.0)
- A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey)

### Step-by-Step Setup

1. **Clone the repository and install dependencies**
   ```bash
   git clone https://github.com/kengkla77/ai-data-copilot.git
   cd ai-data-copilot
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Open `.env` and set your `GEMINI_API_KEY` (you can keep the default Docker MySQL port `3307` and `GEMINI_MODEL="gemini-3.5-flash-lite"`).

3. **Start MySQL 8.0 via Docker Compose**
   ```bash
   docker compose up -d --wait
   ```

4. **Run Prisma migrations, apply `ai_readonly` least-privilege grants, and seed Thai/English data**
   ```bash
   npx prisma migrate dev --name init
   npm run db:grant-readonly
   npm run db:seed
   ```

5. **Verify 4-layer SQL security & dataset isolation**
   ```bash
   npm run db:verify-security
   ```
   Confirm that all `sql-guard`, dataset isolation, and MySQL `ER_TABLEACCESS_DENIED_ERROR` checks pass.

6. **Start the development server**
   ```bash
   npm run dev
   ```
   Visit [http://localhost:3000/login](http://localhost:3000/login) and click **"1-Click Demo Login (Recruiter / Guest)"**—or sign in manually with:
   - **Demo Analyst (`DEMO_USER`)**: `demo@copilot.demo` / `Demo@2026!`
   - **Admin (`ADMIN`)**: `admin@copilot.demo` / `Admin@2026!`

---

### Deploying to Vercel (Zero-Config Demo Sandbox)

You can deploy this repository directly to Vercel **without provisioning an external MySQL database**:

1. Import the repo into Vercel and set only `GEMINI_API_KEY` (and optionally `DEMO_MODE="true"`, `GEMINI_MODEL="gemini-3.5-flash-lite"`, `SESSION_SECRET`).
2. When `DATABASE_URL` is omitted or `DEMO_MODE="true"`, the data adapter automatically switches to an in-memory **AlaSQL** sandbox pre-populated with the exact same Thai/English datasets—while still running every AI query through `sql-guard.ts` and showing a **"Demo Sandbox (In-Memory SQL)"** badge in the dashboard header.

---

## Useful Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js 16 Turbopack dev server |
| `npm run build` | Production build with TypeScript & Cache Components checks |
| `npm run typecheck` | Regenerate Next.js route types and run `tsc --noEmit` |
| `npm run lint` | Run ESLint across the codebase |
| `npm run db:up` / `npm run db:down` | Start / stop the Docker MySQL 8.0 container |
| `npm run db:grant-readonly` | Re-apply least-privilege `SELECT` grants for `ai_readonly` |
| `npm run db:seed` | Idempotently seed Thai/English sales, invoices, chats, and logs |
| `npm run db:verify-security` | Run automated `sql-guard` + MySQL privilege isolation assertions |

---

## License

Built as a portfolio case study demonstrating full-stack AI engineering, database least-privilege architecture, and FinOps observability.
