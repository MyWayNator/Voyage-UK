# Voyage-UK

Application web pour organiser un voyage scolaire en Angleterre. Elle doit permettre de collecter
les données des pièces d'identité (anciennes et nouvelles CNI, passeports), de les vérifier, de les
partager entre professeurs de façon chiffrée, puis de remplir les documents d'embarquement et de
douane (manifeste).

La **version 1 de l'appli de collecte** est dans [`app/`](app/) ; les autres dossiers sont les tests de faisabilité.

## Contenu

| Dossier | Rôle |
| --- | --- |
| [`app/`](app/) | **Appli de collecte, version 1** : comptes des profs, données chiffrées, import Pronote, dossiers, dépôt par élève et en lot, contrôles, sauvegarde. Relais : [`app/relais/Code.gs`](app/relais/Code.gs). Mise en service : [LISEZMOI](app/LISEZMOI.md). |
| [`test-nuage/`](test-nuage/) | Test d'accès direct au Nuage (apps.education.fr). **Résultat du 29/11/2026 : refusé (CORS)**, en mode compte comme en mode lien de partage. Voir [LISEZMOI](test-nuage/LISEZMOI.md). |
| [`test-relais/`](test-relais/) | Test du relais Google Apps Script : Drive chiffré + Google Sheet, sans compte Google pour les profs. **Résultat du 29/11/2026 : faisable** (environ 2 s par opération). Voir [LISEZMOI](test-relais/LISEZMOI.md). |
| [`test-lecture/`](test-lecture/) | Version 1 de la lecture des pièces (moteur Tesseract). Remplacée par la v2 après les essais du 29/11/2026. |
| [`test-lecture-v4/`](test-lecture-v4/) | **Version 4** : v3 + extrait de la pièce sous le nom et les prénoms, vignettes entières, rapprochement recto/verso indépendant de l'ordre (preuves), sens déduit du texte, progression, rappel de confidentialité, bouton « Prendre une photo ». Voir [LISEZMOI](test-lecture-v4/LISEZMOI.md). |
| [`test-lecture-v3/`](test-lecture-v3/) | **Version 3** : MRZ (fastmrz) + texte imprimé (PP-OCR v6) rapprochés champ par champ ; photos, PDF multipages, caméra ; photocopies acceptées. Voir [LISEZMOI](test-lecture-v3/LISEZMOI.md). |
| [`test-lecture-v2/`](test-lecture-v2/) | **Version 2** : lecture des MRZ par fastmrz porté dans le navigateur (repérage + réseau de neurones spécialisé), entièrement sur l'appareil. Voir [LISEZMOI](test-lecture-v2/LISEZMOI.md). |

Appli : https://mywaynator.github.io/Voyage-UK/app/

Pages de test en ligne :
- https://mywaynator.github.io/Voyage-UK/test-nuage/
- https://mywaynator.github.io/Voyage-UK/test-relais/
- https://mywaynator.github.io/Voyage-UK/test-lecture-v4/
- https://mywaynator.github.io/Voyage-UK/test-lecture-v3/
- https://mywaynator.github.io/Voyage-UK/test-lecture-v2/

## Règle importante

Ce dépôt est **public**. Il ne doit jamais contenir de mot de passe, de clé, d'identifiant ni de
donnée d'élève, même fictive au point d'être réaliste.
