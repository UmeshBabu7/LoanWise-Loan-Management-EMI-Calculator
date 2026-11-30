# LoanWise — Loan Management & EMI Calculator

LoanWise is a **full-stack loan management web application**. Customers can calculate EMIs, apply for loans, pay installments and track everything on a dashboard; admins can **approve / reject** applications and export a CSV report.

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Axios |
| Backend | Django 6, Django REST Framework, SimpleJWT (HttpOnly-cookie login) |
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
- **Apply for a loan** – Personal, Education or Home loan. The system picks the interest rate from the admin-defined slab (loan type + duration); the customer cannot change it.
- **Dashboard** – total applications, outstanding amount, overdue installments, recent loans.
- **My Loans and Loan Details** – full **EMI schedule** (principal / interest / balance) and status history.
- **EMI payment** – full, partial or advance payment (simulated gateway) with a receipt reference.
- **Withdraw** a pending application.

**For admins**
- **Loan Review** – approve or reject pending loans (a reason is required for rejection), status tabs, username search, paginated list (20 per page).
- **Export CSV** – download a report of all loans.
- **Django Admin** (`/admin/`) – edit interest-rate slabs and inspect data.

**Automatic business rules**
- A loan cannot be applied for until the email is verified (staff users are exempt).
- Max **3 open loans** per user (pending / approved / active).
- No new loan while any installment is overdue.
- Total of all open EMIs (including the new one) must not exceed **50% of monthly income**.
- An unpaid installment becomes **OVERDUE** after its due date + 3 grace days and gets a **2% late fee**.

