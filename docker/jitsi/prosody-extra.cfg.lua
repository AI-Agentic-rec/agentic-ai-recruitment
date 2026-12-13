-- docker/jitsi/prosody-extra.cfg.lua
-- Ce fichier est chargé APRÈS jitsi-meet.cfg.lua (grâce au préfixe zzz-)
-- Il ajoute le module token_affiliation qui lit le rôle depuis le JWT

VirtualHost "meet.jitsi"
    modules_enabled = {
        "token_verification";   -- Déjà chargé par défaut, on le garde
        "token_affiliation";    -- ✅ NOUVEAU : lit "affiliation" depuis le JWT
    }

    -- ✅ Force la lecture de l'affiliation depuis le payload JWT
    token_affiliation_mode = "jwt";