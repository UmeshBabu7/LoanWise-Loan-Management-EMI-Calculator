from django.core.exceptions import ValidationError
from django.db import transaction
from django.shortcuts import get_object_or_404
from loans.models import Loan, LoanInstallment
from .models import Repayment


def pay_installment(user, installment_id, amount):
    with transaction.atomic():
        installment = get_object_or_404(
            LoanInstallment.objects.select_for_update().select_related("loan"),
            pk=installment_id,
            loan__user=user,
        )
        loan = installment.loan

        if installment.status != LoanInstallment.Status.PENDING:
            raise ValidationError("This installment has already been paid.")

        if loan.status not in (Loan.Status.APPROVED, Loan.Status.ACTIVE):
            raise ValidationError(
                f"Payments are not allowed for a {loan.get_status_display()} loan."
            )

        earlier_unpaid = loan.installments.filter(
            status=LoanInstallment.Status.PENDING,
            installment_number__lt=installment.installment_number,
        ).exists()
        if earlier_unpaid:
            raise ValidationError("Please pay the earlier installments first.")

        if amount != installment.emi_amount:
            raise ValidationError(
                f"The payment must be exactly {installment.emi_amount}."
            )

        Repayment.objects.create(installment=installment, amount_paid=amount)
        installment.status = LoanInstallment.Status.PAID
        installment.save(update_fields=["status"])

        if loan.status == Loan.Status.APPROVED:
            loan.status = Loan.Status.ACTIVE

        still_unpaid = loan.installments.filter(
            status=LoanInstallment.Status.PENDING
        ).exists()
        if not still_unpaid:
            loan.status = Loan.Status.COMPLETED

        loan.save(update_fields=["status"])
        return installment
