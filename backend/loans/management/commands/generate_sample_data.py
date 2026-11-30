import random
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.serializers import SAMPLE_USERNAME
from loans import emi
from loans.models import Loan, LoanInstallment
from repayments.models import Repayment
from repayments.models import Payment
from repayments.payment import pay_loan

User = get_user_model()

RANDOM_SEED = 42
DEFAULT_COUNT = 60
MAX_COUNT = 500

LOAN_PROFILES = {
    Loan.LoanType.PERSONAL: {
        "amount": (20_000, 500_000, 5_000),
        "rate": (10, 20),
        "months": [6, 12, 18, 24, 36, 48],
    },
    Loan.LoanType.EDUCATION: {
        "amount": (100_000, 2_000_000, 10_000),
        "rate": (7, 14),
        "months": [12, 24, 36, 48, 60],
    },
    Loan.LoanType.HOME: {
        "amount": (1_000_000, 15_000_000, 50_000),
        "rate": (6, 12),
        "months": [60, 120, 180, 240, 300, 360],
    },
}


STATUS_WEIGHTS = [
    (Loan.Status.PENDING, 15),
    (Loan.Status.REJECTED, 10),
    (Loan.Status.APPROVED, 15),
    (Loan.Status.ACTIVE, 35),
    (Loan.Status.COMPLETED, 25),
]


class Command(BaseCommand):
    help = "Create synthetic sample loans (with schedules and repayments) for the dedicated sample user."

    def add_arguments(self, parser):
        parser.add_argument(
            "--count",
            type=int,
            default=DEFAULT_COUNT,
            help=f"Number of sample loans to create (default {DEFAULT_COUNT}, maximum {MAX_COUNT}).",
        )

    def handle(self, *args, **options):
        count = options["count"]
        if not 1 <= count <= MAX_COUNT:
            raise CommandError(f"--count must be between 1 and {MAX_COUNT}.")

        rng = random.Random(RANDOM_SEED)
        now = timezone.now()

        with transaction.atomic():
            sample_user = self.get_sample_user()
            Loan.objects.filter(user=sample_user).delete()

            statuses = self.choose_statuses(rng, count)
            for status in statuses:
                self.create_loan(rng, sample_user, status, now)

        self.print_summary(sample_user)

    def get_sample_user(self):
        user, created = User.objects.get_or_create(
            username=SAMPLE_USERNAME, defaults={"email": "sample@example.invalid"}
        )
        if created:
            user.set_unusable_password()
            user.save()
        elif user.has_usable_password() or user.is_staff or user.is_superuser:
            raise CommandError(
                f'The user "{SAMPLE_USERNAME}" looks like a real account. '
                "Nothing was changed. Rename or delete that user first."
            )
        return user

    def choose_statuses(self, rng, count):
        all_statuses = [status for status, _ in STATUS_WEIGHTS]
        weights = [weight for _, weight in STATUS_WEIGHTS]
        statuses = all_statuses[:count]
        statuses += rng.choices(
            all_statuses, weights=weights, k=max(0, count - len(all_statuses))
        )
        rng.shuffle(statuses)
        return statuses

    def create_loan(self, rng, user, status, now):
        loan_type = rng.choice(list(LOAN_PROFILES))
        profile = LOAN_PROFILES[loan_type]

        month_choices = profile["months"]
        if status == Loan.Status.COMPLETED:
            month_choices = [m for m in month_choices if m <= 60]
        months = rng.choice(month_choices)

        low, high, step = profile["amount"]
        amount = Decimal(low + step * rng.randint(0, (high - low) // step))

        if rng.random() < 0.08:
            rate = Decimal("0.00")
        else:
            quarter_percent = round(rng.uniform(*profile["rate"]) * 4) / 4
            rate = Decimal(f"{quarter_percent:.2f}")

        summary = emi.calculate_loan_summary(amount, rate, months)

        paid_count = 0
        if status in (Loan.Status.PENDING, Loan.Status.REJECTED):
            created_at = now - timedelta(
                days=rng.randint(0, 60), minutes=rng.randint(0, 1439)
            )
            approved_at = None
        else:
            if status == Loan.Status.APPROVED:
                days_since_approval = rng.randint(0, 25)
            elif status == Loan.Status.ACTIVE:
                paid_count = rng.randint(1, min(months - 1, 36))
                days_since_approval = paid_count * 31 + rng.randint(1, 20)
            else:
                paid_count = months
                days_since_approval = months * 31 + rng.randint(1, 120)
            approved_at = now - timedelta(
                days=days_since_approval, minutes=rng.randint(0, 1439)
            )
            created_at = approved_at - timedelta(days=rng.randint(1, 5))

        loan = Loan.objects.create(
            user=user,
            loan_type=loan_type,
            amount=amount,
            annual_interest_rate=rate,
            duration_months=months,
            created_at=created_at,
            **summary,
        )

        if status == Loan.Status.REJECTED:
            loan.reject()
        elif status != Loan.Status.PENDING:
            loan.approve(approved_at=approved_at)
            for installment in list(loan.installments.all())[:paid_count]:
                self.pay(rng, user, installment)

    def pay(self, rng, user, installment):
        payment, _ = pay_loan(
            user,
            installment.loan_id,
            installment.emi_amount,
            idempotency_key=f"sample-{installment.id}",
        )

        due_at = timezone.make_aware(
            datetime.combine(installment.due_date, time(10, 0))
        )
        paid_at = due_at - timedelta(days=rng.randint(0, 3))
        Repayment.objects.filter(payment=payment).update(payment_date=paid_at)
        Payment.objects.filter(pk=payment.pk).update(created_at=paid_at)

    def print_summary(self, user):
        loans = Loan.objects.filter(user=user)
        self.stdout.write(
            self.style.SUCCESS(
                f"Created {loans.count()} synthetic loans for '{user.username}':"
            )
        )
        for status, label in Loan.Status.choices:
            self.stdout.write(f"  {label:<10} {loans.filter(status=status).count()}")
        self.stdout.write(
            f"  Installments: {LoanInstallment.objects.filter(loan__user=user).count()}"
            f"  (paid: {LoanInstallment.objects.filter(loan__user=user, status=LoanInstallment.Status.PAID).count()})"
        )
        self.stdout.write(
            f"  Repayments:   {Repayment.objects.filter(installment__loan__user=user).count()}"
        )
        self.stdout.write(
            "NOTE: this is SYNTHETIC data, not real bank, customer or transaction records, "
            "and the interest rates are not real bank rates."
        )
