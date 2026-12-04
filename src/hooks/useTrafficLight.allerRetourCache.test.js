import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { useTrafficLight } from './useTrafficLight';
import { compacterActionData, preparerProjetEnregistre, selectPfSubset } from '../utils/pfHelpers';

/**
 * Aller-retour par le cache du navigateur avec le carrefour exemple :
 * ouvrir le projet, l'enregistrer, le rouvrir dans une nouvelle session.
 * Tout ce qui fait le projet doit revenir à l'identique.
 */
const exemple = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../public/Carrefour_Exemple.json'), 'utf8'));

const essentiel = (r) => ({
    intersectionName: r.intersectionName,
    groups: r.groups,
    conflictMatrix: r.conflictMatrix,
    // Le fichier ne garde que les lignes renseignées : on compare les tables
    // compactées, sinon un plan neuf (30 lignes vides) diffère de sa relecture.
    pfTabs: r.pfTabs.map(pf => ({ ...pf, data: compacterActionData(pf.data) })),
    activePFId: r.activePFId,
    trafficDatasets: r.trafficDatasets,
    customTrafficDatasetNames: r.customTrafficDatasetNames,
    pfTrafficDatasetMap: r.pfTrafficDatasetMap,
    dependencyGap: r.dependencyGap,
    externalLinks: r.externalLinks,
    actionColWidths: r.actionColWidths
});

beforeEach(() => localStorage.clear());

describe('useTrafficLight — aller-retour par le cache', () => {
    it('le carrefour exemple revient identique après enregistrement et réouverture', async () => {
        const premiere = renderHook(() => useTrafficLight());
        act(() => { premiere.result.current.loadFullState(exemple); });
        const avant = essentiel(premiere.result.current);
        let ok;
        await act(async () => { ok = await premiere.result.current.saveProject('Aller_retour'); });
        expect(ok).toBe(true);
        expect(premiere.result.current.getAllSaves().map(p => p.name)).toContain('Aller_retour');

        const seconde = renderHook(() => useTrafficLight());
        act(() => { expect(seconde.result.current.loadProject('Aller_retour')).toBeTruthy(); });
        expect(essentiel(seconde.result.current)).toEqual(avant);
        // Le nom du dossier vient du projet, pas de la clé de sauvegarde.
        expect(seconde.result.current.projectName).toBe('Carrefour_exemple');
    });

    it('n\'écrit la matrice nulle qu\'à l\'enregistrement, jamais dans l\'état partagé', () => {
        const { result } = renderHook(() => useTrafficLight());
        act(() => { result.current.loadFullState(exemple); });
        const etat = result.current.getFullState();
        // L'état partagé garde toutes les matrices : exports et fusions sont sûrs.
        expect(etat.pfTabs.every(pf => Array.isArray(pf.conflictMatrix))).toBe(true);
        const ecrit = preparerProjetEnregistre(etat);
        // Le premier plan porte la matrice du projet : elle n'est pas recopiée.
        expect(ecrit.pfTabs[0].conflictMatrix).toBeNull();
        // Les plans corrigés gardent la leur, et le projet garde la référence.
        expect(ecrit.pfTabs.slice(1).some(pf => pf.conflictMatrix !== null)).toBe(true);
        expect(ecrit.conflictMatrix.length).toBeGreaterThan(0);
        // La référence implicite est celle du projet : elle se relit à l'identique.
        expect(ecrit.pfTabs[0].conflictMatrix ?? ecrit.conflictMatrix).toEqual(etat.pfTabs[0].conflictMatrix);
    });

    it('un export de plans garde toutes les matrices, même sans le plan actif', () => {
        const { result } = renderHook(() => useTrafficLight());
        act(() => { result.current.loadFullState(exemple); });
        const etat = result.current.getFullState();
        const ids = etat.pfTabs.filter(pf => pf.id !== etat.activePFId).map(pf => pf.id);
        const extrait = selectPfSubset(etat, ids);
        expect(extrait).not.toBeNull();
        extrait.pfTabs.forEach(pf => {
            const origine = etat.pfTabs.find(o => o.id === pf.id);
            expect(pf.conflictMatrix).toEqual(origine.conflictMatrix);
        });
    });
});
