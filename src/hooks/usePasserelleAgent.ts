/**
 * Passerelle entre l'étude ouverte et un fichier tenu par un agent.
 *
 * Absente de la version publique : elle n'existe que si TraCflux est lancé ou
 * compilé avec VITE_PASSERELLE_AGENT=1, sur la machine de l'agent. L'écran relit
 * le fichier chaque seconde ; il l'ouvre s'il a changé, et y écrit ce que
 * l'utilisateur modifie. Le fichier porte une version (ETag) : si les deux ont
 * changé, l'écran garde la main et le serveur met la version de l'agent de côté.
 */
import { useEffect, useRef } from 'react';
import { toast } from '../utils/toast';
import { t } from '../i18n';
import type { EtatProjet } from './useTrafficLight';

const ACTIVE = import.meta.env.VITE_PASSERELLE_AGENT === '1';
const ADRESSE = './agent/etude';
/** Sans geste depuis ce délai, l'utilisateur n'est pas en train de saisir. */
const REPOS_MS = 1500;

interface Entrees {
    getFullState: () => EtatProjet;
    ouvrir: (etat: EtatProjet & Record<string, unknown>, nom: string) => void;
    /** Pose un point d'annulation : Ctrl+Z défait la modification de l'agent. */
    marquerAnnulation: () => void;
}

export const usePasserelleAgent = (entrees: Entrees) => {
    const ref = useRef(entrees);
    ref.current = entrees;

    useEffect(() => {
        if (!ACTIVE) return;
        let version = '';          // version du fichier connue de l'écran
        let reference = '';        // étude à l'écran quand elle était égale au fichier
        let precedente = '';
        let ouvertA = 0;
        let geste = 0;
        let appuye = false;
        let enCours = false;
        let coupure = false;
        const noter = (e: Event) => {
            geste = Date.now();
            if (e.type === 'pointerdown') appuye = true;
            if (e.type === 'pointerup' || e.type === 'pointercancel') appuye = false;
        };
        const gestes = ['pointerdown', 'pointerup', 'pointercancel', 'keydown', 'wheel'];
        gestes.forEach(g => window.addEventListener(g, noter, { capture: true, passive: true }));

        const tour = async () => {
            const ecran = JSON.stringify(ref.current.getFullState());
            // Juste après une ouverture, l'application normalise l'étude : sans
            // geste, ce n'est pas une modification de l'utilisateur.
            if (ouvertA && geste <= ouvertA) reference = ecran;
            ouvertA = 0;
            const modifie = version !== '' && ecran !== reference;
            const stable = ecran === precedente && !appuye;
            precedente = ecran;

            if (modifie) {
                if (!stable) return;
                const r = await fetch(ADRESSE, {
                    method: 'PUT', body: ecran,
                    headers: { 'Content-Type': 'application/json', 'If-Match': version, 'X-Passerelle': 'ecran' },
                });
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                version = r.headers.get('ETag') ?? '';
                reference = ecran;
                if (r.headers.get('X-Mise-De-Cote')) {
                    toast.info(t('Vous et l\'agent avez modifié l\'étude en même temps : la vôtre est gardée, l\'agent reprendra la sienne.'));
                }
                return;
            }

            const r = await fetch(ADRESSE, { headers: version ? { 'If-None-Match': version } : {}, cache: 'no-store' });
            if (r.status === 304) return;
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            const etude = await r.json();
            // L'utilisateur a pu agir pendant la lecture : on verra au prochain tour.
            if (appuye || Date.now() - geste < REPOS_MS) return;
            if (JSON.stringify(ref.current.getFullState()) !== ecran) return;
            const premiere = version === '';
            if (!premiere) ref.current.marquerAnnulation();
            ref.current.ouvrir(etude, etude.projectName || 'etude');
            version = r.headers.get('ETag') ?? '';
            ouvertA = Date.now();
            if (!premiere) toast.info(t('L\'agent a modifié l\'étude. Ctrl+Z pour annuler.'));
        };

        const minuterie = setInterval(() => {
            if (enCours) return;
            enCours = true;
            tour().then(() => { coupure = false; }, () => {
                if (!coupure) toast.error(t('Liaison avec l\'agent interrompue : vos modifications restent à l\'écran.'));
                coupure = true;
            }).finally(() => { enCours = false; });
        }, 1000);
        return () => {
            clearInterval(minuterie);
            gestes.forEach(g => window.removeEventListener(g, noter, { capture: true }));
        };
    }, []);
};
