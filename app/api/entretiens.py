from fastapi import APIRouter, Depends, HTTPException, Header
from sqlalchemy import select
from sqlalchemy.orm import Session
from datetime import datetime, timezone
from urllib.parse import urlparse
import os
import uuid

from app.db.session import get_db
from app.models.entretien import Entretien, StatutEntretien
from app.models import Candidature, Utilisateur, Offre
from app.services.jitsi import build_jitsi_url

router = APIRouter(prefix="/entretiens", tags=["entretiens"])

JITSI_URL = os.getenv("JITSI_BASE_URL", "http://localhost:8080").rstrip("/")


def extraire_room(lien: str) -> str:
    """Récupère le nom de salle depuis un lien stocké (ancien ou nouveau format)."""
    chemin = urlparse(lien).path if "://" in lien else lien
    chemin = chemin.split("#")[0].split("?")[0]
    return chemin.strip("/").split("/")[-1]


def lien_visio_securise(lien: str | None, nom: str, email: str, moderateur: bool) -> str | None:
    """Construit le lien Jitsi avec un jeton JWT (rôle décidé côté serveur)."""
    if not lien:
        return None
    return build_jitsi_url(extraire_room(lien), nom, email, moderateur)


def fenetre_ouverte(date_heure: datetime, now: datetime) -> bool:
    """Lien visible 10 min avant l'entretien et jusqu'à 1 h après le début."""
    delta = (date_heure - now).total_seconds()
    return -3600 <= delta <= 600


def nom_complet(user: Utilisateur | None, defaut: str) -> str:
    return f"{user.prenom} {user.nom}" if user else defaut


@router.get("/candidature/{id_candidature}")
def lister_entretiens(id_candidature: int, db: Session = Depends(get_db)):
    q = select(Entretien).where(Entretien.id_candidature == id_candidature).order_by(Entretien.date_heure)
    resultats = list(db.scalars(q).all())
    now = datetime.now(timezone.utc)

    cand = db.get(Candidature, id_candidature)
    user = db.get(Utilisateur, cand.id_candidat) if cand else None
    nom = nom_complet(user, "Candidat")
    email = getattr(user, "email", "") if user else ""

    toutes_les_reservations = db.scalars(
        select(Entretien.date_heure).where(Entretien.statut == StatutEntretien.RESERVE)
    ).all()
    heures_prises = set(dt.isoformat() for dt in toutes_les_reservations)

    return [
        {
            "id": e.id,
            "date_heure": e.date_heure.isoformat(),
            "statut": e.statut.value,
            "disponible_globalement": e.date_heure.isoformat() not in heures_prises,
            "lien_visio": lien_visio_securise(e.lien_visio, nom, email, moderateur=False) if (
                e.statut == StatutEntretien.RESERVE
                and fenetre_ouverte(e.date_heure, now)
            ) else None
        } for e in resultats
    ]


@router.post("/{entretien_id}/reserver")
def reserver_entretien(entretien_id: int, db: Session = Depends(get_db)):
    ent = db.get(Entretien, entretien_id)
    if not ent or ent.statut != StatutEntretien.DISPONIBLE:
        raise HTTPException(400, "Créneau non disponible.")

    conflit = db.scalar(
        select(Entretien).where(
            Entretien.date_heure == ent.date_heure,
            Entretien.statut == StatutEntretien.RESERVE
        )
    )
    if conflit:
        raise HTTPException(400, "Désolé, ce créneau vient d'être réservé par un autre candidat.")

    db.query(Entretien).filter(Entretien.id_candidature == ent.id_candidature).update({"statut": StatutEntretien.DISPONIBLE})

    ent.statut = StatutEntretien.RESERVE

    # On stocke seulement l'adresse de la salle (UUID aléatoire). Le jeton JWT
    # est généré à chaque affichage du lien, il n'est jamais enregistré en base.
    room_name = uuid.uuid4().hex
    ent.lien_visio = f"{JITSI_URL}/Passerelle-{room_name}"

    db.commit()
    return ent


@router.get("/admin/tous")
def lister_tous_entretiens_pour_admin(
    x_user_id: int | None = Header(default=None),
    db: Session = Depends(get_db),
):
    q = select(Entretien).where(Entretien.statut == StatutEntretien.RESERVE).order_by(Entretien.date_heure)
    entretiens = list(db.scalars(q).all())
    now = datetime.now(timezone.utc)

    admin = db.get(Utilisateur, x_user_id) if x_user_id else None
    nom_admin = nom_complet(admin, "Recruteur")
    email_admin = getattr(admin, "email", "") if admin else ""

    results = []
    for e in entretiens:
        cand = db.get(Candidature, e.id_candidature)
        if not cand:
            continue
        user = db.get(Utilisateur, cand.id_candidat)
        offre = db.get(Offre, cand.id_offre)

        results.append({
            "id": e.id,
            "date_heure": e.date_heure.isoformat(),
            "candidat_nom": nom_complet(user, "Inconnu"),
            "offre_titre": offre.titre if offre else "Inconnue",
            "lien_visio": lien_visio_securise(e.lien_visio, nom_admin, email_admin, moderateur=True)
            if fenetre_ouverte(e.date_heure, now) else None
        })
    return results


@router.get("/mes-entretiens")
def lister_mes_entretiens(x_user_id: int | None = Header(default=None), db: Session = Depends(get_db)):
    if not x_user_id:
        raise HTTPException(401, "Non connecté")

    user = db.get(Utilisateur, x_user_id)
    nom = nom_complet(user, "Candidat")
    email = getattr(user, "email", "") if user else ""

    candidatures_ids = db.scalars(select(Candidature.id).where(Candidature.id_candidat == x_user_id)).all()
    q = select(Entretien).where(
        Entretien.id_candidature.in_(candidatures_ids),
        Entretien.statut == StatutEntretien.RESERVE
    ).order_by(Entretien.date_heure)

    entretiens = list(db.scalars(q).all())
    now = datetime.now(timezone.utc)

    results = []
    for e in entretiens:
        cand = db.get(Candidature, e.id_candidature)
        offre = db.get(Offre, cand.id_offre) if cand else None

        results.append({
            "id": e.id,
            "id_candidature": e.id_candidature,
            "date_heure": e.date_heure.isoformat(),
            "offre_titre": offre.titre if offre else "Inconnue",
            "lien_visio": lien_visio_securise(e.lien_visio, nom, email, moderateur=False)
            if fenetre_ouverte(e.date_heure, now) else None
        })
    return results