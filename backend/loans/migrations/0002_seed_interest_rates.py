from decimal import Decimal

from django.db import migrations


DEFAULT_RATES = [
    ("PERSONAL", 1, 12, "16.00"),
    ("PERSONAL", 13, 36, "14.00"),
    ("PERSONAL", 37, 60, "12.50"),
    ("EDUCATION", 1, 36, "11.00"),
    ("EDUCATION", 37, 84, "9.50"),
    ("HOME", 1, 120, "9.00"),
    ("HOME", 121, 360, "8.00"),
]


def seed_rates(apps, schema_editor):
    InterestRate = apps.get_model("loans", "InterestRate")
    if InterestRate.objects.exists():
        return
    InterestRate.objects.bulk_create(
        InterestRate(
            loan_type=loan_type,
            min_months=lo,
            max_months=hi,
            annual_interest_rate=Decimal(rate),
            is_active=True,
        )
        for loan_type, lo, hi, rate in DEFAULT_RATES
    )


class Migration(migrations.Migration):
    dependencies = [("loans", "0001_initial")]
    operations = [migrations.RunPython(seed_rates, migrations.RunPython.noop)]
