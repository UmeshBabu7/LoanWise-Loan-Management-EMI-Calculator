import uuid
from dataclasses import dataclass

from django.conf import settings
from django.utils.module_loading import import_string


class GatewayError(Exception):
    """The gateway declined or failed to process the charge."""


@dataclass
class ChargeResult:
    gateway_reference: str


class PaymentGateway:
    name = "base"

    def charge(self, *, amount, reference, user):
        raise NotImplementedError


class SimulatedGateway(PaymentGateway):
    name = "SIMULATED"

    def charge(self, *, amount, reference, user):
        return ChargeResult(gateway_reference=f"SIM-{uuid.uuid4().hex[:16].upper()}")


def get_gateway():
    path = getattr(settings, "PAYMENT_GATEWAY", "repayments.gateways.SimulatedGateway")
    return import_string(path)()
