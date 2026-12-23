/**
 * Renvoi de l'aide en ligne vers la barre de menus. L'aide vit souvent dans une
 * fenêtre détachée, rendue par une autre racine React : le chemin passe donc par
 * ce petit magasin de module, où la barre de menus s'inscrit. Sans barre inscrite,
 * comme dans le module Onde verte, les renvois restent de simples textes.
 */
import { t } from '../i18n';

type OuvrirMenu = (chemin: string[]) => boolean;

let ouvrirMenu: OuvrirMenu | null = null;

export const definirOuvertureMenu = (ouvrir: OuvrirMenu | null) => { ouvrirMenu = ouvrir; };

export const menuAccessible = () => ouvrirMenu !== null;

/** Ouvre le menu au bon endroit et ramène la fenêtre principale devant l'aide. */
export const allerAuMenu = (chemin: string): boolean => {
    if (!ouvrirMenu?.(chemin.split(' → '))) return false;
    try { window.focus(); } catch { /* ignore */ }
    return true;
};

/** Libellé sans casse, coche ni points de suite : l'aide écrit « … », le menu « ... ». */
export const libelleMenu = (texte: string) => texte.replace(/[✓▶]/g, '').trim().replace(/(\.\.\.|…)$/, '').trim().toLowerCase();

/**
 * Formes normalisées sous lesquelles un libellé cherché peut s'afficher dans le
 * menu. L'aide écrit ses renvois en français ; quand l'interface est en anglais,
 * le menu affiche la traduction : on cherche donc aussi `t(libellé)`, avec ou sans
 * points de suite, puisque la clé du dictionnaire peut porter « ... » ou « … ».
 */
export const libellesCherches = (texte: string): string[] => {
    const base = texte.replace(/[✓▶]/g, '').trim();
    const sansSuite = base.replace(/(\.\.\.|…)$/, '').trim();
    const formes = [base, sansSuite, `${sansSuite}...`, `${sansSuite}…`];
    return [...new Set([base, ...formes.map(f => t(f))].map(libelleMenu))];
};

/** Le libellé affiché correspond-il au libellé cherché (français ou traduit) ? */
export const memeLibelle = (affiche: string, cherche: string): boolean =>
    libellesCherches(cherche).includes(libelleMenu(affiche));

/**
 * L'entrée au libellé exact ou, à défaut, celle qui commence par lui (« Dupliquer »).
 * `labelAlterne` nomme l'autre état d'une entrée dont le libellé bascule.
 */
export const trouverEntreeMenu = <T extends { label?: string; labelAlterne?: string; type?: string }>(entrees: T[], libelle: string): T | undefined => {
    const cibles = libellesCherches(libelle);
    const nommees = entrees.filter(e => e.label && e.type !== 'header');
    return nommees.find(e => cibles.includes(libelleMenu(e.label!)))
        ?? nommees.find(e => e.labelAlterne && cibles.includes(libelleMenu(e.labelAlterne)))
        ?? nommees.find(e => cibles.some(c => libelleMenu(e.label!).startsWith(c)));
};
