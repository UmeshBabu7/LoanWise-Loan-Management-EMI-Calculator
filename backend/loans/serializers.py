from decimal import Decimal

from rest_framework import serializers

from repayments.serializers import RepaymentSerializer

from . import emi
from .models import InterestRate, Loan, LoanInstallment, LoanStatusLog


class EMIInputSerializer(serializers.Serializer):
    amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=emi.MIN_AMOUNT,
        max_value=emi.MAX_AMOUNT,
    )
    annual_interest_rate = serializers.DecimalField(
        max_digits=5, decimal_places=2, min_value=emi.MIN_RATE, max_value=emi.MAX_RATE
    )
    duration_months = serializers.IntegerField(
        min_value=emi.MIN_MONTHS, max_value=emi.MAX_MONTHS
    )


class LoanApplicationSerializer(serializers.Serializer):
    loan_type = serializers.ChoiceField(choices=Loan.LoanType.choices)
    amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=emi.MIN_AMOUNT,
        max_value=emi.MAX_AMOUNT,
    )
    duration_months = serializers.IntegerField(
        min_value=emi.MIN_MONTHS, max_value=emi.MAX_MONTHS
    )
    monthly_income = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("1")
    )

    def validate(self, attrs):
        rate = InterestRate.rate_for(attrs["loan_type"], attrs["duration_months"])
        if rate is None:
            raise serializers.ValidationError(
                {
                    "duration_months": "No interest rate is configured for this "
                    "loan type and duration."
                }
            )
        attrs["annual_interest_rate"] = rate
        return attrs


class InterestRateSerializer(serializers.ModelSerializer):
    class Meta:
        model = InterestRate
        fields = ["loan_type", "min_months", "max_months", "annual_interest_rate"]


class LoanDecisionSerializer(serializers.Serializer):
    reason = serializers.CharField(
        required=False, allow_blank=True, max_length=500, default=""
    )


class LoanRejectSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)


class LoanStatusLogSerializer(serializers.ModelSerializer):
    changed_by_username = serializers.CharField(
        source="changed_by.username", read_only=True, allow_null=True
    )

    class Meta:
        model = LoanStatusLog
        fields = [
            "from_status",
            "to_status",
            "changed_by_username",
            "reason",
            "created_at",
        ]


class LoanSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    decided_by_username = serializers.CharField(
        source="decided_by.username", read_only=True, allow_null=True
    )
    loan_type_display = serializers.CharField(
        source="get_loan_type_display", read_only=True
    )
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Loan
        fields = [
            "id",
            "loan_type",
            "loan_type_display",
            "amount",
            "annual_interest_rate",
            "duration_months",
            "monthly_emi",
            "total_interest",
            "total_payment",
            "monthly_income",
            "status",
            "status_display",
            "created_at",
            "approved_at",
            "username",
            "decided_by_username",
            "decided_at",
            "decision_reason",
        ]


class LoanInstallmentSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    amount_due = serializers.DecimalField(
        max_digits=12, decimal_places=2, read_only=True
    )
    repayments = RepaymentSerializer(many=True, read_only=True)

    class Meta:
        model = LoanInstallment
        fields = [
            "id",
            "installment_number",
            "due_date",
            "principal_amount",
            "interest_amount",
            "emi_amount",
            "remaining_balance",
            "emi_paid",
            "late_fee",
            "late_fee_paid",
            "amount_due",
            "status",
            "status_display",
            "repayments",
        ]
