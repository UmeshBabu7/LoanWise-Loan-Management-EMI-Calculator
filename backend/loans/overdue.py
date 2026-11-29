from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.utils import timezone

from . import emi
from .models import Loan, LoanInstallment


def mark_overdue(today=None):
    today = today or timezone.localdate()
    cutoff = today - timedelta(days=settings.OVERDUE_GRACE_DAYS)
    percent = Decimal(str(settings.LATE_FEE_PERCENT))
    unpaid = [LoanInstallment.Status.PENDING, LoanInstallment.Status.PARTIAL]

    candidates = list(
        LoanInstallment.objects.filter(
            due_date__lt=cutoff,
            status__in=unpaid,
            loan__status__in=[Loan.Status.APPROVED, Loan.Status.ACTIVE],
        )
    )

    marked = 0
    for installment in candidates:
        fee = emi.money(installment.emi_due * percent / Decimal(100))
        marked += LoanInstallment.objects.filter(
            pk=installment.pk, status__in=unpaid
        ).update(status=LoanInstallment.Status.OVERDUE, late_fee=fee)
    return marked
