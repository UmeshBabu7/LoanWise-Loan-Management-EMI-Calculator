from django.urls import path

from . import views

urlpatterns = [
    path("loans/<int:pk>/pay/", views.LoanPaymentView.as_view()),
]
