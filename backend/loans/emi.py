import calendar
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

MIN_AMOUNT = Decimal("1000")
MAX_AMOUNT = Decimal("100000000")
MIN_RATE = Decimal("0")
MAX_RATE = Decimal("100")
MIN_MONTHS = 1
MAX_MONTHS = 360

TWO_PLACES = Decimal("0.01")


def money(value):
    return Decimal(value).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def check_inputs(amount, annual_rate, months):
    try:
        amount = Decimal(str(amount))
        annual_rate = Decimal(str(annual_rate))
    except Exception:
        raise ValueError("Amount and interest rate must be numbers.")
    if not amount.is_finite() or not annual_rate.is_finite():
        raise ValueError("Amount and interest rate must be numbers.")
    if not isinstance(months, int) or isinstance(months, bool):
        raise ValueError("Duration must be a whole number of months.")
    if not MIN_AMOUNT <= amount <= MAX_AMOUNT:
        raise ValueError(f"Amount must be between {MIN_AMOUNT} and {MAX_AMOUNT}.")
    if not MIN_RATE <= annual_rate <= MAX_RATE:
        raise ValueError(f"Interest rate must be between {MIN_RATE} and {MAX_RATE}.")
    if not MIN_MONTHS <= months <= MAX_MONTHS:
        raise ValueError(
            f"Duration must be between {MIN_MONTHS} and {MAX_MONTHS} months."
        )
    return amount, annual_rate, months


def calculate_emi(amount, annual_rate, months):
    amount, annual_rate, months = check_inputs(amount, annual_rate, months)

    if annual_rate == 0:
        return money(amount / months)

    monthly_rate = annual_rate / Decimal(12) / Decimal(100)
    growth = (1 + monthly_rate) ** months
    return money(amount * monthly_rate * growth / (growth - 1))


def add_months(start_date, months):
    month_index = start_date.month - 1 + months
    year = start_date.year + month_index // 12
    month = month_index % 12 + 1
    day = min(start_date.day, calendar.monthrange(year, month)[1])
    return date(year, month, day)


def build_schedule(amount, annual_rate, months, start_date):
    amount, annual_rate, months = check_inputs(amount, annual_rate, months)
    emi = calculate_emi(amount, annual_rate, months)
    monthly_rate = annual_rate / Decimal(12) / Decimal(100)

    schedule = []
    balance = money(amount)

    for number in range(1, months + 1):
        interest = money(balance * monthly_rate)

        if number == months:
            principal = balance
            emi_amount = principal + interest
        else:
            principal = emi - interest
            emi_amount = emi

        balance = balance - principal
        schedule.append(
            {
                "installment_number": number,
                "due_date": add_months(start_date, number),
                "principal_amount": principal,
                "interest_amount": interest,
                "emi_amount": emi_amount,
                "remaining_balance": balance,
            }
        )

    return schedule


def calculate_loan_summary(amount, annual_rate, months):
    schedule = build_schedule(amount, annual_rate, months, date.today())
    return {
        "monthly_emi": calculate_emi(amount, annual_rate, months),
        "total_interest": sum(row["interest_amount"] for row in schedule),
        "total_payment": sum(row["emi_amount"] for row in schedule),
    }
