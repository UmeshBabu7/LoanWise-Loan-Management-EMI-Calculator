from django.contrib import admin

from .models import Profile


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ["user", "email_verified_at"]
    search_fields = ["user__username", "user__email"]
    readonly_fields = ["email_lower"]
