
"""
AGENT 3 : Document Verification
Extraction multimodale directe avec Qwen3-VL via Ollama.

Responsabilité :
Vérifier que le diplôme et la CIN sont lisibles, valides et cohérents
entre eux et avec le CV.

Pipeline :
1. Vérification de la présence des documents.
2. Envoi direct de chaque image à Qwen3-VL.
3. Extraction structurée avec Pydantic.
4. Normalisation déterministe.
5. Comparaison en Python :
   - CV <-> diplôme
   - CV <-> CIN
   - diplôme <-> CIN
   - validité de la CIN
   - champs manquants
6. Calcul du niveau de conformité et du score.

Sortie : VerificationDocuments.

Le numéro de CIN doit être retiré avant transmission aux agents 4 et 5.
"""

import difflib
import json
import logging
import re

from datetime import date, datetime
from pathlib import Path
from typing import Optional

from agents.common.llm_local import AgentError, executer_agent

from agents.common.schemas import (
    BaseSchema,
    ContexteCandidature,
    Incoherence,
    InfosCIN,
    InfosDiplome,
    ProfilCandidat,
    VerificationDocuments,
)

from agents.common.niveaux_diplome import (
    niveau_diplome as _niveau,
    normaliser as _norm,
)

from agents.agent3_document_verification.prompts_agent3 import (
    PROMPT_EXTRACTION_DOCUMENT,
)


logger = logging.getLogger("agent3")

NUMERO_AGENT = 3


# =============================================================================
# SCHÉMAS D'EXTRACTION
# =============================================================================

class ExtractionDocuments(BaseSchema):
    """Regroupe les informations extraites du diplôme et de la CIN."""

    infos_diplome: InfosDiplome
    infos_cin: InfosCIN


class _SeulDiplome(BaseSchema):
    infos_diplome: InfosDiplome


class _SeuleCIN(BaseSchema):
    infos_cin: InfosCIN


# =============================================================================
# OUTILS
# =============================================================================

VALEURS_VIDES = {
    "NON RENSEIGNE",
    "NON RENSEIGNÉ",
    "N/A",
    "NA",
    "INCONNU",
    "NULL",
    "NONE",
    "-",
    "",
}


def _cle(texte) -> str:
    """Normalise une chaîne et supprime les espaces."""
    return _norm(texte).replace(" ", "")


def _tokens(texte) -> set:
    return set(_norm(texte).split())


def _meme_nom(a, b) -> bool:
    """
    Noms identiques après normalisation, ou mots de l'un inclus
    dans l'autre.
    """
    if _cle(a) == _cle(b):
        return True

    ta, tb = _tokens(a), _tokens(b)

    return bool(ta) and bool(tb) and (ta <= tb or tb <= ta)


def _ressemblance(a, b) -> float:
    return difflib.SequenceMatcher(
        None,
        _cle(a),
        _cle(b),
    ).ratio()


def _annee(valeur) -> Optional[int]:
    m = re.search(r"(?:19|20)\d{2}", valeur or "")
    return int(m.group()) if m else None


def _libelle(diplome, specialite) -> str:
    if diplome and specialite:
        return f"{diplome} ({specialite})"

    return diplome or specialite or "?"


def _iso(date_str: Optional[str]) -> Optional[str]:
    """
    Convertit JJ/MM/AAAA en AAAA-MM-JJ.
    Les autres formats restent inchangés.
    """
    if not date_str:
        return date_str

    m = re.fullmatch(
        r"\s*(\d{1,2})[/.\\-](\d{1,2})[/.\\-](\d{4})\s*",
        date_str,
    )

    if m:
        try:
            return date(
                int(m.group(3)),
                int(m.group(2)),
                int(m.group(1)),
            ).isoformat()
        except ValueError:
            return date_str

    return date_str


def _nettoyer(valeur):
    """Transforme les placeholders en None."""
    if isinstance(valeur, str):
        if valeur.strip().upper() in VALEURS_VIDES:
            return None

    return valeur


def _masquer(texte: str) -> str:
    """Masque les numéros de CIN dans les logs."""
    return re.sub(
        r"\b[A-Za-z]{1,2}\s?\d{5,8}\b|TEST-CIN-\d+",
        "[N° MASQUÉ]",
        texte or "",
    )


def _cin_expiree(
    cin: InfosCIN,
    aujourdhui: Optional[date] = None,
) -> bool:
    """True si la date d'expiration est lisible et dépassée."""

    try:
        exp = datetime.strptime(
            _iso(cin.date_expiration),
            "%Y-%m-%d",
        ).date()

    except (TypeError, ValueError):
        return False

    return exp < (aujourdhui or date.today())


