# Voyage-UK

Application web pour organiser un voyage scolaire en Angleterre. Elle doit permettre de collecter
les données des pièces d'identité (anciennes et nouvelles CNI, passeports), de les vérifier, de les
partager entre professeurs de façon chiffrée, puis de remplir les documents d'embarquement et de
douane (manifeste).

Le projet est en phase de **cahier des charges** et de **tests de faisabilité**.

## Contenu

| Dossier | Rôle |
| --- | --- |
| [`test-nuage/`](test-nuage/) | Test d'accès direct au Nuage (apps.education.fr). **Résultat du 29/11/2026 : refusé (CORS)**, en mode compte comme en mode lien de partage. Voir [LISEZMOI](test-nuage/LISEZMOI.md). |
| [`test-relais/`](test-relais/) | Test du relais Google Apps Script : Drive chiffré + Google Sheet, sans compte Google pour les profs. **Résultat du 29/11/2026 : faisable** (environ 2 s par opération). Voir [LISEZMOI](test-relais/LISEZMOI.md). |
| [`test-lecture/`](test-lecture/) | Test de lecture des pièces d'identité (MRZ + texte imprimé) par photo ou caméra, entièrement sur l'appareil. Voir [LISEZMOI](test-lecture/LISEZMOI.md). |

Pages de test en ligne :
- https://mywaynator.github.io/Voyage-UK/test-nuage/
- https://mywaynator.github.io/Voyage-UK/test-relais/
- https://mywaynator.github.io/Voyage-UK/test-lecture/

## Règle importante

Ce dépôt est **public**. Il ne doit jamais contenir de mot de passe, de clé, d'identifiant ni de
donnée d'élève, même fictive au point d'être réaliste.
