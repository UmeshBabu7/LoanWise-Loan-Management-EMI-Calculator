import csv
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, F, Sum, prefetch_related_objects
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import emi
from .eligibility import NotEligible, check_eligibility
from .overdue import mark_overdue
from .pagination import StandardPagination
from .queries import OPEN_LOAN_STATUSES, outstanding_principal_total
from .models import InterestRate, Loan, LoanInstallment
from .serializers import (
    EMIInputSerializer,
    InterestRateSerializer,
    LoanApplicationSerializer,
    LoanDecisionSerializer,
    LoanInstallmentSerializer,
    LoanRejectSerializer,
    LoanSerializer,
    LoanStatusLogSerializer,
)


User = get_user_model()


def loans_visible_to(user):
    if user.is_staff:
        loans = Loan.objects.all()
    else:
        loans = Loan.objects.filter(user=user)
    return loans.select_related("user", "decided_by")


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


class InterestRateListView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        rates = InterestRate.objects.filter(is_active=True)
        return Response(InterestRateSerializer(rates, many=True).data)


class LoanListCreateView(APIView):
    def get(self, request):
        loans = Loan.objects.filter(user=request.user).select_related(
            "user", "decided_by"
        )
        status_filter = request.query_params.get("status")
        if status_filter in Loan.Status.values:
            loans = loans.filter(status=status_filter)

        paginator = StandardPagination()
        page = paginator.paginate_queryset(loans, request, view=self)
        return paginator.get_paginated_response(LoanSerializer(page, many=True).data)

    def post(self, request):
        serializer = LoanApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        summary = emi.calculate_loan_summary(
            data["amount"], data["annual_interest_rate"], data["duration_months"]
        )
        with transaction.atomic():
            User.objects.select_for_update().get(pk=request.user.pk)
            try:
                check_eligibility(
                    request.user, summary["monthly_emi"], data["monthly_income"]
                )
            except NotEligible as error:
                return Response(
                    {"detail": str(error)}, status=status.HTTP_400_BAD_REQUEST
                )

            loan = Loan.objects.create(
                user=request.user,
                loan_type=data["loan_type"],
                amount=data["amount"],
                annual_interest_rate=data["annual_interest_rate"],
                duration_months=data["duration_months"],
                monthly_income=data["monthly_income"],
                **summary,
            )
            loan.record_status(
                "", loan.status, by=request.user, reason="Application submitted."
            )
        return Response(LoanSerializer(loan).data, status=status.HTTP_201_CREATED)


def repayment_progress(loan):
    installments = list(loan.installments.all())
    unpaid = [i for i in installments if i.status != LoanInstallment.Status.PAID]
    return {
        "paid_installments": len(installments) - len(unpaid),
        "total_installments": len(installments),
        "outstanding_principal": str(loan.outstanding_principal()),
        "next_due_date": unpaid[0].due_date.isoformat() if unpaid else None,
        "overdue_installments": sum(
            1 for i in unpaid if i.status == LoanInstallment.Status.OVERDUE
        ),
    }


class AdminLoanListView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        loans = Loan.objects.select_related("user", "decided_by")
        status_filter = request.query_params.get("status")
        if status_filter in Loan.Status.values:
            loans = loans.filter(status=status_filter)
        search = request.query_params.get("search", "").strip()
        if search:
            loans = loans.filter(user__username__icontains=search)

        paginator = StandardPagination()
        page = paginator.paginate_queryset(loans, request, view=self)
        prefetch_related_objects(page, "installments")
        rows = LoanSerializer(page, many=True).data
        for row, loan in zip(rows, page):
            row["progress"] = repayment_progress(loan)
        response = paginator.get_paginated_response(rows)
        counts = Loan.objects.order_by().values("status").annotate(n=Count("id"))
        response.data["status_counts"] = {row["status"]: row["n"] for row in counts}
        return response


class LoanDetailView(APIView):
    def get(self, request, pk):
        loan = get_object_or_404(loans_visible_to(request.user), pk=pk)
        return Response(LoanSerializer(loan).data)


class LoanInstallmentListView(APIView):
    def get(self, request, pk):
        loan = get_object_or_404(loans_visible_to(request.user), pk=pk)
        installments = loan.installments.prefetch_related("repayments__payment")
        return Response(LoanInstallmentSerializer(installments, many=True).data)


