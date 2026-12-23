import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { definirLangue } from '../i18n';
import ReglementationAppliquee from './ReglementationAppliquee';

/** Texte sans les espaces insécables, pour comparer les mots. */
const normaliser = (texte: string | null) => (texte ?? '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();

describe('ReglementationAppliquee', () => {
    it('porte un titre et trois paragraphes', () => {
        const { container } = render(<ReglementationAppliquee />);
        expect(screen.getByRole('heading', { name: 'Réglementation appliquée' })).toBeInTheDocument();
        expect(container.querySelectorAll('p')).toHaveLength(3);
    });

    it('reprend le texte validé mot pour mot', () => {
        const { container } = render(<ReglementationAppliquee />);
        const [p1, p2, p3] = Array.from(container.querySelectorAll('p')).map((p) => normaliser(p.textContent));
        expect(p1).toBe('TraCflux applique la réglementation française des carrefours à feux : Instruction interministérielle sur la signalisation routière (IISR), livre I, 6e partie. Ses contrôles et ses valeurs par défaut en découlent : jaune de 3 ou 5 s, vert minimum de 6 s, attente maximale de 120 s, rouge de dégagement calculé à 10 m/s pour les véhicules et 1 m/s pour les piétons.');
        expect(p2).toBe('Les mêmes règles s’appliquent en Guadeloupe, en Martinique, en Guyane, à La Réunion, à Mayotte et à Saint-Pierre-et-Miquelon. La Nouvelle-Calédonie a repris l’IISR dans sa propre réglementation (2017), avec quelques différences.');
        expect(p3).toBe('Dans les autres pays et territoires, les règles diffèrent, parfois sur des points essentiels (rouge + jaune, vert clignotant, durée du jaune, calcul des dégagements). Cette liste est indicative, établie en décembre 2026, et ne constitue pas un avis juridique. Avant toute mise en œuvre, vérifiez la réglementation en vigueur sur votre territoire et faites valider le plan de feux par l’autorité compétente.');
    });

    it('met en évidence la mention sur l’avis juridique', () => {
        render(<ReglementationAppliquee />);
        expect(screen.getByText('ne constitue pas un avis juridique').tagName).toBe('STRONG');
    });

    describe('en anglais', () => {
        afterEach(() => definirLangue('fr'));

        it('traduit le titre et les trois paragraphes, avec le sigle IISR', () => {
            definirLangue('en');
            const { container } = render(<ReglementationAppliquee />);
            expect(screen.getByRole('heading', { name: 'Applicable regulations' })).toBeInTheDocument();
            const [p1, p2, p3] = Array.from(container.querySelectorAll('p')).map((p) => normaliser(p.textContent));
            expect(p1).toContain('TraCflux applies the French regulations for signalised intersections: Instruction interministérielle sur la signalisation routière (IISR');
            expect(p2).toContain('New Caledonia has adopted the IISR');
            expect(p3).toContain('does not constitute legal advice');
        });
    });
});
