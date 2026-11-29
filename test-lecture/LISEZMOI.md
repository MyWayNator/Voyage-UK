# Test de faisabilité : lecture des pièces d'identité

Cette page vérifie la lecture automatique, par photo ou par la caméra, des trois types de pièces :

| Pièce | Faces à tester | Ce qui est lu |
| --- | --- | --- |
| CNI ancien modèle | Recto (MRZ), puis verso | MRZ 2 × 36 et ses 3 chiffres de contrôle ; noms accentués et date de naissance au recto ; « Carte valable jusqu'au » au verso |
| CNI nouveau modèle | **Verso (MRZ) d'abord**, puis recto | MRZ 3 × 30 et ses 4 chiffres de contrôle ; noms accentués et dates au recto |
| Passeport | Page avec la photo | MRZ 2 × 44 et ses 5 chiffres de contrôle ; noms accentués et dates |

Quand une face n'a pas de MRZ (recto de la nouvelle CNI, verso de l'ancienne), la page la compare
automatiquement à la MRZ lue juste avant sur l'autre face. Il faut donc scanner les deux faces d'une
même carte à la suite.

## Confidentialité

- **Tout est traité sur le téléphone ou la tablette.** Le moteur de lecture (Tesseract, libre et
  gratuit) est hébergé dans ce dépôt, dans le dossier `lib/`. Aucune image ni aucune donnée n'est
  envoyée ailleurs, ni conservée. Recharger la page efface tout.
- Le **diagnostic** à me renvoyer ne contient ni nom, ni date, ni numéro : seulement ce qui a réussi
  ou échoué, et les temps de traitement.
- Ne faites pas de captures d'écran des résultats : elles contiendraient les données de la pièce.

## Procédure

1. Sur le téléphone ou la tablette, ouvrez https://mywaynator.github.io/Voyage-UK/test-lecture/
   La première analyse télécharge le moteur, environ 11 Mo : de préférence en Wi-Fi.
2. Choisissez **« Photo ou image »**, puis prenez la pièce en photo :
   - posée à plat, bien éclairée, sans reflet ni flash direct ;
   - cadrée de façon à remplir presque toute la photo ;
   - une face à la fois.
3. Attendez « Analyse terminée », lisez les résultats, puis touchez **« Copier le diagnostic »**.
4. Recommencez avec les autres faces et les autres pièces. Le diagnostic s'allonge à chaque essai :
   copiez-le une seule fois, à la fin.
5. Faites aussi un ou deux essais avec **« Caméra en direct »**, en plaçant la pièce dans le cadre
   blanc, pour comparer avec le mode photo. (Corrigé le 29/11/2026 : le cadre était décalé vers le
   bas par rapport à la zone réellement capturée, ce qui coupait la MRZ.)
6. Collez le diagnostic dans la conversation, en précisant l'appareil (par exemple « iPhone 12 »,
   « tablette Samsung »).

Idéalement :

- au moins une pièce de chaque type ;
- des noms avec accents ou tirets ;
- un essai sur iPhone ou iPad et un sur Android.

## Lire les résultats

- **Chiffres de contrôle** : chacun doit être « OK ». Un « faux » signale une erreur de lecture sur
  ce champ. C'est exactement le rôle des chiffres de contrôle : l'appli définitive mettra ce champ en
  rouge pour qu'il soit corrigé à la main.
- **Texte imprimé** : « correspond » est jugé sans tenir compte des accents. Comparez à l'œil
  l'accentuation affichée avec la pièce. C'est le point faible attendu : sur une photo un peu floue,
  le moteur peut lire « É » au lieu de « È ».
- **Date de validité imprimée** : pour l'ancienne CNI, elle est lue au verso (« valable jusqu'au »).
  Pour les autres pièces, la date la plus tardive lue est proposée comme date d'expiration probable.

## Vérification déjà faite

La page a été testée sur de fausses pièces aux données fictives, avec de vraies MRZ calculées :

- une version nette et une version « photo » de chaque face (pièce inclinée, floue, compressée,
  posée sur un fond coloré) ;
- le décodeur MRZ a aussi été vérifié sur les spécimens officiels de l'OACI (passeport, carte TD1)
  et sur le spécimen français de l'ancienne CNI.

Résultats :

- **Versions nettes** : toutes les MRZ sont lues avec 100 % des contrôles, et les noms accentués
  sont retrouvés.
- **Versions « photo »** : MRZ correcte pour le passeport et l'ancienne CNI. Pour la nouvelle CNI,
  un numéro est mal lu, mais le contrôle global le signale bien. Des erreurs d'accents apparaissent
  (« PÉRÉS » au lieu de « PÈRÈS »).
- **Temps** : de 0,3 à 4 s par face sur ordinateur. Le temps sur téléphone reste à mesurer.

## Licences

Moteur de lecture : [Tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1 et tesseract.js-core,
sous licence Apache 2.0 (voir `lib/LICENSE-*`). Données de langue : `eng` et `fra` (tessdata 4.0.0,
Apache 2.0).
