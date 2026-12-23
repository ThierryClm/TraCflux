import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useRepriseLangue, type RepriseLangueOptions } from './useRepriseLangue';
import { changerLangue, definirLangue } from '../i18n';
import { lireEtudeMemorisee, memoriserEtude } from '../utils/repriseLangue';

const options = (surcharge: Partial<RepriseLangueOptions> = {}): RepriseLangueOptions => ({
    hasActiveProject: true,
    getFullState: () => ({ projectName: 'Carrefour', cycleLength: 90 }) as never,
    currentProjectPath: 'carrefour.json',
    projectName: 'Carrefour',
    isDirty: true,
    isExample: false,
    hasUnsavedChanges: { current: true },
    projectModifiedSkip: { current: true },
    setHasUnsavedChanges: vi.fn(),
    setCurrentProjectPath: vi.fn(),
    loadFullState: vi.fn(),
    loadFullStateRaw: vi.fn(),
    appliquerProjetOuvert: vi.fn(),
    ...surcharge,
});

describe('useRepriseLangue', () => {
    beforeEach(() => {
        sessionStorage.clear();
        definirLangue('fr');
        // jsdom ne navigue pas : on neutralise le rechargement.
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        definirLangue('fr');
    });

    it("copie l'étude et lève le garde-fou avant le changement de langue", () => {
        const o = options();
        const { unmount } = renderHook(() => useRepriseLangue(o));
        changerLangue('en');
        expect(lireEtudeMemorisee()).toEqual({
            etat: { projectName: 'Carrefour', cycleLength: 90 },
            cheminFichier: 'carrefour.json',
            nomProjet: 'Carrefour',
            modifie: true,
            exemple: false,
        });
        expect(o.hasUnsavedChanges.current).toBe(false);
        unmount();
    });

    it('laisse le garde-fou actif si la copie échoue', () => {
        const o = options();
        renderHook(() => useRepriseLangue(o));
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('plein', 'QuotaExceededError');
        });
        changerLangue('en');
        expect(o.hasUnsavedChanges.current).toBe(true);
    });

    it('ne copie rien sans étude ouverte', () => {
        const o = options({ hasActiveProject: false });
        renderHook(() => useRepriseLangue(o));
        changerLangue('en');
        expect(lireEtudeMemorisee()).toBeNull();
    });

    it("réinstalle l'étude au démarrage, avec son fichier et son indicateur « modifié »", () => {
        vi.useFakeTimers();
        memoriserEtude({ etat: { projectName: 'Carrefour' } as never, cheminFichier: 'carrefour.json', nomProjet: 'Carrefour', modifie: true, exemple: false });
        const o = options();
        renderHook(() => useRepriseLangue(o));
        expect(o.appliquerProjetOuvert).toHaveBeenCalledWith({ projectName: 'Carrefour' }, 'carrefour.json', o.loadFullState);
        expect(o.setCurrentProjectPath).toHaveBeenCalledWith('carrefour.json');
        expect(o.projectModifiedSkip.current).toBe(false);
        expect(o.setHasUnsavedChanges).not.toHaveBeenCalled();
        vi.advanceTimersByTime(500);
        expect(o.setHasUnsavedChanges).toHaveBeenCalledWith(true);
        expect(lireEtudeMemorisee()).toBeNull();
    });

    it('garde le mode exemple et un projet sans fichier', () => {
        vi.useFakeTimers();
        memoriserEtude({ etat: { projectName: 'Carrefour_exemple' } as never, cheminFichier: '', nomProjet: 'Carrefour_exemple', modifie: false, exemple: true });
        const o = options();
        renderHook(() => useRepriseLangue(o));
        expect(o.appliquerProjetOuvert).toHaveBeenCalledWith({ projectName: 'Carrefour_exemple' }, 'Carrefour_exemple', o.loadFullStateRaw);
        expect(o.setCurrentProjectPath).toHaveBeenCalledWith('');
        vi.advanceTimersByTime(500);
        expect(o.setHasUnsavedChanges).not.toHaveBeenCalled();
    });
});
