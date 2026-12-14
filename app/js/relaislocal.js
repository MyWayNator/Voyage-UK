// Relais en mémoire pour le mode démonstration : mêmes règles que app/relais/Code.gs,
// mais tout reste dans le navigateur et disparaît au rechargement de la page.
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async t => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
const NOM_AUTORISE = /^(voyage|annuaire|photos|repartition|p-[0-9a-f-]{36}|cle-[a-z0-9._-]{2,40})$/;
const proprietaireCle = n => n.startsWith('cle-') ? n.slice(4) : null;

export class RelaisLocal {
  constructor() { this.fichiers = new Map(); this.acces = {}; }
  async definir(id, empreinte, role) { this.acces[id] = { empreinte, role }; }
  async appeler(req) {
    const a = this.acces[req.id];
    if (!a || typeof req.jeton !== 'string' || a.empreinte !== await sha(req.jeton)) return { ok: false, erreur: 'refuse' };
    const qui = { id: req.id, role: a.role }, admin = qui.role === 'admin';
    const peutEcrire = n => { const p = proprietaireCle(n); return p === null || p === qui.id || admin; };
    const peutSupprimer = n => n.startsWith('p-') || admin;
    switch (req.action) {
      case 'qui': return { ok: true, id: qui.id, role: qui.role };
      case 'lireTout': {
        const fichiers = [];
        for (const [nom, contenu] of this.fichiers) { const p = proprietaireCle(nom); if (p !== null && p !== qui.id) continue; fichiers.push({ nom, contenu, version: await sha(contenu) }); }
        return { ok: true, id: qui.id, role: qui.role, fichiers };
      }
      case 'versions': {
        const versions = [];
        for (const [nom, contenu] of this.fichiers) { const p = proprietaireCle(nom); if (p !== null && p !== qui.id) continue; versions.push({ nom, version: await sha(contenu) }); }
        return { ok: true, id: qui.id, role: qui.role, versions };
      }
      case 'lire': {
        if (!Array.isArray(req.noms) || req.noms.length > 300) return { ok: false, erreur: 'requete_invalide' };
        const fichiers = [];
        for (const nom of req.noms) {
          if (!NOM_AUTORISE.test(nom || '')) return { ok: false, erreur: 'requete_invalide', nom };
          const p = proprietaireCle(nom); if (p !== null && p !== qui.id) continue;
          if (this.fichiers.has(nom)) fichiers.push({ nom, contenu: this.fichiers.get(nom), version: await sha(this.fichiers.get(nom)) });
        }
        return { ok: true, fichiers };
      }
      case 'ecrireLot': {
        const lot = req.fichiers;
        if (!Array.isArray(lot) || !lot.length || lot.length > 200) return { ok: false, erreur: 'requete_invalide' };
        for (const e of lot) {
          if (!NOM_AUTORISE.test(e.nom || '') || typeof e.contenu !== 'string') return { ok: false, erreur: 'requete_invalide', nom: e.nom };
          if (!peutEcrire(e.nom)) return { ok: false, erreur: 'reserve_admin', nom: e.nom };
          const actuelle = this.fichiers.has(e.nom) ? await sha(this.fichiers.get(e.nom)) : null;
          if ((e.version || null) !== actuelle) return { ok: false, erreur: 'conflit', nom: e.nom, version: actuelle };
        }
        const versions = {};
        for (const e of lot) { this.fichiers.set(e.nom, e.contenu); versions[e.nom] = await sha(e.contenu); }
        return { ok: true, versions };
      }
      case 'supprimer':
        if (!NOM_AUTORISE.test(req.nom || '')) return { ok: false, erreur: 'nom_invalide' };
        if (!peutSupprimer(req.nom)) return { ok: false, erreur: 'reserve_admin' };
        this.fichiers.delete(req.nom); return { ok: true };
      case 'motDePasse': this.acces[qui.id].empreinte = req.empreinte; return { ok: true };
      case 'accesLister': return admin ? { ok: true, acces: Object.entries(this.acces).map(([id, x]) => ({ id, role: x.role })) } : { ok: false, erreur: 'reserve_admin' };
      case 'accesDefinir': if (!admin) return { ok: false, erreur: 'reserve_admin' }; this.acces[req.cible] = { empreinte: req.empreinte, role: req.role }; return { ok: true };
      case 'accesRetirer': if (!admin) return { ok: false, erreur: 'reserve_admin' }; delete this.acces[req.cible]; return { ok: true };
      case 'purger': if (!admin) return { ok: false, erreur: 'reserve_admin' }; { const n = this.fichiers.size; this.fichiers.clear(); return { ok: true, supprimes: n }; }
      default: return { ok: false, erreur: 'action_inconnue' };
    }
  }
}
export const relaisDemo = new RelaisLocal();
