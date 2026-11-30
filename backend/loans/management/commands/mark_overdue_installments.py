from django.core.management.base import BaseCommand

from loans.overdue import mark_overdue


class Command(BaseCommand):
    help = (
        "Mark unpaid installments past their due date (plus grace period) as "
        "OVERDUE and add the late fee. Schedule it daily, for example with cron: "
        "0 1 * * * cd /path/to/backend && python manage.py mark_overdue_installments"
    )

    def handle(self, *args, **options):
        marked = mark_overdue()
        self.stdout.write(
            self.style.SUCCESS(f"Marked {marked} installment(s) overdue.")
        )
