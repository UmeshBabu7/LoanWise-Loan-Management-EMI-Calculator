from decimal import Decimal

from django.db.models import DecimalField, F, Sum, Value
from django.db.models.functions import Greatest, Least

from . import emi
from .models import Loan, LoanInstallment

OPEN_LOAN_STATUSES = [Loan.Status.APPROVED, Loan.Status.ACTIVE]


PRINCIPAL_REPAID = Greatest(
    Value(Decimal("0"), output_field=DecimalField(max_digits=12, decimal_places=2)),
    Least(F("principal_amount"), F("emi_paid") - F("interest_amount")),
)


def outstanding_principal_total(loans):
    open_loans = loans.filter(status__in=OPEN_LOAN_STATUSES)
    lent = open_loans.aggregate(total=Sum("amount"))["total"] or Decimal("0")
    repaid = LoanInstallment.objects.filter(loan__in=open_loans).aggregate(
        total=Sum(PRINCIPAL_REPAID)
    )["total"] or Decimal("0")
    return emi.money(Decimal(lent) - Decimal(repaid))
