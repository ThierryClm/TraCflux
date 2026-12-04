import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { useTrafficLight } from './useTrafficLight';
import { compacterActionData } from '../utils/pfHelpers';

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
        expect(seconde.result.current.projectName).toBe('Aller_retour');
    });

    it('n\'écrit pas la matrice d\'un plan identique à celle du projet', async () => {
        const { result } = renderHook(() => useTrafficLight());
        act(() => { result.current.loadFullState(exemple); });
        const { pfTabs, conflictMatrix } = result.current.getFullState();
        // Le premier plan porte la matrice du projet : elle n'est pas recopiée.
        expect(pfTabs[0].conflictMatrix).toBeNull();
        // Les plans corrigés gardent la leur, et le projet garde la référence.
        expect(pfTabs.slice(1).some(pf => pf.conflictMatrix !== null)).toBe(true);
        expect(conflictMatrix.length).toBeGreaterThan(0);
    });
});
