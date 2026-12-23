/**
 * Traduction de l'interface (français d'origine, anglais).
 *
 * Le français reste la langue source : chaque texte est écrit en français dans
 * le code et passé à `t()`, qui renvoie sa traduction anglaise quand
 * l'interface est en anglais. La clé d'un dictionnaire est donc la phrase
 * française exacte — un texte absent du dictionnaire s'affiche en français,
 * jamais vide. `npm run i18n:check` liste les textes sans traduction.
 *
 * Choix de la langue, dans l'ordre : paramètre d'adresse `?lang=fr|en`
 * (mémorisé), choix enregistré par le sélecteur, langue du navigateur
 * (français si elle commence par « fr », anglais sinon).
 *
 * Changer de langue recharge la page : de nombreux libellés sont calculés au
 * chargement des modules, un rechargement garantit qu'aucun ne reste dans
 * l'ancienne langue. L'application peut s'inscrire (`avantChangementLangue`)
 * pour conserver l'étude ouverte pendant ce rechargement.
 */
import { EN } from './en';

export type Langue = 'fr' | 'en';

export const LANGUES: readonly Langue[] = ['fr', 'en'];
const CLE_STOCKAGE = 'tracflux-langue';

function estLangue(v: unknown): v is Langue {
    return v === 'fr' || v === 'en';
}

export function detecterLangue(): Langue {
    try {
        const parametre = new URLSearchParams(window.location.search).get('lang');
        if (estLangue(parametre)) {
            try { localStorage.setItem(CLE_STOCKAGE, parametre); } catch { /* stockage indisponible */ }
            return parametre;
        }
    } catch { /* hors navigateur */ }
    try {
        const memorisee = localStorage.getItem(CLE_STOCKAGE);
        if (estLangue(memorisee)) return memorisee;
    } catch { /* stockage indisponible */ }
    const navigateur = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'fr';
    return navigateur.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

let langueCourante: Langue | null = null;

export function langue(): Langue {
    if (langueCourante === null) {
        langueCourante = detecterLangue();
        if (typeof document !== 'undefined') document.documentElement.lang = langueCourante;
    }
    return langueCourante;
}

/** Fixe la langue sans recharger (tests, initialisation). */
export function definirLangue(l: Langue): void {
    langueCourante = l;
    try { localStorage.setItem(CLE_STOCKAGE, l); } catch { /* stockage indisponible */ }
    if (typeof document !== 'undefined') document.documentElement.lang = l;
}

let preparerRechargement: (() => void) | null = null;

/**
 * Inscrit la fonction appelée juste avant le rechargement d'un changement de
 * langue (conservation de l'étude ouverte). Renvoie de quoi la désinscrire.
 */
export function avantChangementLangue(preparer: () => void): () => void {
    preparerRechargement = preparer;
    return () => { if (preparerRechargement === preparer) preparerRechargement = null; };
}

/** Choix de l'utilisateur : enregistre la langue et recharge l'interface. */
export function changerLangue(l: Langue): void {
    if (l === langue()) return;
    definirLangue(l);
    try { preparerRechargement?.(); } catch { /* le garde-fou de sortie reste actif */ }
    const url = new URL(window.location.href);
    url.searchParams.delete('lang');
    window.location.replace(url.toString());
}

/** Locale pour Intl / toLocaleString. */
export function localeIntl(): string {
    return langue() === 'en' ? 'en-GB' : 'fr-FR';
}

function interpoler(texte: string, valeurs?: Record<string, string | number | null | undefined>): string {
    if (!valeurs) return texte;
    return texte.replace(/\{(\w+)\}/g, (m, nom: string) =>
        nom in valeurs ? String(valeurs[nom] ?? '') : m);
}

/**
 * Traduit un texte écrit en français. Les variables s'écrivent `{nom}` :
 * `t('{n} groupes de feux', { n: 3 })`.
 */
export function t(fr: string, valeurs?: Record<string, string | number | null | undefined>): string {
    const texte = langue() === 'en' ? (EN[fr] ?? fr) : fr;
    return interpoler(texte, valeurs);
}

/** Choisit directement entre deux variantes (textes longs, JSX riche). */
export function selon<T>(fr: T, en: T): T {
    return langue() === 'en' ? en : fr;
}
