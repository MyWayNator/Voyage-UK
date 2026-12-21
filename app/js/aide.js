// Textes de l'aide. Tout est ici pour rester simple à relire et à modifier.
//   ECRANS     : le « ? » de chaque écran (à quoi il sert, les gestes, le piège à éviter)
//   queFaire   : le « Que faire ? » de chaque alerte d'un dossier
//   TACHES     : la page « Je veux… » (étapes + écran où aller)
//   LEXIQUE, COULEURS

export const ECRANS = {
  tableau: { titre: 'Accueil', lignes: [
    'Les trois grands boutons couvrent presque tout : un élève qui apporte ses papiers, un nouvel élève, un PDF de photocopies.',
    '« À faire maintenant » rassemble les alertes : sauvegarde, échéances proches, pièces changées depuis un envoi.',
    'Touchez un chiffre pour voir la liste des dossiers correspondants.'],
    piege: 'Un élève qui apporte ses papiers : passez toujours par son dossier, le rattachement est alors sûr.' },
  voyageurs: { titre: 'Élèves et adultes', lignes: [
    'Tapez trois lettres du nom puis Entrée : le premier dossier s\'ouvre.',
    'Les filtres montrent une classe, les adultes, les dossiers incomplets ou les désistés.',
    'Les points de couleur, dans l\'ordre : état global, pièce d\'identité, AST, pièce du parent, livret.',
    'Liste des élèves (sans adultes ni désistés) : choisissez « Par classe » ou « Alphabétique », puis « Exporter en PDF » (une page à imprimer) ou « Exporter en tableur (Excel) » (fichier .xlsx : N°, classe, nom, prénom, et l\'état des dossiers si la case est cochée). Document interne : supprimez-le après usage.'],
    piege: 'Un élève qui n\'apparaît pas n\'est peut-être pas encore inscrit : voyez l\'onglet Inscriptions.' },
  imports: { titre: 'Imports', lignes: [
    'Collez dans la zone la liste copiée dans Pronote, ou choisissez (ou glissez) des fichiers : liste de classe (CSV, texte), trombinoscope (PDF), fiches de l\'ENT (PDF).',
    'L\'appli reconnaît ce qu\'elle reçoit, l\'annonce, puis ouvre la bonne carte avec un aperçu : rien n\'est enregistré avant votre validation.',
    'Ordre conseillé : listes de classe (ou fiches de l\'ENT), puis trombinoscopes, dont les photos sont rattachées aux élèves de l\'annuaire.',
    'Une fiche ou une photo non retrouvée dans l\'annuaire est listée avec la raison (aucun élève de ce nom, plusieurs élèves du même nom, date de naissance différente) et un menu : choisissez l\'élève, ajoutez-le à l\'annuaire ou ignorez-la.',
    'Chaque carte affiche où vous en êtes (ex. « 52 inscrits sur 58 avec photo »). Les fichiers sont lus sur l\'appareil, ni envoyés ni conservés.'],
    piege: 'Supprimez de l\'ordinateur les fichiers importés (listes, fiches, trombinoscopes) : ils contiennent des données personnelles.' },
  classes: { titre: 'Inscriptions', lignes: [
    'L\'annuaire des classes importées (onglet Imports), avec ☎ quand les responsables sont connus et 📷 quand la photo l\'est.',
    'Cochez « inscrit » pour chaque élève qui part : son dossier est créé avec le nom de Pronote, provisoire.',
    'Décocher un élève qui a déjà des pièces enregistre son désistement ; recocher le réintègre.',
    'Un élève en double (date de naissance différente entre Pronote et l\'ENT, classe renommée) : « Fusionner deux lignes », gardez la bonne date et la bonne classe ; téléphones, photo, inscription et dossier sont réunis.',
    'Quand la liste des voyageurs est arrêtée : « Retirer les non-inscrits » (administrateur) ; après le voyage : « Effacer l\'annuaire ».'],
    piege: 'Ces listes ne sont pas les voyageurs : seuls les élèves cochés partent.' },
  fiche: { titre: 'Dossier d\'un voyageur', lignes: [
    'En haut, ce qui manque : touchez « Que faire ? » pour savoir comment le régler.',
    'Tout ce que vous photographiez ici est rattaché à ce voyageur. Une carte au nom et prénom de l\'élève est la sienne ; une autre carte est celle d\'un parent, rangée dans « père » ou « mère » d\'après le sexe indiqué.',
    'Ordre conseillé : sa pièce, celles des parents, puis l\'AST : les champs se rempliront tout seuls, et le signataire sera retrouvé parmi les parents.',
    'Les rubriques en ordre sont repliées sur une ligne verte ; touchez-les pour les ouvrir.'],
    piege: 'Vérifiez toujours le nom et les prénoms avec l\'extrait agrandi de la pièce avant de valider.' },
  verification: { titre: 'Vérification des dossiers', lignes: [
    'Une ligne par voyageur, avec tout ce qui a été retenu : comparez-la au dossier papier, puis touchez « Vérifié ».',
    'Tout prof peut vérifier, même un dossier déjà vérifié : la dernière vérification est retenue, leur nombre est affiché.',
    'Un dossier modifié depuis sa dernière vérification repasse « à revérifier ».',
    'Case « Expire » : date d\'expiration puis date de délivrance de la pièce (« dél. ? » et ⚠️ si elle n\'est pas saisie).',
    '⚠️ signale un manque ou un point à vérifier : survolez-le pour le détail. Sur ordinateur, le tableau prend toute la largeur ; le PDF est en A4 paysage.',
    'Les deux PDF (tableau récapitulatif, fiches de contrôle) suivent la sélection et l\'ordre affichés.',
    'Colonne AST : ✎ ouvre l\'AST préremplie (orange : AST absente ou à corriger ; gris : AST déjà bonne). Filtre « AST à corriger », puis « Préparer toutes ces AST » : préparation en lot.'],
    piege: 'Écran pensé pour un ordinateur : sur téléphone, le tableau défile de côté.' },
  lot: { titre: 'Déposer des documents', lignes: [
    'Importez un PDF de photocopies ou des photos (CNI, passeports, AST, CEAM, dans n\'importe quel ordre) : une carte par document, les unes sous les autres. Pendant la lecture, l\'appli indique la photo en cours (« Photo 3/10 : lecture du texte… »).',
    'Seules les deux faces d\'une carte d\'identité sont réunies. Un bandeau dit pourquoi : vert (même numéro, ou deux preuves), orange (une seule preuve, nommée), rouge (aucune preuve écrite, ou verso compatible avec plusieurs cartes : cochez « J\'ai vérifié sur la pièce »). « Ce n\'est pas la même pièce » les sépare.',
    'AST et CEAM se corrigent dans leur carte, l\'extrait de la photo sous chaque case (touchez-le pour l\'agrandir ; celui de la CEAM est à la hauteur de la case). Une AST manuscrite n\'est pas lue : recopiez chaque case d\'après son extrait ; « Compléter d\'après le dossier » remplit les cases vides.',
    'Le bouton « Valider » prend la couleur de la certitude. Vert : la destination est écrite dans le bouton (« Valider → NOM Prénom · mère »), un toucher suffit. Orange ou rouge : choisissez l\'élève (ou « Autre élève… », « Nouvel élève ») et, pour un adulte, la place (mère, père, autre responsable) ; en rouge, cochez aussi « J\'ai vérifié sur la pièce ».',
    'La destination est recalculée pendant que vous corrigez le nom ou la date ; un choix fait à la main n\'est jamais remplacé.',
    'Pièce d\'un adulte : le parent est retrouvé parmi les responsables importés de l\'ENT (sinon comme signataire d\'une AST). Parent de plusieurs élèves du voyage : une case par dossier, toutes cochées.',
    'Après « Valider » : « Rangée dans le dossier de … » avec « Annuler » pendant 10 secondes.',
    'Pendant la lecture, l\'écran reste allumé (si l\'appareil le permet).',
    'Lecture tolérante : une lettre mal lue (deux pour un nom long) dans le nom, le nom d\'usage ou les prénoms est corrigée d\'après la bande MRZ, en orange « à vérifier sur la pièce » ; les accents restent ceux de l\'imprimé.',
    'Sous les cartes, « Exporter les diagnostics de cette vague » : le diagnostic anonyme de chaque document validé (comme en mode test), pour signaler une lecture difficile. Gardé seulement sur cet écran, effacé dès que vous le quittez ; rien n\'est envoyé.'],
    piege: 'Sur fond rouge, regardez la pièce papier avant de cocher « J\'ai vérifié ».' },
  saisie: { titre: 'Pièce d\'identité', lignes: [
    'Recopiez exactement ce qui est écrit sur la pièce : majuscules, accents, tirets, virgules entre les prénoms.',
    'Forme lue d\'après le modèle de pièce française : ancienne CNI, nom et prénoms en majuscules, prénoms séparés par « , » (virgule et espace) ; nouvelle CNI et passeport, nom en majuscules, prénoms avec une majuscule initiale séparés par « , » sans espace. Le tiret d\'un prénom composé est gardé. Une valeur remise en forme reste orange : vérifiez-la. Les pièces étrangères sont laissées telles que lues.',
    'Sous le nom et les prénoms, l\'extrait montre la seule valeur lue (sans l\'intitulé) : touchez-le pour l\'agrandir. Une photo de carte couchée (tournée d\'un quart de tour) est redressée avant la lecture.',
    'Expiration de l\'ancienne CNI : si la date est mal lue, l\'appli propose, en orange, la délivrance + 10 ou + 15 ans la plus proche des chiffres lus ; vérifiez-la sur la carte.',
    'Dates en chiffres : jj/mm/aaaa (les barres se placent toutes seules).',
    'Date de délivrance : lue quand la pièce l\'imprime (passeport, carte), sinon à saisir ; pour la pièce d\'un parent, elle est comparée à la partie 5 de l\'AST.',
    'Nom d\'usage (« ép. DURAND », « usage DURAND », ligne « Epouse : DURAND » des anciennes CNI) : lu s\'il est imprimé, toujours à vérifier ; laissez la case vide s\'il n\'y en a pas. Il sert à retrouver le parent signataire et à décider si le livret de famille est exigé ; le formulaire Home Office et les listes gardent le nom de naissance. Il est gardé tel qu\'imprimé (casse, accents, mention « ép. », « Vve », « Div. »…), mais la mention est ignorée dans toutes les comparaisons.',
    'Remplacer une pièce efface l\'ancienne : seule la nouvelle est gardée. « Garder les deux » ne sert qu\'à une seconde nationalité (CNI française et passeport étranger, par exemple). Une pièce de même numéro est une mise à jour : ses cases vides sont complétées.'],
    piege: 'Si une autre pièce est déjà dans le dossier, l\'appli demande : remplacer (l\'ancienne est effacée), garder celle du dossier, ou garder les deux (autre nationalité).' },
  ast: { titre: 'Autorisation de sortie (AST)', lignes: [
    'Remplie en ligne, l\'AST est lue et comparée aux pièces du dossier ; manuscrite, les champs sont préremplis d\'après les pièces déjà saisies. Dans les deux cas, sous chaque case à remplir, l\'extrait de la photo correspondant (nom, prénoms, nom d\'usage, case Père/Mère, téléphone, courriel, dates, signature) permet de comparer d\'un coup d\'œil.',
    'Case « Nom d\'usage » du parent (souvent le nom d\'épouse) : le signataire est retrouvé par son nom ou son nom d\'usage. Le livret de famille n\'est exigé que si le nom de l\'enfant ne se retrouve dans aucun nom du parent (une partie d\'un nom composé suffit).',
    'Partie 5 de l\'AST (pièce du parent jointe) : cochez le type de pièce et saisissez la date de délivrance ; elle est comparée à la date de délivrance de la pièce du parent reçue, pour vérifier que c\'est la même.',
    'Vérifiez sur l\'image la date « valable jusqu\'au », la case cochée (père, mère…) et la signature, puis cochez « signée ».',
    'Fin de validité : rouge avant le retour ; orange du jour du retour à une semaine après (peu ou pas de marge en cas de retard) ; l\'AST reste acceptée.'],
    piege: 'Le signataire doit être le parent dont la pièce est jointe ; si son nom diffère de celui de l\'enfant, le livret de famille sera demandé.' },
  astPrep: { titre: 'AST préremplie par l\'appli', lignes: [
    'Possible dès que le dossier a la pièce de l\'enfant et celle d\'un parent : bouton « Éditer l\'AST préremplie » dans la rubrique AST du dossier, ou ✎ dans la colonne AST de la vérification.',
    'Le formulaire officiel Cerfa 15646 (PDF à remplir de service-public.gouv.fr) est choisi une fois et gardé sur l\'appareil.',
    'Parent proposé : le signataire de l\'AST reçue, sinon la mère, puis le père ; changeable en haut.',
    'Vert : tiré d\'une pièce, de l\'ENT (téléphone, courriel) ou du voyage (fin = retour + 1 mois, modifiable). Orange : adresse de l\'ENT découpée par l\'appli (numéro, type et nom de voie, code postal, commune : à relire), à compléter (lieux de naissance…) ou repris d\'une AST déjà validée, sans vérification sur une pièce. Une valeur contestée de l\'AST reçue (une mauvaise date…) n\'est jamais reprise. Signature et date de signature restent vierges.',
    '« PDF » : le message à la famille (ce qui manque ou est à corriger) puis le Cerfa, modifiable à l\'écran par la famille. « Envoyer par courriel » : depuis votre boîte ; le PDF est joint par la feuille de partage de l\'appareil (téléphone, Chrome ou Edge récents), sinon il est téléchargé et le courriel prérempli s\'ouvre : joignez-le.',
    'Sans AST bonne, l\'AST préparée est gardée dans le dossier « à faire signer » (orange) jusqu\'au retour de l\'exemplaire signé ; si l\'AST retenue est déjà bonne, seul le PDF est fabriqué. Une AST signée encore valable au retour reste la retenue (l\'AST préparée est gardée à côté) ; rien n\'est jamais effacé.',
    'En lot (vérification, filtre « AST à corriger ») : une case par dossier, toutes cochées (« Tout cocher / Tout décocher ») ; « Télécharger les PDF (.zip) », un par famille (classe-NOM-Prénom), ou « Un seul PDF à imprimer » ; « Envoyer » famille par famille, la colonne Envoi passe de « à envoyer » à « envoyée le … ».'],
    piege: 'Courriel et adresse viennent de l\'ENT (fiche du responsable), sinon d\'une AST déjà validée, sinon saisissez-les. Relisez le PDF avant de l\'envoyer.' },
  ceam: { titre: 'Carte européenne d\'assurance maladie', lignes: [
    'Nom, prénoms, date de naissance et expiration sont lus sur la carte et comparés à la pièce d\'identité.',
    'Un certificat provisoire de remplacement se saisit ici aussi (case à cocher).'],
    piege: 'Aucun numéro n\'est enregistré : c\'est voulu.' },
  envois: { titre: 'Courriers & documents officiels', lignes: [
    '« Pièce à emporter » : une page par élève, avec la pièce qu\'il doit présenter à la frontière.',
    '« Relance » : une page par dossier incomplet, avec ce qui manque, formulé pour les familles.',
    '« Formulaire Home Office » : le formulaire officiel rempli avec les pièces retenues.',
    'Notez chaque envoi des documents officiels : l\'appli signalera ensuite toute pièce changée.'],
    piege: 'Les PDF contiennent des données personnelles : imprimez-les puis supprimez les fichiers.' },
  homeoffice: { titre: 'Formulaire Home Office', lignes: [
    'En haut : qui figure dans chaque section (A passeport UE, B carte d\'identité UE, C passeport hors UE, D adultes), et qui manque.',
    'Les renseignements de l\'en-tête (adresse, chef d\'établissement, destination) sont enregistrés pour tous les profs.',
    'Le formulaire officiel (PDF de gov.uk) se choisit une fois par appareil ; l\'appli le remplit sans rien envoyer.',
    'Au-delà de 32 élèves dans une section, un second formulaire est fabriqué ; les adultes figurent sur chacun.'],
    piege: 'Un adulte doit voyager avec un passeport, et un élève hors UE aussi : sinon il n\'apparaît pas sur le formulaire.' },
  courrier: { titre: 'Courrier aux familles', lignes: [
    'Choisissez tous les élèves ou une classe, puis « Télécharger le PDF ».',
    'Le texte est modifiable et vaut pour tous les profs ; les champs entre accolades sont remplacés pour chaque élève.'],
    piege: 'Gardez la ligne {piece} (ou {manque}) seule dans son paragraphe.' },
  reglages: { titre: 'Réglages', lignes: [
    'Le voyage : dates, responsable, CEAM demandée ou non.',
    'Ce qu\'on demande : autres documents (fiche sanitaire…) et échéancier.',
    'Santé et repas : éléments supplémentaires à cocher dans le dossier de chaque élève (sans gluten…).',
    'Mon compte : votre charte graphique (couleurs et logo, pour vous seul), le mode clair ou sombre, votre pastille, votre mot de passe.',
    'Comptes des profs (administrateurs), la sauvegarde.',
    'Le menu de votre pastille (en haut à droite) : Mon compte, « Actualiser les données » avec l\'heure de la dernière actualisation, la case « Garder les moteurs de lecture sur cet appareil (32 Mo) » (même réglage qu\'ici), Se déconnecter.',
    '« ⟳ Recharger les données » (ici, sur l\'Accueil et dans le menu à votre nom) : affiche le travail des collègues sans quitter l\'appli ; l\'heure du dernier chargement est indiquée. En revenant dans l\'appli après 5 minutes ou plus, les données sont rechargées toutes seules, sauf pendant une saisie.',
    'Mon compte → « Garder les moteurs de lecture sur cet appareil (32 Mo) » : la lecture des pièces démarre bien plus vite ; ils ne sont retéléchargés que lorsqu\'une version de l\'appli les change. Aucune donnée d\'élève n\'y figure. « Supprimer les moteurs de cet appareil » à la fin du voyage (un rappel s\'affiche sur l\'Accueil). Impossible en navigation privée : l\'appli les télécharge alors à chaque ouverture.'],
    piege: 'Faites une sauvegarde chaque semaine et rangez-la sur une clé USB.' },
  testLecture: { titre: 'Mode test de lecture', lignes: [
    'Depuis la démonstration (Accueil → « Mode test de lecture ») : rien n\'est enregistré, aucun dossier n\'est créé.',
    'Déposez d\'un coup toutes les photos de pièces (CNI, passeports, AST, CEAM). Le bandeau coloré dit pourquoi un recto et un verso ont été réunis ; « Ce n\'est pas la même pièce » les sépare.',
    'Corrigez chaque lecture comme d\'habitude puis « Valider la lecture » ; un document non reconnu : dites ce que c\'était puis « Noter ».',
    '« Exporter les diagnostics » : un fichier (ou un texte à copier) avec, pour chaque document, ce que le moteur a vu rendu anonyme, le niveau du rattachement et ses preuves, la certitude de la destination, l\'état de chaque champ, la nature des corrections (casse, accent, lettre en trop, tiret, mot manquant…) sans leur valeur, l\'appareil, le navigateur et le temps de lecture.'],
    piege: 'Supprimez ensuite les photos de la galerie (et de « Supprimés récemment »).' },
  motDePasse: { titre: 'Mot de passe', lignes: ['12 caractères au moins. Personne d\'autre ne le connaît : en cas d\'oubli, un administrateur vous en donne un nouveau, provisoire.'] }
};