def _vide(objet: BaseSchema) -> bool:
    """Vérifie si tous les champs du document sont vides."""
    return not any(objet.model_dump().values())


# =============================================================================
# COMPARAISONS EN CODE
# =============================================================================

CHAMPS_CIN = (
    ("nom", "nom"),
    ("prenom", "prénom"),
    ("numero_cin", "numéro"),
    ("date_expiration", "date d'expiration"),
)

CHAMPS_DIPLOME = (
    ("diplome", "type de diplôme"),
    ("nom", "nom du titulaire"),
    ("prenom", "prénom du titulaire"),
    ("etablissement", "établissement"),
    ("date_obtention", "date d'obtention"),
)


def _identite(
    profil: ProfilCandidat,
    nom_doc,
    prenom_doc,
    cle_doc: str,
    texte_doc: str,
) -> list[Incoherence]:

    """Compare le nom et le prénom du CV à ceux d'un document."""

    incoherences = []

    for libelle, valeur_cv, valeur_doc in (
        ("nom", profil.nom, nom_doc),
        ("prénom", profil.prenom, prenom_doc),
    ):

        if valeur_cv and valeur_doc and not _meme_nom(
            valeur_cv,
            valeur_doc,
        ):

            gravite = (
                "faible"
                if _ressemblance(valeur_cv, valeur_doc) >= 0.8
                else "elevee"
            )

            incoherences.append(
                Incoherence(
                    type="identite",
                    gravite=gravite,
                    documents=["cv", cle_doc],
                    description=(
                        f"Le {libelle} est « {valeur_cv} » sur le CV "
                        f"mais « {valeur_doc} » {texte_doc}."
                    ),
                )
            )

    return incoherences


def _croiser_documents(
    diplome: Optional[InfosDiplome],
    cin: Optional[InfosCIN],
) -> list[Incoherence]:

    """Compare directement le diplôme et la CIN."""

    incoherences = []

    if diplome is None or cin is None:
        return incoherences

    for attr, libelle in (
        ("nom", "nom"),
        ("prenom", "prénom"),
    ):

        a = getattr(diplome, attr)
        b = getattr(cin, attr)

        if not a or not b or _cle(a) == _cle(b):
            continue

        ta, tb = _tokens(a), _tokens(b)

        if ta <= tb or tb <= ta:
            gravite = "moyenne"

        elif _ressemblance(a, b) >= 0.8:
            gravite = "faible"

        else:
            gravite = "elevee"

        incoherences.append(
            Incoherence(
                type="identite",
                gravite=gravite,
                documents=["diplome", "cin"],
                description=(
                    f"Le {libelle} est « {a} » sur le diplôme "
                    f"mais « {b} » sur la CIN."
                ),
            )
        )

    return incoherences


