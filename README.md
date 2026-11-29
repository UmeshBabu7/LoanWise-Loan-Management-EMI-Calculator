# LoanWise – Loan Management & EMI Calculator

A small, beginner-friendly **finance-domain** web application. Users can register, calculate EMIs, apply for loans, follow their application status, view the full installment schedule and simulate paying installments. Admins approve or reject applications in Django Admin.

> Built as part of a Software Engineering assignment for **Cognify System Pvt. Ltd.**
> The goal is clear thinking and clean code, not size, so there are deliberately only 3 Django apps, 3 custom models and 7 frontend pages.

> **Important:** every sample record this project can generate is **synthetic**. It is *not* actual bank, customer or transaction data, and the sample interest rates are made up. They are **not** verified Nepalese bank rates. Payments are **simulated**; no real money moves. See [Disclaimer](#disclaimer).

---

## Table of Contents

1. [Features](#features)
2. [Technology Stack](#technology-stack)
3. [Project Structure](#project-structure)
4. [Backend Setup](#backend-setup)
5. [Frontend Setup](#frontend-setup)
6. [Environment Configuration](#environment-configuration)
7. [Quick Walkthrough](#quick-walkthrough)
8. [Database Information](#database-information)
9. [EMI Calculation Explanation](#emi-calculation-explanation)
10. [Loan Approval Workflow](#loan-approval-workflow)
11. [Installment Payment Workflow](#installment-payment-workflow)
12. [API Endpoints](#api-endpoints)
13. [Synthetic Dataset Generation Command](#synthetic-dataset-generation-command)
14. [CSV Export Information](#csv-export-information)
15. [Running the Tests](#running-the-tests)
16. [Design Decisions and Assumptions](#design-decisions-and-assumptions)
17. [Security Notes and Known Limitations](#security-notes-and-known-limitations)
18. [Disclaimer](#disclaimer)

---

## Features

**For users**
- Register, log in and log out (JWT access and refresh tokens stored in HttpOnly cookies).
- **EMI calculator** (public, no login): monthly EMI, total interest and total payment, using the reducing balance method.
- **Apply for a loan** (Personal, Education or Home) and track its status: Pending → Approved → Active → Completed, or Rejected.
- **My Loans** list and a **Loan Details** page with the complete EMI schedule, Paid/Pending status, basic repayment information and a **Simulate Payment** button.
- **Dashboard** with two statistics (total applications, outstanding loan amount) plus the five most recent applications and their status.

**For admins**
- Review, approve and reject applications in **Django Admin** (there is no separate admin frontend).
- Approving a loan automatically generates its installment schedule.
- Download all loans as a **CSV file** (admin only).

**Developer tools**
- `python manage.py generate_sample_data` creates a synthetic dataset (60 loans by default) for demos and testing.

---

## Technology Stack

| Part | Technology |
|---|---|
| Backend | Python, Django, Django REST Framework, Simple JWT |
| Database | SQLite |
| Money maths | Python `decimal.Decimal` (never floats) |
| Sample data / CSV | Python built-in `random` and `csv` modules |
| Frontend | Next.js (App Router), TypeScript, Tailwind CSS, Axios |

Extra dependencies are kept to a minimum. The backend adds only `python-dotenv` (to read the `.env` file). The frontend adds only Axios.

**Versions this project was developed and tested with:** Python 3.12, Django 6.1, Django REST Framework 3.18, Simple JWT 5.5, Node.js 22, Next.js 16, React 19, Tailwind CSS 4. Django 6 needs **Python 3.12 or newer**; Next.js 16 needs **Node.js 20.9 or newer**.

---

## Project Structure

```
loanwise/
├── README.md
├── .gitignore
├── backend/                     Django project
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example
│   ├── config/                  settings.py, urls.py
│   ├── accounts/                register / login / logout / refresh / me (no models)
│   │   └── authentication.py    reads the JWT from the HttpOnly cookie
│   ├── loans/
│   │   ├── models.py            Loan, LoanInstallment (+ approve / reject methods)
│   │   ├── emi.py               calculate_emi(), build_schedule(): the money maths
│   │   ├── views.py, serializers.py, urls.py, admin.py
│   │   └── management/commands/generate_sample_data.py
│   └── repayments/
│       ├── models.py            Repayment
│       ├── payment.py           pay_installment(): the payment workflow
│       └── views.py, serializers.py, urls.py
└── frontend/                    Next.js project
    ├── next.config.ts           proxies /api/* to Django
    ├── .env.example
    └── src/
        ├── app/                 the 7 pages (login, register, emi-calculator,
        │                        dashboard, loans, loans/apply, loans/[id])
        ├── components/          Navbar, AuthProvider, StatusBadge, Alert, ...
        ├── lib/                 api.ts (Axios), errors.ts, format.ts, validation.ts
        └── types/               TypeScript types for the API responses
```

**How the two halves talk:** the browser only ever talks to Next.js (port 3000). Next.js forwards every `/api/...` request to Django (port 8000). Because everything looks like one site to the browser, the login cookies work without any CORS setup.

```
Browser ──► Next.js :3000 ──(/api/* proxy)──► Django + DRF :8000 ──► SQLite
```

The backend owns all business rules (EMI maths, approval, payment). The frontend never calculates money to be stored; it only displays what the API returns.

---

## Backend Setup

Requirements: **Python 3.12+**.

```bash
cd backend

# 1. Create and activate a virtual environment
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

# 2. Install dependencies
pip install -r requirements.txt

# 3. Create your environment file (see "Environment Configuration")
cp .env.example .env               # Windows: copy .env.example .env

# 4. Create the database tables
python manage.py migrate

# 5. Create an admin account (needed to approve/reject loans)
python manage.py createsuperuser

# 6. Start the server  ->  http://127.0.0.1:8000
python manage.py runserver
```

Django Admin is at **http://127.0.0.1:8000/admin/**. Log in with the superuser you just created.

*(Optional)* Fill the database with synthetic demo data: `python manage.py generate_sample_data` (see [below](#synthetic-dataset-generation-command)).

---

## Frontend Setup

Requirements: **Node.js 20.9+** (and npm). Keep the backend running in another terminal.

```bash
cd frontend

# 1. Install dependencies
npm install

# 2. (Optional) only needed if Django is NOT at http://127.0.0.1:8000
cp .env.example .env.local         # Windows: copy .env.example .env.local

# 3. Start the app  ->  http://localhost:3000
npm run dev
```

For a production-style run: `npm run build` and then `npm run start`.

---

## Environment Configuration

There are two small environment files, one per half of the project. Each `.env.example` is committed as a template; the real `.env` / `.env.local` files are git-ignored so secrets are never committed.

| File | Variable | Meaning | Default |
|---|---|---|---|
| `backend/.env` | `DJANGO_SECRET_KEY` | Django's signing key. **Required when `DJANGO_DEBUG=False`.** | insecure dev key (only allowed in debug mode) |
| `backend/.env` | `DJANGO_DEBUG` | `True` for development, `False` for production | `True` |
| `backend/.env` | `DJANGO_ALLOWED_HOSTS` | Comma-separated host names | `localhost,127.0.0.1` |
| `frontend/.env.local` | `BACKEND_URL` | Where the Next.js proxy finds Django | `http://127.0.0.1:8000` |

Generate a secret key with:

```bash
python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

When `DJANGO_DEBUG=False` the auth cookies are also marked `Secure`, which means they are only sent over **HTTPS**.

---

## Quick Walkthrough

A good way to see every feature in about two minutes:

1. Open **http://localhost:3000/emi-calculator** and try an EMI (for example 100000, 12 %, 12 months).
2. **Register** a new user. You are logged in automatically.
3. Go to **Apply for Loan** and submit an application. It appears as **Pending** with no schedule.
4. In **Django Admin** (http://127.0.0.1:8000/admin/ → Loans) tick the loan, choose the action *"Approve selected loans (creates the installment schedule)"* and click **Go**.
5. Back in the app, open the loan under **My Loans**. The EMI schedule now exists. Click **Simulate Payment**: the loan becomes **Active**.
6. Pay every installment: the loan becomes **Completed**. The **Dashboard** outstanding amount shrinks as you pay.
7. Log in as the admin user in the app and click **Export CSV** in the navigation bar.

---

## Database Information

- **SQLite**, stored in `backend/db.sqlite3` (created by `migrate`, **not** committed to git). Delete the file and run `migrate` again to start fresh.
- Users come from Django's built-in `User` model. There are exactly **three custom models**:

```
User 1 ──── * Loan 1 ──── * LoanInstallment 1 ──── 0..1 Repayment
```

**Loan** (`loans` app)

| Field | Notes |
|---|---|
| `user` | ForeignKey → User |
| `loan_type` | Personal / Education / Home |
| `amount`, `annual_interest_rate`, `duration_months` | the application |
| `monthly_emi`, `total_interest`, `total_payment` | calculated when the user applies |
| `status` | Pending / Approved / Active / Completed / Rejected |
| `created_at`, `approved_at` | application date; approval date (used to start the schedule) |

**LoanInstallment** (`loans` app): `loan` (FK), `installment_number`, `due_date`, `principal_amount`, `interest_amount`, `emi_amount`, `remaining_balance` (the balance *after* this installment) and `status` (Pending / Paid).

**Repayment** (`repayments` app): `installment` (**OneToOneField**), `amount_paid`, `payment_date`.

**Database constraints** (not just form checks): loan amount > 0, interest rate between 0 and 100, duration between 1 and 360 months, and each installment number is unique within its loan. The `OneToOneField` means the *database itself* refuses a second repayment for the same installment.

All money columns are `DecimalField` (exact decimal arithmetic), and the API sends money to the frontend as **strings** (e.g. `"8884.88"`) so no precision is lost.

---

## EMI Calculation Explanation

EMI (Equated Monthly Instalment) uses the **Reducing Balance Method**: interest is charged only on the balance that is still owed, so the interest part shrinks every month while the principal part grows.

```
EMI = P × r × (1 + r)^n / ((1 + r)^n − 1)

P = loan amount
r = monthly interest rate = annual rate ÷ 12 ÷ 100
n = number of months
```

**Zero interest:** the formula would divide by zero, so the EMI is simply `P ÷ n`.

**Each row of the schedule:**

```
interest  = remaining balance × r          (rounded to 2 places)
principal = EMI − interest
balance   = balance − principal
```

**Worked example:** 100,000 at 12 % per year for 12 months → EMI **8,884.88**

| # | Principal | Interest | EMI | Remaining balance |
|---|---|---|---|---|
| 1 | 7,884.88 | 1,000.00 | 8,884.88 | 92,115.12 |
| 2 | 7,963.73 | 921.15 | 8,884.88 | 84,151.39 |
| … | … | … | … | … |
| 12 | 8,796.88 | 87.97 | 8,884.85 | 0.00 |

Because every row is rounded to 2 decimal places, a few paisa of rounding drift build up. The **final installment is adjusted** (here 8,884.85 instead of 8,884.88) so the remaining balance ends at exactly **0.00**.

**Totals** (`total_payment`, `total_interest`) are *summed from the schedule*, so the calculator page, the saved loan and the schedule always agree to the paisa. Here: total payment 106,618.53, total interest 6,618.53.

**Rules and validation** (checked in the browser for instant feedback and again on the server):

| Input | Allowed |
|---|---|
| Loan amount | 1,000 to 100,000,000, at most 2 decimals |
| Annual interest rate | 0 to 100 %, at most 2 decimals (0 is allowed) |
| Duration | whole number of months, 1 to 360 |

All rounding uses `ROUND_HALF_UP`. The logic lives in two small reusable functions in `backend/loans/emi.py`: `calculate_emi()` and `build_schedule()`.

---

## Loan Approval Workflow

```
Apply ─► [Pending] ──admin approves──► [Approved] ──first payment──► [Active] ──last payment──► [Completed]
              └──admin rejects──► [Rejected]
```

1. **Apply.** The user submits the form. The server recalculates EMI and totals itself (it never trusts numbers from the browser) and saves the loan as **Pending**. There is no schedule yet.
2. **Admin decision.** In **Django Admin → Loans**, the admin selects loans and runs *Approve* or *Reject*. (The same logic is also available as `POST /api/loans/<id>/approve/` and `.../reject/` for admin accounts.)
3. **Approve** runs in one database transaction. It checks the loan is still Pending, sets it to **Approved**, records `approved_at`, and creates every installment. The first due date is one month after approval, the second two months after, and so on (Jan 31 + 1 month = Feb 28/29). All installments start as **Pending**.
4. **Reject** only changes the status. Rejected loans never get a schedule.
5. Only **Pending** loans can be approved or rejected, so a loan can never be approved twice or end up with two schedules.

In Django Admin, loans cannot be created or edited by hand and their status is read-only. Status only changes through the actions above or through the payment workflow, so nobody can skip a step and leave a loan without a schedule.

---

## Installment Payment Workflow

On the Loan Details page, **Simulate Payment** appears on the next unpaid installment of an Approved or Active loan. It calls `POST /api/installments/<id>/pay/` with the installment's exact EMI amount. The server (`repayments/payment.py → pay_installment()`) then runs **everything inside one database transaction**:

1. Find the installment among the **logged-in user's own** loans (otherwise 404).
2. The installment must still be **Pending** (no duplicate payment).
3. The loan must be **Approved or Active**, which blocks Pending, Rejected and Completed loans.
4. Earlier installments must already be paid (**payments are made in order**).
5. The amount must equal the installment's EMI **exactly**. Partial payments and overpayments are refused.
6. Create the `Repayment` record and mark the installment **Paid**.
7. If this was the first payment, the loan becomes **Active**.
8. If no Pending installments remain, the loan becomes **Completed**.

If any step fails, nothing is saved. The row is locked during the transaction and the `OneToOneField` on `Repayment` is a second, database-level guard, so a double-click cannot pay twice.

**Dashboard "Outstanding Loan Amount"** is the total remaining principal of the user's **Approved and Active** loans. For *each loan* it is **one number**: the full loan amount if nothing is paid yet, otherwise the `remaining_balance` of the last Paid installment. (Remaining balances of all installments are *not* added together, which would count the same debt many times.) Completed and Rejected loans are excluded.

---

## API Endpoints

All endpoints are under `/api/`. Unless noted, you must be logged in. A failed login or missing cookie gives **401**, a forbidden action **403**, a missing (or someone else's) object **404**, invalid input **400**.

| Method & path | Purpose | Who |
|---|---|---|
| `POST auth/register/` | Register | Public |
| `POST auth/login/` | Log in (sets the cookies) | Public |
| `POST auth/refresh/` | New access token from the refresh cookie | Public |
| `POST auth/logout/` | Clear the cookies | Anyone |
| `GET auth/me/` | Current user | Logged in |
| `POST emi/calculate/` | EMI, total interest, total payment | Public |
| `POST loans/` | Apply for a loan | Logged in |
| `GET loans/` | My loans | Logged in |
| `GET loans/<id>/` | Loan details | Owner (or admin) |
| `GET loans/<id>/installments/` | EMI schedule with repayment info | Owner (or admin) |
| `POST loans/<id>/approve/` | Approve and create the schedule | **Admin** |
| `POST loans/<id>/reject/` | Reject | **Admin** |
| `POST installments/<id>/pay/` | Simulate a payment | Owner |
| `GET dashboard/` | Statistics | Logged in |
| `GET loans/export-csv/` | Download all loans as CSV | **Admin** |

Asking for another user's loan returns **404 rather than 403**, so loan IDs do not leak.

---

## Synthetic Dataset Generation Command

```bash
python manage.py generate_sample_data               # default: 60 loans
python manage.py generate_sample_data --count 100   # choose 1 to 500
```

> **All generated records are SYNTHETIC.** They are not actual bank, customer or transaction records. The interest rates are made-up numbers and do **not** represent verified Nepalese (or any other) bank rates. The dataset is original; no Kaggle or ready-made loan dataset is used.

**What it creates**

| Loan type | Amount (Rs.) | Made-up rate | Duration (months) |
|---|---|---|---|
| Personal | 20,000 – 500,000 | 10 – 20 % | 6 – 48 |
| Education | 100,000 – 2,000,000 | 7 – 14 % | 12 – 60 |
| Home | 1,000,000 – 15,000,000 | 6 – 12 % | 60 – 360 |

About 8 % of loans get a 0 % rate (to exercise the zero-interest path). Statuses are a weighted mix of all five, and the first few loans guarantee every status appears at least once.

**Consistency rules (enforced and covered by tests)**

| Status | Installment schedule | Paid installments |
|---|---|---|
| Pending, Rejected | none | none |
| Approved | yes | none |
| Active | yes | at least one, but not all |
| Completed | yes | all |

Repayment records exist **only** for Paid installments, with realistic past dates.

**How it works**
- It does **not** write rows by hand. It uses the same functions as the real app (`calculate_loan_summary`, `loan.approve()` and `pay_installment()`), so sample loans obey exactly the same rules as real ones.
- **Fixed random seed (42):** the same command produces the same loan amounts, rates, durations and statuses every time. Dates are relative to the day you run it (a Completed loan's due dates must be in the past), so they shift from day to day.
- **Dedicated user:** all sample loans belong to the user `sample_user`, which has an unusable password, so nobody can log in as it. Registration refuses that username.
- **No duplicates, no damage to real data:** each run first deletes **only** `sample_user`'s previous loans (their installments and repayments go with them), then creates fresh ones. Other users are never touched. If a real account named `sample_user` somehow exists, the command **refuses to run**. The whole run is one transaction, so a failure keeps the old data.
- Sample loans are visible in **Django Admin** and in the **admin CSV export**. Normal users do not see them (they belong to `sample_user`).

---

## CSV Export Information

- **Who:** admin users only. A normal user gets **403** and a logged-out visitor gets **401**.
- **How:** log in to the app with an admin account and click **Export CSV** in the navigation bar. This downloads `loanwise_loans.csv` (the API endpoint is `GET /api/loans/export-csv/`). It uses only Python's built-in `csv` module. There is no Excel library and no reporting feature.
- **Columns:** Loan ID, User, Loan Type, Loan Amount, Interest Rate (%), Duration (Months), Monthly EMI, Total Interest, Total Payment, Loan Status, Application Date.
- The file contains **all** loans (including synthetic ones, if you generated them). Application Date is `YYYY-MM-DD`.
- **Spreadsheet safety:** a cell that starts with `=`, `+`, `-` or `@` could run as a formula when opened in Excel (usernames may legitimately start with `+`, `-` or `@`). Such cells get a leading apostrophe so they stay plain text.

---

## Running the Tests

```bash
# Backend (54 tests): EMI maths, auth, permissions, approval, payment rules,
# dashboard, sample-data consistency, CSV export
cd backend
python manage.py test

# Frontend: lint, type-check and production build
cd frontend
npm run lint
npx tsc --noEmit
npm run build
```

There are no frontend unit tests. The frontend is checked with lint, type-checking, a production build and an end-to-end run through the browser (register, apply, approve, pay, export).

---

## Design Decisions and Assumptions

- **Next.js proxy instead of CORS.** `next.config.ts` forwards `/api/*` to Django. Django URLs end in `/`, so the config has two rewrite rules (with and without a trailing slash); otherwise Next.js strips the slash and Django rejects POST requests.
- **Totals come from the schedule.** Because the last installment absorbs rounding, `total_payment` is the sum of the schedule's EMIs (see [EMI Calculation](#emi-calculation-explanation)).
- **Payments are made in order.** Only the earliest unpaid installment can be paid. Otherwise "outstanding principal" (taken from the last paid installment) could be wrong, for example if installment 5 were paid before 1.
- **Approval and rejection are done in Django Admin**, as the assignment asks. The API endpoints exist and share the same code (`Loan.approve()` / `Loan.reject()`), but the frontend has no admin screens.
- **Currency is displayed as "Rs."** The assignment does not name a currency; change `formatMoney` in `frontend/src/lib/format.ts` to use another.
- **Duration** is a dropdown of common values on the Apply page (6 to 360 months). The calculator accepts any whole number from 1 to 360.
- **Registration** blocks the reserved username `sample_user` so real accounts can never collide with the sample-data command.

---

## Security Notes and Known Limitations

This is a learning project, not production banking software.

- **Cookies:** tokens are `HttpOnly` (JavaScript cannot read them) with `SameSite=Lax`; they are also `Secure` when `DJANGO_DEBUG=False`. Production requires HTTPS. No separate CSRF token is used. `SameSite=Lax` is the CSRF protection, a deliberate simplification.
- **Token lifetimes:** access token 15 minutes, refresh token 7 days. The frontend refreshes the access token automatically once; if that fails you are sent to the login page.
- **Logout only clears the cookies.** Tokens are not blacklisted on the server (that would need an extra Django app), so a previously copied refresh token would stay valid until it expires.
- No rate limiting or account lockout on login.
- Payments are **simulated**: there is no payment gateway. Interest rates and loan terms are entered by the user and are not checked against any real lending product.
- SQLite is used for simplicity. It is fine for this project but not intended for heavy concurrent use.
- `select_for_update()` row locking has no effect on SQLite; it matters on databases such as PostgreSQL. On SQLite, writes are already serialised.

---

## Disclaimer

LoanWise is an educational project.

- All records produced by `generate_sample_data` are **synthetic**. They are **not** actual bank, customer or transaction records.
- The sample interest rates are made up for demonstration. They do **not** represent, and must not be read as, **verified Nepalese bank rates** or the rates of any real lender.
- The EMI calculator illustrates the reducing balance method. It is **not financial advice**, and results are not an offer of credit from any institution.
- Installment payments are simulated; no real money is processed.