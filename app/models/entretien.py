from datetime import datetime
from enum import Enum as PyEnum

from sqlalchemy import DateTime, Enum, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

class StatutEntretien(str, PyEnum):
    DISPONIBLE = "DISPONIBLE"
    RESERVE = "RESERVE"
    TERMINE = "TERMINE"

class Entretien(Base):
    __tablename__ = "entretien"

    id: Mapped[int] = mapped_column(primary_key=True)
    id_candidature: Mapped[int] = mapped_column(ForeignKey("candidature.id", ondelete="CASCADE"))
    date_heure: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    statut: Mapped[StatutEntretien] = mapped_column(Enum(StatutEntretien), default=StatutEntretien.DISPONIBLE)
    lien_visio: Mapped[str | None] = mapped_column(String(255))

    # ✅ La relation pointe vers "candidature"
    candidature: Mapped["Candidature"] = relationship(back_populates="entretiens")