def comparer_en_code(
    profil: ProfilCandidat,
    diplome: Optional[InfosDiplome],
    cin: Optional[InfosCIN],
    aujourdhui: Optional[date] = None,
) -> list[Incoherence]:

    """
    Compare le CV au diplôme et à la CIN,
    puis le diplôme à la CIN.
    """

    incoherences = []

    # -----------------------------------------------------------------
    # Vérification CIN
    # -----------------------------------------------------------------

    if cin is not None:

        manque = [
            lib
            for attr, lib in CHAMPS_CIN
            if not getattr(cin, attr, None)
        ]

        if manque:
            incoherences.append(
                Incoherence(
                    type="autre",
                    gravite="moyenne",
                    documents=["cin"],
                    description=(
                        "Information absente ou illisible sur la CIN : "
                        f"{', '.join(manque)}. "
                        "Vérification manuelle recommandée."
                    ),
                )
            )

        if _cin_expiree(cin, aujourdhui):
            incoherences.append(
                Incoherence(
                    type="autre",
                    gravite="elevee",
                    documents=["cin"],
                    description=(
                        "CIN expirée : "
                        f"{cin.date_expiration}."
                    ),
                )
            )

        incoherences += _identite(
            profil,
            cin.nom,
            cin.prenom,
            "cin",
            "sur la CIN",
        )

    # -----------------------------------------------------------------
    # Vérification diplôme
    # -----------------------------------------------------------------

    if diplome is not None:

        manque = [
            lib
            for attr, lib in CHAMPS_DIPLOME
            if not getattr(diplome, attr, None)
        ]

        if manque:
            incoherences.append(
                Incoherence(
                    type="autre",
                    gravite="moyenne",
                    documents=["diplome"],
                    description=(
                        "Information absente ou illisible sur le diplôme : "
                        f"{', '.join(manque)}. "
                        "Vérification manuelle recommandée."
                    ),
                )
            )

        incoherences += _identite(
            profil,
            diplome.nom,
            diplome.prenom,
            "diplome",
            "sur le diplôme",
        )

        niv_dip = (
            _niveau(diplome.diplome)
            or _niveau(diplome.diplome, diplome.specialite)
        )

        if profil.formations and niv_dip is not None:

            niveau_f = lambda f: (
                _niveau(f.diplome)
                or _niveau(f.diplome, f.specialite)
            )

            meme_niveau = [
                f
                for f in profil.formations
                if niveau_f(f) == niv_dip
            ]

            if not meme_niveau:

                f = max(
                    profil.formations,
                    key=lambda f: niveau_f(f) or -1,
                )

                incoherences.append(
                    Incoherence(
                        type="diplome",
                        gravite="elevee",
                        documents=["cv", "diplome"],
                        description=(
                            f"Le CV indique « "
                            f"{_libelle(f.diplome, f.specialite)} » "
                            f"mais le diplôme fourni est « "
                            f"{_libelle(diplome.diplome, diplome.specialite)} »."
                        ),
                    )
                )

            else:

                f = meme_niveau[0]

                a_cv = _annee(f.date_fin)
                a_dip = _annee(diplome.date_obtention)

                if a_cv and a_dip and a_cv != a_dip:
                    incoherences.append(
                        Incoherence(
                            type="date",
                            gravite="moyenne",
                            documents=["cv", "diplome"],
                            description=(
                                f"Année d'obtention : {a_cv} sur le CV, "
                                f"{a_dip} sur le diplôme."
                            ),
                        )
                    )

                if (
                    f.etablissement
                    and diplome.etablissement
                    and _ressemblance(
                        f.etablissement,
                        diplome.etablissement,
                    ) < 0.8
                ):
                    incoherences.append(
                        Incoherence(
                            type="diplome",
                            gravite="moyenne",
                            documents=["cv", "diplome"],
                            description=(
                                f"Établissement : « {f.etablissement} » "
                                f"sur le CV, « {diplome.etablissement} » "
                                "sur le diplôme."
                            ),
                        )
                    )

                if (
                    f.specialite
                    and diplome.specialite
                    and not _meme_nom(
                        f.specialite,
                        diplome.specialite,
                    )
                    and _ressemblance(
                        f.specialite,
                        diplome.specialite,
                    ) < 0.6
                ):
                    incoherences.append(
                        Incoherence(
                            type="diplome",
                            gravite="moyenne",
                            documents=["cv", "diplome"],
                            description=(
                                f"Spécialité : « {f.specialite} » sur le CV, "
                                f"« {diplome.specialite} » sur le diplôme."
                            ),
                        )
                    )

    # -----------------------------------------------------------------
    # Comparaison diplôme / CIN
    # -----------------------------------------------------------------

    incoherences += _croiser_documents(diplome, cin)

    return incoherences


# =============================================================================
# CALCUL DE LA CONFORMITÉ
# =============================================================================

PENALITES = {
    "elevee": 40,
    "moyenne": 20,
    "faible": 10,
}


def calculer_conformite(
    incoherences: list[Incoherence],
) -> tuple[str, int]:

    """
    Score = 100 - pénalités.

    conforme : aucune incohérence ;
    non_conforme : au moins une incohérence élevée ou score < 50 ;
    partiellement_conforme : autres cas.
    """

    score = max(
        0,
        100 - sum(
            PENALITES[i.gravite]
            for i in incoherences
        ),
    )

    if not incoherences:
        return "conforme", score

    if (
        any(i.gravite == "elevee" for i in incoherences)
        or score < 50
    ):
        return "non_conforme", score

    return "partiellement_conforme", score


# =============================================================================
# NORMALISATION
# =============================================================================

def _normaliser(
    extraction: ExtractionDocuments,
) -> ExtractionDocuments:

    """Normalisations déterministes après extraction."""

    cin = extraction.infos_cin
    dip = extraction.infos_diplome

    for infos in (cin, dip):

        for champ in type(infos).model_fields:

            valeur = getattr(infos, champ)

            if isinstance(valeur, str):
                setattr(
                    infos,
                    champ,
                    _nettoyer(valeur.strip()),
                )

    cin.date_naissance = _iso(cin.date_naissance)
    cin.date_expiration = _iso(cin.date_expiration)

    dip.date_obtention = _iso(dip.date_obtention)

    if cin.numero_cin:
        cin.numero_cin = re.sub(
            r"\s",
            "",
            cin.numero_cin,
        ).upper()

    if dip.etablissement:
        dip.etablissement = re.sub(
            r"(?i)(hassan\s)[Il|][Il|]\b",
            r"\1II",
            dip.etablissement,
        )

    return extraction


# =============================================================================
# EXTRACTION DIRECTE AVEC QWEN3-VL
# =============================================================================

def _extraire_document_seul(
    type_doc: str,
    image: Optional[str],
    texte: Optional[str],
    schema_cls: type[BaseSchema],
    llm=None,
    max_essais: int = 3,
) -> BaseSchema:

    """
    Extrait un document directement depuis son image avec Qwen3-VL.

    Si une image est fournie, elle est transmise au modèle.
    Le texte reste accepté pour assurer la compatibilité avec
    les anciens tests.
    """

    cle = (
        "infos_diplome"
        if schema_cls is _SeulDiplome
        else "infos_cin"
    )

    if not image and not (texte and texte.strip()):
        return schema_cls.model_validate({cle: {}})

    images = None

    if image:

        if not Path(image).is_file():
            raise AgentError(
                f"Agent 3 : fichier introuvable pour {type_doc} : {image}"
            )

        images = [str(image)]

    message = f"""
Type de document : {type_doc}

Tu es un système spécialisé dans l'analyse de documents administratifs.

Analyse directement l'image fournie.

Extrais les informations visibles dans le document.
Respecte exactement les noms, prénoms, numéros et dates.

Règles importantes :
- N'invente aucune information.
- Ne déduis pas les informations absentes.
- Si un champ est illisible, retourne null.
- Si un champ est absent, retourne null.
- Respecte les accents lorsqu'ils sont visibles.
- Distingue la date de naissance de la date d'expiration.
- Pour un diplôme, distingue le nom du diplôme de la spécialité.
- Retourne uniquement les champs correspondant au schéma demandé.

{("Texte complémentaire fourni : " + texte) if texte else ""}
"""

    logger.info(
        "Agent 3 : extraction directe de %s avec le modèle vision.",
        type_doc,
    )

    resultat = executer_agent(
        NUMERO_AGENT,
        PROMPT_EXTRACTION_DOCUMENT,
        message,
        schema_cls,
        llm=llm,
        max_essais=max_essais,
        images=images,
    )

    return resultat


# =============================================================================
# FONCTION PRINCIPALE
# =============================================================================

def verifier_documents(
    profil_cv,
    texte_diplome: Optional[str] = None,
    texte_cin: Optional[str] = None,
    image_diplome: Optional[str] = None,
    image_cin: Optional[str] = None,
    contexte: Optional[ContexteCandidature] = None,
    llm=None,
    ocr=None,
    max_essais: int = 3,
    aujourdhui: Optional[date] = None,
) -> VerificationDocuments:

    """
    Vérifie les documents du candidat.

    Les images sont envoyées directement à Qwen3-VL.
    Le paramètre ocr est conservé pour compatibilité avec les anciens
    appels, mais n'est plus utilisé.
    """

    profil = (
        profil_cv
        if isinstance(profil_cv, ProfilCandidat)
        else ProfilCandidat.model_validate(profil_cv)
    )

    ref = (
        f"[candidature {contexte.candidate_id} / offre {contexte.job_id}]"
        if contexte
        else "[candidature ?]"
    )

    # -----------------------------------------------------------------
    # Étape 1 : vérifier la présence des documents
    # -----------------------------------------------------------------

    images = {
        "diplome": image_diplome,
        "cin": image_cin,
    }

    textes = {
        "diplome": texte_diplome,
        "cin": texte_cin,
    }

    manquants = [
        d
        for d in ("diplome", "cin")
        if not images[d] and not (
            textes[d] and textes[d].strip()
        )
    ]

    # Vérification des chemins des images
    for d, chemin in images.items():

        if chemin and not Path(chemin).is_file():
            raise AgentError(
                f"Agent 3 : fichier introuvable pour {d} : {chemin}"
            )

    # -----------------------------------------------------------------
    # Étape 2 : extraction indépendante des documents
    # -----------------------------------------------------------------

    extraction = ExtractionDocuments(
        infos_diplome=InfosDiplome(),
        infos_cin=InfosCIN(),
    )

    if "diplome" not in manquants:

        res_dip = _extraire_document_seul(
            type_doc="diplôme",
            image=image_diplome,
            texte=texte_diplome,
            schema_cls=_SeulDiplome,
            llm=llm,
            max_essais=max_essais,
        )

        extraction.infos_diplome = res_dip.infos_diplome

    if "cin" not in manquants:

        res_cin = _extraire_document_seul(
            type_doc="CIN",
            image=image_cin,
            texte=texte_cin,
            schema_cls=_SeuleCIN,
            llm=llm,
            max_essais=max_essais,
        )

        extraction.infos_cin = res_cin.infos_cin

    # -----------------------------------------------------------------
    # Étape 3 : normalisation
    # -----------------------------------------------------------------

    extraction = _normaliser(extraction)

    infos = {
        "diplome": extraction.infos_diplome,
        "cin": extraction.infos_cin,
    }

    illisibles = []

    for d in ("diplome", "cin"):

        if d in manquants:
            infos[d] = None

        elif _vide(infos[d]):
            illisibles.append(d)
            infos[d] = None

    logger.info(
        "%s Extraction terminée. Documents manquants : %s ; illisibles : %s",
        ref,
        manquants,
        illisibles,
    )

    # -----------------------------------------------------------------
    # Étape 4 : incohérences
    # -----------------------------------------------------------------

    incoherences = []

    for d in manquants:

        incoherences.append(
            Incoherence(
                type="autre",
                gravite="elevee",
                documents=[d],
                description=(
                    f"Document manquant : "
                    f"{d.upper() if d == 'cin' else d}. "
                    "Vérification impossible."
                ),
            )
        )

    for d in illisibles:

        incoherences.append(
            Incoherence(
                type="autre",
                gravite="moyenne",
                documents=[d],
                description=(
                    f"Document illisible : "
                    f"{d.upper() if d == 'cin' else d}. "
                    "Vérification manuelle recommandée."
                ),
            )
        )

    incoherences += comparer_en_code(
        profil,
        infos["diplome"],
        infos["cin"],
        aujourdhui,
    )

    # -----------------------------------------------------------------
    # Étape 5 : score et niveau de conformité
    # -----------------------------------------------------------------

    niveau, score = calculer_conformite(incoherences)

    resume = (
        "Aucune incohérence détectée entre le CV, le diplôme et la CIN."
        if not incoherences
        else (
            f"{len(incoherences)} point(s) à vérifier : "
            + " ; ".join(
                i.description
                for i in incoherences
            )
        )
    )

    logger.info(
        "%s Agent 3 terminé : %s, score de cohérence %d",
        ref,
        niveau,
        score,
    )

    # -----------------------------------------------------------------
    # Étape 6 : résultat
    # -----------------------------------------------------------------

    return VerificationDocuments(
        infos_diplome=infos["diplome"],
        infos_cin=infos["cin"],
        documents_analyses=(
            ["cv"]
            + [
                d
                for d in ("diplome", "cin")
                if infos[d] is not None
            ]
        ),
        documents_manquants=manquants,
        documents_illisibles=illisibles,
        incoherences=incoherences,
        niveau_conformite=niveau,
        score_coherence=score,
        resume=resume,
    )


# =============================================================================
# PROTECTION DES DONNÉES SENSIBLES
# =============================================================================

def sans_donnees_sensibles(
    verification: VerificationDocuments,
) -> VerificationDocuments:

    """
    Retourne une copie sans le numéro de CIN.
    À appeler avant la transmission aux agents 4 et 5.
    """

    if verification.infos_cin is None:
        return verification

    return verification.model_copy(
        update={
            "infos_cin": verification.infos_cin.model_copy(
                update={"numero_cin": None}
            )
        }
    )


# =============================================================================
# EXÉCUTION DIRECTE / TESTS MANUELS
# =============================================================================

if __name__ == "__main__":

    import argparse

    logging.basicConfig(level=logging.INFO)

    ap = argparse.ArgumentParser(
        description="Agent 3 : vérification des documents avec Qwen3-VL"
    )

    ap.add_argument("--diplome")
    ap.add_argument("--cin")
    ap.add_argument("--profil")

    args = ap.parse_args()

    if args.diplome or args.cin:

        from agents.agent3_document_verification.cas_test_agent3 import (
            PROFIL_CV,
        )

        profil = (
            json.loads(
                Path(args.profil).read_text(encoding="utf-8")
            )
            if args.profil
            else PROFIL_CV
        )

        resultat = verifier_documents(
            profil,
            image_diplome=args.diplome,
            image_cin=args.cin,
        )

        print(
            resultat.model_dump_json(indent=2)
        )

    else:

        from agents.agent3_document_verification.cas_test_agent3 import (
            CAS_COHERENT,
            CAS_INCOHERENT,
        )

        for nom, cas in [
            ("COHÉRENT", CAS_COHERENT),
            ("INCOHÉRENT", CAS_INCOHERENT),
        ]:

            print(f"\n=== Cas {nom} ===")

            print(
                verifier_documents(
                    **cas
                ).model_dump_json(indent=2)
            )
