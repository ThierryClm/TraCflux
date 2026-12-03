import { describe, expect, it } from 'vitest';
import { etatPlanTexte, PF_EN_SERVICE, PF_INVALIDE, PF_VALIDE } from './pfCouleurs';

describe('état d\'un plan de feu', () => {
    it('nomme la couleur active', () => {
        expect(etatPlanTexte(PF_VALIDE)).toBe('Validé (vert) : plan vérifié');
        expect(etatPlanTexte(PF_INVALIDE)).toBe('Invalidé (rouge) : plan écarté');
        expect(etatPlanTexte(PF_EN_SERVICE)).toBe('En service (bleu) : plan actuellement exploité');
    });

    it('ne détaille rien quand le plan n\'est pas coloré', () => {
        expect(etatPlanTexte(null)).toBe('');
        expect(etatPlanTexte(undefined)).toBe('');
        expect(etatPlanTexte('#123456')).toBe('');
    });
});
