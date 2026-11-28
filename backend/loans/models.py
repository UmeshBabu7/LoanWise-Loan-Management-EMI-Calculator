from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction
from django.db.models import Q
from django.utils import timezone

from . import emi


class Loan(models.Model):
    class LoanType(models.TextChoices):
        PERSONAL = "PERSONAL", "Personal"
        EDUCATION = "EDUCATION", "Education"
        HOME = "HOME", "Home"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        APPROVED = "APPROVED", "Approved"
        ACTIVE = "ACTIVE", "Active"
        COMPLETED = "COMPLETED", "Completed"
        REJECTED = "REJECTED", "Rejected"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="loans"
    )
    loan_type = models.CharField(max_length=10, choices=LoanType.choices)
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[
            MinValueValidator(emi.MIN_AMOUNT),
            MaxValueValidator(emi.MAX_AMOUNT),
        ],
    )
    annual_interest_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(emi.MIN_RATE), MaxValueValidator(emi.MAX_RATE)],
    )
    duration_months = models.PositiveIntegerField(
        validators=[
            MinValueValidator(emi.MIN_MONTHS),
            MaxValueValidator(emi.MAX_MONTHS),
        ],
    )
    monthly_emi = models.DecimalField(max_digits=12, decimal_places=2)
    total_interest = models.DecimalField(max_digits=12, decimal_places=2)
    total_payment = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    created_at = models.DateTimeField(default=timezone.now)
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0), name="loan_amount_positive"
            ),
            models.CheckConstraint(
                condition=Q(annual_interest_rate__gte=0, annual_interest_rate__lte=100),
                name="loan_rate_between_0_and_100",
            ),
            models.CheckConstraint(
                condition=Q(duration_months__gte=1, duration_months__lte=360),
                name="loan_duration_between_1_and_360",
            ),
        ]

    def __str__(self):
        return f"Loan #{self.pk} - {self.user} - {self.amount}"

    def approve(self, approved_at=None):
        approved_at = approved_at or timezone.now()

        with transaction.atomic():
            current = Loan.objects.select_for_update().get(pk=self.pk)
            if current.status != self.Status.PENDING:
                raise ValidationError("Only pending loans can be approved.")

            self.status = self.Status.APPROVED
            self.approved_at = approved_at
            self.save(update_fields=["status", "approved_at"])

            start_date = timezone.localtime(approved_at).date()
            rows = emi.build_schedule(
                self.amount, self.annual_interest_rate, self.duration_months, start_date
            )
            LoanInstallment.objects.bulk_create(
                [LoanInstallment(loan=self, **row) for row in rows]
            )

    def reject(self):
        with transaction.atomic():
            current = Loan.objects.select_for_update().get(pk=self.pk)
            if current.status != self.Status.PENDING:
                raise ValidationError("Only pending loans can be rejected.")
            self.status = self.Status.REJECTED
            self.save(update_fields=["status"])

    def outstanding_principal(self):
        if self.status not in (self.Status.APPROVED, self.Status.ACTIVE):
            return emi.money(0)
        last_paid = (
            self.installments.filter(status=LoanInstallment.Status.PAID)
            .order_by("-installment_number")
            .first()
        )
        return last_paid.remaining_balance if last_paid else self.amount


class LoanInstallment(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PAID = "PAID", "Paid"

    loan = models.ForeignKey(
        Loan, on_delete=models.CASCADE, related_name="installments"
    )
    installment_number = models.PositiveIntegerField()
    due_date = models.DateField()
    principal_amount = models.DecimalField(max_digits=12, decimal_places=2)
    interest_amount = models.DecimalField(max_digits=12, decimal_places=2)
    emi_amount = models.DecimalField(max_digits=12, decimal_places=2)
    remaining_balance = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )

    class Meta:
        ordering = ["installment_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["loan", "installment_number"],
                name="unique_installment_number_per_loan",
            ),
        ]

    def __str__(self):
        return f"Loan #{self.loan_id} - installment {self.installment_number}"
