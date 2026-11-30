from decimal import Decimal

from rest_framework import serializers

from .models import Payment, Repayment


class RepaymentSerializer(serializers.ModelSerializer):
    installment_number = serializers.IntegerField(
        source="installment.installment_number", read_only=True
    )
    payment_reference = serializers.CharField(
        source="payment.reference", read_only=True, allow_null=True
    )

    class Meta:
        model = Repayment
        fields = [
            "installment_number",
            "amount_paid",
            "late_fee_portion",
            "payment_date",
            "payment_reference",
        ]


class PaymentRequestSerializer(serializers.Serializer):
    amount = serializers.DecimalField(
        max_digits=12, decimal_places=2, min_value=Decimal("0.01")
    )


class PaymentSerializer(serializers.ModelSerializer):
    allocations = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            "reference",
            "amount",
            "gateway",
            "gateway_reference",
            "created_at",
            "allocations",
        ]

    def get_allocations(self, payment):
        repayments = payment.repayments.select_related("installment", "payment")
        return RepaymentSerializer(repayments, many=True).data
