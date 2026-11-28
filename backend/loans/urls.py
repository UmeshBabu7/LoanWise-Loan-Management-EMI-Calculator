from django.urls import path

from . import views

urlpatterns = [
    path("emi/calculate/", views.EMICalculateView.as_view()),
    path("loans/", views.LoanListCreateView.as_view()),
    path("loans/<int:pk>/", views.LoanDetailView.as_view()),
    path("loans/<int:pk>/installments/", views.LoanInstallmentListView.as_view()),
    path("loans/<int:pk>/approve/", views.LoanApproveView.as_view()),
    path("loans/<int:pk>/reject/", views.LoanRejectView.as_view()),
    path("dashboard/", views.DashboardView.as_view()),
    path("loans/export-csv/", views.LoanCSVExportView.as_view()),
]
