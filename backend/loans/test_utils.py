from decimal import Decimal

from . import emi
from .models import Loan


def make_loan(
    user, amount="12000", rate="12", months=12, loan_type="PERSONAL", **extra
):
    summary = emi.calculate_loan_summary(Decimal(amount), Decimal(rate), months)
    return Loan.objects.create(
        user=user,
        loan_type=loan_type,
        amount=Decimal(amount),
        annual_interest_rate=Decimal(rate),
        duration_months=months,
        **summary,
        **extra,
    )


def make_approved_loan(user, approved_at=None, **kwargs):
    loan = make_loan(user, **kwargs)
    loan.approve(approved_at=approved_at)
    return loan
