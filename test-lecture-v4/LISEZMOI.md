# Test de lecture des pièces — version 4

Même moteur que la v3 (MRZ par fastmrz + texte imprimé par PP-OCR, rapprochés champ par champ), avec
les 5 améliorations demandées après les premiers essais. La v3 reste en ligne pour comparer.

## Nouveautés

1. **Extrait de la pièce sous le nom et les prénoms.** La ligne de la pièce où la valeur a été lue
   est affichée, agrandie, juste dessous. On compare d'un coup d'œil, par exemple « Zoé, Anais » lu
   par le moteur avec l'image « Zoé, Anaïs ». C'est le meilleur moyen d'attraper un accent lu avec
   assurance mais faux.
2. **Vignettes non coupées.** Une photo déjà recadrée sur la carte est montrée en entier, photo
   d'identité comprise. On ne recadre que lorsque la pièce occupe une petite partie de l'image (page A4).
3. **Rapprochement recto/verso indépendant de l'ordre.** Une face sans MRZ est rattachée, dans tout le
   lot, à la pièce dont elle porte les preuves :

   | Preuve | Points |
   | --- | --- |
   | Numéro du document imprimé (recto de la nouvelle CNI) | 5 |
   | Même nom | 3 |
   | Même date de naissance | 2 |
   | Ancienne CNI : année et mois de délivrance égaux au début du numéro de carte | 3 |

   Une face n'est jamais rattachée à un passeport. Sans aucune preuve, la face va à la pièce la plus
   proche dans la liste, avec un bandeau orange.

   Le **sens** d'une face sans MRZ est déduit de son texte, même photographiée tournée ou à l'envers.
4. **Barre de progression** pendant un lot, et **rappel de confidentialité** à la fin : supprimer les
   photos de la galerie (et dans « Supprimés récemment »), vérifier la sauvegarde cloud, supprimer le
   PDF.
5. **Trois boutons** :
   - **Prendre une photo** : ouvre directement l'appareil photo du téléphone (zoom, mise au point,
     pleine résolution). D'après le test du 01/12/2026, aucune copie ne reste dans la galerie sur
     Android ; à vérifier sur chaque téléphone.
   - **Importer des photos ou un PDF** : plusieurs photos de la galerie et/ou des PDF d'un coup.
   - **Caméra en direct** : conservée pour l'instant.

## Procédure de test

Ouvrez https://mywaynator.github.io/Voyage-UK/test-lecture-v4/, puis :

1. faites quelques pièces avec **Prendre une photo** ;
2. faites un **lot** : plusieurs photos de la galerie, en mélangeant volontairement l'ordre des recto
   et verso, et/ou le PDF des photocopies du copieur ;
3. pour chaque fiche, comparez **la valeur et l'extrait** sous le nom et les prénoms ;
4. copiez le diagnostic (anonyme) et notez vos constats, sans les vrais noms.

## Vérification déjà faite (Chromium, données fictives)

- **Lot mélangé :** le verso d'une nouvelle CNI en 1re position, son recto plus loin et tourné de 270°,
  un passeport tourné, une ancienne CNI déjà recadrée, et la même personne possédant trois pièces
  différentes. Le recto est remis à l'endroit et rattaché à son verso grâce au numéro du document.
- **PDF de 7 pages de fausses photocopies, plus un verso photographié à l'envers :** 5 pièces
  correctement reconstituées ; le verso à l'envers est retourné et rattaché par sa date de délivrance.
- **Extrait :** sur une carte où le moteur a lu « Anais », l'extrait montre bien « Anaïs » et le champ
  est en orange.
