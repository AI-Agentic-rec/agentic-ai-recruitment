import { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../api.js";
import { useToast } from "../toast.jsx";
import { X, Printer, CheckCircle, XCircle, FileText, ArrowLeft, RefreshCw, Bell, CalendarCheck, Video } from "lucide-react";

const LIBELLE_STATUT = {
  en_attente_de_traitement: "En attente",
  en_cours_de_traitement: "En cours",
  analyse_terminee: "Terminée",
  erreur_de_traitement: "Erreur",
};

export default function AdminCandidatures() {
  const { id: idOffre } = useParams();
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState({});
  const toast = useToast();

  const [resultat, setResultat] = useState(null);
  const [docsModal, setDocsModal] = useState(null);

  const [decisionModal, setDecisionModal] = useState(null);
  const [relancerModal, setRelancerModal] = useState(null);

  // ✅ États pour les notifications
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);

  const charger = useCallback(() => {
    const url = idOffre ? `/candidatures?id_offre=${idOffre}` : "/candidatures";
    api.get(url)
      .then((d) => {
        setData(d);
        // ✅ On extrait le lien_visio pour les notifications
        const notifs = d.candidatures
          .filter((c) => c.entretien)
          .map((c) => ({
            id: c.id,
            candidat: `${c.candidat_prenom} ${c.candidat_nom}`,
            date: c.entretien.date_heure,
            lien_visio: c.entretien.lien_visio // ✅ Ajouté
          }));
        setNotifications(notifs);
      })
      .catch((e) => setErreur(e.message));
  }, [idOffre]);

  useEffect(() => { charger(); }, [charger]);

  const demanderRelance = (id) => setRelancerModal(id);

  const confirmerRelance = async () => {
    if (!relancerModal) return;
    const id = relancerModal;
    setRelancerModal(null);
    setOccupe((o) => ({ ...o, [id]: true }));

    try {
      await api.post(`/candidatures/${id}/lancer-traitement`);
      toast("Traitement relancé !");
      charger();
    } catch (e) {
      toast(e.message, "err");
    } finally {
      setOccupe((o) => ({ ...o, [id]: false }));
    }
  };

  const voirResultat = async (id) => {
    try {
      const res = await api.get(`/candidatures/${id}/resultat`);
      setResultat(res);
    } catch (e) { toast(e.message, "err"); }
  };

  const envoyerDecision = (id, decision) => setDecisionModal({ id, decision });

  const confirmerDecision = async () => {
    if (!decisionModal) return;
    const { id, decision } = decisionModal;
    setDecisionModal(null);
    try {
      await api.post(`/candidatures/${id}/decision`, { decision });
      toast(`Décision enregistrée et email envoyé !`);
      charger();
    } catch (e) { toast(e.message, "err"); }
  };

  return (
    <>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .modal-print, .modal-print * { visibility: visible; }
          .no-print { display: none !important; }
          .modal-print { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; max-width: 100% !important; box-shadow: none !important; border: none !important; background: white !important; padding: 0 !important; margin: 0 !important; }
          .print-overlay { position: static !important; background: transparent !important; display: block !important; }
          @page { margin: 1.5cm; }
        }
      `}</style>

      {/* EN-TÊTE AVEC LA CLOCHE DE NOTIFICATION */}
      <div className="tete-page no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          {idOffre && <Link to="/admin/offers" style={{ display: "inline-flex", alignItems: "center", gap: 5, marginBottom: 10, color: "var(--ciel)" }}><ArrowLeft size={16} /> Retour aux offres</Link>}
          <h1>Les candidatures {idOffre ? "de cette offre" : ""}</h1>
          <p>Le tri est automatique par score décroissant.</p>
        </div>

        {/* Cloche de notification */}
        <div style={{ position: "relative" }}>
          <button onClick={() => setShowNotifs(!showNotifs)} className="btn btn-carte" style={{ padding: 12, borderRadius: "50%" }} title="Entretiens planifiés">
            <Bell size={24} />
            {notifications.length > 0 && (
              <span style={{ position: "absolute", top: -5, right: -5, background: "#d93025", color: "white", borderRadius: "50%", padding: "2px 8px", fontSize: "0.8rem", fontWeight: "bold" }}>
                {notifications.length}
              </span>
            )}
          </button>

          {/* Menu déroulant des notifications */}
          {showNotifs && (
            <div className="carte" style={{ position: "absolute", top: 50, right: 0, width: 320, padding: 20, zIndex: 100, background: "white", boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}>
              <h4 style={{ margin: 0, marginBottom: 15, borderBottom: "1px solid var(--bordure)", paddingBottom: 10 }}>🗓️ Entretiens planifiés</h4>
              {notifications.length === 0 ? <p style={{ fontSize: "0.9rem", color: "var(--doux)" }}>Aucun entretien prévu.</p> : (
                <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 12, maxHeight: 300, overflowY: "auto" }}>
                  {notifications.map(n => (
                    <li key={n.id} style={{ fontSize: "0.9rem", borderBottom: "1px solid var(--fond)", paddingBottom: 8 }}>
                      👤 <strong>{n.candidat}</strong> <br/>
                      <span style={{ color: "#1e8e3e", fontWeight: "bold" }}>
                        {new Date(n.date).toLocaleString("fr-FR")}
                      </span>
                      {/* ✅ Bouton Rejoindre dans la notification */}
                      {n.lien_visio && (
                         <a href={n.lien_visio} target="_blank" rel="noreferrer" style={{ display: "block", marginTop: 5, color: "var(--ciel)", fontWeight: "bold", textDecoration: "underline" }}>
                            Rejoindre la visio
                         </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {erreur && <div className="alerte no-print">{erreur}</div>}

      <div className="lignes no-print">
        {data?.candidatures.map((c, index) => (
          <div key={c.id} className="ligne carte" style={{ borderLeft: idOffre && c.statut === "analyse_terminee" ? `5px solid ${index === 0 ? '#1e8e3e' : index === 1 ? '#b06000' : index === 2 ? '#8c8c8c' : 'transparent'}` : '' }}>
            <div style={{ display: "flex", gap: 15, alignItems: "center" }}>
              
              {/* Classement (#1, #2...) */}
              {idOffre && c.statut === "analyse_terminee" && (
                <div style={{ fontSize: "1.5rem", fontWeight: "bold", color: index === 0 ? "#1e8e3e" : "var(--doux)", width: 40, textAlign: "center" }}>
                  #{index + 1}
                </div>
              )}

              <div>
                <span className={"statut " + c.statut}>{LIBELLE_STATUT[c.statut] || c.statut}</span>
                <h3>
                  {c.candidat_prenom} {c.candidat_nom}
                  {c.score_global !== null && <span style={{ marginLeft: 10, color: "var(--ciel)" }}>({c.score_global.toFixed(1)}/100)</span>}
                </h3>
                
                {/* ✅ DÉTAIL DE L'ENTRETIEN DANS LA CARTE */}
                {c.entretien && (
                  <div style={{ marginTop: 6, fontSize: "0.9rem", color: "#1e8e3e", fontWeight: "bold", background: "#e6f4ea", padding: "6px 12px", borderRadius: "6px", display: "inline-flex", alignItems: "center", gap: 10 }}>
                    <CalendarCheck size={14} />
                    Entretien : {new Date(c.entretien.date_heure).toLocaleString("fr-FR")}
                    
                    {/* ✅ Bouton Rejoindre dans la carte */}
                    {c.entretien.lien_visio && (
                      <a href={c.entretien.lien_visio} target="_blank" rel="noreferrer" className="btn btn-plein btn-petit" style={{ padding: "4px 10px", fontSize: "0.8rem", background: "#1e8e3e" }}>
                        <Video size={14} style={{ marginRight: 5 }} /> Rejoindre
                      </a>
                    )}
                  </div>
                )}
                
                <br />
                <small>Reçue le {c.date_candidature ? new Date(c.date_candidature).toLocaleDateString("fr-FR") : "?"} · {c.documents.length} doc(s)</small>
              </div>
            </div>

            <div className="actions">
              <button className="btn btn-carte btn-petit" onClick={() => setDocsModal(c.documents)}><FileText size={16} style={{ marginRight: 5 }} /> Documents</button>

              {c.statut === "en_cours_de_traitement" && <span style={{ color: "var(--abricot)", fontWeight: "bold" }}>Agents en cours…</span>}

              {(c.statut === "analyse_terminee" || c.statut === "erreur_de_traitement") && (
                <>
                  {c.statut === "analyse_terminee" && (
                    <button className="btn btn-plein btn-petit" onClick={() => voirResultat(c.id)}>Voir résultats</button>
                  )}
                  <button className="btn btn-carte btn-petit" onClick={() => demanderRelance(c.id)} disabled={occupe[c.id]} title="Relancer l'IA">
                    {occupe[c.id] ? "..." : <RefreshCw size={16} />}
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
        {data && data.candidatures.length === 0 && (
          <div className="vide carte"><h3>Aucune candidature</h3><p>Elles apparaîtront ici.</p></div>
        )}
      </div>

      {/* POPUP RELANCER */}
      {relancerModal && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "grid", placeItems: "center", zIndex: 1100 }}>
          <div className="carte" style={{ width: "90%", maxWidth: "400px", padding: "28px", textAlign: "center" }}>
            <div style={{ marginBottom: 20 }}><RefreshCw size={48} color="var(--abricot)" style={{ margin: "0 auto" }} /></div>
            <h2 style={{ marginBottom: 10 }}>Relancer l'analyse ?</h2>
            <p style={{ color: "var(--doux)", marginBottom: 24 }}>Voulez-vous vraiment relancer l'analyse IA ? <br /><strong>L'ancien résultat sera écrasé.</strong></p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button onClick={() => setRelancerModal(null)} className="btn btn-carte">Annuler</button>
              <button onClick={confirmerRelance} className="btn btn-plein" style={{ background: "var(--abricot)" }}>Oui, relancer</button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP DÉCISION */}
      {decisionModal && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "grid", placeItems: "center", zIndex: 1100 }}>
          <div className="carte" style={{ width: "90%", maxWidth: "400px", padding: "28px", textAlign: "center" }}>
            <div style={{ marginBottom: 20 }}>
              {decisionModal.decision === "accepte" ? <CheckCircle size={48} color="#1e8e3e" style={{ margin: "0 auto" }} /> : <XCircle size={48} color="#d93025" style={{ margin: "0 auto" }} />}
            </div>
            <h2 style={{ marginBottom: 10 }}>Confirmer la décision</h2>
            <p style={{ color: "var(--doux)", marginBottom: 24 }}>
              Voulez-vous vraiment <strong>{decisionModal.decision === "accepte" ? "accepter" : "refuser"}</strong> cette candidature ? Un email sera envoyé au candidat.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button onClick={() => setDecisionModal(null)} className="btn btn-carte">Annuler</button>
              <button onClick={confirmerDecision} className="btn btn-plein" style={{ background: decisionModal.decision === "accepte" ? "#1e8e3e" : "#d93025" }}>Oui, confirmer</button>
            </div>
          </div>
        </div>
      )}

      {/* MODALE DOCUMENTS */}
      {docsModal && (
        <div className="no-print" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "grid", placeItems: "center", zIndex: 1000 }}>
          <div className="carte" style={{ width: "90%", maxWidth: "450px", padding: "28px", position: "relative" }}>
            <button onClick={() => setDocsModal(null)} style={{ position: "absolute", top: 15, right: 15, background: "none", border: "none", cursor: "pointer" }}><X size={24} /></button>
            <h2 style={{ marginBottom: 20 }}>Documents du candidat</h2>
            <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 10 }}>
              {docsModal.map(d => (
                <li key={d.id}>
                  <a href={`http://localhost:8000/api/candidatures/documents/${d.id}`} target="_blank" rel="noreferrer" className="btn btn-carte" style={{ width: "100%", justifyContent: "flex-start" }}>
                    <FileText size={18} style={{ marginRight: 8 }} /> Ouvrir le {d.type.toUpperCase()}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* MODALE RÉSULTATS */}
      {resultat && (
        <div className="print-overlay" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "grid", placeItems: "center", zIndex: 1000 }}>
          <div className="carte modal-print" style={{ width: "90%", maxWidth: "800px", maxHeight: "90vh", overflowY: "auto", padding: "40px", position: "relative" }}>
            <button onClick={() => setResultat(null)} style={{ position: "absolute", top: 20, right: 20, background: "none", border: "none", cursor: "pointer" }} className="no-print"><X size={24} /></button>
            <button onClick={() => window.print()} className="btn btn-carte no-print" style={{ position: "absolute", top: 20, left: 20, display: "flex", alignItems: "center", gap: "5px" }}><Printer size={18} /> Imprimer PDF</button>

            <h2 style={{ marginBottom: 20, marginTop: 30 }}>Résultats de l'analyse</h2>
            {resultat.candidature && (
              <div style={{ marginBottom: 20, padding: 15, background: "var(--fond)", borderRadius: 8 }}>
                <p style={{ margin: 0 }}><strong>Candidat :</strong> {resultat.candidature.candidat_prenom} {resultat.candidature.candidat_nom}</p>
                <p style={{ margin: 0 }}><strong>Poste :</strong> {resultat.candidature.offre_titre}</p>
              </div>
            )}

            <div style={{ display: "flex", gap: "20px", marginBottom: "20px", flexWrap: "wrap" }}>
              <div className="carte c1" style={{ flex: 1, padding: "15px", textAlign: "center", minWidth: "150px", border: "1px solid var(--bordure)" }}>
                <span style={{ fontSize: "0.9rem", color: "var(--doux)" }}>Score global</span>
                <div style={{ fontSize: "2.5rem", fontWeight: "bold", color: "var(--texte)" }}>{resultat.score_global.toFixed(1)}<span style={{ fontSize: "1rem", fontWeight: "normal" }}>/100</span></div>
              </div>
              <div className="carte c2" style={{ flex: 1, padding: "15px", textAlign: "center", minWidth: "150px", border: "1px solid var(--bordure)" }}>
                <span style={{ fontSize: "0.9rem", color: "var(--doux)" }}>Cohérence docs</span>
                <div style={{ fontSize: "2rem", fontWeight: "bold", color: resultat.verification?.score_coherence >= 50 ? "green" : "red" }}>{resultat.verification?.score_coherence || 0}%</div>
              </div>
            </div>

            <div style={{ marginBottom: "20px" }}>
              <h4>Compétences validées</h4>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "8px" }}>
                {resultat.competences_correspondantes.map((c, i) => (
                  <span key={i} style={{ background: "#e6f4ea", color: "#1e8e3e", padding: "4px 10px", borderRadius: "12px", fontSize: "0.85rem", border: "1px solid #b7e1cd", fontWeight: "bold" }}>{c}</span>
                ))}
              </div>
            </div>

            {resultat.competences_manquantes.length > 0 && (
              <div style={{ marginBottom: "20px" }}>
                <h4>Compétences manquantes</h4>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "8px" }}>
                  {resultat.competences_manquantes.map((c, i) => (
                    <span key={i} style={{ background: "var(--alerte)", color: "white", padding: "4px 10px", borderRadius: "12px", fontSize: "0.85rem" }}>{c}</span>
                  ))}
                </div>
              </div>
            )}

            {resultat.rapport && (
              <div style={{ marginBottom: "20px" }}>
                <h4>Rapport de l'Agent 5</h4>
                <p style={{ fontStyle: "italic", background: "var(--fond)", padding: "15px", borderRadius: "8px", marginTop: "8px", borderLeft: "4px solid var(--ciel)" }}>"{resultat.rapport.resume}"</p>
                {resultat.rapport.points_forts && (
                  <ul style={{ paddingLeft: "20px", marginTop: "8px" }}>{resultat.rapport.points_forts.map((p, i) => <li key={i}>{p}</li>)}</ul>
                )}
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "20px", paddingTop: "20px", borderTop: "1px solid var(--bordure)" }}>
              <strong>Avis indicatif :</strong>
              <span style={{ textTransform: "uppercase", fontWeight: "bold", padding: "4px 10px", borderRadius: "4px", background: resultat.avis_indicatif === "favorable" ? "#e6f4ea" : resultat.avis_indicatif === "defavorable" ? "#fce8e6" : "#fef7e0", color: resultat.avis_indicatif === "favorable" ? "#1e8e3e" : resultat.avis_indicatif === "defavorable" ? "#d93025" : "#b06000" }}>
                {resultat.avis_indicatif || "Non défini"}
              </span>
            </div>

            <div style={{ display: "flex", gap: 10, marginTop: 30, paddingTop: 20, borderTop: "1px solid var(--bordure)", justifyContent: "flex-end" }} className="no-print">
              <button onClick={() => envoyerDecision(resultat.candidature.id, "accepte")} className="btn btn-plein" style={{ background: "#1e8e3e", color: "white" }}><CheckCircle size={18} style={{ marginRight: 8 }} /> Accepter</button>
              <button onClick={() => envoyerDecision(resultat.candidature.id, "refuse")} className="btn btn-danger"><XCircle size={18} style={{ marginRight: 8 }} /> Refuser</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}