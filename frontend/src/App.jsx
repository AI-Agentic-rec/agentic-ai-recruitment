import { Navigate, Route, Routes } from "react-router-dom";
import { Fond, RetourEnHaut } from "./commun/Fond.jsx";
import { Connexion, Inscription } from "./commun/Auth.jsx";

// espace visiteur
import LayoutVisiteur from "./visiteur/LayoutVisiteur.jsx";
import Home from "./visiteur/Home.jsx";
import OffreDetail from "./visiteur/OffreDetail.jsx";
import Comment from "./visiteur/Comment.jsx";
import NotFound from "./visiteur/NotFound.jsx";

// espace candidat
import GardeCandidat from "./candidat/GardeCandidat.jsx";
import LayoutCandidat from "./candidat/LayoutCandidat.jsx";
import MonEspace from "./candidat/MonEspace.jsx";
import Postuler from "./candidat/Postuler.jsx";
import MesEntretiens from "./candidat/MesEntretiens.jsx";

// espace admin
import GardeAdmin from "./admin/GardeAdmin.jsx";
import LayoutAdmin from "./admin/LayoutAdmin.jsx";
import AdminDashboard from "./admin/AdminDashboard.jsx";
import AdminOffres from "./admin/AdminOffres.jsx";
import OffreForm from "./admin/OffreForm.jsx";
import AdminCandidatures from "./admin/AdminCandidatures.jsx";
import AdminEntretiens from "./admin/AdminEntretiens.jsx";

export default function App() {
  return (
    <>
      <Fond />
      <RetourEnHaut />
      <Routes>
        {/* Auth */}
        <Route path="connexion" element={<Connexion />} />
        <Route path="inscription" element={<Inscription />} />

        {/* Espace Visiteur */}
        <Route element={<LayoutVisiteur />}>
          <Route index element={<Home />} />
          <Route path="offers/:id" element={<OffreDetail />} />
          <Route path="offers/:id/postuler" element={<GardeCandidat><Postuler /></GardeCandidat>} />
          <Route path="comment-ca-marche" element={<Comment />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* Espace Candidat */}
        <Route path="candidat" element={<GardeCandidat><LayoutCandidat /></GardeCandidat>}>
          <Route index element={<MonEspace />} />
          <Route path="entretiens" element={<MesEntretiens />} />
          <Route path="*" element={<Navigate to="/candidat" replace />} />
        </Route>

        {/* Espace Admin */}
        <Route path="admin" element={<GardeAdmin><LayoutAdmin /></GardeAdmin>}>
          <Route index element={<AdminDashboard />} />
          
          {/* Routes des offres */}
          <Route path="offers" element={<AdminOffres />} />
          <Route path="offers/nouvelle" element={<OffreForm />} />
          <Route path="offers/:id/modifier" element={<OffreForm />} />
          
          {/* ✅ ROUTE MANQUANTE : Candidatures d'une offre spécifique */}
          <Route path="offers/:id/candidatures" element={<AdminCandidatures />} />
          
          {/* Routes des candidatures (vue globale) */}
          <Route path="candidatures" element={<AdminCandidatures />} />
          
          {/* Routes des entretiens */}
          <Route path="entretiens" element={<AdminEntretiens />} />
        </Route>
      </Routes>
    </>
  );
}