# Test de faisabilité : stockage chiffré sur le Nuage

Cette page unique (`index.html`) vérifie si une appli web hébergée sur GitHub Pages peut utiliser
le Nuage (apps.education.fr) comme stockage partagé. Elle effectue les opérations suivantes :

1. accéder au dossier, ou le créer ;
2. chiffrer une fiche **fictive** (AES-256, avec une clé tirée d'une phrase secrète) ;
3. écrire puis relire le fichier, et le déchiffrer en conservant les accents ;
4. vérifier qu'une mauvaise phrase secrète ne permet pas de le lire ;
5. détecter un conflit : refuser l'écriture si un autre prof a modifié le fichier entre-temps ;
6. lister le dossier, puis supprimer le fichier de test.

Le résultat s'affiche ligne par ligne, suivi d'un verdict.

## Pourquoi passer par GitHub Pages

Le point à vérifier est le suivant : le serveur du Nuage accepte-t-il les appels venant d'un autre
site ? Ce réglage s'appelle CORS. Pour que le test soit valable, la page doit être ouverte depuis
l'adresse où l'appli sera réellement hébergée, en `https://…github.io`.

## Adresse de la page

Une fois GitHub Pages activé sur ce dépôt (Settings → Pages → « Deploy from a branch », branche `main`,
dossier `/ (root)`), la page est disponible à l'adresse :

https://mywaynator.github.io/Voyage-UK/test-nuage/

## Préparer le Nuage

**Mode A : votre compte personnel**

- Dans le Nuage, ouvrez Paramètres personnels → Sécurité.
- Créez un « mot de passe d'application » nommé `test-voyage`. Vous pourrez le supprimer après le test.
- Votre identifiant figure dans l'adresse WebDAV : Fichiers → Paramètres de fichiers, en bas à gauche.
  C'est la partie qui suit `/files/`.

**Mode B : lien de partage**

C'est l'équivalent, côté Nuage, du relais sans compte individuel.

- Créez un dossier et partagez-le par lien.
- Cochez « Autoriser la modification » et ajoutez un mot de passe.
- Collez ce lien dans la page de test.

Testez les deux modes si possible.

## Lire le résultat

| Verdict | Signification |
| --- | --- |
| Faisable | Le Nuage peut servir de stockage partagé pour l'appli. |
| Faisable avec réserves | Ça fonctionne, mais un point est à contourner : par exemple, le serveur ne détecte pas les conflits. |
| Refus CORS | Le Nuage bloque les appels venant de GitHub Pages. Ce mode n'est pas utilisable, on passe au repli (relais Google Apps Script). |
| Une étape a échoué | Le serveur répond, mais il y a un problème d'identifiant, de droits ou d'adresse : corrigez et relancez. |

En cas de doute, ouvrez la console du navigateur (F12, onglet Console) et copiez les messages en rouge.

## Sécurité

- Aucun identifiant n'est enregistré, ni dans la page ni dans le navigateur. Ils ne sont envoyés
  qu'au serveur du Nuage.
- Ne déposez jamais un mot de passe dans le dépôt GitHub : il est public.
- Supprimez le mot de passe d'application, ou le lien de partage, une fois le test terminé.

## Vérification déjà faite

La page a été testée sur un faux serveur WebDAV local, dans trois situations :

- serveur qui autorise les appels : toutes les étapes réussissent, et le conflit est bien détecté (HTTP 412) ;
- mauvais mot de passe : erreur 401 expliquée ;
- serveur qui refuse les appels : blocage CORS identifié comme tel.

Le comportement réel du Nuage reste à vérifier avec votre compte.
