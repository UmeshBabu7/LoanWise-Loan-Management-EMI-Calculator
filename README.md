
# LoanWise — Loan Management & EMI Calculator

LoanWise is a **full-stack loan management web application**. Customers can calculate EMIs, apply for loans, pay installments and track everything on a dashboard; admins can **approve / reject** applications and export a CSV report.

| Layer | Technology |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS, Axios |
| Backend | Django, Django REST Framework, SimpleJWT (cookie-based login) |
| Database | SQLite (default, zero setup) |

---

## Contents
1. [What does this project do?](#1-what-does-this-project-do)
2. [How does it work?](#2-how-does-it-work)
3. [Why is it used?](#3-why-is-it-used)
4. [Real-life use and a simple example](#4-real-life-use-and-a-simple-example)
5. [Project workflow](#5-project-workflow)
6. [How the dataset is prepared](#6-how-the-dataset-is-prepared)
7. [Setup and run](#7-setup-and-run)
8. [Application screenshots](#8-application-screenshots)
9. [Project structure](#9-project-structure)
10. [API endpoints](#10-api-endpoints)
11. [Important settings (.env)](#11-important-settings-env)

---

## 1. What does this project do?

LoanWise manages the **whole life-cycle of a loan** — from applying to paying the last EMI.

**For customers**
- **EMI Calculator** – works without login: enter amount, interest rate and months to get the monthly EMI, total interest and total payment.
- **Register / Login / Email verification**.
- **Apply for a loan** – Personal, Education or Home loan (the system sets the interest rate itself).
- **Dashboard** – total applications, outstanding amount, overdue installments, recent loans.
- **My Loans and Loan Details** – full **EMI schedule** (principal / interest / balance) and status history.
- **EMI payment** – full, partial or advance payment (simulated gateway) with a receipt reference.
- **Withdraw** a pending application.

**For admins**
- **Loan Review** – approve or reject pending loans (a reason is required for rejection), status tabs, username search.
- **Export CSV** – download a report of all loans.
- **Django Admin** – edit interest-rate slabs and inspect data.

**Automatic business rules**
- A loan cannot be applied for until the email is verified.
- Max **3 open loans** per user (pending / approved / active).
- No new loan while any installment is overdue.
- Total of all EMIs must not exceed **50% of monthly income**.
- An unpaid installment becomes **OVERDUE** after its due date + 3 grace days and gets a **2% late fee**.

## 2. How does it work?

### 2.1 The EMI formula (reducing balance method)

```
r   = annual_rate / 12 / 100            (monthly interest rate)
EMI = P × r × (1+r)^n / ((1+r)^n − 1)    (P = loan amount, n = months)
```
If the rate is 0%, `EMI = P / n`.

**Example:** Rs. 500,000 at 12% a year for 24 months → `r = 0.01` → **EMI = Rs. 23,536.74**, total interest Rs. 64,881.68, total payment Rs. 564,881.68 *.

### 2.2 Amortization schedule
Every month: `interest = remaining balance × r`, `principal = EMI − interest`, `balance = balance − principal`. Early installments are mostly interest; later ones are mostly principal. In the last installment the remaining balance itself is used as principal, so rounding differences cancel out (`backend/loans/emi.py`).

### 2.3 Loan status life-cycle

```mermaid
stateDiagram-v2
    [*] --> PENDING: Customer applies
    PENDING --> APPROVED: Admin approves (schedule is created)
    PENDING --> REJECTED: Admin rejects (with reason)
    PENDING --> WITHDRAWN: Customer withdraws
    APPROVED --> ACTIVE: First payment received
    ACTIVE --> COMPLETED: All installments PAID
```

Installment status: `PENDING → PARTIAL → PAID`, or `OVERDUE` once the due date (plus grace) has passed.

### 2.4 How is login kept secure?
JWT tokens live in **HttpOnly cookies** (JavaScript cannot read them), CSRF tokens are checked, refresh tokens are rotated and blacklisted, and login is rate-limited (5 per minute).

## 3. Why is it used?

| Problem (manual / Excel) | How LoanWise solves it |
|---|---|
| Hand-calculated EMIs contain mistakes | Exact money maths with Python `Decimal` (no float errors) |
| Nobody knows who approved what | A **history log** of every status change (who, when, why) |
| Customers can over-borrow | **Eligibility rules** (max 3 loans, 50% income rule, overdue check) |
| Late payments are hard to track | Automatic **overdue + late fee** (daily command) |
| Double-clicking Pay can charge twice | **Idempotency-Key** — a repeated request is processed only once |
| Reports take time to build | **CSV export** in one click |
| Anyone could pick their own rate | The **admin sets rates by slab** (type + duration); customers cannot change them |

## 4. Real-life use and a simple example

**Where:** banks, finance companies, **co-operatives (sahakari)**, micro-finance institutions, vehicle/bike showroom financing, education-loan providers, Buy-Now-Pay-Later apps.

**Simple example (Kathmandu):**
> **Ram Sharma** earns Rs. 80,000 a month and wants a Rs. 500,000 personal loan for 24 months to start a small business.
> 1. Ram checks the **EMI Calculator** → about Rs. 23.6k a month.
> 2. He registers, verifies his email and **applies**. His income limit is Rs. 80,000 × 50% = Rs. 40,000, and the EMI is within it → application is **Pending**.
> 3. The co-operative's manager (**Admin**) reviews it in **Loan Review** and clicks **Approve** → a 24-installment schedule is created.
> 4. Each month Ram clicks **Pay**. If he misses one, it becomes **Overdue** with a 2% late fee and a red alert on his dashboard.
> 5. After the last installment the loan is **Completed**.
>
> The same screens serve both the borrower and the bank manager.

## 5. Project workflow

```mermaid
flowchart TD
    A[Visitor] --> B[EMI Calculator<br/>no login needed]
    A --> C[Register]
    C --> D[Verification email<br/>click link]
    D --> E[Login]
    E --> F[Dashboard]
    F --> G[Apply for Loan<br/>type + amount + months + income]
    G --> H{Eligibility check<br/>email · max 3 · overdue · 50% rule}
    H -- fail --> G
    H -- pass --> I[(Loan = PENDING)]
    I --> J[Admin: Loan Review]
    J -- Reject + reason --> K[REJECTED]
    J -- Approve --> L[APPROVED + EMI schedule]
    I -- Withdraw --> W[WITHDRAWN]
    L --> M[Customer: Pay EMI]
    M --> N[ACTIVE]
    N --> O{Paid by due date + 3 days?}
    O -- no --> P[OVERDUE + 2% late fee<br/>mark_overdue_installments]
    P --> M
    O -- yes --> Q[All paid -> COMPLETED]
```

**Technical request flow:**
`Browser (Next.js :3000)` → `/api/...` (proxied by Next.js **rewrites**) → `Django REST API (:8000)` → `SQLite`.
The browser only talks to one origin, which keeps cookies and CORS simple.

## 6. How the dataset is prepared

This project contains **no real bank or customer data**. All data is **synthetic or created by the app itself**, in three ways:

| # | Data | How it is created | Command |
|---|---|---|---|
| 1 | **Interest-rate slabs** (loan type × duration → rate) | A command inserts 9 demo slabs; admins can edit them later | `python manage.py seed_interest_rates` |
| 2 | **Sample loans** (demo dataset) | A Python script generates random loans, EMI schedules and payment history | `python manage.py generate_sample_data --count 60` |
| 3 | **Live user data** | Created when you register / apply / pay in the UI | Web app |

### 6.1 How the sample loan dataset is generated (`generate_sample_data.py`)

1. **Fixed random seed = 42** → every run produces the **same dataset** (reproducible).
2. All loans belong to a dedicated **`sample_user`** (no usable password, cannot log in). The command refuses to run if that user looks like a real account.
3. **Realistic ranges per loan type:**

| Type | Amount range (Rs.) | Rate range | Durations (months) |
|---|---|---|---|
| Personal | 20,000 – 500,000 | 10 – 20 % | 6, 12, 18, 24, 36, 48 |
| Education | 100,000 – 2,000,000 | 7 – 14 % | 12, 24, 36, 48, 60 |
| Home | 1,000,000 – 15,000,000 | 6 – 12 % | 60, 120, 180, 240, 300, 360 |

4. **Rates** are rounded to 0.25% steps; about 8% of loans get 0% so the interest-free case is covered.
5. **Status weights:** Pending 15 · Rejected 10 · Approved 15 · Active 35 · Completed 25. Each of the five statuses is guaranteed at least once; the rest are weighted-random.
6. **Dates:** pending/rejected loans are from the last 60 days; approved loans 0–25 days ago; active loans were approved roughly `paid_count × 31` days ago so dates match the number of paid installments; completed loans have every installment paid.
7. For approved loans the **real `loan.approve()` code runs**, so schedules come from the real formula. Paid installments go through the **real `pay_loan()`** (payment + repayment records), with payment dates set 0–3 days before the due date.
8. Re-running deletes the old sample loans first, so it is safe to repeat.

**Result of my run (60 loans):** Pending 11 · Approved 10 · Active 19 · Completed 11 · Rejected 9 · Installments **4,224** (paid **878**) · Repayments **878**. By type: Education 23, Home 22, Personal 15.

> This data is **synthetic** — not real bank, customer or transaction records, and the interest rates are not real bank rates. The command prints this warning too.

An admin can see these loans in **Loan Review** (customer `sample_user`) and try approve/reject on them.

## 7. Setup and run

### 7.1 Prerequisites
- **Python 3.12+** (tested on 3.13) · **Node.js 20+** (tested on 22) · npm · Git (optional)

### 7.2 Backend (Django) — Terminal 1

```bash
cd backend

# 1) Virtual environment (recommended)
python -m venv venv
source venv/bin/activate            # Windows: venv\Scripts\activate

# 2) Install packages
pip install -r requirements.txt

# 3) Environment file
cp .env.example .env                # Windows: copy .env.example .env
#   Edit .env and set your own random SECRET_KEY. Keep DEBUG=True (exactly "True") for local use.

# 4) Create the database
python manage.py migrate

# 5) Insert interest-rate slabs (without this, applying fails with "No interest rate configured")
python manage.py seed_interest_rates

# 6) Create an admin user
python manage.py createsuperuser

# 7) (Optional) demo dataset
python manage.py generate_sample_data --count 60

# 8) Start the server
python manage.py runserver          # http://127.0.0.1:8000
```

### 7.3 Frontend (Next.js) — Terminal 2

```bash
cd frontend
npm install
npm run dev                         # http://localhost:3000
```
If the backend runs elsewhere: `BACKEND_URL=http://host:port npm run dev` (default `http://127.0.0.1:8000`).

### 7.4 Open in the browser
Go to `http://localhost:3000` → Login page. Admin login is the superuser you created; for a normal user, use **Register**.

### 7.5 Email verification (locally)
No SMTP is needed. The default `EMAIL_BACKEND` is the console backend, so the verification email is **printed in the backend terminal**. Open the `http://localhost:3000/verify-email?token=...` link from there in your browser.

### 7.6 Overdue job (daily)
```bash
python manage.py mark_overdue_installments
# cron: 0 1 * * * cd /path/to/backend && python manage.py mark_overdue_installments
```

### 7.7 Production build (optional)
```bash
cd frontend && npm run build && npm start
```
In production use `DEBUG=False`, a long `SECRET_KEY`, proper `ALLOWED_HOSTS` and `CORS_ALLOWED_ORIGINS`, HTTPS, and a real email service and payment gateway.

## 8. Application screenshots

All 43 screenshots (with the result of every button click) are explained step by step in (docs/screenshots).

## 9. Project structure

```
LoanWise/
├── backend/                     # Django REST API
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example             # copy -> .env
│   ├── config/                  # settings.py, urls.py (project level)
│   ├── accounts/                # register, login, logout, refresh, email verify, /me
│   ├── loans/                   # Loan, InterestRate, LoanInstallment, EMI maths, rules, admin actions
│   │   ├── emi.py               #   EMI formula + schedule
│   │   ├── eligibility.py       #   rules for applying
│   │   ├── overdue.py           #   overdue + late fee
│   │   ├── queries.py           #   outstanding principal
│   │   └── management/commands/ #   generate_sample_data, seed_interest_rates, mark_overdue_installments
│   └── repayments/              # Payment, Repayment, simulated gateway, pay_loan()
├── frontend/                    # Next.js app
│   └── src/
│       ├── app/                 # pages (login, register, emi-calculator, dashboard, loans, admin/loans ...)
│       ├── components/          # Navbar, AuthProvider, LoanCard, StatusBadge, Alert, FormField ...
│       ├── lib/                 # api.ts (axios), validation.ts, format.ts, errors.ts
│       └── types/index.ts       # TypeScript types
└── docs/                        # screenshots + guides
```

## 10. API endpoints

All URLs start with `/api/`. = no login · = login required · = admin only.

| Method | URL | Purpose |
|---|---|---|
| POST  | `/auth/register/` | Create a user |
| POST  | `/auth/login/` | Login (sets cookies) |
| POST  | `/auth/logout/` | Logout |
| POST  | `/auth/refresh/` | Refresh token |
| POST  | `/auth/verify-email/` | Verify email (token) |
| POST  | `/auth/resend-verification/` | Resend verification email |
| GET  | `/auth/me/` | Current user |
| POST  | `/emi/calculate/` | Calculate EMI |
| GET  | `/rates/` | Interest slabs |
| GET/POST | `/loans/` | My loans / apply for a loan |
| GET  | `/loans/<id>/` · `/installments/` · `/history/` | Detail, schedule, status history |
| POST  | `/loans/<id>/withdraw/` | Withdraw (pending only) |
| POST  | `/loans/<id>/pay/` | Pay (needs `Idempotency-Key` header) |
| GET  | `/dashboard/` | Dashboard stats |
| GET  | `/admin/loans/` | All loans (status filter, search) |
| POST  | `/loans/<id>/approve/` · `/reject/` | Decision |
| GET  | `/loans/export-csv/` | CSV download |

## 11. Important settings (.env)

| Variable | Default | Meaning |
|---|---|---|
| `SECRET_KEY` | — (**required**) | Django secret |
| `DEBUG` | `False` | Use `True` locally |
| `REQUIRE_VERIFIED_EMAIL_FOR_LOANS` | `True` | Email must be verified to apply |
| `LOAN_MAX_OPEN_LOANS` | `3` | Max open loans per user |
| `LOAN_MAX_EMI_TO_INCOME_RATIO` | `0.5` | Total EMI ≤ 50% of income |
| `OVERDUE_GRACE_DAYS` | `3` | Grace days before overdue |
| `LATE_FEE_PERCENT` | `2` | Late fee (% of due EMI) |
| `EMAIL_BACKEND` | console | Emails print in the terminal |

*The payment gateway is **simulated** — no real money moves. Interest rates are demo values.*