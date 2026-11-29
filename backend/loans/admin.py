from django.contrib import admin, messages
from django.core.exceptions import ValidationError

from .models import InterestRate, Loan, LoanInstallment, LoanStatusLog


class InstallmentInline(admin.TabularInline):
    model = LoanInstallment
    extra = 0
    can_delete = False
    readonly_fields = [
        "installment_number",
        "due_date",
        "principal_amount",
        "interest_amount",
        "emi_amount",
        "remaining_balance",
        "emi_paid",
        "late_fee",
        "late_fee_paid",
        "status",
    ]

    def has_add_permission(self, request, obj=None):
        return False


class StatusLogInline(admin.TabularInline):
    model = LoanStatusLog
    extra = 0
    can_delete = False
    readonly_fields = ["from_status", "to_status", "changed_by", "reason", "created_at"]

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Loan)
class LoanAdmin(admin.ModelAdmin):
    list_display = [
        "id",
        "user",
        "loan_type",
        "amount",
        "annual_interest_rate",
        "duration_months",
        "status",
        "created_at",
    ]
    list_filter = ["status", "loan_type"]
    search_fields = ["user__username"]
    inlines = [StatusLogInline, InstallmentInline]
    actions = ["approve_selected", "reject_selected"]
    readonly_fields = [
        "user",
        "loan_type",
        "amount",
        "annual_interest_rate",
        "duration_months",
        "monthly_emi",
        "total_interest",
        "total_payment",
        "monthly_income",
        "status",
        "created_at",
        "approved_at",
        "decided_by",
        "decided_at",
        "decision_reason",
    ]

    def has_add_permission(self, request):
        return False

    @admin.action(
        description="Approve selected loans (creates the installment schedule)"
    )
    def approve_selected(self, request, queryset):
        self._run(request, queryset, "approve", "approved")

    @admin.action(
        description="Reject selected loans (no reason; prefer the review page)"
    )
    def reject_selected(self, request, queryset):
        self._run(request, queryset, "reject", "rejected")

    def _run(self, request, queryset, method_name, done_word):
        done = 0
        for loan in queryset:
            try:
                getattr(loan, method_name)(by=request.user)
                done += 1
            except ValidationError as error:
                self.message_user(
                    request, f"Loan #{loan.pk}: {error.messages[0]}", messages.WARNING
                )
        if done:
            self.message_user(request, f"{done} loan(s) {done_word}.", messages.SUCCESS)


@admin.register(InterestRate)
class InterestRateAdmin(admin.ModelAdmin):
    list_display = [
        "loan_type",
        "min_months",
        "max_months",
        "annual_interest_rate",
        "is_active",
    ]
    list_filter = ["loan_type", "is_active"]
    list_editable = ["annual_interest_rate", "is_active"]
