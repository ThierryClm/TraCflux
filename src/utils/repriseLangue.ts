/**
 * Étude conservée pendant un changement de langue.
 *
 * Changer de langue recharge la page (cf. i18n). Juste avant, l'étude ouverte
 * est copiée dans le sessionStorage de l'onglet ; au redémarrage, elle est
 * réinstallée telle quelle : mêmes données, même nom, même indicateur
 * « modifié », même mode exemple. Rien n'est perdu, le garde-fou
 * « modifications non enregistrées » n'a donc pas lieu de s'afficher pour ce
 * rechargement-là.
 *
 * Si la copie échoue (stockage indisponible ou saturé, image très lourde),
 * rien n'est mémorisé et le garde-fou reste actif : le navigateur prévient
 * avant de recharger, comme pour toute sortie de page.
 */
import type { EtatProjet } from '../hooks/useTrafficLight';

const CLE = 'tracflux-reprise-langue';

export interface EtudeReprise {
    etat: EtatProjet & Record<string, unknown>;
    /** Nom du fichier ouvert, ou '' pour un projet sans fichier. */
    cheminFichier: string;
    /** Nom du projet, utilisé quand aucun fichier n'est ouvert. */
    nomProjet: string;
    modifie: boolean;
    exemple: boolean;
}

/** Mémorise l'étude ; renvoie false si le stockage l'a refusée. */
export function memoriserEtude(etude: EtudeReprise): boolean {
    try {
        sessionStorage.setItem(CLE, JSON.stringify(etude));
        return true;
    } catch {
        try { sessionStorage.removeItem(CLE); } catch { /* stockage indisponible */ }
        return false;
    }
}

/** Lit l'étude mémorisée sans la retirer. */
export function lireEtudeMemorisee(): EtudeReprise | null {
    try {
        const brut = sessionStorage.getItem(CLE);
        if (!brut) return null;
        const etude = JSON.parse(brut) as EtudeReprise;
        return etude && typeof etude === 'object' && etude.etat && typeof etude.etat === 'object' ? etude : null;
    } catch {
        return null;
    }
}

let repriseFaite = false;

/** Lit l'étude mémorisée et la retire : elle ne sert qu'une fois. */
export function reprendreEtudeMemorisee(): EtudeReprise | null {
    const etude = lireEtudeMemorisee();
    try { sessionStorage.removeItem(CLE); } catch { /* stockage indisponible */ }
    if (etude) repriseFaite = true;
    return etude;
}

/** Vrai si ce démarrage a repris une étude : ce n'est pas une visite d'accueil. */
export function etudeReprise(): boolean {
    return repriseFaite;
}
