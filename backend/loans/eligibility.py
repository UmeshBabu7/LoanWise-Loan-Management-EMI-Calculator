from decimal import Decimal

from django.conf import settings
from django.db.models import Sum

from . import emi
from .models import Loan, LoanInstallment

OPEN_STATUSES = [Loan.Status.PENDING, Loan.Status.APPROVED, Loan.Status.ACTIVE]


class NotEligible(Exception):
    """The application breaks an eligibility rule. str(error) is shown to the customer."""


def check_eligibility(user, monthly_emi, monthly_income):
    if settings.REQUIRE_VERIFIED_EMAIL_FOR_LOANS and not user.is_staff:
        profile = getattr(user, "profile", None)
        if profile is None or profile.email_verified_at is None:
            raise NotEligible(
                "Please verify your email address before applying for a loan."
            )

    open_loans = Loan.objects.filter(user=user, status__in=OPEN_STATUSES)

    max_open = settings.LOAN_MAX_OPEN_LOANS
    if open_loans.count() >= max_open:
        raise NotEligible(
            f"You already have {max_open} open loans (pending, approved or active). "
            "Finish or withdraw one before applying for another."
        )

    has_overdue = LoanInstallment.objects.filter(
        loan__user=user,
        loan__status__in=[Loan.Status.APPROVED, Loan.Status.ACTIVE],
        status=LoanInstallment.Status.OVERDUE,
    ).exists()
    if has_overdue:
        raise NotEligible(
            "You have overdue installments. Please clear them before applying for a new loan."
        )

    ratio = Decimal(str(settings.LOAN_MAX_EMI_TO_INCOME_RATIO))
    existing_emi = open_loans.aggregate(total=Sum("monthly_emi"))["total"] or Decimal(
        "0"
    )
    total_emi = existing_emi + monthly_emi
    if total_emi > monthly_income * ratio:
        raise NotEligible(
            f"Your total monthly EMIs would be Rs. {emi.money(total_emi)}, which is more "
            f"than {int(ratio * 100)}% of your monthly income of Rs. {emi.money(monthly_income)}."
        )
