from rest_framework import serializers

from repayments.serializers import RepaymentSerializer

from . import emi
from .models import Loan, LoanInstallment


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


class LoanApplicationSerializer(EMIInputSerializer):
    loan_type = serializers.ChoiceField(choices=Loan.LoanType.choices)


class LoanSerializer(serializers.ModelSerializer):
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
            "status",
            "status_display",
            "created_at",
            "approved_at",
        ]


class LoanInstallmentSerializer(serializers.ModelSerializer):
    repayment = RepaymentSerializer(read_only=True, allow_null=True)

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
            "status",
            "repayment",
        ]
