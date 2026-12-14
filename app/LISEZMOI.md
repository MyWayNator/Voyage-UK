# Embarquement — appli de préparation du voyage (version 1)

Appli des profs pour préparer le voyage avant le départ : dossiers, pièces, imports. Le **Carnet de route** ([`carnet-de-route/`](../carnet-de-route/LISEZMOI.md)), pour le terrain, lit les mêmes données.

Adresse : https://mywaynator.github.io/Voyage-UK/app/

Ce que fait cette version :
- comptes des profs (administrateurs et profs), avec un mot de passe provisoire à changer à la première connexion ;
- données chiffrées sur l'appareil avant tout envoi : le relais Google ne stocke que des fichiers illisibles ;
- **annuaire des classes** importé de Pronote (un fichier pour toutes les classes ou une classe à la fois, sans doublon ; seuls Nom, Prénom, Né(e) le et Classe sont gardés). Ce n'est pas la liste des voyageurs : il sert à retrouver la classe et à inscrire ;
- **fiches de l'ENT** (PDF, une fiche par élève) : import des responsables légaux avec leur portable et le téléphone du domicile, convertis au format international (+33) ; pas de numéro professionnel, ni courriel ni adresse ; rattachés aux élèves de l'annuaire (nom, prénom, date de naissance), élèves absents ajoutés ; lien mère / père proposé d'après la civilité ; affichés dans le dossier de l'élève, numéros cliquables ; gardés chiffrés dans l'annuaire (partagés avec le futur Carnet de route) ; « Retirer les non-inscrits » (téléphones et photos) une fois la liste des voyageurs arrêtée ;
- **onglet Imports** (Élèves → Imports) : une seule zone pour tout ce qui s'importe : copier-coller de la liste Pronote, ou fichiers choisis ou glissés (plusieurs d'un coup), reconnus seuls (liste de classe, fiches de l'ENT, trombinoscope ; sinon « non reconnu », rien n'est enregistré) ; une carte par import avec son état ; familles d'accueil à venir ;
- **trombinoscopes** (PDF de Pronote) : photos lues sur l'appareil, rattachées aux élèves de l'annuaire, vérifiées à l'écran puis gardées en vignettes chiffrées (fichier « photos » du relais) ; le PDF n'est ni envoyé ni conservé ; photo dans le dossier, 📷 dans l'annuaire ;
- **santé et repas** dans le dossier de l'élève : PAI et traitement, allergie alimentaire, régime (aucun, sans porc, sans viande ; jamais de religion), éléments supplémentaires à cocher réglables (Réglages → Santé et repas) ; pastilles sous le nom ;
- **téléphones et remarques** : responsables importés de l'ENT ou saisis à la main, corrigeables ; téléphone de l'élève ; remarques ; numéros convertis au format international (+33, +44), numéro illisible refusé ;
- **case « inscrit »** (Élèves → Inscriptions) dans l'annuaire : cocher crée le dossier (nom de Pronote provisoire) ; décocher un élève qui a des pièces demande confirmation de son désistement ; le dossier est conservé et l'élève peut être réintégré ;
- **la pièce d'identité fait foi** : une fois validée, son nom remplace celui de Pronote ;
- **nouvel élève par sa pièce** : le dossier est créé d'après la pièce, la classe retrouvée dans l'annuaire (même date de naissance, nom proche), puis le prof confirme ;
- dossier de chaque élève et de chaque adulte : pièce d'identité, AST, pièce du parent signataire, livret de famille, ETA des adultes, documents à refaire, notes, historique ;
- dépôt par élève (photo ou import) et dépôt en lot (PDF de photocopies), avec lecture de la MRZ et du texte imprimé ;
- contrôles : validité jusqu'au retour, pièce du parent (française périmée de moins de 5 ans : orange), concordance des noms, livret exigé si le parent ne porte pas exactement le nom de l'enfant ;
- **plusieurs pièces d'une même sorte** (CNI et passeport, AST refaite, pièces des deux parents) : toutes sont gardées, une seule est « retenue ». À l'arrivée d'une deuxième pièce, l'appli montre les deux côte à côte et propose laquelle retenir : la pièce valable pendant tout le voyage, puis le passeport ; pour l'AST, la plus récente signée et valable ; pour le parent, celle du signataire de l'AST. Le prof décide et peut changer d'avis ensuite. La même pièce photographiée deux fois (même numéro) ne fait que compléter les champs vides ;
- **pièce invalidée** (perte, vol, erreur) : elle reste visible, mais ne peut plus être retenue ;
- **alertes** : double nationalité, pièce hors Union européenne, ETA d'un adulte à refaire après un nouveau passeport ;
- **formulaire Home Office** (Courriers & docs) : rempli avec les pièces retenues (noms tels qu'écrits, nationalités en français, sections A, B, C et D, second formulaire au-delà de 32 élèves par section, adultes répétés) ; le formulaire officiel (PDF de gov.uk, version 12/2023) est choisi par l'utilisateur et gardé sur l'appareil, jamais dans le dépôt ; rien n'est envoyé ; date, signature et cachet à la main ;
- **documents officiels envoyés** : on note la date de chaque envoi, et l'appli signale tout dossier dont la pièce retenue a changé depuis ;
- **courrier aux familles (PDF)** : une page par élève avec la pièce à emporter et la liste des autres pièces reçues ; texte modifiable dans l'appli ;
- **AST lue depuis le dossier de l'élève** : remplie en ligne, elle est lue et comparée aux pièces (enfant, parent signataire) ; manuscrite, elle est reconnue comme telle et le formulaire est prérempli d'après les pièces déjà saisies ;
- **CEAM** lue par photo (nom, prénoms, date de naissance, expiration, comparés à la pièce d'identité) ou saisie à la main ; aucun numéro n'est gardé ;
- **pièce d'un parent arrivée seule** : l'appli propose l'enfant dont l'AST nomme ce parent, à défaut un élève du même nom ;
- **autres documents demandés** (fiche sanitaire, droit à l'image…) : liste réglable, simple case « reçu » ;
- **échéancier** réglable sur le tableau de bord (jours avant le départ ou date fixe, alertes orange puis rouge) ;
- **courrier de relance** aux familles (PDF) : la liste de ce qui manque, formulée pour les familles ;
- **responsable du voyage**, **pastille** de l'utilisateur dans le bandeau (initiales et couleur, ou photo) ;
- **rappel de sauvegarde** aux administrateurs après 7 jours sans sauvegarde ;
- **rester connecté 8 h** sur un appareil personnel (le mot de passe est redemandé pour créer ou réinitialiser un compte) ;
- **suppression définitive** d'un dossier, réservée aux administrateurs, nom à retaper ;
- **mode démonstration** : bouton sur l'écran de connexion, voyage fictif complet dans le navigateur, rien n'est envoyé ; bandeau à rayures, couleur violette, onglet « [DÉMO] », filigrane sur les PDF ;
- **texte fidèle à la pièce** : casse, accents, tirets, virgules et espaces reproduits tels qu'écrits (défauts de lecture corrigés, aucune mise en majuscules forcée) ;
- **dates en chiffres** (jj/mm/aaaa) sur tous les appareils, iPhone compris ;
- **navigation en quatre onglets** : Accueil, Élèves (Voyageurs, Imports, Inscriptions, Vérification), Courriers & docs, Réglages ; sur téléphone en bas de l'écran ; sur ordinateur, liste des élèves à côté de la fiche ;
- **fiche réorganisée** : ce qui manque en haut, rubriques complètes repliées ;
- **aide intégrée** : « ? » sur chaque écran, « Que faire ? » sur chaque alerte, page « Je veux… » (textes dans `js/aide.js`) ;
- **pièces de la famille** dans le dossier de l'élève : élève, père, mère, autre responsable ; une carte au nom et prénom de l'élève est la sienne, une autre va dans « père » ou « mère » d'après le sexe indiqué ; le signataire de l'AST est retrouvé parmi eux ;
- **vérification des dossiers** (onglet Élèves → Vérification) : une ligne par voyageur, bouton « Vérifié » (dernière vérification retenue, nombre compté, « à revérifier » si le dossier change), tableau récapitulatif et fiches de contrôle en PDF ;
- **liste des élèves en PDF** (une page, par classe, numérotée, état des dossiers en option) ;
- **diagnostic de lecture anonymisé** sur chaque carte de lecture, pour régler la lecture sur de vrais documents ;
- **dix chartes graphiques** (couleurs et logo), chacune en mode clair et sombre : la charte Neutre par défaut, chaque prof choisit la sienne dans Réglages → Mon compte, retenue dans son compte ; mode « Comme l'appareil », « Clair » ou « Sombre » ; états doublés des symboles ✓ ! ✕ ; logos dans `img/chartes/` ;
- tableau de bord des pièces manquantes ;
- sauvegarde chiffrée, restauration, effacement de fin de voyage.

Rien n'est validé automatiquement : chaque pièce lue est vérifiée puis validée par un prof. Les photos ne sont jamais enregistrées.

## Mise en service (une seule fois, par l'administrateur 1)

### 1. Préparer son compte
1. Ouvrir l'appli, cliquer « préparer le premier compte administrateur ».
2. Choisir un identifiant (ex. `jdupont`) et un mot de passe de 12 caractères au moins.
3. Copier le bloc `PREMIER_ADMIN` affiché. Il ne contient qu'une empreinte : le mot de passe n'apparaît nulle part.

### 2. Créer le relais Google (compte personnel)
1. Sur https://script.google.com : « Nouveau projet », nommé par exemple « Relais Voyage-UK ».
2. Remplacer tout le contenu de `Code.gs` par celui du fichier `app/relais/Code.gs` de ce dépôt.
3. Remplacer les deux lignes `COLLER_ICI_…` par le bloc copié à l'étape 1. Enregistrer.
4. Choisir la fonction `installer` dans la liste, cliquer « Exécuter », accepter les autorisations (accès à Drive). Tout est regroupé dans un seul dossier du Drive :
   ```
   Voyage UK (appli)/
     ├─ Relais Voyage-UK     (le script)
     ├─ Données chiffrées    (fichiers de l'appli, illisibles sans mot de passe)
     └─ Anciens essais       (restes des tests du relais, s'il y en a : déplacés, pas supprimés)
   ```
   Relais déjà installé avec une version précédente : coller le nouveau `Code.gs` (en gardant son bloc `PREMIER_ADMIN`), enregistrer, puis exécuter une fois la fonction `ranger`. Rien n'est perdu : le dossier des données garde son identité, l'adresse du relais ne change pas.
5. « Déployer » → « Nouveau déploiement » → type « Application Web » : exécuter en tant que « Moi », accès « Tout le monde ». Copier l'adresse qui finit par `/exec`.

L'accès « Tout le monde » est nécessaire pour que l'appli puisse joindre le relais ; le relais refuse toute demande sans jeton valide.

### 3. Première connexion
1. Dans l'appli : coller l'adresse du relais, saisir l'identifiant et le mot de passe.
2. L'écran « Créer le voyage » s'ouvre : nom, établissement, dates. La clé de chiffrement du voyage est créée sur l'appareil.
3. Réglages → « Ajouter un compte » pour le second administrateur (rôle Administrateur) puis pour les collègues. L'appli affiche un lien, l'identifiant et un mot de passe provisoire à transmettre de vive voix ou par un canal sûr.

### Mettre à jour le relais
Pour remplacer `Code.gs` par une version plus récente, garder son propre bloc `PREMIER_ADMIN`, puis « Déployer » → « Gérer les déploiements » → modifier (crayon) → Version : « Nouvelle version » → « Déployer ». L'adresse ne change pas.

**Mise à jour du 14/12/2026 (Carnet de route)** : `Code.gs` change davantage (fichier « repartition », demandes « versions » et « lire ») : remplacer **tout** le fichier par la nouvelle version, puis recoller ses deux lignes du bloc `PREMIER_ADMIN`, enregistrer et redéployer comme ci-dessus. Détail : [Carnet de route, LISEZMOI](../carnet-de-route/LISEZMOI.md). Cette version comprend aussi la mise à jour du 13/12/2026.

**Mise à jour du 13/12/2026 (photos des trombinoscopes)** : une seule ligne change, celle qui liste les noms de fichiers acceptés. Dans l'éditeur Apps Script, remplacer
```
const NOM_AUTORISE = /^(voyage|annuaire|p-[0-9a-f-]{36}|cle-[a-z0-9._-]{2,40})$/;
```
par
```
const NOM_AUTORISE = /^(voyage|annuaire|photos|p-[0-9a-f-]{36}|cle-[a-z0-9._-]{2,40})$/;
```
enregistrer, puis redéployer comme ci-dessus. Sans cette mise à jour, l'enregistrement des photos est refusé (« Requête refusée par le relais »), le reste fonctionne.

## Transférer vers un autre compte Google
1. Réglages → « Télécharger une sauvegarde » (fichier chiffré).
2. Sur le nouveau compte : refaire l'étape 2 avec le même bloc `PREMIER_ADMIN` (même identifiant, même mot de passe qu'au moment de la sauvegarde).
3. Se connecter au nouveau relais : à l'écran « Créer le voyage », choisir « Restaurer une sauvegarde ».
4. Recréer l'accès des collègues (Réglages → « Nouveau mot de passe » pour chacun), et leur donner le nouveau lien.

## Sécurité, en bref
- Mot de passe → jeton de connexion (PBKDF2, 300 000 tours) dont le relais ne garde que l'empreinte (SHA-256).
- Mot de passe → clé personnelle (PBKDF2, 600 000 tours, sel propre) qui ouvre la clé du voyage (AES-256-GCM).
- Chaque dossier est chiffré avec la clé du voyage ; le nom du fichier est lié au chiffré.
- Un mot de passe oublié ne se récupère pas : un administrateur en donne un nouveau, provisoire.
- Déconnexion automatique après 30 minutes d'inactivité.
- Retirer un collègue supprime son accès au relais et sa clé. Il ne peut plus rien lire ni écrire.
- Le relais fait respecter les droits : seul un administrateur peut supprimer le fichier du voyage, l'annuaire ou une clé ; chacun ne lit et ne modifie que sa propre clé ; seuls les noms de fichiers de l'appli sont acceptés.
- Sauvegarde et restauration réservées aux administrateurs. Une sauvegarde qui vient d'un autre voyage (autre clé) est refusée : elle bloquerait tout le monde. La restauration remplace les dossiers présents dans la sauvegarde et n'efface pas ceux créés depuis.
- Règle de sécurité du navigateur (CSP) : la page ne peut contacter que le site lui-même et Google.
- Limite connue : la clé du voyage n'est pas changée quand un prof est retiré (il ne peut plus rien lire, le relais le refuse).

## Tests
Testé avec des données fictives : le vrai `Code.gs` tourne dans un relais simulé, et l'appli dans Chromium (ordinateur et format téléphone). Le parcours testé :
- préparation de l'admin, création du voyage ;
- import de l'annuaire (trois classes en un fichier), réimport sans doublon ;
- inscription depuis l'annuaire ; nouvel élève par sa pièce, classe retrouvée malgré une orthographe différente ;
- désistement d'un élève avec pièces puis réintégration ; désinscription d'un élève sans document ; effacement de l'annuaire sans toucher aux dossiers ;
- lecture d'une CNI, AST, pièce du parent, livret ;
- création du compte de l'admin 2 et changement de son mot de passe provisoire ;
- conflit entre deux profs sur le même dossier ;
- dépôt en lot d'un PDF de 5 photocopies, chacune attribuée au bon élève ;
- CNI puis passeport du même élève (passeport proposé), même CNI photographiée deux fois, AST refaite, pièces des deux parents (bascule sur le signataire), pièce volée, envoi noté puis pièce changée, courrier PDF ;
- AST remplie en ligne lue (6 champs sur 6) et AST manuscrite reconnue ; CEAM lue ; suppression définitive ; pastille ; rester connecté (reprise, mot de passe redemandé, oubli à la déconnexion) ; mode démonstration sans aucune requête hors du site ;
- import par l'onglet Imports (copier-coller, fiches de l'ENT, trombinoscope, fichier non reconnu), photos enregistrées puis retirées avec les non-inscrits, santé et repas (éléments réglables), responsables saisis à la main, numéros refusés ou convertis ;
- formulaire Home Office (refus d'un autre PDF, deux formulaires pour 47 élèves, adultes sur chacun, en-tête enregistré, filigrane de démonstration) ;
- sauvegarde.

Aucun nom ni mot de passe ne se retrouve en clair dans ce que stocke le relais.

## Bibliothèques incluses
- `lib/pdf-lib.esm.min.js` : pdf-lib 1.17.1 (licence MIT), pour fabriquer le courrier aux familles.
- `moteur/` (programmes de lecture) et `lib/moteur/` (OpenCV, ONNX Runtime, modèles fastmrz et PP-OCR, pdf.js) : voir `lib/moteur/NOTICE.md`, `NOTICE-ppocr.md` et les fichiers LICENSE..
