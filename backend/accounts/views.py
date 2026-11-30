import logging

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.core import signing
from django.db import transaction
from django.middleware.csrf import get_token, rotate_token
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.tokens import RefreshToken

from .authentication import enforce_csrf
from .emails import read_token, send_verification_email
from .models import Profile
from .serializers import RegisterSerializer, UserSerializer

User = get_user_model()
logger = logging.getLogger(__name__)

REFRESH_COOKIE_PATH = "/api/auth/"


def set_cookie(response, name, value, max_age, path="/"):
    response.set_cookie(
        name,
        value,
        max_age=max_age,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        path=path,
    )


def set_auth_cookies(response, refresh):
    set_cookie(
        response,
        settings.ACCESS_COOKIE_NAME,
        str(refresh.access_token),
        max_age=int(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds()),
    )
    set_cookie(
        response,
        settings.REFRESH_COOKIE_NAME,
        str(refresh),
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        path=REFRESH_COOKIE_PATH,
    )


def clear_auth_cookies(response):
    response.delete_cookie(
        settings.ACCESS_COOKIE_NAME, samesite=settings.AUTH_COOKIE_SAMESITE
    )
    response.delete_cookie(
        settings.REFRESH_COOKIE_NAME,
        path=REFRESH_COOKIE_PATH,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )


class RegisterView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth_register"

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        try:
            send_verification_email(user)
        except Exception:
            logger.exception(
                "Could not send the verification email to user %s", user.pk
            )
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)


class LoginView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth_login"

    def post(self, request):
        user = authenticate(
            username=request.data.get("username"),
            password=request.data.get("password"),
        )
        if user is None:
            return Response(
                {"detail": "Invalid username or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        response = Response(UserSerializer(user).data)
        set_auth_cookies(response, RefreshToken.for_user(user))
        rotate_token(request)
        return response


class RefreshView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth_refresh"

    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if raw_refresh is None:
            return Response(
                {"detail": "Not logged in."}, status=status.HTTP_401_UNAUTHORIZED
            )
        enforce_csrf(request)

        try:
            with transaction.atomic():
                old_refresh = RefreshToken(raw_refresh)
                user = User.objects.get(
                    **{
                        jwt_settings.USER_ID_FIELD: old_refresh[
                            jwt_settings.USER_ID_CLAIM
                        ]
                    }
                )
                if not user.is_active:
                    raise TokenError("User is inactive.")
                old_refresh.blacklist()
                new_refresh = RefreshToken.for_user(user)
        except (TokenError, KeyError, ValueError, User.DoesNotExist):
            return Response(
                {"detail": "Session expired."}, status=status.HTTP_401_UNAUTHORIZED
            )

        response = Response({"detail": "Token refreshed."})
        set_auth_cookies(response, new_refresh)
        get_token(request)
        return response


class LogoutView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth_logout"

    def post(self, request):
        raw_refresh = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if raw_refresh:
            enforce_csrf(request)
            try:
                RefreshToken(raw_refresh).blacklist()
            except TokenError:
                pass

        response = Response({"detail": "Logged out."})
        clear_auth_cookies(response)
        return response


class MeView(APIView):
    def get(self, request):
        get_token(request)
        return Response(UserSerializer(request.user).data)


class VerifyEmailView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_scope = "auth_verify"

    def post(self, request):
        bad_link = Response(
            {"detail": "This verification link is invalid or has expired."},
            status=status.HTTP_400_BAD_REQUEST,
        )
        try:
            payload = read_token(str(request.data.get("token", "")))
        except signing.BadSignature:
            return bad_link

        user = User.objects.filter(pk=payload.get("uid")).first()
        if user is None or user.email.lower() != str(payload.get("email", "")).lower():
            return bad_link

        profile, _ = Profile.objects.get_or_create(user=user)
        if profile.email_verified_at is None:
            profile.email_verified_at = timezone.now()
            profile.save(update_fields=["email_verified_at"])
        return Response({"detail": "Email verified."})


class ResendVerificationView(APIView):
    throttle_scope = "auth_verify"

    def post(self, request):
        user = request.user
        profile = getattr(user, "profile", None)
        if profile and profile.email_verified_at:
            return Response(
                {"detail": "Your email is already verified."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not user.email:
            return Response(
                {"detail": "Your account has no email address."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        send_verification_email(user)
        return Response({"detail": "Verification email sent."})
