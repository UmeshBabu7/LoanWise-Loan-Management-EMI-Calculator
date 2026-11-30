from django.conf import settings
from django.core import signing
from django.core.mail import send_mail

SALT = "loanwise.email-verification"


def make_token(user):
    return signing.dumps({"uid": user.pk, "email": user.email}, salt=SALT)


def clean_token(token):
    token = "".join(token.split()).replace("=", "")
    if token.startswith("3D"):
        token = token[2:]
    return token


def read_token(token):
    token = clean_token(token)
    return signing.loads(token, salt=SALT, max_age=settings.EMAIL_VERIFICATION_MAX_AGE)


def send_verification_email(user):
    link = f"{settings.FRONTEND_URL.rstrip('/')}/verify-email?token={make_token(user)}"
    hours = settings.EMAIL_VERIFICATION_MAX_AGE // 3600
    send_mail(
        subject="Verify your LoanWise email",
        message=(
            f"Hi {user.username},\n\n"
            f"Please confirm your email address by opening this link:\n{link}\n\n"
            f"The link works for {hours} hours.\n"
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
    )
