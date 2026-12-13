import { useEffect, useState } from "react";
import { Video, Calendar, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { api } from "../api.js";
import { useToast } from "../toast.jsx";

// ✅ SOUS-COMPOSANT : Un calendrier indépendant par offre
function CalendrierOffre({ offre, onReserver }) {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(null);
  
  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay() === 0 ? 6 : new Date(year, month, 1).getDay() - 1;
  
  const monthNames = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
  const dayNames = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];

  const hasSlots = (day) => {
    const d = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return offre.slots.some(e => e.date_heure.startsWith(d));
  };

  const getSlots = (day) => {
    const d = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const slotsDuJour = offre.slots.filter(e => e.date_heure.startsWith(d));
    const heuresVues = new Set();
    return slotsDuJour.filter(slot => {
      const heure = new Date(slot.date_heure).toLocaleTimeString("fr-FR", { hour: '2-digit', minute: '2-digit' });
      if (heuresVues.has(heure)) return false;
      heuresVues.add(heure);
      return true;
    });
  };

  return (
    <div className="carte" style={{ padding: 28, marginBottom: 24, borderTop: "5px solid var(--ciel)" }}>
      <h2 style={{ marginBottom: 20 }}>Planifier pour : {offre.offre_titre}</h2>
      <div style={{ display: "flex", gap: 30, flexWrap: "wrap" }}>
        
        {/* Colonne Calendrier */}
        <div style={{ flex: 1, minWidth: "300px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <button className="btn btn-carte btn-petit" onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}><ChevronLeft size={18} /></button>
            <h3 style={{ margin: 0 }}>{monthNames[month]} {year}</h3>
            <button className="btn btn-carte btn-petit" onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}><ChevronRight size={18} /></button>
          </div>
          
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", textAlign: "center", gap: 8, marginBottom: 10 }}>
            {dayNames.map(d => <div key={d} style={{ fontWeight: "bold", color: "var(--doux)", fontSize: "0.85rem" }}>{d}</div>)}
          </div>
          
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 8 }}>
            {Array.from({ length: firstDay }).map((_, i) => <div key={`empty-${i}`} />)}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const dispo = hasSlots(day);
              const isSelected = selectedDate === day;
              
              return (
                <button
                  key={day}
                  disabled={!dispo}
                  onClick={() => setSelectedDate(day)}
                  style={{
                    padding: "10px 0", borderRadius: "50%", border: "none",
                    background: isSelected ? "var(--ciel)" : dispo ? "var(--fond)" : "#eee",
                    color: isSelected ? "white" : dispo ? "var(--texte)" : "#aaa",
                    cursor: dispo ? "pointer" : "not-allowed",
                    fontWeight: isSelected ? "bold" : "normal"
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Colonne Heures */}
        <div style={{ flex: 1, minWidth: "250px", borderLeft: "1px solid var(--bordure)", paddingLeft: 30 }}>
          <h3 style={{ marginTop: 0, marginBottom: 20 }}>Heures disponibles</h3>
          {!selectedDate ? (
            <p style={{ color: "var(--doux)" }}>Veuillez sélectionner une date.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {getSlots(selectedDate).map(h => {
                const heure = new Date(h.date_heure).toLocaleTimeString("fr-FR", { hour: '2-digit', minute: '2-digit' });
                return (
                  <button
                    key={h.id}
                    onClick={() => onReserver(h.id)}
                    className="btn"
                    style={{
                      padding: "12px", borderRadius: 8, background: "var(--fond)",
                      border: "1px solid var(--bordure)", cursor: "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center", gap: 8
                    }}
                  >
                    <Clock size={16} /> {heure}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ✅ COMPOSANT PRINCIPAL
export default function MesEntretiens() {
  const toast = useToast();
  const [candidatures, setCandidatures] = useState([]);
  const [chargement, setChargement] = useState(true);

  const charger = async () => {
    try {
      // 1. On récupère les entretiens réservés
      const reserves = await api.get("/entretiens/mes-entretiens");
      // 2. On récupère toutes les candidatures du candidat
      const cands = await api.get("/candidatures");

      // 3. On traite chaque candidature indépendamment
      const processed = await Promise.all(cands.candidatures.map(async (cand) => {
        // Si un entretien est déjà réservé pour cette candidature
        const entretienReserve = reserves.find(r => r.id_candidature === cand.id);
        if (entretienReserve) {
          return { ...cand, type: "reserve", entretien: entretienReserve, slots: [] };
        }

        // Sinon, on cherche les créneaux disponibles pour cette candidature
        const dispos = await api.get(`/entretiens/candidature/${cand.id}`);
        const disposFiltres = dispos.filter(e => e.statut === "DISPONIBLE" && e.disponible_globalement);
        
        if (disposFiltres.length > 0) {
          return { ...cand, type: "calendrier", entretien: null, slots: disposFiltres };
        }

        return { ...cand, type: "rien", entretien: null, slots: [] };
      }));

      // On ne garde que celles qui ont soit un entretien réservé, soit des créneaux
      setCandidatures(processed.filter(c => c.type === "reserve" || c.type === "calendrier"));
    } catch (e) {
      console.error(e);
      toast(e.message, "err");
    } finally {
      setChargement(false);
    }
  };

  useEffect(() => { charger(); }, []);

  const reserver = async (id) => {
    try {
      await api.post(`/entretiens/${id}/reserver`);
      toast("Entretien réservé avec succès !");
      charger(); // On rafraîchit les données
    } catch (e) { toast(e.message, "err"); }
  };

  if (chargement) return <div style={{ textAlign: "center", padding: 50 }}>Chargement...</div>;

  return (
    <div className="conteneur" style={{ paddingBottom: 80 }}>
      <div className="tete-page">
        <div>
          <h1>Mes entretiens</h1>
          <p>Gérez vos créneaux de visioconférence avec le recruteur.</p>
        </div>
      </div>

      {candidatures.length === 0 ? (
        <div className="carte" style={{ padding: 40, textAlign: "center", marginTop: 20 }}>
          <Calendar size={48} style={{ color: "var(--doux)", marginBottom: 15 }} />
          <h2>Aucun entretien à planifier</h2>
          <p style={{ color: "var(--doux)" }}>Vous n'avez pas encore d'entretien prévu.</p>
        </div>
      ) : (
        <div style={{ marginTop: 20 }}>
          {candidatures.map((c) => {
            // Affichage si réservé
            if (c.type === "reserve") {
              return (
                <div key={c.id} className="carte" style={{ padding: 28, marginBottom: 24, borderLeft: "5px solid #1e8e3e", background: "#f4fdf7" }}>
                  <h2 style={{ color: "#1e8e3e", marginBottom: 10 }}>Entretien planifié </h2>
                  <h3>{c.offre_titre}</h3>
                  <p style={{ fontSize: "1.2rem", fontWeight: "bold", margin: "15px 0" }}>
                    <Calendar size={20} style={{ marginRight: 10, verticalAlign: "middle" }} />
                    {new Date(c.entretien.date_heure).toLocaleString("fr-FR")}
                  </p>
                  {c.entretien.lien_visio ? (
                    <a href={c.entretien.lien_visio} target="_blank" rel="noreferrer" className="btn btn-plein" style={{ background: "#1e8e3e" }}>
                      <Video size={18} style={{ marginRight: 8 }} /> Rejoindre la visioconférence
                    </a>
                  ) : (
                    <p style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--doux)", fontSize: "0.9rem" }}>
                      <Clock size={16} /> Le lien de visioconférence sera disponible 10 minutes avant l'heure.
                    </p>
                  )}
                </div>
              );
            }
            
            // Affichage si calendrier
            if (c.type === "calendrier") {
              return <CalendrierOffre key={c.id} offre={c} onReserver={reserver} />;
            }
            
            return null;
          })}
        </div>
      )}
    </div>
  );
}