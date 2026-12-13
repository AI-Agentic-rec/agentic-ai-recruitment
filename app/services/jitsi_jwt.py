import time
import os
import jwt

# Récupération des variables d'environnement
JITSI_BASE_URL = os.getenv("JITSI_BASE_URL", "http://localhost:8080")
JITSI_APP_ID = os.getenv("JITSI_JWT_APP_ID", "passerelle")
JITSI_APP_SECRET = os.getenv("JITSI_JWT_APP_SECRET", "passerelle-secret-key-2026-tres-long")

def generer_token(room_name: str, user_name: str, is_admin: bool) -> str:
    """Génère un JWT Jitsi avec le bon rôle (modérateur ou participant)."""
    now = int(time.time())
    
    payload = {
        "aud": JITSI_APP_ID,
        "iss": JITSI_APP_ID,
        "sub": "meet.jitsi",  # ✅ Doit correspondre au XMPP_DOMAIN de Docker
        "room": room_name,
        "iat": now,
        "nbf": now - 10,
        "exp": now + 3600,  # Valide 1 heure
        "context": {
            "user": {
                "name": user_name,
                "moderator": is_admin,
                "affiliation": "owner" if is_admin else "member"
            }
        }
    }
    
    return jwt.encode(payload, JITSI_APP_SECRET, algorithm="HS256")

def construire_lien(room_name: str, user_name: str, is_admin: bool) -> str:
    """Construit le lien complet avec le JWT et les paramètres de sécurité."""
    token = generer_token(room_name, user_name, is_admin)
    
    # On force la salle d'attente et le nom obligatoire
    options = "#config.prejoinPageEnabled=true&config.requireDisplayName=true&config.enableLobby=true"
    
    return f"{JITSI_BASE_URL}/{room_name}?jwt={token}{options}"