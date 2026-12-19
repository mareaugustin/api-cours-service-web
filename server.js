'use strict';
const express = require('express');
const jsonpatch = require('fast-json-patch');
const app = express();
const PORT = process.env.PORT || 8080;
app.disable('x-powered-by'); // ne pas divulguer les détails d'implémentation
// Données en mémoire (remplacées à chaque redémarrage du serveur)
let cours = [
  { id: 1, titre: 'Services Web', enseignant: 'Dr. Somda', volumeHoraire: 30,
    actif: true },
];
let prochainId = 2;
const CHAMPS = ['titre', 'enseignant', 'volumeHoraire', 'actif'];
const TAILLE_PAGE_DEFAUT = 10;
const TAILLE_PAGE_MAX = 100;
// Utilitaires
function envoyerErreur(res, statut, message) {
  res.status(statut).json({
    error: message,
    timestamp: new Date().toISOString().slice(0, 19),
  });
}
function trouverCours(idBrut) {
  const id = Number(idBrut);
  if (!Number.isInteger(id)) return undefined;
  return cours.find((c) => c.id === id);
}
// Retourne null si la représentation est valide, sinon { statut, message }
function validerCours(d) {
  if (typeof d !== 'object' || d === null || Array.isArray(d)) {
    return { statut: 400, message: 'Le corps de la requête doit être un objet JSON' };
  }
  const inconnus = Object.keys(d).filter((k) => k !== 'id' && !CHAMPS.includes(k));
  if (inconnus.length > 0) {
    return { statut: 400, message: 'Champ(s) non autorisé(s) : ' + inconnus.join(', ') };
  }
  const manquants = CHAMPS.filter((c) => d[c] === undefined);
  if (manquants.length > 0) {
    return {
      statut: 400,
      message: 'Champ(s) obligatoire(s) manquant(s) : ' + manquants.join(', '),
    };
  }
  if (typeof d.titre !== 'string' || d.titre.trim() === '') {
    return { statut: 400, message: 'Le champ titre doit être une chaîne non vide' };
  }
  if (typeof d.enseignant !== 'string' || d.enseignant.trim() === '') {
    return { statut: 400, message: 'Le champ enseignant doit être une chaîne non vide' };
  }
  if (!Number.isInteger(d.volumeHoraire)) {
    return { statut: 400, message: 'Le champ volumeHoraire doit être un entier' };
  }
  if (typeof d.actif !== 'boolean') {
    return { statut: 400, message: 'Le champ actif doit être un booléen' };
  }
  // Validation métier (bonus) : erreur sémantique -> 422
  if (d.volumeHoraire <= 0) {
    return { statut: 422,
      message: 'Le volumeHoraire doit être strictement supérieur à 0' };
  }
  return null;
}
// Vérifie le Content-Type attendu (415 sinon)
function exigerType(type) {
  return (req, res, next) => {
    if (req.is(type)) return next();
    if (type === 'application/json-patch+json') {
      res.set('Accept-Patch', 'application/json-patch+json');
    }
    return envoyerErreur(res, 415, 'Content-Type non supporté : ' + type + ' requis');
  };
}
// Middlewares
app.use(express.json({ type: ['application/json', 'application/json-patch+json'] }));
// Routes
// Lister les cours (avec pagination)
app.get('/api/cours', (req, res) => {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const taille = req.query.size === undefined ? TAILLE_PAGE_DEFAUT : 
    Number(req.query.size);
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(taille) ||
    taille < 1 ||
    taille > TAILLE_PAGE_MAX
  ) {
    return envoyerErreur(
      res,
      400,
      'Paramètres de pagination invalides (page >= 1, 1 <= size <= ' +
        TAILLE_PAGE_MAX +
        ')',
    );
  }
  const debut = (page - 1) * taille;
  res.set('X-Total-Count', String(cours.length));
  res.set('X-Total-Pages', String(Math.max(1, Math.ceil(cours.length / taille))));
  res.status(200).json(cours.slice(debut, debut + taille));
});
// Lire un cours
app.get('/api/cours/:id', (req, res) => {
  const c = trouverCours(req.params.id);
  if (!c) return envoyerErreur(res, 404, 'Cours non trouvé');
  res.status(200).json(c);
});
// Créer un cours
app.post('/api/cours', exigerType('application/json'), (req, res) => {
  const erreur = validerCours(req.body);
  if (erreur) return envoyerErreur(res, erreur.statut, erreur.message);
  const nouveau = {
    id: prochainId++, // l'identifiant est attribué par le serveur
    titre: req.body.titre,
    enseignant: req.body.enseignant,
    volumeHoraire: req.body.volumeHoraire,
    actif: req.body.actif,
  };
  cours.push(nouveau);
  res
    .status(201)
    .set('Location', '/api/cours/' + nouveau.id)
    .json(nouveau);
});
// Remplacer entièrement un cours (PUT)
app.put('/api/cours/:id', exigerType('application/json'), (req, res) => {
  const existant = trouverCours(req.params.id);
  if (!existant) return envoyerErreur(res, 404, 'Cours non trouvé');
  const erreur = validerCours(req.body);
  if (erreur) return envoyerErreur(res, erreur.statut, erreur.message);
  if (req.body.id !== undefined && req.body.id !== existant.id) {
    return envoyerErreur(res, 400, "L'id du corps doit correspondre à celui de l'URI");
  }
  const remplace = {
    id: existant.id,
    titre: req.body.titre,
    enseignant: req.body.enseignant,
    volumeHoraire: req.body.volumeHoraire,
    actif: req.body.actif,
  };
  cours[cours.indexOf(existant)] = remplace;
  res.status(200).json(remplace);
});
// Modifier partiellement un cours (PATCH, JSON Patch - RFC 6902)
app.patch('/api/cours/:id', exigerType('application/json-patch+json'), (req, res) => {
  const existant = trouverCours(req.params.id);
  if (!existant) return envoyerErreur(res, 404, 'Cours non trouvé');
  const patch = req.body;
  const probleme = jsonpatch.validate(patch, structuredClone(existant));
  if (probleme) {
    const structurels = [
      'SEQUENCE_NOT_AN_ARRAY',
      'OPERATION_NOT_AN_OBJECT',
      'OPERATION_OP_INVALID',
      'OPERATION_PATH_INVALID',
      'OPERATION_FROM_REQUIRED',
      'OPERATION_VALUE_REQUIRED',
      'OPERATION_VALUE_CANNOT_CONTAIN_UNDEFINED',
    ];
    if (structurels.includes(probleme.name)) {
      return envoyerErreur(res, 400, 'Document JSON Patch invalide : ' + probleme.name);
    }
    // Document bien formé mais inapplicable à l'état courant (chemin absent, test échoué)
    return envoyerErreur(
      res,
      409,
      "Patch inapplicable à l'état courant : " + probleme.name,
    );
  }
  const resultat = jsonpatch.applyPatch(structuredClone(existant), patch,
    true).newDocument;
  if (resultat.id !== existant.id) {
    return envoyerErreur(res, 422, "Le champ id n'est pas modifiable");
  }
  const erreur = validerCours(resultat);
  if (erreur) return envoyerErreur(res, 422, erreur.message);
  cours[cours.indexOf(existant)] = resultat;
  res.status(200).json(resultat);
});
// Supprimer un cours
app.delete('/api/cours/:id', (req, res) => {
  const existant = trouverCours(req.params.id);
  if (!existant) return envoyerErreur(res, 404, 'Cours non trouvé');
  cours = cours.filter((c) => c !== existant);
  res.status(204).end();
});
// Gestion centralisée des erreurs
app.use((req, res) => envoyerErreur(res, 404, 'Ressource inexistante'));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return envoyerErreur(res, 400, 'JSON invalide');
  }
  console.error(err); // détail journalisé côté serveur uniquement
  return envoyerErreur(res, 500, 'Erreur interne du serveur');
});
if (require.main === module) {
  app.listen(PORT, () => console.log('API Cours disponible sur http://localhost:' + PORT));
}
module.exports = app;