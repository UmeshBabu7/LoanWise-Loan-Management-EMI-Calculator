from django.core.exceptions import ValidationError
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import emi
from .models import Loan
from .serializers import (
    EMIInputSerializer,
    LoanApplicationSerializer,
    LoanInstallmentSerializer,
    LoanSerializer,
)


def loans_visible_to(user):
    if user.is_staff:
        return Loan.objects.all()
    return Loan.objects.filter(user=user)


class EMICalculateView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = EMIInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        summary = emi.calculate_loan_summary(
            data["amount"], data["annual_interest_rate"], data["duration_months"]
        )
        return Response({name: str(value) for name, value in summary.items()})


class LoanListCreateView(APIView):
    def get(self, request):
        loans = Loan.objects.filter(user=request.user)
        return Response(LoanSerializer(loans, many=True).data)

    def post(self, request):
        serializer = LoanApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        summary = emi.calculate_loan_summary(
            data["amount"], data["annual_interest_rate"], data["duration_months"]
        )
        loan = Loan.objects.create(
            user=request.user,
            loan_type=data["loan_type"],
            amount=data["amount"],
            annual_interest_rate=data["annual_interest_rate"],
            duration_months=data["duration_months"],
            **summary,
        )
        return Response(LoanSerializer(loan).data, status=status.HTTP_201_CREATED)


class LoanDetailView(APIView):
    def get(self, request, pk):
        loan = get_object_or_404(loans_visible_to(request.user), pk=pk)
        return Response(LoanSerializer(loan).data)


class LoanInstallmentListView(APIView):
    def get(self, request, pk):
        loan = get_object_or_404(loans_visible_to(request.user), pk=pk)
        installments = loan.installments.select_related("repayment")
        return Response(LoanInstallmentSerializer(installments, many=True).data)


class LoanApproveView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        loan = get_object_or_404(Loan, pk=pk)
        try:
            loan.approve()
        except ValidationError as error:
            return Response(
                {"detail": error.messages[0]}, status=status.HTTP_400_BAD_REQUEST
            )
        return Response(LoanSerializer(loan).data)


class LoanRejectView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        loan = get_object_or_404(Loan, pk=pk)
        try:
            loan.reject()
        except ValidationError as error:
            return Response(
                {"detail": error.messages[0]}, status=status.HTTP_400_BAD_REQUEST
            )
        return Response(LoanSerializer(loan).data)


class DashboardView(APIView):
    def get(self, request):
        loans = Loan.objects.filter(user=request.user)
        open_loans = loans.filter(status__in=[Loan.Status.APPROVED, Loan.Status.ACTIVE])
        outstanding = sum(loan.outstanding_principal() for loan in open_loans)

        return Response(
            {
                "total_applications": loans.count(),
                "outstanding_amount": str(emi.money(outstanding)),
                "recent_loans": LoanSerializer(loans[:5], many=True).data,
            }
        )
