# Voyage-UK

Application web pour organiser un voyage scolaire en Angleterre. Elle doit permettre de collecter
les données des pièces d'identité (anciennes et nouvelles CNI, passeports), de les vérifier, de les
partager entre professeurs de façon chiffrée, puis de remplir les documents d'embarquement et de
douane (manifeste).

L'appli de préparation, **Embarquement**, est dans [`app/`](app/). L'appli de terrain, **Carnet de route**, est dans [`carnet-de-route/`](carnet-de-route/).

## Contenu

| Dossier | Rôle |
| --- | --- |
| [`app/`](app/) | **Embarquement** : comptes des profs, données chiffrées, imports (listes Pronote, fiches de l'ENT, trombinoscopes), inscriptions, santé et repas, téléphones, dossiers, lecture des pièces, AST et CEAM, contrôles, vérification, courriers et listes PDF, aide intégrée, mode démonstration. Relais : [`app/relais/Code.gs`](app/relais/Code.gs). Mise en service : [LISEZMOI](app/LISEZMOI.md). |
| [`carnet-de-route/`](carnet-de-route/) | **Carnet de route** : l'appli des adultes pendant le voyage (téléphone, sans réseau) : élèves, fiche élève, familles d'accueil, répartition du logement et des groupes des adultes. Lit les données d'Embarquement. Mode d'emploi : [LISEZMOI](carnet-de-route/LISEZMOI.md). |
| [`outils/test-documents/`](outils/test-documents/) | Prototype de remplissage des documents officiels (Home Office, Irish Ferries) sur données fictives. |
| [`outils/trombinoscope/`](outils/trombinoscope/) | Diagnostic du trombinoscope en PDF : vérifie, sur l'appareil, que chaque photo et le nom de l'élève peuvent être extraits ; bilan anonymisé (aucune photo ni aucun nom). |
| [`outils/fiches-ent/`](outils/fiches-ent/) | Diagnostic des fiches élèves de l'ENT en PDF (responsables et coordonnées) : lu sur l'appareil ; bilan où seuls les intitulés restent en clair (noms, adresses, numéros et courriels masqués). |
| [`PANIER.md`](PANIER.md) | Les modifications demandées, regroupées par mises à jour. |

Embarquement : https://mywaynator.github.io/Voyage-UK/app/
Carnet de route : https://mywaynator.github.io/Voyage-UK/carnet-de-route/

Les pages de test de faisabilité (Nuage, relais, lecture v1 à v4) ont été retirées de la publication le 11/12/2026.
Elles restent dans l'historique du dépôt, sur la branche `archive-pages-de-test`.

## Règle importante

Ce dépôt est **public**. Il ne doit jamais contenir de mot de passe, de clé, d'identifiant ni de
donnée d'élève, même fictive au point d'être réaliste.
