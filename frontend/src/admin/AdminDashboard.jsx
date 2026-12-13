import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { Briefcase, Users, CheckCircle, Award, ArrowRight, Activity } from "lucide-react";
import { api } from "../api.js";
import { Reveal } from "../ui.jsx";

// ✅ Importation des composants Recharts
import { 
  PieChart, Pie, Cell, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid 
} from "recharts";

const COULEURS_STATUT = {
  "analyse_terminee": "#1e8e3e", // Vert
  "en_cours_de_traitement": "#f2a900", // Orange
  "en_attente_de_traitement": "#5c6bc0", // Bleu
  "erreur_de_traitement": "#d93025" // Rouge
};

const LIBELLE_STATUT = {
  en_attente_de_traitement: "En attente",
  en_cours_de_traitement: "En cours",
  analyse_terminee: "Terminée",
  erreur_de_traitement: "Erreur",
};

export default function AdminDashboard() {
  const [offres, setOffres] = useState([]);
  const [candidatures, setCandidatures] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [selectedOffreId, setSelectedOffreId] = useState("");

  useEffect(() => {
    Promise.all([
      api.get("/offers"),
      api.get("/candidatures")
    ]).then(([offresData, candData]) => {
      setOffres(offresData.offres);
      setCandidatures(candData.candidatures);
      if (offresData.offres.length > 0) setSelectedOffreId(offresData.offres[0].id.toString());
    }).catch(console.error)
      .finally(() => setChargement(false));
  }, []);

  // ✅ Données pour les cartes du haut
  const stats = useMemo(() => {
    const totalOffres = offres.filter(o => o.statut === "publiee").length;
    const totalCand = candidatures.length;
    const terminees = candidatures.filter(c => c.statut === "analyse_terminee").length;
    return { totalOffres, totalCand, terminees };
  }, [offres, candidatures]);

  // ✅ Données pour le Camembert (Répartition des statuts)
  const dataStatuts = useMemo(() => {
    const counts = {};
    candidatures.forEach(c => {
      counts[c.statut] = (counts[c.statut] || 0) + 1;
    });
    return Object.keys(counts).map(key => ({
      name: LIBELLE_STATUT[key] || key,
      value: counts[key],
      color: COULEURS_STATUT[key] || "#ccc"
    }));
  }, [candidatures]);

  // ✅ Données pour l'Histogramme (Candidatures par offre)
  const dataOffres = useMemo(() => {
    const counts = {};
    candidatures.forEach(c => {
      if (c.offre_titre) {
        counts[c.offre_titre] = (counts[c.offre_titre] || 0) + 1;
      }
    });
    // On prend les 5 offres qui ont le plus de candidatures
    return Object.keys(counts)
      .map(key => ({ name: key, candidatures: counts[key] }))
      .sort((a, b) => b.candidatures - a.candidatures)
      .slice(0, 5);
  }, [candidatures]);

  // ✅ Top 3 par offre sélectionnée
  const topCandidats = useMemo(() => {
    if (!selectedOffreId) return [];
    return candidatures
      .filter(c => c.id_offre.toString() === selectedOffreId && c.statut === "analyse_terminee" && c.score_global !== null)
      .sort((a, b) => b.score_global - a.score_global)
      .slice(0, 3);
  }, [candidatures, selectedOffreId]);

  if (chargement) return <div className="rond" style={{ margin: "100px auto" }} />;

  return (
    <div style={{ display: "grid", gap: 24 }}>
      <div className="tete-page">
        <div>
          <h1>Tableau de bord</h1>
          <p>Vue d'ensemble de votre activité de recrutement.</p>
        </div>
      </div>

      {/* CARTES STATISTIQUES (Haut) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
        <Reveal className="carte" style={{ padding: 24, display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ background: "var(--fond)", padding: 16, borderRadius: "50%", color: "var(--ciel)" }}><Briefcase size={28} /></div>
          <div><p style={{ color: "var(--doux)", margin: 0, fontSize: "0.9rem" }}>Offres actives</p><h2 style={{ margin: 0, fontSize: "2rem" }}>{stats.totalOffres}</h2></div>
        </Reveal>
        <Reveal className="carte" delai={0.1} style={{ padding: 24, display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ background: "var(--fond)", padding: 16, borderRadius: "50%", color: "var(--abricot)" }}><Users size={28} /></div>
          <div><p style={{ color: "var(--doux)", margin: 0, fontSize: "0.9rem" }}>Candidatures reçues</p><h2 style={{ margin: 0, fontSize: "2rem" }}>{stats.totalCand}</h2></div>
        </Reveal>
        <Reveal className="carte" delai={0.2} style={{ padding: 24, display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ background: "#e6f4ea", padding: 16, borderRadius: "50%", color: "#1e8e3e" }}><CheckCircle size={28} /></div>
          <div><p style={{ color: "var(--doux)", margin: 0, fontSize: "0.9rem" }}>Analyses terminées</p><h2 style={{ margin: 0, fontSize: "2rem" }}>{stats.terminees}</h2></div>
        </Reveal>
      </div>

      {/* ✅ NOUVEAUX GRAPHIQUES (Milieu) */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        
        {/* Camembert : Répartition des statuts */}
        <Reveal className="carte" delai={0.3} style={{ padding: 28 }}>
          <h2 style={{ marginBottom: 20, textAlign: "center" }}>Répartition des candidatures</h2>
          <div style={{ height: 300 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={dataStatuts}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {dataStatuts.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <RechartsTooltip />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Reveal>

        {/* Histogramme : Candidatures par offre */}
        <Reveal className="carte" delai={0.4} style={{ padding: 28 }}>
          <h2 style={{ marginBottom: 20, textAlign: "center" }}>Candidatures par offre (Top 5)</h2>
          <div style={{ height: 300 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dataOffres} margin={{ top: 20, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} angle={-15} textAnchor="end" height={50} />
                <YAxis allowDecimals={false} />
                <RechartsTooltip />
                <Bar dataKey="candidatures" fill="var(--ciel)" radius={[6, 6, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Reveal>
      </div>

      {/* ✅ BAS DE PAGE : Top 3 + Dernières candidatures */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, alignItems: "start" }}>
        
        {/* Top 3 par offre */}
        <Reveal className="carte" delai={0.5} style={{ padding: 28 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Award size={24} color="var(--abricot)" />
              <h2 style={{ margin: 0 }}>Meilleurs profils</h2>
            </div>
            <select 
              className="champ" 
              style={{ width: "auto", minWidth: 150, padding: "8px 12px" }}
              value={selectedOffreId} 
              onChange={(e) => setSelectedOffreId(e.target.value)}
            >
              {offres.map(o => (
                <option key={o.id} value={o.id}>{o.titre}</option>
              ))}
            </select>
          </div>

          {topCandidats.length === 0 ? (
            <p style={{ color: "var(--doux)", textAlign: "center", padding: "30px 0" }}>Aucune analyse terminée pour cette offre.</p>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {topCandidats.map((c, index) => (
                <div key={c.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px", background: "var(--fond)", borderRadius: 12, borderLeft: `4px solid ${index === 0 ? '#1e8e3e' : index === 1 ? '#b06000' : 'var(--bordure)'}` }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                    <span style={{ fontSize: "1.5rem", fontWeight: "bold", color: "var(--doux)", width: 30 }}>#{index + 1}</span>
                    <h3 style={{ margin: 0 }}>{c.candidat_prenom} {c.candidat_nom}</h3>
                  </div>
                  <div style={{ fontSize: "1.5rem", fontWeight: "bold", color: "var(--ciel)" }}>{c.score_global.toFixed(1)}<span style={{fontSize: "0.9rem"}}>/100</span></div>
                </div>
              ))}
            </div>
          )}
        </Reveal>

        {/* Dernières candidatures */}
        <Reveal className="carte" delai={0.6} style={{ padding: 28 }}>
           <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Activity size={24} color="var(--ciel)" />
              <h2 style={{ margin: 0 }}>Dernières candidatures</h2>
            </div>
            <Link to="/admin/candidatures" className="btn btn-carte btn-petit">Voir tout <ArrowRight size={16} /></Link>
          </div>

          {candidatures.length === 0 ? (
            <p style={{ color: "var(--doux)", textAlign: "center", padding: "30px 0" }}>Aucune candidature reçue.</p>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {[...candidatures].sort((a, b) => new Date(b.date_candidature) - new Date(a.date_candidature)).slice(0, 5).map(c => (
                <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px", borderBottom: "1px solid var(--bordure)" }}>
                  <div>
                    <strong style={{ display: "block" }}>{c.candidat_prenom} {c.candidat_nom}</strong>
                    <small style={{ color: "var(--doux)" }}>{c.offre_titre}</small>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <span className={"statut " + c.statut} style={{ fontSize: "0.75rem", padding: "2px 8px" }}>{LIBELLE_STATUT[c.statut] || c.statut}</span>
                    <br/>
                    <small style={{ color: "var(--doux)" }}>{new Date(c.date_candidature).toLocaleDateString()}</small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Reveal>

      </div>
    </div>
  );
}