import { describe, it, expect, beforeEach, vi } from 'vitest';

const etude = {
    etat: { projectName: 'Carrefour', groups: [] } as never,
    cheminFichier: 'carrefour.json',
    nomProjet: 'Carrefour',
    modifie: true,
    exemple: false,
};

describe('repriseLangue', () => {
    beforeEach(() => {
        sessionStorage.clear();
        vi.restoreAllMocks();
        vi.resetModules();
    });

    it("mémorise l'étude puis la rend une seule fois", async () => {
        const { memoriserEtude, lireEtudeMemorisee, reprendreEtudeMemorisee, etudeReprise } = await import('./repriseLangue');
        expect(memoriserEtude(etude)).toBe(true);
        expect(lireEtudeMemorisee()).toEqual(etude);
        expect(etudeReprise()).toBe(false);
        expect(reprendreEtudeMemorisee()).toEqual(etude);
        expect(etudeReprise()).toBe(true);
        expect(reprendreEtudeMemorisee()).toBeNull();
    });

    it('renvoie false quand le stockage refuse la copie', async () => {
        const { memoriserEtude, lireEtudeMemorisee } = await import('./repriseLangue');
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('plein', 'QuotaExceededError');
        });
        expect(memoriserEtude(etude)).toBe(false);
        expect(lireEtudeMemorisee()).toBeNull();
    });

    it('ignore une copie illisible', async () => {
        const { lireEtudeMemorisee } = await import('./repriseLangue');
        sessionStorage.setItem('tracflux-reprise-langue', '{pas du json');
        expect(lireEtudeMemorisee()).toBeNull();
        sessionStorage.setItem('tracflux-reprise-langue', '{"nomProjet":"x"}');
        expect(lireEtudeMemorisee()).toBeNull();
    });
});
