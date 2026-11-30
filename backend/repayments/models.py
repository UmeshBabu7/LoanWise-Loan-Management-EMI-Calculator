from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone


class Payment(models.Model):
    loan = models.ForeignKey(
        "loans.Loan", on_delete=models.CASCADE, related_name="payments"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="payments"
    )
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    reference = models.CharField(max_length=32, unique=True)
    idempotency_key = models.CharField(max_length=64)
    gateway = models.CharField(max_length=30)
    gateway_reference = models.CharField(max_length=64, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "idempotency_key"],
                name="unique_payment_idempotency_key_per_user",
            ),
            models.CheckConstraint(
                condition=Q(amount__gt=0), name="payment_amount_positive"
            ),
        ]

    def __str__(self):
        return f"{self.reference}: {self.amount} for loan #{self.loan_id}"


class Repayment(models.Model):
    payment = models.ForeignKey(
        Payment,
        on_delete=models.CASCADE,
        related_name="repayments",
        null=True,
        blank=True,
    )
    installment = models.ForeignKey(
        "loans.LoanInstallment", on_delete=models.CASCADE, related_name="repayments"
    )
    amount_paid = models.DecimalField(max_digits=12, decimal_places=2)
    late_fee_portion = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    payment_date = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["payment_date", "id"]

    def __str__(self):
        return f"Repayment of {self.amount_paid} for {self.installment}"
