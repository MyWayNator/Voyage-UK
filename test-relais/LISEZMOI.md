# Test de faisabilité : relais Google Apps Script

**Pourquoi ce test.** L'accès direct au Nuage est bloqué : le serveur refuse les appels venant
d'autres sites (CORS), testé le 29/11/2026. La solution de repli est un petit script Google, le
« relais », qui :

- stocke dans un Google Drive les fiches **déjà chiffrées** par l'appli ;
- écrit dans un Google Sheet ;
- refuse toute demande sans mot de passe de prof valide.

Les profs n'ont pas besoin de compte Google.

**Ce que vérifie la page de test :**

1. le relais refuse une demande sans mot de passe, ou avec un mauvais mot de passe ;
2. il accepte le bon mot de passe ;
3. une fiche fictive chiffrée est écrite, relue et déchiffrée, accents compris ;
4. un conflit est détecté : l'écriture est refusée si le fichier a été modifié entre-temps ;
5. une ligne fictive est écrite dans le Google Sheet, puis relue sans altération (accents, date,
   zéros en tête, texte commençant par `=`) ;
6. le fichier et la ligne de test sont supprimés ;
7. le temps de réponse moyen est mesuré.

## Procédure (environ 15 minutes)

Pour ce test, utilisez votre compte Google personnel. Le choix du compte définitif (établissement
ou personnel) se fera après.

### 1. Calculer l'empreinte

1. Ouvrez https://mywaynator.github.io/Voyage-UK/test-relais/
2. Saisissez un mot de passe de test (12 caractères minimum) et notez-le.
3. Cliquez sur « Calculer l'empreinte » et copiez la longue suite de chiffres et de lettres obtenue.

### 2. Créer le relais

1. Allez sur https://script.google.com et cliquez sur « Nouveau projet ». Renommez-le
   « Relais Voyage-UK (test) ».
2. Effacez le contenu de `Code.gs` et collez à la place le contenu du fichier [Code.gs](Code.gs)
   de ce dossier : bouton « Raw » sur GitHub, puis tout sélectionner et copier.
3. En haut du script, remplacez `COLLER_ICI_L_EMPREINTE_AFFICHEE_PAR_LA_PAGE_DE_TEST` par votre
   empreinte, en gardant les apostrophes. Enregistrez (icône disquette).
4. Dans la liste des fonctions, en haut, choisissez `installer`, puis cliquez sur « Exécuter ».
   - Google demande des autorisations : cliquez sur « Examiner les autorisations » et choisissez
     votre compte.
   - Un écran « Google n'a pas validé cette application » s'affiche. C'est normal, puisque c'est
     votre propre script : cliquez sur « Paramètres avancés », puis sur « Accéder à Relais
     Voyage-UK (test) ».
   - Le journal affiche ensuite les liens du dossier Drive et du tableau créés.

### 3. Publier le relais

1. Cliquez sur « Déployer », puis « Nouveau déploiement ».
2. À côté de « Sélectionner le type », cliquez sur la roue dentée et choisissez « Application Web ».
3. Réglez les options :
   - Exécuter en tant que : **Moi** ;
   - Qui a accès : **Tout le monde**. Ne choisissez pas « Tout utilisateur disposant d'un compte Google ».
4. Cliquez sur « Déployer », puis copiez l'URL de l'application Web. Elle se termine par `/exec`.

Si l'option « Tout le monde » n'apparaît pas, c'est que le compte est géré par un établissement
qui l'interdit. Notez-le : c'est une information importante pour le choix du compte définitif.

### 4. Lancer le test

Revenez sur la page de test, collez l'URL, vérifiez que le mot de passe est toujours saisi, puis
cliquez sur « Lancer les tests ».

## Lire le résultat

| Ligne en échec | Cause probable |
| --- | --- |
| « refuse une demande sans mot de passe » : navigateur bloqué | URL incorrecte (elle doit se terminer par `/exec`), ou accès qui n'est pas réglé sur « Tout le monde » |
| « Réponse inattendue … » | Le déploiement n'est pas de type « Application Web » ; ou bien `installer` n'a pas été exécutée |
| « Accès avec le bon mot de passe » : refusé | L'empreinte collée ne correspond pas au mot de passe. Après toute modification du script, il faut redéployer : Déployer → Gérer les déploiements → crayon → Version : « Nouvelle version » |
| « DANGER : le relais a répondu sans jeton » | Ne pas utiliser ce déploiement : prévenez-moi |

Envoyez-moi les lignes de résultat ou une capture d'écran, comme pour le Nuage. Le temps de réponse
moyen est aussi utile : il indique si l'appli sera agréable à utiliser.

## Nettoyage après le test

- Archivez le déploiement : Déployer → Gérer les déploiements → Archiver.
- Supprimez le dossier « Voyage-UK (test relais) » de votre Drive.

## Sécurité

- Le dépôt GitHub est public. L'empreinte n'y est jamais déposée : elle ne figure que dans votre
  copie du script, chez Google. De toute façon, elle ne permet pas de retrouver le mot de passe.
- Google ne voit que des fichiers chiffrés. Seules les lignes écrites dans le Google Sheet sont en
  clair ; pour ce test, elles sont fictives.
- Le script ne peut agir que dans le dossier et le tableau qu'il a créés. Il n'est conçu pour rien
  d'autre.

## Résultats

**Test réel du 29/11/2026 (compte Google personnel)** : toutes les étapes ont réussi, sauf une. Le
Google Sheet transformait « =1+1 » en 2, même dans une cellule au format texte.

- **Correction apportée** : toute valeur commençant par `=`, `+`, `-` ou `@` est écrite précédée
  d'une apostrophe, ce qui force le texte. L'apostrophe n'apparaît pas dans la cellule.
- **À faire** : coller le nouveau `Code.gs` dans Apps Script (en gardant votre empreinte), puis
  Déployer → Gérer les déploiements → crayon → Version : « Nouvelle version ». Relancer ensuite le test.
- **Temps de réponse mesuré** : environ 2 secondes par opération (de 1,3 à 2,9 s).
