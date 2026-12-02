# Test de remplissage des documents officiels (données fictives)

Prototype du 02/12/2026. Il remplit, avec 63 personnes **fictives** (58 élèves et 5 profs, 2 hommes
et 3 femmes) et le voyage du 21 au 27/03/2027 :

- **le formulaire Home Office**, *France-UK School Trip Travel Information Form* (12/2023), avec
  `pdf-lib` ;
- **le tableur passagers Irish Ferries**, avec `exceljs`.

Les mêmes bibliothèques fonctionnent dans le navigateur : c'est ce code qui sera repris dans l'appli.

**Les modèles ne sont pas dans ce dépôt** (dépôt public). Pour lancer le test, placez-les dans
`modele/`, sous les noms `homeoffice.pdf` et `irish.xlsx`, puis :

    npm install
    mkdir -p sortie && node generer.mjs && node irish.mjs

## Points techniques réglés

- **PDF « hybride » (XFA + AcroForm) :** la partie XFA est retirée, sinon Adobe afficherait le
  formulaire vide.
- **Signature de droits étendus Adobe (UR3) :** elle est retirée. Toute modification l'invalide, et
  Adobe Reader afficherait alors un message d'erreur.
- **Noms internes des champs trompeurs :** le champ « Prefecture » est en réalité la case du nombre
  total d'élèves, et « Country » et « Province » sont inversés. Les cases sont donc repérées **par leur
  position sur la page**.
- **Sections :** A pour les passeports UE, B pour les cartes d'identité UE, C pour les passeports hors
  UE, D pour les adultes. Chaque section a 32 lignes, 18 pour D. Au-delà, un second formulaire est
  produit.
- **Police :** Liberation Sans (compatible Arial) est intégrée, pour les accents et pour tout
  l'alphabet latin.
- **Tableur :** les dates sont de vraies dates au format jj/mm/aaaa (le modèle était au format
  américain), et les nationalités et pays de délivrance sont en codes à 2 lettres. Le bloc des nombres
  (P6:Q10) étant fusionné dans le modèle, les nombres sont saisis dans la colonne TOTAL.
