# Agent 3 : Vérification des documents

**Responsable : Oumaima KOURCHTE**

| | |
|---|---|
| **Entrée** | Profil du CV (Agent 2) + diplôme et CIN (images ou texte) |
| **Sortie** | `VerificationDocuments` (voir `agents/common/schemas.py`) |
| **Contenu de la sortie** | Informations extraites du diplôme et de la CIN, liste des incohérences, niveau de conformité, score de cohérence (sur 100). |
| **Modèle** | `qwen3-vl:8b` (vision) via Ollama — voir `.env.example` et `agents/common/llm_local.py` |

## Principe
1. **Extraction multimodale directe** : les images du diplôme et de la CIN sont envoyées directement à **Qwen3-VL** (modèle vision), qui extrait les champs structurés.
2. **Normalisation déterministe** : le code nettoie les valeurs (dates ISO, numéro de CIN, établissement, placeholders → `null`).
3. **Comparaison en Python** : le code compare les informations extraites avec le profil du CV et croise diplôme ↔ CIN (identité, niveau de diplôme, année, établissement, spécialité, validité de la CIN, champs manquants).
4. **Score** : le code calcule le score de cohérence (`100 - pénalités`) et le niveau de conformité (`conforme` / `partiellement_conforme` / `non_conforme`).
5. **Confidentialité** : le numéro de CIN est une donnée sensible — masqué dans les journaux et retiré avant les Agents 4 et 5 (`sans_donnees_sensibles`).

> **Note OCR** : Tesseract a été testé en début de projet (`ocr_tesseract.py`, `test_ocr_tesseract.py`) mais **n'est plus utilisé dans le pipeline final**. L'extraction est désormais réalisée directement par le modèle vision Qwen3-VL.

## Fichiers du dossier
- `agent3.py` — implémentation de l'agent (pipeline final)
- `prompts_agent3.py` — prompts d'extraction (diplôme / CIN)
- `ocr_tesseract.py` — OCR Tesseract (**testé, non utilisé dans le pipeline final**)
- `test_ocr_tesseract.py` — tests OCR (exploratoires)
- `cas_test_agent3.py` — jeux de tests (cas cohérent / incohérent)
- `test_agent3.py` — tests de l'agent
- `agent3_prototype.py` — prototype initial (extraction depuis texte OCR)

## État
- [x] Prompt et prototype validés avec le vrai modèle
- [x] Agent complet (extraction directe Qwen3-VL)
- [x] Tests
- [x] Intégré à l'orchestrateur
