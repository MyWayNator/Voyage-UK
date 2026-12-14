# Carnet de route — l'appli des adultes pendant le voyage (version 1)

Adresse : https://mywaynator.github.io/Voyage-UK/carnet-de-route/

Le Carnet de route lit les données préparées dans **Embarquement** : mêmes comptes, même mot de passe, même relais,
même chiffrement. Rien n'est à importer ni à régénérer : un désistement ou un numéro corrigé dans Embarquement
apparaît dans le Carnet à la mise à jour suivante.

## Ce que fait cette version

- **Élèves** : liste avec recherche, « Mon groupe » (les élèves confiés à l'adulte connecté), « Santé et repas ».
- **Fiche élève** : photo, nom, classe, âge, pastilles santé ; famille d'accueil (adresse, téléphone, camarades logés avec lui) ;
  santé et repas (PAI et traitement, allergie, régime, éléments supplémentaires) ; téléphones des parents et de l'élève ;
  adulte référent ; remarques. Chaque numéro est un bouton d'appel, au format international.
- **Familles** : les familles d'accueil, leurs élèves, leurs coordonnées (à compléter à la main en attendant l'import de la liste du voyagiste).
- **Préparation → Logement** : on touche un premier élève (les élèves de l'autre sexe sont alors masqués), puis les autres
  élèves du groupe, puis « Placer dans une famille ». L'appli propose les familles qui ont assez de places (celles qui tombent juste en premier),
  avec leurs remarques et les points de santé et de repas à vérifier. Sans liste du voyagiste : familles provisoires « Famille 1 », « Famille 2 »…,
  à renommer et compléter ensuite. Un groupe ne mélange jamais filles et garçons.
- **Préparation → Groupes des adultes** : « par famille » (une famille entière d'un geste) ou « par élève », puis « Confier à… ».
  « Remplissage automatique » (facultatif) confie les élèves restants, familles entières, effectifs équilibrés, le moins de familles coupées ;
  on ajuste ensuite à la main. Les familles coupées sont signalées.
- **Sans réseau** : tout se consulte (copie chiffrée gardée sur le téléphone). Les modifications de la répartition sont **bloquées**
  avec le message « Pas de réseau », et reprennent quand le réseau revient.
- **Rester connecté 24 h** sur un téléphone personnel. Après, le mot de passe rouvre le carnet, **même sans réseau**.
- **« Prêt pour le départ »** (Mon compte) : l'appli et les données sont sur le téléphone, mises à jour depuis moins de 24 h.
- **Mode démonstration** sur des données fictives, comme dans Embarquement.

## À faire une fois, avant de s'en servir

### 1. Mettre à jour le relais Google (administrateur)

Le Carnet a besoin d'une version plus récente de `Code.gs` : un fichier « repartition » (familles et groupes, chiffré)
et deux demandes légères (« quelles versions ? », « lire ces fichiers ») pour ne recharger que ce qui a changé.

1. Ouvrir le projet Apps Script du relais.
2. **Copier de côté** le bloc `PREMIER_ADMIN` (vos deux lignes `id:` et `empreinte:`).
3. Remplacer **tout** le contenu de `Code.gs` par la nouvelle version
   (https://github.com/MyWayNator/voyage-uk/blob/main/app/relais/Code.gs, bouton « Copy raw file »).
4. Recoller vos deux lignes dans le bloc `PREMIER_ADMIN`, puis enregistrer.
5. « Déployer » → « Gérer les déploiements » → modifier (crayon) → Version : « Nouvelle version » → « Déployer ». L'adresse ne change pas.

Sans cette mise à jour, le Carnet s'ouvre quand même (il relit alors tout), mais la répartition ne peut pas être enregistrée.

### 2. Installer le Carnet sur chaque téléphone

1. Ouvrir l'adresse ci-dessus **avec du réseau**, se connecter avec son identifiant et son mot de passe d'Embarquement
   (l'adresse du relais est déjà remplie si Embarquement a été ouvert sur ce téléphone ; sinon, la recopier).
2. L'ajouter à l'écran d'accueil : Safari → Partager → « Sur l'écran d'accueil » ; Chrome → ⋮ → « Ajouter à l'écran d'accueil » (ou « Installer »).
3. Mon compte → vérifier « Prêt pour le départ » (et « Protéger la copie » si l'appli le propose).

Avant chaque traversée : ouvrir le carnet avec du réseau et vérifier « Prêt pour le départ ».

## Sécurité

- Les fichiers du relais sont gardés **tels quels, chiffrés**, sur le téléphone ; le mot de passe les ouvre (clé du voyage emballée, comme sur le relais).
- « Rester connecté » garde la clé du voyage dans le navigateur sous une forme **non exportable**, 24 h au plus.
- « Se déconnecter » garde la copie chiffrée ; « Effacer ce téléphone » supprime tout. Un autre compte qui se connecte efface la copie précédente.
- Pas de numéro des adultes, pas de contact d'urgence, pas de numéro de pièce d'identité à l'écran.
- La répartition (« repartition ») est chiffrée avec la clé du voyage ; elle est effacée avec le reste à la fin du voyage (Embarquement → Réglages).

## Prévu ensuite

- Import de la liste des familles du voyagiste (format à connaître), avec correspondance automatique des familles provisoires.
- Répartition en cabines (bateau) ou en chambres (hôtel).

## Tests

Testé dans Chromium (format téléphone et ordinateur) : mode démonstration complet (placement, refus du mélange, famille qui tombe juste,
familles provisoires, groupes des adultes à la main et automatique, retrait, coordonnées d'une famille, numéro anglais converti), et avec
le vrai `Code.gs` dans un relais simulé : connexion, répartition chiffrée sur le relais, rechargement sans réseau grâce au service worker,
« Prêt pour le départ », saisie bloquée hors ligne, déconnexion puis déverrouillage hors ligne (mauvais mot de passe refusé),
mise à jour de la modification d'un collègue au retour du réseau.
