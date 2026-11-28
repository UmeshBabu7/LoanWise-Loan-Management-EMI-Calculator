from django.core.exceptions import ValidationError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from loans.serializers import LoanInstallmentSerializer
from .payment import pay_installment
from .serializers import PaymentSerializer


class SimulatePaymentView(APIView):
    def post(self, request, pk):
        serializer = PaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            installment = pay_installment(
                request.user, pk, serializer.validated_data["amount"]
            )
        except ValidationError as error:
            return Response(
                {"detail": error.messages[0]}, status=status.HTTP_400_BAD_REQUEST
            )

        installment.refresh_from_db()
        return Response(
            {
                "detail": "Payment successful.",
                "installment": LoanInstallmentSerializer(installment).data,
                "loan_status": installment.loan.status,
            },
            status=status.HTTP_201_CREATED,
        )
