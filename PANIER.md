# Panier — modifications à regrouper

Propositions de modifications de l'appli, mises de côté pour une mise à jour groupée.
Rien de ce panier n'est codé tant que la mise à jour n'est pas lancée (« vide le panier »).

| N° | Ajoutée le | Modification | Détail |
| --- | --- | --- | --- |
| 1 | 03/12/2026 | Suppression définitive d'un dossier, réservée aux administrateurs | Pour un dossier créé par erreur ou pour une démonstration. Double confirmation (nom à retaper). Aujourd'hui, un dossier qui contient une pièce ne peut être que désisté. |
| 2 | 03/12/2026 | Pièce d'un parent arrivée seule : proposer l'enfant | L'appli propose l'enfant dont l'AST retenue nomme ce parent comme signataire ; à défaut, les élèves qui portent le même nom de famille. Le prof confirme. |
| 3 | 03/12/2026 | Saisie de l'AST depuis le dossier de l'élève, imprimée ou manuscrite | Uniquement depuis le dossier de l'élève (rattachement sûr). L'appli reconnaît si l'AST est **imprimée** (remplie en ligne) ou **manuscrite**. Imprimée : lecture des champs du Cerfa 15646, comparaison avec les pièces déjà fournies (enfant, parent signataire), code vert / orange / rouge, le prof vérifie et valide. Manuscrite : bascule vers la saisie manuelle, préremplie d'après les pièces déjà saisies (enfant, signataire lu par la MRZ de sa pièce). **Il faut une ou deux AST remplies en ligne avec des données fictives** pour régler la lecture. |
| 4 | 03/12/2026 | Champ « Responsable du voyage » dans les réglages | Choisi parmi les comptes (ex. le second administrateur). Servira pour le formulaire Home Office (chef de groupe) et la liste Irish Ferries (contact). |
| 5 | 03/12/2026 | Indicateur de l'utilisateur connecté dans l'en-tête | Affiche la personne qui utilise l'appareil (pas les collègues connectés en direct : écarté). Prénom + pastille ronde dans le bandeau : initiales sur une couleur choisie par l'utilisateur (couleur automatique par défaut), ou photo importée par l'utilisateur lui-même (recadrée en carré, réduite à ~96 px, quelques Ko). Réglage dans Réglages > Mon compte. Stockée chiffrée avec les autres données (aucun dossier Drive supplémentaire). |

## Écartées (pour mémoire)

| Idée | Raison |
| --- | --- |
| Signatures de l'AST et de la pièce du parent côte à côte | Les profs ont les documents originaux en main ; les photos n'étant pas conservées, la comparaison serait impossible quand les documents arrivent séparément. Alourdirait l'appli pour rien. |
| Documents enchaînés en dépôt en lot (rattachés à l'élève de la dernière pièce identifiée) | Contraire aux usages : seuls les documents clairement identifiés (MRZ, nom lu) sont rattachés automatiquement ; les AST se saisissent depuis le dossier de l'élève. Un scan global de vérification générerait surtout du travail de contrôle. |
| Afficher en direct les collègues connectés | Le relais ne prévient pas les appareils : il faudrait que chaque appareil signale sa présence chaque minute (trafic et écritures Drive). Bénéfice faible, les modifications simultanées étant déjà protégées. |
