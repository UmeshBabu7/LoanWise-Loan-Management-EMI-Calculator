from django.core.exceptions import ValidationError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from .payment import IdempotencyConflict, pay_loan
from .serializers import PaymentRequestSerializer, PaymentSerializer


class LoanPaymentView(APIView):
    def post(self, request, pk):
        key = request.headers.get("Idempotency-Key", "").strip()
        if not key or len(key) > 64:
            return Response(
                {
                    "detail": "An Idempotency-Key header (max 64 characters) is required."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = PaymentRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            payment, created = pay_loan(
                request.user, pk, serializer.validated_data["amount"], key
            )
        except IdempotencyConflict as error:
            return Response({"detail": str(error)}, status=status.HTTP_409_CONFLICT)
        except ValidationError as error:
            return Response(
                {"detail": error.messages[0]}, status=status.HTTP_400_BAD_REQUEST
            )

        return Response(
            {
                "detail": "Payment successful.",
                "payment": PaymentSerializer(payment).data,
                "loan_status": payment.loan.status,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )
