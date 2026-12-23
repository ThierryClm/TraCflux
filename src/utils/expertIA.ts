import { t } from '../i18n';
import type { DemandeExpertIA, ElementEntree } from '../components/ExpertIADialog';

export interface EntreesExpertIA {
    projectProperties?: Record<string, unknown> | null;
    groups: readonly { type?: string }[];
    conflictMatrix?: readonly (readonly (number | string)[])[] | null;
    traficRenseigne: boolean;
    jeuTrafic?: string;
    detecteurModule: boolean;
    detecteurs?: readonly unknown[] | null;
    intersectionImage?: string | null;
    actionData?: readonly { action?: string }[] | null;
    diagram?: readonly { greenDuration?: number }[] | null;
    ouvrir: Partial<Record<'proprietes' | 'formulaire' | 'matrice' | 'trafic' | 'detecteurs' | 'image' | 'conditions', () => void>>;
}

/** Une propriété compte si elle porte une valeur saisie (texte non vide, nombre, vrai). */
const proprieteSaisie = (v: unknown) =>
    typeof v === 'string' ? v.trim() !== '' : typeof v === 'number' ? true : v === true;

/** Propriétés remplies par TraCflux, pas par l'utilisateur. */
const PROPRIETES_AUTOMATIQUES = ['dateCreation', 'dateModification'];

/** Part des groupes qui doivent avoir début et fin de vert pour qu'on optimise au lieu de concevoir. */
export const SEUIL_PLAN_EXISTANT = 0.8;

/**
 * Éléments d'entrée du dossier pour la fenêtre « Expert IA », dans l'ordre
 * où on les saisit, chacun marqué renseigné ou non ; plus la nature de
 * l'étude : on optimise quand le formulaire et la matrice sont saisis et
 * qu'au moins 80 % des groupes ont un début et une fin de vert ; sinon on conçoit.
 * Un nouveau projet crée 8 groupes sans type et une table d'actions vide :
 * seuls comptent les groupes typés et les actions choisies.
 */
export function elementsExpertIA(e: EntreesExpertIA): { elements: ElementEntree[]; planExistant: boolean } {
    // Les dates de création et de modification se remplissent seules : elles
    // ne disent pas que l'utilisateur a saisi ses propriétés.
    const nbProprietes = Object.entries(e.projectProperties || {})
        .filter(([cle, v]) => !PROPRIETES_AUTOMATIQUES.includes(cle) && proprieteSaisie(v)).length;
    const casesMatrice = (e.conflictMatrix || []).reduce((n, ligne) =>
        n + (ligne || []).filter(v => v !== '' && Number(v) > 0).length, 0);
    const nbDetecteurs = e.detecteurModule ? (e.detecteurs?.length ?? 0) : 0;
    const nbActions = (e.actionData || []).filter(a => (a?.action || '').trim() !== '').length;
    const nbGroupes = e.groups.length;
    const groupesSaisis = e.groups.filter(g => (g?.type || '').trim() !== '').length;
    const verts = (e.diagram || []).filter(l => (Number(l.greenDuration) || 0) > 0).length;
    const planExistant = groupesSaisis > 0 && casesMatrice > 0 && nbGroupes > 0 && verts >= SEUIL_PLAN_EXISTANT * nbGroupes;

    const elements: ElementEntree[] = [
        { id: 'proprietes', label: t('Propriétés'), renseigne: nbProprietes > 0,
            detail: nbProprietes > 0 ? (nbProprietes > 1 ? t('{n} champs renseignés', { n: nbProprietes }) : t('{n} champ renseigné', { n: nbProprietes })) : t('aucune propriété saisie'),
            onOuvrir: e.ouvrir.proprietes },
        { id: 'formulaire', label: t('Formulaire'), renseigne: groupesSaisis > 0,
            detail: groupesSaisis > 0 ? t('{n}/{total} groupes saisis', { n: groupesSaisis, total: nbGroupes }) : t('groupes de feux non saisis'),
            onOuvrir: e.ouvrir.formulaire },
        { id: 'matrice', label: t('Matrice'), renseigne: casesMatrice > 0,
            detail: casesMatrice > 0 ? (casesMatrice > 1 ? t('{n} temps de dégagement saisis', { n: casesMatrice }) : t('{n} temps de dégagement saisi', { n: casesMatrice })) : t('temps de dégagement non saisis'),
            onOuvrir: e.ouvrir.matrice },
        { id: 'trafic', label: t('Trafic'), renseigne: e.traficRenseigne,
            detail: e.traficRenseigne ? t('débits du jeu {jeu}', { jeu: e.jeuTrafic || t('actif') }) : t('aucun débit saisi'),
            onOuvrir: e.ouvrir.trafic },
        { id: 'detecteurs', label: t('Détecteurs'), renseigne: nbDetecteurs > 0,
            detail: nbDetecteurs > 0 ? (nbDetecteurs > 1 ? t('{n} détecteurs', { n: nbDetecteurs }) : t('{n} détecteur', { n: nbDetecteurs })) : (e.detecteurModule ? t('aucun détecteur placé') : t('module Détecteur non activé')),
            onOuvrir: e.ouvrir.detecteurs },
        { id: 'image', label: t('Plan du carrefour'), renseigne: !!e.intersectionImage,
            detail: e.intersectionImage ? t('image du carrefour chargée') : t('aucune image'),
            onOuvrir: e.ouvrir.image },
        { id: 'conditions', label: t('Conditions de micro-régulation'), renseigne: nbActions > 0,
            detail: nbActions > 0 ? (nbActions > 1 ? t('{n} actions', { n: nbActions }) : t('{n} action', { n: nbActions })) : t('aucune action'),
            onOuvrir: e.ouvrir.conditions },
        { id: 'diagramme', label: t('Diagramme du plan actif'), renseigne: verts > 0,
            detail: verts > 0 ? t('{n}/{total} groupes avec début et fin', { n: verts, total: nbGroupes }) : t('diagramme vide : à concevoir') },
    ];
    return { elements, planExistant };
}

