from django.contrib import admin

from .models import Payment, Repayment


class RepaymentInline(admin.TabularInline):
    model = Repayment
    extra = 0
    can_delete = False
    readonly_fields = ["installment", "amount_paid", "payment_date"]

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ["reference", "loan", "user", "amount", "gateway", "created_at"]
    search_fields = ["reference", "gateway_reference", "user__username"]
    list_filter = ["gateway"]
    inlines = [RepaymentInline]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
