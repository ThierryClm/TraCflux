import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MenuBar from './MenuBar';

afterEach(() => {
    vi.useRealTimers();
});

/** Ouvre Diagramme, puis déplie le sous-menu Scénarios. */
const ouvrirScenarios = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Diagramme' }));
    const entree = screen.getByRole('button', { name: /Scénarios/ }).closest('.menu-item-with-submenu');
    fireEvent.mouseEnter(entree);
    act(() => vi.runAllTimers());
    return entree;
};

describe('MenuBar — menu Diagramme ▸ Scénarios', () => {
    it('est grisé tant qu’aucun plan de feu n’a de scénario enregistré', () => {
        vi.useFakeTimers();
        render(<MenuBar scenariosPlans={[{ id: 1, nom: 'PF1', scenarios: [] }]} />);
        fireEvent.click(screen.getByRole('button', { name: 'Diagramme' }));
        const bouton = screen.getByRole('button', { name: /Scénarios/ });
        expect(bouton).toBeDisabled();
        // Grisé, il ne se déplie pas.
        fireEvent.mouseEnter(bouton.closest('.menu-item-with-submenu'));
        act(() => vi.runAllTimers());
        expect(screen.queryByText('Nuit')).not.toBeInTheDocument();
    });

    it('dit qu’aucun scénario n’est enregistré et renvoie vers Simulation', () => {
        vi.useFakeTimers();
        render(<MenuBar scenariosPlans={[{ id: 1, nom: 'PF1', scenarios: [] }]} />);
        fireEvent.click(screen.getByRole('button', { name: 'Diagramme' }));
        const bouton = screen.getByRole('button', { name: /Scénarios — aucun enregistré/ });
        expect(bouton).toBeDisabled();
        expect(bouton).toHaveAttribute('title', expect.stringContaining('Simulation'));
    });

    it('se place entre Capacité des plans de feu et Assistant conception', () => {
        vi.useFakeTimers();
        render(<MenuBar scenariosPlans={[{ id: 1, nom: 'PF1', scenarios: ['Nuit'] }]} />);
        fireEvent.click(screen.getByRole('button', { name: 'Diagramme' }));
        const libelles = screen.getAllByRole('button').map(b => b.textContent.trim());
        const index = libelles.findIndex(l => l.startsWith('Scénarios'));
        expect(index).toBeGreaterThan(-1);
        expect(libelles[index - 1]).toMatch(/^Capacité des plans de feu/);
        expect(libelles[index + 1]).toMatch(/^Assistant conception/);
        // L'expertise IA ferme la série : un sous-menu actif.
        const expertise = screen.getByRole('button', { name: /^Expertise IA/ });
        expect(expertise).toBeEnabled();
        expect(libelles[index + 2]).toMatch(/^Expertise IA/);
        // L'analyse du diagramme suit, active et sans dépendance au trafic.
        expect(libelles[index + 3]).toBe('Analyse du diagramme...');
        expect(screen.getByRole('button', { name: 'Analyse du diagramme...' })).toBeEnabled();
    });

    it('ouvre l\'analyse du diagramme', () => {
        vi.useFakeTimers();
        const onAction = vi.fn();
        render(<MenuBar onAction={onAction} />);
        fireEvent.click(screen.getByRole('button', { name: 'Diagramme' }));
        fireEvent.click(screen.getByRole('button', { name: 'Analyse du diagramme...' }));
        expect(onAction).toHaveBeenCalledWith('analyseDiagramme');
    });

    it('liste les scénarios préparés et envoie plan + nom', () => {
        vi.useFakeTimers();
        const onAction = vi.fn();
        render(<MenuBar onAction={onAction} scenariosPlans={[{ id: 3, nom: 'PF1', scenarios: ['Nuit', 'Pointe'] }]} />);
        ouvrirScenarios();
        const nuit = screen.getByRole('button', { name: 'Nuit' });
        expect(within(nuit.closest('.submenu-dropdown')).getByRole('button', { name: 'Pointe' })).toBeInTheDocument();
        fireEvent.click(nuit);
        expect(onAction).toHaveBeenCalledWith('scenario:3:Nuit');
    });

    it('précise le plan de feu seulement quand ils sont plusieurs', () => {
        vi.useFakeTimers();
        render(<MenuBar scenariosPlans={[
            { id: 1, nom: 'PF1', scenarios: ['Nuit'] },
            { id: 2, nom: 'PF2', scenarios: ['Pointe'] }
        ]} />);
        ouvrirScenarios();
        expect(screen.getByRole('button', { name: 'PF1 — Nuit' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'PF2 — Pointe' })).toBeInTheDocument();
    });
});

describe('MenuBar — Expertise IA et Molted.studio', () => {
    it('ouvre directement la fenêtre Expert IA depuis Diagramme', () => {
        const onAction = vi.fn();
        render(<MenuBar onAction={onAction} scenariosPlans={[]} />);
        fireEvent.click(screen.getByRole('button', { name: 'Diagramme' }));
        fireEvent.click(screen.getByRole('button', { name: 'Expertise IA' }));
        expect(onAction).toHaveBeenCalledWith('expertiseIA');
    });

    it('reste disponible sans projet ouvert, seule entrée active du menu Diagramme', () => {
        const onAction = vi.fn();
        render(<MenuBar onAction={onAction} scenariosPlans={[]} hasActiveProject={false} />);
        fireEvent.click(screen.getByRole('button', { name: 'Diagramme' }));
        expect(screen.getByRole('button', { name: 'Nouveau plan de feu...' })).toBeDisabled();
        fireEvent.click(screen.getByRole('button', { name: 'Expertise IA' }));
        expect(onAction).toHaveBeenCalledWith('expertiseIA');
    });

    it('place Molted.studio sous le rapport de diagnostic, dans À propos', () => {
        const onAction = vi.fn();
        render(<MenuBar onAction={onAction} scenariosPlans={[]} />);
        fireEvent.click(screen.getByRole('button', { name: 'A propos' }));
        const diag = screen.getByRole('button', { name: 'Rapport de diagnostic...' });
        const studio = screen.getByRole('button', { name: 'Molted.studio' });
        expect(diag.compareDocumentPosition(studio) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        fireEvent.click(studio);
        expect(onAction).toHaveBeenCalledWith('moltedStudio');
    });
});
