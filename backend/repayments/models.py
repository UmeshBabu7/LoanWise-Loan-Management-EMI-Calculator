from django.db import models
from django.utils import timezone


class Repayment(models.Model):
    installment = models.OneToOneField(
        "loans.LoanInstallment", on_delete=models.CASCADE, related_name="repayment"
    )
    amount_paid = models.DecimalField(max_digits=12, decimal_places=2)
    payment_date = models.DateTimeField(default=timezone.now)

    def __str__(self):
        return f"Repayment of {self.amount_paid} for {self.installment}"
