# Panier — modifications à regrouper

Propositions de modifications de l'appli, mises de côté pour une mise à jour groupée.
Rien de ce panier n'est codé tant que la mise à jour n'est pas lancée (« vide le panier »).

| N° | Ajoutée le | Modification | Détail |
| --- | --- | --- | --- |
| 1 | 04/12/2026 | Vérification des dossiers : écran pour ordinateur et exports PDF | **Écran « Vérification »** (onglet Élèves, pensé pour grand écran ; simple liste sur téléphone) : une ligne par voyageur (élèves et adultes, désistés exclus) avec nom et prénoms tels qu'écrits sur la pièce, classe, type de pièce, numéro, expiration, AST (signataire, fin), pièce du parent, livret, CEAM, autres documents, état ; filtre par classe, tri par colonne, filtre « non vérifiés ». **Ordre** : bouton pour basculer entre « par classe puis alphabétique » (par défaut) et « alphabétique », appliqué à l'écran et aux PDF. **Vérification** : tout prof peut valider la vérification d'un dossier, même déjà vérifié ; la dernière est retenue (qui, quand) et le nombre de vérifications est affiché ; si une pièce du dossier change après la dernière vérification, le dossier repasse « à revérifier ». Compteur des dossiers à vérifier sur l'Accueil. **PDF 1 (prioritaire) : tableau récapitulatif** A4 paysage, une ligne par voyageur, regroupés par classe (ou alphabétique selon le bouton), case à cocher à la main en bout de ligne. **PDF 2 : fiche de contrôle par voyageur**, une page chacune : pièce retenue, AST, pièce du parent, livret, CEAM, autres documents, autres pièces reçues (non retenues), alertes ; case ☐ par bloc et « Vérifié par ____ le ____ ». Pied de page « Document de contrôle interne — à détruire après le voyage » ; numéros complets (pour comparer avec les photocopies) ; filigrane en mode démonstration. |

## En réserve (à discuter avec les collègues)

| Idée | Détail |
| --- | --- |
| Liste d'appel pour l'embarquement (PDF) | Par bus ou par groupe : nom, classe, type de pièce à présenter, 4 derniers chiffres du numéro seulement ; case à cocher pour vérifier avant la frontière que chaque élève a la bonne pièce en main. |

## Chantiers (plus lourds qu'un élément du panier)

| Chantier | Détail |
| --- | --- |
| Documents officiels dans l'appli | Formulaire Home Office et tableur Irish Ferries (prototype dans outils/test-documents). |
| Autres modèles de formulaires | Prise en charge d'un autre transporteur ou d'un autre formulaire : modèle importé, correspondance des champs réglable. |
| Modules V2 | Familles d'accueil, groupes des profs, fiche pratique, collecte des téléphones, cabines. |

## Écartées (pour mémoire)

