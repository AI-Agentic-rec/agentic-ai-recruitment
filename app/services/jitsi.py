import os
import time

import jwt  # PyJWT

JITSI_BASE_URL = os.getenv("JITSI_BASE_URL", "http://localhost:8080").rstrip("/")
APP_ID = os.getenv("JITSI_JWT_APP_ID", "passerelle")
APP_SECRET = os.environ["JITSI_JWT_APP_SECRET"]
XMPP_DOMAIN = "meet.jitsi"


def build_jitsi_url(room: str, name: str, email: str, is_moderator: bool,
                    valid_seconds: int = 4 * 3600) -> str:
    room = room.lower()  # Jitsi met les noms de salle en minuscules
    now = int(time.time())
    payload = {
        "aud": "jitsi",
        "iss": APP_ID,
        "sub": XMPP_DOMAIN,
        "room": room,
        "nbf": now - 10,
        "exp": now + valid_seconds,
        "context": {
            "user": {
                "name": name,
                "email": email or "",
                "moderator": is_moderator,
                "affiliation": "owner" if is_moderator else "member",
            }
        },
    }
    token = jwt.encode(payload, APP_SECRET, algorithm="HS256")
    return f"{JITSI_BASE_URL}/{room}?jwt={token}#config.prejoinPageEnabled=true"