/** « Que faire ? » pour une alerte du bilan d'un dossier. */
ECRANS.astLot = ECRANS.astPrep;

export function queFaire(item, p) {
  const t = item.texte || '';
  switch (item.cle) {
    case 'identite':
      if (/autre pièce reçue est valable/.test(t)) return 'Une autre pièce reçue convient : ouvrez « Autres pièces reçues » dans la rubrique de la pièce d\'identité et touchez « Retenir celle-ci ».';
      if (/fournir/.test(t)) return 'Photographiez la pièce (carte d\'identité ou passeport) avec « Prendre une photo » en haut du dossier, recto puis verso pour une carte.';
      if (/avant le retour/.test(t)) return 'La pièce expire avant la fin du voyage : il faut une autre pièce valable (passeport, nouvelle carte). Demandez-la à la famille (courrier de relance).';
      if (/double nationalité/.test(t)) return 'Deux pièces de nationalités différentes : vérifiez laquelle l\'élève emportera ; elle détermine la section du formulaire Home Office et les formalités d\'entrée.';
      if (/hors Union/.test(t)) return 'Pièce d\'un pays hors Union européenne : vérifiez s\'il faut un visa ou une ETA pour entrer au Royaume-Uni, et prévenez la famille.';
      return 'Vérifiez la pièce retenue ; corrigez-la avec « Corriger » ou retenez une autre pièce reçue.';
    case 'ast':
      if (/fournir/.test(t)) return 'Demandez l\'AST (Cerfa 15646) remplie et signée par un parent. À réception, photographiez-la depuis ce dossier.';
      if (/préparée par l'appli/.test(t)) return 'AST préparée par l\'appli et envoyée à la famille : à réception de l\'exemplaire daté et signé, photographiez-le (il devient l\'AST retenue).';
      if (/peu ou pas de marge/.test(t)) return 'L\'AST finit le jour du retour ou dans la semaine qui suit : en cas de retard, elle ne serait plus valable. Proposez à la famille une AST refaite (« Éditer l\'AST préremplie » : fin au retour + 1 mois).';
      if (/non signée/.test(t)) return 'L\'AST doit être signée : rendez-la à la famille pour signature, puis « Corriger » et cochez « signée ».';
      if (/avant le retour/.test(t)) return 'L\'AST n\'est pas valable jusqu\'au retour : une nouvelle AST est nécessaire (« Nouvelle AST (refaite) »).';
      return 'Vérifiez l\'AST : nom de l\'enfant, signataire, date de fin.';
    case 'parent':
      if (/sa pièce a été reçue/.test(t)) return 'La pièce du signataire est déjà là : ouvrez « Autres pièces reçues » dans la rubrique du père, de la mère ou de l\'autre responsable, et retenez-la.';
      if (/signataire de l'AST est/.test(t)) return 'Les pièces reçues ne sont pas celles du parent qui a signé l\'AST : demandez la pièce du signataire, ou vérifiez le nom du signataire saisi sur l\'AST.';
      if (/fournir/.test(t)) return 'Il faut la copie de la pièce d\'identité du parent qui a signé l\'AST. Photographiez-la depuis ce dossier : l\'appli la range dans « père » ou « mère » d\'après la carte.';
      if (/plus de 5 ans|étrangère/.test(t)) return 'Cette pièce n\'est pas acceptée pour l\'AST : il faut une pièce valable (française : périmée depuis moins de 5 ans au plus).';
      if (/absent de la pièce/.test(t)) return 'Le nom écrit sur l\'AST (souvent un nom d\'épouse) n\'est pas imprimé sur la pièce reçue : vérifiez que c\'est la même personne (prénom, date de naissance). Si la pièce imprime un nom d\'usage, saisissez-le dans « Corriger » la pièce.';
      if (/pas la même pièce/.test(t)) return 'La date de délivrance (ou le type de pièce) inscrite par le parent dans la partie 5 de l\'AST ne correspond pas à la pièce reçue : demandez la pièce indiquée sur l\'AST, ou vérifiez la date saisie des deux côtés.';
      if (/délivrance/.test(t)) return 'Saisissez la date de délivrance : celle de la partie 5 de l\'AST (écran AST) et celle de la pièce reçue (« Corriger » la pièce), pour vérifier qu\'il s\'agit de la même pièce.';
      if (/moins de 5 ans/.test(t)) return 'Accepté par le Cerfa pour une pièce française périmée depuis moins de 5 ans. Rien à faire, mais restez attentif.';
      return 'Vérifiez que la pièce retenue est bien celle du parent qui a signé l\'AST.';
    case 'livret':
      return 'Le nom de l\'enfant ne se retrouve dans aucun nom du parent signataire (nom de naissance, nom d\'usage, parties d\'un nom composé) : demandez la copie du livret de famille où figurent les deux, puis « Livret reçu » et cochez la filiation. Si le parent a un nom d\'usage qui est celui de l\'enfant, saisissez-le (pièce ou AST) : le livret ne sera plus exigé.';
    case 'ceam':
      if (/fournir/.test(t)) return 'Demandez la carte européenne d\'assurance maladie (ou un certificat provisoire), puis photographiez-la depuis ce dossier.';
      if (/avant le retour/.test(t)) return 'La carte expire avant le retour : la famille doit en demander une nouvelle (en ligne, sur le site de l\'Assurance maladie).';
      return 'Vérifiez que la carte est bien celle de l\'élève (nom, date de naissance).';
    case 'eta':
      return /refaire/.test(t) ? 'L\'ETA est liée au numéro du passeport : avec un nouveau passeport, il faut une nouvelle ETA (en ligne), puis cochez-la à nouveau.' : 'Chaque adulte non britannique fait sa demande d\'ETA en ligne, avec le passeport retenu ici, puis coche « ETA obtenue ».';
    case 'envoi':
      return 'Cette pièce a changé depuis l\'envoi des documents officiels : envoyez une mise à jour au Home Office et à la compagnie, puis notez le nouvel envoi (Courriers & docs).';
    case 'refaire':
      return 'Une fois le document refait et reçu, touchez « Réglé » dans la rubrique Suivi.';
    default:
      if (String(item.cle).startsWith('doc-')) return 'Document demandé par l\'établissement : à réception, cochez-le dans la rubrique « Autres documents ».';
      return null;
  }
}

export const TACHES = [
  { titre: 'Inscrire les élèves qui partent', aller: ['classes'], etapes: [
    'Dans Pronote, copiez la liste des élèves des classes concernées (Nom, Prénom, Né(e) le, Classe).',
    'Élèves → Imports : collez-la dans la zone, vérifiez l\'aperçu puis « Ajouter à l\'annuaire ».',
    'Élèves → Inscriptions : cochez « inscrit » pour chaque élève qui part.'] },
  { titre: 'Importer les contacts des parents (fiches de l\'ENT)', aller: ['imports'], etapes: [
    'Téléchargez de l\'ENT le PDF des fiches élèves (une fiche par élève, avec les contacts légaux), une classe à la fois si besoin.',
    'Élèves → Imports → « Choisir des fichiers… » (ou glissez-les sur la zone) : l\'appli reconnaît les fiches de l\'ENT.',
    'Vérifiez l\'aperçu (élèves retrouvés, à ajouter, sans portable) puis « Enregistrer dans l\'annuaire ». Supprimez ensuite le PDF de l\'ordinateur.',
    'Les responsables, leurs numéros, courriels et adresses postales apparaissent dans le dossier de chaque élève (« Responsables, téléphones et remarques »), numéros et courriels cliquables ; on peut aussi les corriger ou les saisir à la main. Courriel et adresse servent à préremplir l\'AST.'] },
  { titre: 'Importer les photos (trombinoscope)', aller: ['imports'], etapes: [
    'Importez d\'abord les listes de classe (ou les fiches de l\'ENT) : les photos sont rattachées aux élèves de l\'annuaire.',
    'Téléchargez de Pronote le trombinoscope en PDF, une classe par page.',
    'Élèves → Imports → « Choisir des fichiers… » : vérifiez chaque photo et son nom, puis « Enregistrer les photos ».'] },
  { titre: 'Noter la santé et les repas d\'un élève', aller: ['voyageurs'], etapes: [
    'Ouvrez le dossier de l\'élève : rubrique « Santé et repas ».',
    'PAI (avec le traitement du sac PAI), allergie alimentaire (lesquelles), régime (sans porc, sans viande), puis les éléments ajoutés dans Réglages.',
    'Les pastilles PAI, Allergie, régime apparaissent sous le nom de l\'élève.'] },
  { titre: 'Un élève m\'apporte ses documents', aller: ['voyageurs'], etapes: [
    'Élèves : tapez trois lettres de son nom, puis Entrée.',
    'Dans son dossier : « Prendre une photo » pour chaque document (sa pièce, celle du parent, l\'AST, la CEAM).',
    'Vérifiez chaque carte de lecture puis validez.'] },
  { titre: 'Créer le dossier d\'un nouvel élève à partir de sa pièce', aller: ['lot', { nouveau: true }], etapes: [
    'Accueil → « Nouvel élève : photographier sa pièce ».',
    'Vérifiez l\'élève proposé (ou « Nouvel élève »), puis « Valider ».',
    'Vous arrivez dans son dossier pour la suite.'] },
  { titre: 'Saisir une AST', aller: ['voyageurs'], etapes: [
    'Photographiez l\'AST depuis le dossier de l\'élève, ou avec les autres documents dans « Déposer des documents ».',
    'Remplie en ligne, elle est lue ; manuscrite, recopiez chaque case d\'après l\'extrait affiché dessous (« Compléter d\'après le dossier » remplit les cases vides).',
    'Vérifiez la date de fin, la case cochée, la signature, puis « Valider » : l\'AST est rangée d\'après le nom et la date de naissance de l\'enfant.'] },
  { titre: 'Refaire des AST incomplètes ou erronées', aller: ['verification'], etapes: [
    'Élèves → Vérification, filtre « AST à corriger », puis « Préparer toutes ces AST ».',
    'La première fois, choisissez le formulaire officiel Cerfa 15646 (PDF à remplir).',
    'Cochez les familles, puis « Télécharger les PDF (.zip) » ou « Un seul PDF à imprimer », ou « Envoyer » famille par famille depuis votre boîte.',
    'À réception de l\'AST signée, photographiez-la : elle remplace l\'AST « à faire signer ».'] },
  { titre: 'Un élève a donné une CNI et un passeport', aller: ['voyageurs'], etapes: [
    'Photographiez les deux : l\'appli demande « Remplacer » (l\'ancienne est effacée), « Garder celle du dossier » ou « Garder les deux » (autre nationalité).',
    'Seule la pièce retenue figure sur les documents officiels : c\'est celle que l\'élève emportera.',
    'Pour changer : rubrique de la pièce → « Autres pièces reçues » → « Retenir celle-ci ».'] },
  { titre: 'Une pièce est perdue ou volée', aller: ['voyageurs'], etapes: [
    'Dans le dossier, rubrique de la pièce : « Invalider (perte, vol, erreur) » et indiquez le motif.',
    'Photographiez la nouvelle pièce quand elle arrive.',
    'Si les documents officiels sont déjà partis, envoyez une mise à jour.'] },
  { titre: 'Un élève se désiste, ou revient', aller: ['classes'], etapes: [
    'Élèves → Inscriptions : décochez l\'élève (confirmez le désistement s\'il a des pièces).',
    'Son dossier est conservé (filtre « Désistés »).',
    'S\'il revient : recochez-le, il retrouve toutes ses pièces.'] },
  { titre: 'Relancer les familles dont le dossier est incomplet', aller: ['courrier', { modele: 'relance' }], etapes: [
    'Courriers & docs → « Relance des documents manquants ».',
    'Choisissez tous les élèves ou une classe, puis « Télécharger le PDF ».',
    'Imprimez, distribuez, puis supprimez le fichier.'] },
  { titre: 'Donner à chaque famille la pièce à emporter', aller: ['courrier', { modele: 'piece' }], etapes: [
    'Courriers & docs → « Pièce à emporter ».',
    'Choisissez tous les élèves, une classe, ou ceux qui ont fourni plusieurs pièces.',
    'Imprimez, distribuez, puis supprimez le fichier.'] },
  { titre: 'Vérifier les dossiers avec le dossier papier', aller: ['verification'], etapes: [
    'Élèves → Vérification (sur ordinateur de préférence).',
    'Imprimez le « Tableau récapitulatif » pour pointer au stylo, ou les « Fiches de contrôle » (une page par voyageur).',
    'Après contrôle, touchez « Vérifié » sur la ligne : un dossier modifié ensuite repassera « à revérifier ».'] },
  { titre: 'Envoyer les documents officiels', aller: ['envois'], etapes: [
    'Vérifiez qu\'aucun dossier n\'est incomplet (Accueil).',
    'Courriers & docs → « Formulaire Home Office » : choisissez le formulaire officiel (PDF de gov.uk), complétez l\'en-tête, puis « Remplir et télécharger ».',
    'Imprimez-le, faites-le signer par le chef d\'établissement puis viser par la préfecture ; envoyez la liste de la compagnie.',
    'Courriers & docs → « Noter un envoi aujourd\'hui » : toute pièce changée ensuite sera signalée.'] },
  { titre: 'Ajouter un collègue, ou lui redonner un mot de passe', aller: ['reglages'], etapes: [
    'Réglages → Comptes des profs (administrateurs).',
    '« Créer le compte » ou « Nouveau mot de passe » : l\'appli affiche un lien, l\'identifiant et un mot de passe provisoire.',
    'Transmettez-les de vive voix ; le collègue choisira son mot de passe à la première connexion.'] },
  { titre: 'Faire une sauvegarde', aller: ['reglages', { ancre: 'sauvegarde' }], etapes: [
    'Réglages → Sauvegarde chiffrée → « Télécharger une sauvegarde » (administrateurs).',
    'Rangez le fichier sur une clé USB ou un disque personnel : il est illisible sans mot de passe.'] },
  { titre: 'Présenter l\'appli à des collègues', aller: null, etapes: [
    'Déconnectez-vous, puis sur l\'écran de connexion : « Essayer avec des données fictives ».',
    'Tout se passe dans le navigateur, rien n\'est enregistré ; recharger la page efface la démonstration.'] },
  { titre: 'Après le voyage : tout effacer', aller: ['reglages', { ancre: 'fin' }], etapes: [
    'Faites une dernière sauvegarde si l\'établissement le demande.',
    'Réglages → Après le voyage → « Effacer toutes les données », puis videz la corbeille du Drive.'] }
];

export const LEXIQUE = [
  ['AST', 'Autorisation de sortie du territoire (Cerfa 15646), signée par un parent, obligatoire pour un mineur qui voyage sans ses parents.'],
  ['CEAM', 'Carte européenne d\'assurance maladie, pour les soins au Royaume-Uni.'],
  ['ETA', 'Autorisation électronique de voyage britannique, demandée en ligne par les adultes non britanniques ; liée au passeport.'],
  ['MRZ', 'Les lignes de caractères en bas des pièces d\'identité, lues par l\'appli et contrôlées par leurs chiffres de contrôle.'],
  ['Pièce retenue', 'Quand plusieurs pièces d\'une même sorte sont reçues, la seule qui compte (contrôles, documents officiels, courrier) ; les autres restent gardées.'],
  ['Désisté', 'Élève qui ne part plus : son dossier est conservé, hors des listes, et peut être réintégré.'],
  ['Inscriptions (annuaire)', 'Les listes de classe importées de Pronote : elles servent à retrouver la classe et à inscrire, pas à définir les voyageurs.'],
  ['Relais', 'Le petit programme Google qui stocke les données chiffrées ; il ne voit jamais les données en clair.']
];

export const COULEURS = [
  ['vert', 'Bon : présent, valable, conforme.'],
  ['orange', 'Accepté, mais à surveiller (accent douteux, pièce de parent périmée depuis moins de 5 ans, différence d\'orthographe…).'],
  ['rouge', 'Manquant, refusé ou à corriger.']
];