All of these limits are configurable through `.env` (see [section 11](#11-important-settings-env)).

## 2. How does it work?

### 2.1 The EMI formula (reducing balance method)

```
r   = annual_rate / 12 / 100            (monthly interest rate)
EMI = P × r × (1+r)^n / ((1+r)^n − 1)    (P = loan amount, n = months)
```
If the rate is 0%, `EMI = P / n`.

**Input limits:** amount Rs. 1,000 – 100,000,000 · rate 0 – 100 % · duration 1 – 360 months.

**Example:** Rs. 500,000 at 12% a year for 24 months → `r = 0.01` → **EMI = Rs. 23,536.74**, total interest Rs. 64,881.68, total payment Rs. 564,881.68.

### 2.2 Amortization schedule
Every month: `interest = remaining balance × r`, `principal = EMI − interest`, `balance = balance − principal`. Early installments are mostly interest; later ones are mostly principal. In the last installment the remaining balance itself is used as principal, so rounding differences cancel out (`backend/loans/emi.py`). Due dates are the same day of each following month (the last valid day is used for short months).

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
- JWT tokens live in **HttpOnly cookies** (JavaScript cannot read them); the access token lasts 15 minutes, the refresh token 7 days.
- Refresh tokens are **rotated and blacklisted** after use.
- **CSRF** protection is enabled.
- **Rate limiting** (per IP / user): login 5/min, register 10/hour, email verification 10/hour, refresh 30/min, logout 30/min; 60/min for anonymous and 300/min for logged-in users in general.
- Cookies are marked `Secure` automatically when `DEBUG` is not `True`.
- Registration rejects duplicate usernames / emails and applies Django's password validators.

### 2.5 Safe payments (idempotency)
`POST /api/loans/<id>/pay/` requires an `Idempotency-Key` header (max 64 characters). Sending the same key again returns the first result instead of charging twice. The gateway is pluggable through the `PAYMENT_GATEWAY` setting; the default `SimulatedGateway` only generates a reference like `SIM-XXXXXXXXXXXXXXXX`.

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

**Simple example (Bhaktapur):**
> **Umesh** earns Rs. 80,000 a month and wants a Rs. 500,000 personal loan for 24 months to start a small business.
> 1. Umesh checks the **EMI Calculator** → about Rs. 23.6k a month at 12%.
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
| 1 | **Interest-rate slabs** (loan type × duration → rate) | Inserted automatically by migration `loans/0002_seed_interest_rates.py` (only if the table is empty); admins can edit them later in Django Admin | `python manage.py migrate` |
| 2 | **Sample loans** (demo dataset) | A Python script generates random loans, EMI schedules and payment history | `python manage.py generate_sample_data --count 60` |
| 3 | **Live user data** | Created when you register / apply / pay in the UI | Web app |

### 6.1 Default interest-rate slabs (7 slabs)

| Loan type | Duration (months) | Annual rate |
|---|---|---|
| Personal | 1 – 12 | 16.00 % |
| Personal | 13 – 36 | 14.00 % |
| Personal | 37 – 60 | 12.50 % |
| Education | 1 – 36 | 11.00 % |
| Education | 37 – 84 | 9.50 % |
| Home | 1 – 120 | 9.00 % |
| Home | 121 – 360 | 8.00 % |

These are demo values, not real bank rates. Edit them in **Django Admin → Interest rates**.

### 6.2 How the sample loan dataset is generated (`generate_sample_data.py`)

1. **Fixed random seed = 42** → every run produces the **same dataset** (reproducible).
2. All loans belong to a dedicated **`sample_user`** (no usable password, cannot log in; the username is reserved so nobody can register with it). The command refuses to run if that user looks like a real account.
3. **Realistic ranges per loan type:**

| Type | Amount range (Rs.) | Rate range | Durations (months) |
|---|---|---|---|
| Personal | 20,000 – 500,000 | 10 – 20 % | 6, 12, 18, 24, 36, 48 |
| Education | 100,000 – 2,000,000 | 7 – 14 % | 12, 24, 36, 48, 60 |
| Home | 1,000,000 – 15,000,000 | 6 – 12 % | 60, 120, 180, 240, 300, 360 |

4. **Rates** are rounded to 0.25% steps; about 8% of loans get 0% so the interest-free case is covered. (Sample loans use their own random rates, not the slabs above.)
5. **Status weights:** Pending 15 · Rejected 10 · Approved 15 · Active 35 · Completed 25. Each of the five statuses is guaranteed at least once; the rest are weighted-random.
6. **Dates:** pending/rejected loans are from the last 60 days; approved loans 0–25 days ago; active loans were approved roughly `paid_count × 31` days ago so dates match the number of paid installments; completed loans have every installment paid.
7. For approved loans the **real `loan.approve()` code runs**, so schedules come from the real formula. Paid installments go through the **real `pay_loan()`** (payment + repayment records), with payment dates set 0–3 days before the due date.
8. `--count` accepts 1 to 500 (default 60). Re-running deletes the old sample loans first, so it is safe to repeat.

**Result of a 60-loan run:** Pending 11 · Approved 10 · Active 19 · Completed 11 · Rejected 9 · Installments **4,224** (paid **878**) · Repayments **878**. By type: Education 23, Home 22, Personal 15.

> This data is **synthetic** — not real bank, customer or transaction records, and the interest rates are not real bank rates. The command prints this warning too.

An admin can see these loans in **Loan Review** (customer `sample_user`) and try approve/reject on them.

## 7. Setup and run

### 7.1 Prerequisites
- **Python 3.12+** · **Node.js 20+** · npm · Git (optional)

### 7.2 Backend (Django) — Terminal 1

```bash
cd backend

# 1) Virtual environment (recommended)
python -m venv venv
source venv/bin/activate            # Windows: venv\Scripts\activate

# 2) Install packages
pip install -r requirements.txt

# 3) Environment file – create backend/.env (see the template below)

# 4) Create the database (also inserts the default interest-rate slabs)
python manage.py migrate

# 5) Create an admin user
python manage.py createsuperuser

# 6) (Optional) demo dataset
python manage.py generate_sample_data --count 60

# 7) Start the server
python manage.py runserver          # http://127.0.0.1:8000
```

**Minimal `backend/.env` for local development:**

```env
SECRET_KEY=change-me-to-a-long-random-string
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1
```

> `DEBUG` must be exactly `True` (capital T) to enable debug mode. If `SECRET_KEY` is missing, Django will not start.
> Generate a key with: `python -c "from django.core.management.utils import get_random_secret_key as k; print(k())"`

### 7.3 Frontend (Next.js) — Terminal 2

```bash
cd frontend
npm install
npm run dev                         # http://localhost:3000
```
If the backend runs elsewhere: `BACKEND_URL=http://host:port npm run dev` (default `http://127.0.0.1:8000`).

Other scripts: `npm run build`, `npm start`, `npm run lint`.

### 7.4 Open in the browser
Go to `http://localhost:3000` → Login page. Admin login is the superuser you created; for a normal user, use **Register**. The Django admin is at `http://127.0.0.1:8000/admin/`.

### 7.5 Email verification (locally)
No SMTP is needed. The default `EMAIL_BACKEND` is a readable console backend, so the verification email is **printed in the backend terminal**. Open the `http://localhost:3000/verify-email?token=...` link from there in your browser. The link is valid for 3 days; you can request a new one with **Resend verification**.

### 7.6 Overdue job (daily)
```bash
python manage.py mark_overdue_installments
# cron: 0 1 * * * cd /path/to/backend && python manage.py mark_overdue_installments
```

**Testing overdue without waiting:** when `DEBUG=True`, a loan owner can call `POST /api/loans/<id>/simulate-overdue/` to push the next unpaid installment past its grace period and mark it overdue. In production (`DEBUG` not `True`) this endpoint returns 404.

### 7.7 Production build (optional)
```bash
cd frontend && npm run build && npm start
```
In production use `DEBUG=False`, a long `SECRET_KEY`, proper `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` and `FRONTEND_URL`, HTTPS, a production database, and a real email service and payment gateway. The built-in database settings only cover SQLite out of the box.

## 8. Application screenshots

All 43 screenshots are in [`docs/screenshots/`](docs/screenshots). They follow the user journey: login → EMI calculator → register & verify → apply → admin review → payment → overdue → history & reports.

| # | Screen | Preview |
|---|---|---|
| 1 | Login page | [view](docs/screenshots/1%29%20login-page.png) |
| 2 | Login – empty form validation | [view](docs/screenshots/2%29%20login-emty-validation.png) |
| 3 | Login – wrong password message | [view](docs/screenshots/3%29%20login-wrong-password.png) |
| 4 | EMI Calculator – empty form validation | [view](docs/screenshots/4%29%20emi-empty-validation.png) |
| 5 | EMI Calculator – invalid amount | [view](docs/screenshots/5%29%20emi-invalid-amount.png) |
| 6 | EMI Calculator – result (EMI, total interest, total payment) | [view](docs/screenshots/6%29%20emi-results.png) |
| 7 | EMI Calculator – 0% interest case | [view](docs/screenshots/7%29%20emi-zero-interest.png) |
| 8 | Register – empty form validation | [view](docs/screenshots/8%29%20register-empty-validation.png) |
| 9 | Register – passwords do not match | [view](docs/screenshots/9%29%20register-mismatch.png) |
| 10 | Dashboard of a new user | [view](docs/screenshots/10%29%20dashboard-new-user.png) |
| 11 | Resend verification email | [view](docs/screenshots/11%29%20resend-verification.png) |
| 12 | Apply for loan – default form | [view](docs/screenshots/12%29%20apply-form-default.png) |
| 13 | Apply blocked – email not verified | [view](docs/screenshots/13%29%20apply-blocked-unverified.png) |
| 14 | Email verified successfully | [view](docs/screenshots/14%29%20email-verified.png) |
| 15 | Apply – interest rate changes with loan type / duration | [view](docs/screenshots/15%29%20apply-rate-changes.png) |
| 16 | Apply – success (status Pending) | [view](docs/screenshots/16%29%20apply-success.png) |
| 17 | Apply rejected – EMI above 50% of income | [view](docs/screenshots/17%29%20apply-rejected-affordability.png) |
| 18 | My Loans list | [view](docs/screenshots/18%29%20my-loans.png) |
| 19 | Loan detail – pending | [view](docs/screenshots/19%29%20loan-detail-pending.png) |
| 20 | Loan withdrawn | [view](docs/screenshots/20%29%20loan-withdrawn.png) |
| 21 | Dashboard with loans | [view](docs/screenshots/21%29%20dashboard-with-loans.png) |
| 22 | Logout | [view](docs/screenshots/22%29%20logout.png) |
| 23 | Protected page redirects to login | [view](docs/screenshots/23%29%20protected-redirect.png) |
| 24 | Admin dashboard | [view](docs/screenshots/24%29%20admin-dashboard.png) |
| 25 | Admin Loan Review – pending tab | [view](docs/screenshots/25%29%20admin-review-pending.png) |
| 26 | Admin Loan Review – active tab | [view](docs/screenshots/26%29%20admin-review-active-tab.png) |
| 27 | Admin search by username | [view](docs/screenshots/27%29%20admin-search-Umesh.png) |
| 28 | Admin approves a loan | [view](docs/screenshots/28%29%20admin-approved.png) |
| 29 | Customer dashboard after approval | [view](docs/screenshots/29%29%20customer-dashboard-approved.png) |
| 30 | Loan detail – approved with EMI schedule | [view](docs/screenshots/30%29%20loan-detail-approved.png) |
| 31 | Pay – next installment pre-filled | [view](docs/screenshots/31%29%20pay-next-installment-filled.png) |
| 32 | Pay – success with receipt reference | [view](docs/screenshots/32%29%20pay-success.png) |
| 33 | Pay – amount too large is blocked | [view](docs/screenshots/33%29%20pay-too-much.png) |
| 34 | Pay – partial payment | [view](docs/screenshots/34%29%20pay-partial.png) |
| 35 | Loan detail – overdue installment and late fee | [view](docs/screenshots/35%29%20overdue-detail.png) |
| 36 | Dashboard – overdue alert | [view](docs/screenshots/36%29%20dashobard-overdue.png) |
| 37 | Apply blocked – overdue installment exists | [view](docs/screenshots/37%29%20apply-blocked-overdue.png) |
| 38 | Loan status history | [view](docs/screenshots/38%29%20loan-history.png) |
| 39 | Admin – reject form | [view](docs/screenshots/39%29%20admin-rejected-form.png) |
| 40 | Admin – reject needs a reason | [view](docs/screenshots/40%29%20admin-reject-needs-reason.png) |
| 41 | Admin – loan rejected | [view](docs/screenshots/41%29%20admin-rejected.png) |
| 42 | Admin – export CSV | [view](docs/screenshots/42%29%20admin-export-csv.png) |
| 43 | Django admin – interest rate slabs | [view](docs/screenshots/43%29%20django-admin-rates.png) |

## 9. Project structure

```
LoanWise/
├── backend/                     # Django REST API
│   ├── manage.py
│   ├── requirements.txt
│   ├── config/                  # settings.py, urls.py (project level)
│   ├── accounts/                # register, login, logout, refresh, email verify, /me
│   │   ├── authentication.py    #   cookie-based JWT authentication
│   │   ├── emails.py            #   verification email
│   │   └── mail_backend.py      #   readable console email backend
│   ├── loans/                   # Loan, InterestRate, LoanInstallment, EMI maths, rules, admin actions
│   │   ├── emi.py               #   EMI formula + schedule
│   │   ├── eligibility.py       #   rules for applying
│   │   ├── overdue.py           #   overdue + late fee
│   │   ├── queries.py           #   outstanding principal
│   │   ├── pagination.py        #   page size 20 (max 100)
│   │   ├── migrations/          #   0002 seeds the default interest-rate slabs
│   │   └── management/commands/ #   generate_sample_data, mark_overdue_installments
│   └── repayments/              # Payment, Repayment, pay_loan(), pluggable gateway
│       ├── payment.py           #   payment logic + idempotency
│       └── gateways.py          #   SimulatedGateway
├── frontend/                    # Next.js app
│   └── src/
│       ├── app/                 # pages: login, register, verify-email, emi-calculator,
│       │                        #        (protected)/dashboard, loans, loans/apply, loans/[id], admin/loans
│       ├── components/          # Navbar, AuthProvider, LoanCard, StatusBadge, Alert, FormField,
│       │                        # VerifyEmailBanner, EmptyState, Spinner
│       ├── lib/                 # api.ts (axios), validation.ts, format.ts, errors.ts
│       └── types/index.ts       # TypeScript types
└── docs/
    └── screenshots/             # 43 application screenshots
```

## 10. API endpoints

All URLs start with `/api/`. **Public** = no login · **Login** = login required · **Admin** = staff only.

| Method | URL | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register/` | Public | Create a user |
| POST | `/auth/login/` | Public | Login (sets cookies) |
| POST | `/auth/logout/` | Public | Logout (clears cookies) |
| POST | `/auth/refresh/` | Cookie | Refresh token |
| POST | `/auth/verify-email/` | Public | Verify email (token) |
| POST | `/auth/resend-verification/` | Login | Resend verification email |
| GET | `/auth/me/` | Login | Current user |
| POST | `/emi/calculate/` | Public | Calculate EMI |
| GET | `/rates/` | Public | Interest slabs |
| GET / POST | `/loans/` | Login | My loans / apply for a loan |
| GET | `/loans/<id>/` · `/installments/` · `/history/` | Login | Detail, schedule, status history |
| POST | `/loans/<id>/withdraw/` | Login | Withdraw (pending only) |
| POST | `/loans/<id>/pay/` | Login | Pay (needs `Idempotency-Key` header) |
| POST | `/loans/<id>/simulate-overdue/` | Login, `DEBUG=True` only | Test helper: make the next installment overdue |
| GET | `/dashboard/` | Login | Dashboard stats |
| GET | `/admin/loans/?status=&search=&page=` | Admin | All loans (status filter, username search, pagination, status counts) |
| POST | `/loans/<id>/approve/` · `/reject/` | Admin | Decision |
| GET | `/loans/export-csv/` | Admin | CSV download |

## 11. Important settings (.env)

Put these in `backend/.env`.

| Variable | Default | Meaning |
|---|---|---|
| `SECRET_KEY` | — (**required**) | Django secret |
| `DEBUG` | `False` | Use exactly `True` locally |
| `ALLOWED_HOSTS` | `localhost` | Comma-separated hosts |
| `DB_ENGINE` / `DB_NAME` | SQLite / `db.sqlite3` | Database engine and file name |
| `FRONTEND_URL` | `http://localhost:3000` | Used in verification-email links |
| `CORS_ALLOWED_ORIGINS` | localhost:3000 and 127.0.0.1:3000 when `DEBUG=True`, otherwise empty | Comma-separated allowed origins |
| `CSRF_TRUSTED_ORIGINS` | same as CORS origins | Comma-separated trusted origins |
| `NUM_PROXIES` | `1` | Number of reverse proxies (used for rate-limit IP detection) |
| `REQUIRE_VERIFIED_EMAIL_FOR_LOANS` | `True` | Email must be verified to apply |
| `LOAN_MAX_OPEN_LOANS` | `3` | Max open loans per user |
| `LOAN_MAX_EMI_TO_INCOME_RATIO` | `0.5` | Total EMI ≤ 50% of income |
| `OVERDUE_GRACE_DAYS` | `3` | Grace days before overdue |
| `LATE_FEE_PERCENT` | `2` | Late fee (% of due EMI) |
| `EMAIL_BACKEND` | readable console backend | Emails print in the terminal |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS` | `localhost`, `25`, empty, empty, `False` | SMTP settings for real emails |
| `DEFAULT_FROM_EMAIL` | `LoanWise <noreply@loanwise.local>` | Sender address |

---

*The payment gateway is **simulated** — no real money moves. Interest rates and sample data are demo values.*