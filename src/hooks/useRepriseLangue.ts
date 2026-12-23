/**
 * Conserve l'étude ouverte d'une langue à l'autre (cf. utils/repriseLangue).
 *
 * Avant le rechargement d'un changement de langue, l'étude est copiée ; si la
 * copie réussit, le garde-fou « modifications non enregistrées » est levé pour
 * ce seul rechargement, puisque rien n'est perdu. Au démarrage suivant, l'étude
 * est réinstallée avec son nom, son fichier et son indicateur « modifié ».
 */
import { useEffect, useRef } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { avantChangementLangue } from '../i18n';
import { memoriserEtude, reprendreEtudeMemorisee } from '../utils/repriseLangue';
import type { EtatProjet } from './useTrafficLight';

/** Laisse passer la cascade d'effets du chargement (300 ms dans useProjectModification). */
const DELAI_APRES_CHARGEMENT = 400;

export interface RepriseLangueOptions {
    hasActiveProject: boolean;
    getFullState: () => EtatProjet;
    currentProjectPath: string | null;
    projectName: string | null;
    isDirty: boolean;
    isExample: boolean;
    hasUnsavedChanges: MutableRefObject<boolean>;
    projectModifiedSkip: MutableRefObject<boolean>;
    setHasUnsavedChanges: (value: boolean) => void;
    setCurrentProjectPath: Dispatch<SetStateAction<string | null>>;
    loadFullState: (state: EtatProjet) => unknown;
    loadFullStateRaw: (state: EtatProjet) => unknown;
    appliquerProjetOuvert: (
        data: EtatProjet & Record<string, unknown>,
        nomFichier: string,
        charger?: (state: EtatProjet) => unknown,
    ) => void;
}

export const useRepriseLangue = (options: RepriseLangueOptions) => {
    // Valeurs du dernier rendu, lues au moment du clic.
    const courant = useRef(options);
    useEffect(() => { courant.current = options; });

    useEffect(() => avantChangementLangue(() => {
        const o = courant.current;
        if (!o.hasActiveProject) return;
        const memorisee = memoriserEtude({
            etat: o.getFullState() as EtatProjet & Record<string, unknown>,
            cheminFichier: o.currentProjectPath || '',
            nomProjet: o.projectName || '',
            modifie: o.isDirty,
            exemple: o.isExample,
        });
        // Étude à l'abri : le rechargement ne perd rien, pas d'avertissement.
        // Sinon le garde-fou reste en place et le navigateur prévient.
        if (memorisee) o.hasUnsavedChanges.current = false;
    }), []);

    useEffect(() => {
        const etude = reprendreEtudeMemorisee();
        if (!etude) return;
        const o = courant.current;
        o.appliquerProjetOuvert(
            etude.etat,
            etude.cheminFichier || etude.nomProjet || String(etude.etat.projectName || ''),
            etude.exemple ? o.loadFullStateRaw : o.loadFullState,
        );
        // Un projet sans fichier (cache, exemple) le reste.
        o.setCurrentProjectPath(etude.cheminFichier);
        // Le chargement est déjà absorbé par setHasUnsavedChanges(false) ;
        // resté levé, ce drapeau avalerait la première modification suivante.
        o.projectModifiedSkip.current = false;
        if (etude.modifie) {
            setTimeout(() => courant.current.setHasUnsavedChanges(true), DELAI_APRES_CHARGEMENT);
        }
    }, []);
};
