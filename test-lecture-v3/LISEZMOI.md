# Test de lecture des pièces — version 3 (MRZ + texte imprimé, photos et PDF)

## Principe

1. **La MRZ est la référence sûre**, lue par fastmrz (voir la v2) : numéro, dates, sexe, nationalité,
   nom et prénoms sans accents. Tout est garanti par les chiffres de contrôle.
2. **Le texte imprimé** est lu par **PP-OCR v6** (PaddleOCR, Apache 2.0), un moteur moderne qui connaît
   les accents français, les tirets, les apostrophes et la casse.
3. **Rapprochement :** une valeur imprimée n'est retenue que si elle est **compatible avec la MRZ**
   (mêmes lettres une fois les accents retirés). Les prénoms coupés dans la MRZ sont complétés depuis
   l'imprimé. La date d'expiration de l'ancienne CNI est lue au verso et **contrôlée** : elle doit
   tomber 10 ou 15 ans après la délivrance, et le mois de délivrance doit correspondre au début du
   numéro de carte.
4. Chaque champ reçoit une pastille : 🟢 confirmé · 🟠 à vérifier d'un coup d'œil (accent douteux,
   complément non contrôlable…) · 🔴 à saisir ou corriger.

Tout est traité sur l'appareil : aucune image ni donnée n'est envoyée ailleurs, ni conservée.

## Ce qu'on peut lui donner

- **Photos** : une ou plusieurs à la fois. Pièces réelles ou photocopies, même tournées ou de biais.
- **PDF** d'une ou plusieurs pages, par exemple toutes les photocopies de la classe numérisées sur le
  copieur du collège.
- **Caméra en direct**, avec plusieurs captures à la suite.

Règle : **une pièce par photo ou par page**. Le recto et le verso peuvent être :

- sur la même page ;
- sur deux photos ou deux pages qui se suivent, dans un ordre ou dans l'autre. La face sans MRZ est
  rattachée à sa voisine si elle en porte la preuve : même nom, ou date de délivrance cohérente avec le
  numéro de carte. Sinon, un bandeau orange demande de vérifier l'association.

L'image est remise à l'endroit d'après le sens de la MRZ avant la lecture du texte.

Saisissez la date de retour du voyage pour voir l'alerte de validité : rouge si la pièce expire avant
le retour, orange si elle expire moins de 3 mois après.

## Procédure de test

1. Ouvrez https://mywaynator.github.io/Voyage-UK/test-lecture-v3/ (Wi-Fi conseillé : environ 31 Mo
   la première fois, puis en cache).
2. Essayez de préférence :
   - le **PDF des photocopies** numérisées sur le copieur ;
   - quelques **photos** de photocopies et de vraies pièces ;
   - la **caméra en direct**.
3. Regardez les fiches. Les vignettes s'agrandissent d'un appui : comparez avec la pièce, surtout les
   accents des champs orange.
4. Copiez le diagnostic (anonyme) et collez-le dans la conversation, en précisant l'appareil et ce
   que vous avez constaté. Exemple : « pièce 3 : accent vert mais faux ».

## Vérification déjà faite (Chromium, données fictives)

- **Portage de PP-OCR :** comparé à l'original Python sur 13 images, il trouve le même nombre de
  lignes, avec un texte équivalent.
- **PDF de 7 pages de fausses photocopies noir et blanc (200 dpi) :** recto et verso sur une page, ou
  sur deux pages dans les deux ordres, une copie claire, une copie foncée et bruitée, un nom avec
  apostrophe, des prénoms longs coupés par la MRZ. Résultat : les 5 pièces sont correctement
  reconstituées, toutes les MRZ ont leurs contrôles bons, les noms et prénoms accentués sont retrouvés,
  les prénoms coupés sont complétés, et l'expiration des anciennes CNI est lue et contrôlée.
- **Photos tournées de 90°, 180° et 270°, et photo de photocopie prise de biais :** toutes remises à
  l'endroit et lues.
- **Temps sur ordinateur :** environ 2 à 3 s par page (MRZ + texte). Sur téléphone, à mesurer.

## Limites connues

- **Accent lu avec assurance mais faux.** Si le moteur est sûr de lui sur une lettre fausse, par
  exemple « Anais » au lieu de « Anaïs » sur une image dégradée, le champ peut sortir vert. La
  validation par un prof reste nécessaire avant le manifeste. La pièce est la seule référence : on
  reproduit l'orthographe imprimée, sans vérifier l'existence des noms. Aide prévue : afficher à côté
  du nom et des prénoms l'extrait agrandi de la ligne lue sur la pièce.
- **Le texte imprimé est lu tel quel, par exemple « Zoé, Anaïs ».** La mise en forme attendue par
  chaque formulaire (avec ou sans virgule, majuscules) sera réglée dans les modèles de formulaires.
