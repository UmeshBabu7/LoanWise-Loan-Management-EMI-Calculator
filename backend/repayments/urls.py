from django.urls import path

from . import views

urlpatterns = [
    path("installments/<int:pk>/pay/", views.SimulatePaymentView.as_view()),
]
