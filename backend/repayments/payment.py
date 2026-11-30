import secrets

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from loans import emi
from loans.models import Loan

from .gateways import GatewayError, get_gateway
from .models import Payment, Repayment


class IdempotencyConflict(Exception):
    """The Idempotency-Key was already used for a different request."""


def new_reference():
    return "LW-" + secrets.token_hex(6).upper()


def pay_loan(user, loan_id, amount, idempotency_key):
    amount = emi.money(amount)

    with transaction.atomic():
        loan = get_object_or_404(
            Loan.objects.select_for_update(), pk=loan_id, user=user
        )

        previous = Payment.objects.filter(
            user=user, idempotency_key=idempotency_key
        ).first()
        if previous is not None:
            if previous.loan_id != loan.id or previous.amount != amount:
                raise IdempotencyConflict(
                    "This Idempotency-Key was already used for a different payment."
                )
            return previous, False

        if loan.status not in (Loan.Status.APPROVED, Loan.Status.ACTIVE):
            raise ValidationError(
                f"Payments are not allowed for a {loan.get_status_display()} loan."
            )

        installments = list(
            loan.installments.select_for_update()
            .exclude(status="PAID")
            .order_by("installment_number")
        )
        if not installments:
            raise ValidationError("This loan has nothing left to pay.")

        total_due = sum((item.amount_due for item in installments), emi.money(0))
        if amount > total_due:
            raise ValidationError(
                f"The payment is more than the {total_due} still owed on this loan."
            )

        reference = new_reference()
        gateway = get_gateway()
        try:
            charge = gateway.charge(amount=amount, reference=reference, user=user)
        except GatewayError as error:
            raise ValidationError(f"The payment failed: {error}")

        try:
            with transaction.atomic():  #
                payment = Payment.objects.create(
                    loan=loan,
                    user=user,
                    amount=amount,
                    reference=reference,
                    idempotency_key=idempotency_key,
                    gateway=gateway.name,
                    gateway_reference=charge.gateway_reference,
                )
        except IntegrityError:
            raise ValidationError(
                "The payment could not be recorded. Please try again."
            )

        remaining = amount
        for installment in installments:
            if remaining <= 0:
                break
            fee_applied, emi_applied = installment.apply_payment(remaining)
            applied = fee_applied + emi_applied
            installment.save(update_fields=["emi_paid", "late_fee_paid", "status"])
            Repayment.objects.create(
                payment=payment,
                installment=installment,
                amount_paid=applied,
                late_fee_portion=fee_applied,
                payment_date=payment.created_at,
            )
            remaining -= applied

        old_status = loan.status
        new_status = old_status
        reason = ""
        if old_status == Loan.Status.APPROVED:
            new_status = Loan.Status.ACTIVE
            reason = f"First payment received ({payment.reference})."
        if all(item.amount_due == 0 for item in installments):
            new_status = Loan.Status.COMPLETED
            reason = f"All installments paid ({payment.reference})."
        if new_status != old_status:
            loan.status = new_status
            loan.save(update_fields=["status"])
            loan.record_status(old_status, new_status, by=user, reason=reason)

        return payment, True