/**
 * Texte de la demande, à coller dans la discussion avec l'agent : nature de
 * l'étude, carrefour et plan, éléments transmis ou manquants, objectif.
 */
export function resumeDemandeExpertIA(demande: DemandeExpertIA, contexte: {
    nomCarrefour: string; nomPlan: string; elements: ElementEntree[];
    /** Aucun projet ouvert : nouveau carrefour, décrit par le seul prompt. */
    nouveau?: boolean;
}): string {
    if (contexte.nouveau) {
        return [t('Expertise TraCflux : concevoir un nouveau carrefour'), '', demande.objectif].join('\n').trim();
    }
    const retenus = contexte.elements.filter(e => demande.elements.includes(e.id));
    // Le fichier joint est complet : une donnée décochée y reste, en référence.
    const enReference = contexte.elements.filter(e => e.renseigne && !demande.elements.includes(e.id));
    const absents = contexte.elements.filter(e => !e.renseigne && !demande.elements.includes(e.id));
    const lignes = [
        demande.mode === 'optimisation'
            ? t('Expertise TraCflux : optimiser le plan de feux {plan}', { plan: contexte.nomPlan })
            : t('Expertise TraCflux : concevoir le plan de feux {plan}', { plan: contexte.nomPlan }),
        t('Carrefour : {nom}', { nom: contexte.nomCarrefour || t('Carrefour sans nom') }),
        '',
        t('Données d’entrée exploitées (fichier projet joint, complet) :'),
        ...retenus.map(e => `- ${e.label} : ${e.detail}`),
    ];
    if (enReference.length > 0) {
        lignes.push('', t('Autres données du fichier, en référence seulement :'), ...enReference.map(e => `- ${e.label} : ${e.detail}`));
    }
    if (absents.length > 0) {
        lignes.push('', t('Données non renseignées :'), ...absents.map(e => `- ${e.label} : ${e.detail}`));
    }
    if (demande.objectif) lignes.push('', t('Contexte et contraintes :'), demande.objectif);
    return lignes.join('\n');
}
