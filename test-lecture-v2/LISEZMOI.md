# Test de lecture des MRZ — version 2 (moteur fastmrz)

La version 1 (dossier `test-lecture`) utilisait un moteur de lecture généraliste, Tesseract. Lors
des essais réels du 29/11/2026, il lisait mal la ligne des noms et le texte imprimé, et il était
lent. Cette version 2 le remplace par **fastmrz**, un moteur spécialisé dans les MRZ (licence
Apache 2.0), transposé pour fonctionner dans le navigateur :

1. **Repérage** : il localise les lignes de la MRZ (même tournées, inclinées ou en perspective) et
   remet chaque ligne à plat.
2. **Lecture** : un petit réseau de neurones entraîné sur la police des MRZ lit chaque ligne.
3. **Réparation** : les chiffres de contrôle guident la correction des caractères douteux.

S'y ajoute le format de la **CNI française ancien modèle**, que fastmrz ne gère pas.

Le texte imprimé (accents) n'est plus lu. Les accents seront ajoutés ou confirmés par un prof
(voir le cahier des charges).

## Confidentialité

Tout est traité sur l'appareil. Le moteur est hébergé dans ce dépôt, dans le dossier `lib/` :
aucune image ni donnée n'est envoyée ailleurs, ni conservée. Le diagnostic à renvoyer ne contient
ni nom, ni date, ni numéro.

## Procédure

1. Ouvrez https://mywaynator.github.io/Voyage-UK/test-lecture-v2/ sur le téléphone ou la tablette,
   en Wi-Fi pour la première fois. Le moteur pèse environ 24 Mo ; il est ensuite gardé en cache.
2. Ne photographiez **que la face qui porte la MRZ** :

   | Pièce | Face à photographier |
   | --- | --- |
   | Ancienne CNI | Recto (bas de la carte) |
   | Nouvelle CNI | Verso |
   | Passeport | Page avec la photo |

3. Testez de préférence les deux modes :
   - **« Photo ou image »** : l'appareil photo du téléphone ;
   - **« Caméra en direct »** : avec et sans l'option **cadre vertical**. Avec le cadre vertical,
     on tient le téléphone droit et on tourne la carte d'un quart de tour, ce qui donne plus de
     pixels sur la carte.
4. À la fin, touchez « Copier le diagnostic », puis collez-le dans la conversation en précisant
   l'appareil.

## Vérification déjà faite

Les fausses pièces sont des données fictives, avec de vraies MRZ calculées. Elles existent en
version nette, en version photo, en version portrait (tournée de 90° ou 270°) et en version
« dure » : perspective, rotation de 7°, flou, bruit et basse résolution.

**Fidélité :** les 16 images de test ont été lues par l'original Python et par ce portage, avec la
même version d'OpenCV (4.10).

- 15 résultats sont strictement identiques.
- Le 16e est meilleur : sur une ancienne CNI, la page corrige « Z0E » en « ZOE », alors que
  l'original ne connaît pas ce format.

**Résultats dans Chromium :**

| Cas | Résultat |
| --- | --- |
| Passeport, nouvelle CNI, ancienne CNI | Tous les chiffres de contrôle bons, y compris sur les images « dures » |
| Temps de lecture | De 0,2 à 0,3 s par pièce sur ordinateur, environ 3 s sur une face sans MRZ ; sur téléphone, à mesurer |
| Caméra en direct, cadre vertical | Passeport tourné d'un quart de tour : lu, 5 contrôles sur 5 |

## Contenu technique

- `fastmrz.js` : le portage.
- `lib/` : les composants tiers (OpenCV.js, ONNX Runtime Web, modèle de fastmrz) et leurs licences.
  Voir `lib/NOTICE.md`.