| Idée | Raison |
| --- | --- |
| Signatures de l'AST et de la pièce du parent côte à côte | Les profs ont les documents originaux en main ; les photos n'étant pas conservées, la comparaison serait impossible quand les documents arrivent séparément. Alourdirait l'appli pour rien. |
| Documents enchaînés en dépôt en lot (rattachés à l'élève de la dernière pièce identifiée) | Contraire aux usages : seuls les documents clairement identifiés (MRZ, nom lu) sont rattachés automatiquement ; les AST se saisissent depuis le dossier de l'élève. Un scan global de vérification générerait surtout du travail de contrôle. |
| Afficher en direct les collègues connectés | Le relais ne prévient pas les appareils : il faudrait que chaque appareil signale sa présence chaque minute (trafic et écritures Drive). Bénéfice faible, les modifications simultanées étant déjà protégées. |
| Suivi des paiements du voyage | Non géré par les profs organisateurs. |

## Fait

### Mise à jour du 04/12/2026

| N° | Ajoutée le | Modification | Détail |
| --- | --- | --- | --- |
| 1 | 04/12/2026 | Reproduire exactement ce qui est écrit sur la pièce : casse, ponctuation, espaces | **Principe : ce qui est écrit sur la carte est exactement ce qui figure dans l'appli et sur nos documents.** Casse : le moteur mélange parfois majuscules et minuscules dans un mot (« LE GALL-PÉRÈs », « ANAïS ») ; correction mot par mot d'après le document (mot en majuscules → tout en majuscules, accents compris ; « Zoé » reste « Zoé »). Ponctuation et espaces : garder virgules, tirets, apostrophes et espaces à leur place, comme imprimés (« Zoé, Anaïs » et non « Zoé,Anaïs » ; « LE GALL-PÉRÈS » ; « N'DIAYE ») ; retirer seulement les points de remplissage des formulaires. L'appli ne transforme plus rien à l'enregistrement (plus de mise en majuscules forcée du nom). Si un document officiel impose un autre format, la transformation se fait seulement à sa fabrication et elle est signalée. Vaut pour les pièces d'identité, l'AST imprimée et la CEAM. |
| 2 | 04/12/2026 | Dates en chiffres sur Apple (iPhone, iPad) | Sur Safari, le sélecteur de date natif affiche la date en toutes lettres (« 4 déc. 2026 »). Remplacer tous les champs de date par une saisie numérique jj/mm/aaaa : clavier numérique, barres obliques ajoutées automatiquement, contrôle de la date, même affichage sur tous les appareils. |
| 3 | 04/12/2026 | Aide intégrée (couches 1 et 2) | **Dans chaque écran** : bouton « ? » qui ouvre un court encadré (à quoi sert l'écran, 2-3 gestes, le piège à éviter) ; « Que faire ? » sur chaque alerte du bilan (pourquoi, quoi faire). **Page « Je veux… »** (bouton Aide du bandeau) : situations réelles en 3 à 5 étapes avec bouton « Y aller », lexique (AST, CEAM, MRZ, ETA, pièce retenue, désisté, annuaire) et sens des points de couleur. Panneau plein écran sur téléphone, sur le côté sur ordinateur. Pas de « premiers pas », de visite guidée ni d'aide-mémoire PDF. |
| 4 | 04/12/2026 | Navigation réorganisée par tâche | **Quatre onglets** + bouton Aide : **Accueil** (court : 3 grands boutons « Un élève m'apporte des documents » → recherche → fiche, « Nouvel élève : photographier sa pièce », « Déposer un PDF de photocopies » ; alertes du moment ; état en un coup d'œil vers la liste filtrée) ; **Élèves** (liste des voyageurs avec recherche et filtres, fiche ; sous-onglet **Inscriptions** = l'actuel « Classes ») ; **Courriers & docs** (pièce à emporter, relance, documents officiels) ; **Réglages** (le voyage ; ce qu'on demande : autres documents, échéancier ; comptes ; mon compte ; sauvegarde et fin). **Fiche réorganisée** : en haut nom, état et ce qui manque (avec « Que faire ? »), puis photo/import, puis une rubrique par document repliée si complète (ligne verte) et ouverte si incomplète, en bas suivi puis administration repliés. **Téléphone** : onglets en bas de l'écran, bandeau réduit à la pastille (menu : mon compte, actualiser, se déconnecter). **Ordinateur** : onglets en haut, liste des élèves à côté de la fiche. Aucun changement de données ni du relais. |

### Mise à jour du 03/12/2026

| N° | Ajoutée le | Modification | Détail |
| --- | --- | --- | --- |
| 1 | 03/12/2026 | Suppression définitive d'un dossier, réservée aux administrateurs | Pour un dossier créé par erreur ou pour une démonstration. Double confirmation (nom à retaper). Aujourd'hui, un dossier qui contient une pièce ne peut être que désisté. |
| 2 | 03/12/2026 | Pièce d'un parent arrivée seule : proposer l'enfant | L'appli propose l'enfant dont l'AST retenue nomme ce parent comme signataire ; à défaut, les élèves qui portent le même nom de famille. Le prof confirme. |
| 3 | 03/12/2026 | Saisie de l'AST depuis le dossier de l'élève, imprimée ou manuscrite | Uniquement depuis le dossier de l'élève (rattachement sûr). L'appli reconnaît si l'AST est **imprimée** (remplie en ligne) ou **manuscrite**. Imprimée : lecture des champs du Cerfa 15646, comparaison avec les pièces déjà fournies (enfant, parent signataire), code vert / orange / rouge, le prof vérifie et valide. Manuscrite : bascule vers la saisie manuelle, préremplie d'après les pièces déjà saisies (enfant, signataire lu par la MRZ de sa pièce). **Il faut une ou deux AST remplies en ligne avec des données fictives** pour régler la lecture. |
| 4 | 03/12/2026 | Champ « Responsable du voyage » dans les réglages | Choisi parmi les comptes (ex. le second administrateur). Servira pour le formulaire Home Office (chef de groupe) et la liste Irish Ferries (contact). |
| 5 | 03/12/2026 | Indicateur de l'utilisateur connecté dans l'en-tête | Affiche la personne qui utilise l'appareil (pas les collègues connectés en direct : écarté). Prénom + pastille ronde dans le bandeau : initiales sur une couleur choisie par l'utilisateur (couleur automatique par défaut), ou photo importée par l'utilisateur lui-même (recadrée en carré, réduite à ~96 px, quelques Ko). Réglage dans Réglages > Mon compte. Stockée chiffrée avec les autres données (aucun dossier Drive supplémentaire). |
| 6 | 03/12/2026 | Courrier de relance aux familles (PDF) | Deuxième modèle du publipostage : « Il manque au dossier de votre enfant : … » d'après le bilan de chaque dossier incomplet. Pour tous les dossiers incomplets, une classe ou un élève. Texte modifiable. |
| 7 | 03/12/2026 | Échéancier sur le tableau de bord | Liste d'échéances réglable : on en ajoute, on coche celles qui s'affichent. Compte à rebours, alerte orange puis rouge à l'approche. Modèles proposés (fin de collecte, liste Irish Ferries J-7, formulaire Home Office, ETA des profs), dates calculées à partir du départ et modifiables. |
| 8 | 03/12/2026 | Autres documents à fournir (case « reçu ») | Liste réglable des documents de l'établissement (fiche sanitaire, droit à l'image, règlement…) : seulement « reçu le … par … », aucun contenu enregistré. Apparaissent dans le bilan et dans le courrier de relance. |
| 9 | 03/12/2026 | Carte européenne d'assurance maladie (CEAM) : lecture par photo et saisie manuelle | Photo depuis le dossier de l'élève : lecture des cases imprimées du modèle européen (3 nom, 4 prénoms, 5 date de naissance, 9 date d'expiration). Comparaison avec la pièce d'identité retenue (vert si concordance, orange si doute), date d'expiration contrôlée jusqu'au retour ; le prof vérifie et valide. Saisie manuelle possible, comme pour les autres pièces (et pour le certificat provisoire de remplacement, CPR). **Rien d'autre n'est enregistré** : ni numéro de sécurité sociale (case 6), ni numéro d'organisme (case 7), ni numéro de carte (case 8). Gardé : « reçue », date d'expiration, concordance avec la pièce, qui a validé et quand. Plusieurs CEAM : même principe que les autres pièces (une retenue). Dans le bilan et la relance. Premiers réglages sur une CEAM fictive ; une ou deux vraies photos aux numéros masqués aideraient. |
| 10 | 03/12/2026 | Rappel de sauvegarde | Si aucune sauvegarde chiffrée n'a été téléchargée depuis 7 jours, alerte aux administrateurs. |
| 11 | 03/12/2026 | Rester connecté sur son appareil personnel | Option par appareil : clé gardée sur l'appareil sous forme non exportable, 8 h au plus. À n'activer que sur un appareil personnel. |
| 12 | 03/12/2026 | Mode démonstration intégré | Bouton « Essayer avec des données fictives » sur l'écran de connexion. L'appli tourne entièrement dans le navigateur avec un faux relais et une cinquantaine de dossiers fictifs (pièces multiples, AST refaite, désistement, alertes, courrier…). Rien n'est envoyé chez Google, les vraies données ne sont jamais touchées, recharger la page remet tout à zéro. **Repères visuels (proposition)** : bandeau fixe à rayures en haut « MODE DÉMONSTRATION — données fictives, rien n'est enregistré » avec bouton « Quitter » ; couleur d'accent différente pour toute l'appli ; onglet du navigateur préfixé « [DÉMO] » ; filigrane « DÉMONSTRATION » en travers de chaque page des PDF produits. |
