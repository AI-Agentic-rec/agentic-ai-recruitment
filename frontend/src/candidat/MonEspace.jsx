import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Edit2, FileText, X, Calendar } from "lucide-react";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import { useToast } from "../toast.jsx";
import { Avatar, Reveal } from "../ui.jsx";

export default function MonEspace() {
  const { user, setUser } = useAuth();
  const toast = useToast();

  const [candidatures, setCandidatures] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState({ nom: user?.nom || "", prenom: user?.prenom || "", telephone: user?.telephone || "" });

  // État pour la modale des documents
  const [docsModal, setDocsModal] = useState(null);

  useEffect(() => {
    api.get("/candidatures")
      .then((d) => setCandidatures(d.candidatures))
      .catch((e) => toast(e.message, "err"))
      .finally(() => setChargement(false));
  }, [toast]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      const updatedUser = await api.patch("/auth/me", form);
      setUser(updatedUser);
      setEditMode(false);
      toast("Profil mis à jour !");
    } catch (err) { toast(err.message, "err"); }
  };

  if (chargement) return <div className="conteneur" style={{ paddingTop: 120, display: "grid", placeItems: "center" }}><div className="rond" /></div>;

  return (
    <div className="conteneur" style={{ display: "grid", gap: 24, paddingBottom: 80 }}>
      
      {/* --- CARTE PROFIL --- */}
      <Reveal className="carte" style={{ display: "flex", alignItems: "flex-start", gap: 20, padding: 28 }}>
        <Avatar i={user.id} size={72} />
        <div style={{ flex: 1 }}>
          {!editMode ? (
            <>
              <h1 style={{ fontSize: "2.2rem", margin: 0 }}>Bonjour {user.prenom} !</h1>
              <p style={{ color: "var(--doux)", marginTop: 4 }}>
                {user.prenom} {user.nom} · {user.email} {user.telephone && `· ${user.telephone}`}
              </p>
            </>
          ) : (
            <form onSubmit={handleSaveProfile} style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 10 }}>
              <input className="champ" value={form.prenom} onChange={e => setForm({ ...form, prenom: e.target.value })} placeholder="Prénom" required />
              <input className="champ" value={form.nom} onChange={e => setForm({ ...form, nom: e.target.value })} placeholder="Nom" required />
              <input className="champ" value={form.telephone} onChange={e => setForm({ ...form, telephone: e.target.value })} placeholder="Téléphone" />
              <button type="submit" className="btn btn-plein btn-petit">Enregistrer</button>
              <button type="button" className="btn btn-carte btn-petit" onClick={() => setEditMode(false)}>Annuler</button>
            </form>
          )}
        </div>
        {!editMode && (
          <button className="btn btn-carte btn-petit" onClick={() => setEditMode(true)}>
            <Edit2 size={16} /> Modifier
          </button>
        )}
      </Reveal>

      {/* --- BANNIÈRE ENTRETIEN (Si accepté) --- */}
      {candidatures.some(c => c.statut === "analyse_terminee") && (
        <div className="carte" style={{ padding: 20, background: "#e6f4ea", borderLeft: "5px solid #1e8e3e", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h3 style={{ margin: 0, color: "#1e8e3e" }}> Félicitations, un de vos profils a été retenu !</h3>
            <p style={{ margin: "5px 0 0 0", color: "var(--doux)" }}>Veuillez planifier votre entretien depuis votre page dédiée.</p>
          </div>
          <Link to="/candidat/entretiens" className="btn btn-plein" style={{ background: "#1e8e3e" }}>
            <Calendar size={18} style={{ marginRight: 8 }} /> Planifier
          </Link>
        </div>
      )}

      {/* --- LISTE DES CANDIDATURES --- */}
      <Reveal className="carte" style={{ padding: 28 }}>
        <h2 style={{ marginBottom: 20 }}>Mes candidatures</h2>
        {candidatures.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--doux)" }}>
            <FileText size={40} style={{ opacity: 0.5, marginBottom: 10 }} />
            <p>Vous n'avez pas encore postulé.</p>
            <Link className="btn btn-plein" to="/" style={{ marginTop: 10 }}>Voir les offres</Link>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 16 }}>
            {candidatures.map((c) => (
              <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, padding: 16, border: "1px solid var(--bordure)", borderRadius: 12 }}>
                <div>
                  <h3 style={{ margin: 0 }}>{c.offre_titre}</h3>
                  <small style={{ color: "var(--doux)" }}>Postulé le {new Date(c.date_candidature).toLocaleDateString("fr-FR")}</small>
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  <button className="btn btn-carte btn-petit" onClick={() => setDocsModal(c.documents)}>Mes documents</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Reveal>

      {/* MODALE DOCUMENTS */}
      {docsModal && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "grid", placeItems: "center", zIndex: 1000 }}>
          <div className="carte" style={{ width: "90%", maxWidth: "400px", padding: "28px", position: "relative" }}>
            <button onClick={() => setDocsModal(null)} style={{ position: "absolute", top: 15, right: 15, background: "none", border: "none", cursor: "pointer" }}><X size={24} /></button>
            <h2 style={{ marginBottom: 20 }}>Mes documents</h2>
            <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 10 }}>
              {docsModal.map(d => (
                <li key={d.id}>
                  <a href={`http://localhost:8000/api/candidatures/documents/${d.id}`} target="_blank" rel="noreferrer" className="btn btn-carte" style={{ width: "100%", justifyContent: "flex-start" }}>
                    <FileText size={18} /> Télécharger le {d.type}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}