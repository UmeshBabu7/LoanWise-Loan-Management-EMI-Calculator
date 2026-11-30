import sys

from django.core.mail.backends.base import BaseEmailBackend


class ReadableConsoleEmailBackend(BaseEmailBackend):
    def send_messages(self, email_messages):
        out = self.stream if hasattr(self, "stream") else sys.stdout
        for m in email_messages:
            out.write(
                f"\n{'-' * 70}\nTo: {', '.join(m.to)}\nSubject: {m.subject}\n\n"
                f"{m.body}\n{'-' * 70}\n"
            )
            out.flush()
        return len(email_messages)
