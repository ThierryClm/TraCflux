import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GreenWaveAboutModal from './GreenWaveAboutModal';

describe('GreenWaveAboutModal', () => {
    it.each([false, true])('présente la réglementation appliquée (mentions : %s)', (showCredits) => {
        render(<GreenWaveAboutModal onClose={vi.fn()} showCredits={showCredits} />);
        expect(screen.getByRole('heading', { name: 'Réglementation appliquée' })).toBeInTheDocument();
        expect(screen.getByText('ne constitue pas un avis juridique')).toBeInTheDocument();
        expect(screen.queryByText('GNU AGPL v3') !== null).toBe(showCredits);
    });
});
