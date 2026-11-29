from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction
from django.db.models import F, Q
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
        WITHDRAWN = "WITHDRAWN", "Withdrawn"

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
    monthly_income = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True
    )
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.PENDING
    )
    created_at = models.DateTimeField(default=timezone.now)
    approved_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="decided_loans",
    )
    decided_at = models.DateTimeField(null=True, blank=True)
    decision_reason = models.TextField(blank=True)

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

    def record_status(self, from_status, to_status, by=None, reason=""):
        return LoanStatusLog.objects.create(
            loan=self,
            from_status=from_status,
            to_status=to_status,
            changed_by=by,
            reason=reason,
        )

    def approve(self, approved_at=None, by=None, reason=""):
        approved_at = approved_at or timezone.now()

        with transaction.atomic():
            current = Loan.objects.select_for_update().get(pk=self.pk)
            if current.status != self.Status.PENDING:
                raise ValidationError("Only pending loans can be approved.")

            previous_status = current.status
            self.status = self.Status.APPROVED
            self.approved_at = approved_at
            self.decided_by = by
            self.decided_at = approved_at
            self.decision_reason = reason
            self.save(
                update_fields=[
                    "status",
                    "approved_at",
                    "decided_by",
                    "decided_at",
                    "decision_reason",
                ]
            )

            start_date = timezone.localtime(approved_at).date()
            rows = emi.build_schedule(
                self.amount, self.annual_interest_rate, self.duration_months, start_date
            )
            LoanInstallment.objects.bulk_create(
                [LoanInstallment(loan=self, **row) for row in rows]
            )
            self.record_status(previous_status, self.status, by, reason)

    def reject(self, by=None, reason=""):
        with transaction.atomic():
            current = Loan.objects.select_for_update().get(pk=self.pk)
            if current.status != self.Status.PENDING:
                raise ValidationError("Only pending loans can be rejected.")

            previous_status = current.status
            self.status = self.Status.REJECTED
            self.decided_by = by
            self.decided_at = timezone.now()
            self.decision_reason = reason
            self.save(
                update_fields=["status", "decided_by", "decided_at", "decision_reason"]
            )
            self.record_status(previous_status, self.status, by, reason)

    def withdraw(self, by=None, reason=""):
        with transaction.atomic():
            current = Loan.objects.select_for_update().get(pk=self.pk)
            if current.status != self.Status.PENDING:
                raise ValidationError("Only pending applications can be withdrawn.")

            previous_status = current.status
            self.status = self.Status.WITHDRAWN
            self.save(update_fields=["status"])
            self.record_status(previous_status, self.status, by, reason)

    def outstanding_principal(self):
        if self.status not in (self.Status.APPROVED, self.Status.ACTIVE):
            return emi.money(0)
        repaid = sum(
            (installment.principal_repaid() for installment in self.installments.all()),
            emi.money(0),
        )
        return emi.money(self.amount - repaid)


class LoanStatusLog(models.Model):
    loan = models.ForeignKey(
        Loan, on_delete=models.CASCADE, related_name="status_history"
    )
    from_status = models.CharField(max_length=10, blank=True)
    to_status = models.CharField(max_length=10)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    reason = models.TextField(blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"Loan #{self.loan_id}: {self.from_status or '-'} -> {self.to_status}"


class InterestRate(models.Model):
    loan_type = models.CharField(max_length=10, choices=Loan.LoanType.choices)
    min_months = models.PositiveIntegerField(
        validators=[
            MinValueValidator(emi.MIN_MONTHS),
            MaxValueValidator(emi.MAX_MONTHS),
        ],
    )
    max_months = models.PositiveIntegerField(
        validators=[
            MinValueValidator(emi.MIN_MONTHS),
            MaxValueValidator(emi.MAX_MONTHS),
        ],
    )
    annual_interest_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        validators=[MinValueValidator(emi.MIN_RATE), MaxValueValidator(emi.MAX_RATE)],
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["loan_type", "min_months"]
        constraints = [
            models.CheckConstraint(
                condition=Q(min_months__lte=F("max_months")),
                name="rate_min_months_lte_max_months",
            ),
        ]

    def __str__(self):
        return (
            f"{self.loan_type} {self.min_months}-{self.max_months} months: "
            f"{self.annual_interest_rate}%"
        )

    def clean(self):
        super().clean()
        if self.min_months is None or self.max_months is None:
            return
        if self.min_months > self.max_months:
            raise ValidationError(
                "Minimum months cannot be greater than maximum months."
            )
        if self.is_active:
            overlapping = InterestRate.objects.filter(
                loan_type=self.loan_type,
                is_active=True,
                min_months__lte=self.max_months,
                max_months__gte=self.min_months,
            ).exclude(pk=self.pk)
            if overlapping.exists():
                raise ValidationError(
                    "This duration range overlaps another active rate for the same loan type."
                )

    @classmethod
    def rate_for(cls, loan_type, months):
        slab = (
            cls.objects.filter(
                loan_type=loan_type,
                is_active=True,
                min_months__lte=months,
                max_months__gte=months,
            )
            .order_by("min_months")
            .first()
        )
        return slab.annual_interest_rate if slab else None


class LoanInstallment(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PARTIAL = "PARTIAL", "Partially paid"
        OVERDUE = "OVERDUE", "Overdue"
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
    emi_paid = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    late_fee = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    late_fee_paid = models.DecimalField(max_digits=12, decimal_places=2, default=0)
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

    @property
    def emi_due(self):
        return self.emi_amount - self.emi_paid

    @property
    def late_fee_due(self):
        return self.late_fee - self.late_fee_paid

    @property
    def amount_due(self):

        return self.emi_due + self.late_fee_due

    def apply_payment(self, amount):
        fee_applied = min(amount, self.late_fee_due)
        emi_applied = min(amount - fee_applied, self.emi_due)
        self.late_fee_paid += fee_applied
        self.emi_paid += emi_applied
        if self.amount_due == 0:
            self.status = self.Status.PAID
        elif self.status != self.Status.OVERDUE:
            self.status = self.Status.PARTIAL
        return fee_applied, emi_applied

    def principal_repaid(self):
        interest_cleared = min(self.emi_paid, self.interest_amount)
        return min(self.principal_amount, self.emi_paid - interest_cleared)