class LoanHistoryView(APIView):
    def get(self, request, pk):
        loan = get_object_or_404(loans_visible_to(request.user), pk=pk)
        history = loan.status_history.select_related("changed_by")
        return Response(LoanStatusLogSerializer(history, many=True).data)


class LoanWithdrawView(APIView):
    def post(self, request, pk):
        serializer = LoanDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        loan = get_object_or_404(
            Loan.objects.filter(user=request.user).select_related("user", "decided_by"),
            pk=pk,
        )
        try:
            loan.withdraw(by=request.user, reason=serializer.validated_data["reason"])
        except ValidationError as error:
            return Response(
                {"detail": error.messages[0]}, status=status.HTTP_400_BAD_REQUEST
            )
        return Response(LoanSerializer(loan).data)


class LoanSimulateOverdueView(APIView):
    def post(self, request, pk):
        if not settings.DEBUG:
            return Response(status=status.HTTP_404_NOT_FOUND)
        loan = get_object_or_404(loans_visible_to(request.user), pk=pk)
        installment = (
            loan.installments.exclude(status=LoanInstallment.Status.PAID)
            .order_by("installment_number")
            .first()
        )
        if loan.status not in OPEN_LOAN_STATUSES or installment is None:
            return Response(
                {"detail": "Only approved or active loans with unpaid installments."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        installment.due_date = timezone.localdate() - timedelta(
            days=settings.OVERDUE_GRACE_DAYS + 1
        )
        installment.save(update_fields=["due_date"])
        mark_overdue()
        return Response(
            {"detail": f"Installment #{installment.installment_number} is now overdue."}
        )


class LoanApproveView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        serializer = LoanDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        loan = get_object_or_404(Loan, pk=pk)
        try:
            loan.approve(by=request.user, reason=serializer.validated_data["reason"])
        except ValidationError as error:
            return Response(
                {"detail": error.messages[0]}, status=status.HTTP_400_BAD_REQUEST
            )
        return Response(LoanSerializer(loan).data)


class LoanRejectView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        serializer = LoanRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        loan = get_object_or_404(Loan, pk=pk)
        try:
            loan.reject(by=request.user, reason=serializer.validated_data["reason"])
        except ValidationError as error:
            return Response(
                {"detail": error.messages[0]}, status=status.HTTP_400_BAD_REQUEST
            )
        return Response(LoanSerializer(loan).data)


class DashboardView(APIView):
    def get(self, request):
        loans = Loan.objects.filter(user=request.user)
        open_loans = loans.filter(status__in=OPEN_LOAN_STATUSES)
        overdue = LoanInstallment.objects.filter(
            loan__in=open_loans, status=LoanInstallment.Status.OVERDUE
        ).aggregate(
            count=Count("id"),
            amount=Sum(
                F("emi_amount") - F("emi_paid") + F("late_fee") - F("late_fee_paid")
            ),
        )
        recent = loans.select_related("user", "decided_by")[:5]

        return Response(
            {
                "total_applications": loans.count(),
                "outstanding_amount": str(outstanding_principal_total(loans)),
                "overdue_installments": overdue["count"],
                "overdue_amount": str(emi.money(overdue["amount"] or 0)),
                "recent_loans": LoanSerializer(recent, many=True).data,
            }
        )


CSV_COLUMNS = [
    "Loan ID",
    "User",
    "Loan Type",
    "Loan Amount",
    "Interest Rate (%)",
    "Duration (Months)",
    "Monthly EMI",
    "Total Interest",
    "Total Payment",
    "Loan Status",
    "Application Date",
]


def csv_safe(text):
    text = str(text)
    if text and text[0] in "=+-@\t\r":
        return "'" + text
    return text


class Echo:
    def write(self, value):
        return value


class LoanCSVExportView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        writer = csv.writer(Echo())

        def rows():
            yield CSV_COLUMNS
            loans = Loan.objects.select_related("user").order_by("id")
            for loan in loans.iterator(chunk_size=2000):
                yield [
                    loan.id,
                    csv_safe(loan.user.username),
                    loan.get_loan_type_display(),
                    loan.amount,
                    loan.annual_interest_rate,
                    loan.duration_months,
                    loan.monthly_emi,
                    loan.total_interest,
                    loan.total_payment,
                    loan.get_status_display(),
                    timezone.localtime(loan.created_at).date().isoformat(),
                ]

        response = StreamingHttpResponse(
            (writer.writerow(row) for row in rows()), content_type="text/csv"
        )
        response["Content-Disposition"] = 'attachment; filename="loanwise_loans.csv"'
        return response
