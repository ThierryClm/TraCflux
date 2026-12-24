import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ExpertIADialog, { infobulleContexte, basculerPhrase, nomFichierExpertise } from './ExpertIADialog';
import { definirLangue } from '../i18n';
import { elementsExpertIA, resumeDemandeExpertIA, type EntreesExpertIA } from '../utils/expertIA';

const base: EntreesExpertIA = {
    projectProperties: { commune: 'Valence', ville: '' },
    groups: [{ type: 'VL' }, { type: 'VL' }, { type: 'P' }, { type: '' }, { type: '' }],
    conflictMatrix: [['', 5], [4, '']],
    traficRenseigne: false,
    jeuTrafic: 'HPM',
    detecteurModule: false,
    detecteurs: [],
    intersectionImage: null,
    actionData: [{ action: '' }, { action: '' }],
    diagram: [0, 0, 0, 0, 0].map(greenDuration => ({ greenDuration })),
    ouvrir: {},
};

// « Valider et continuer » ouvre Molted : window.open simulé par défaut.
let ouvrir: ReturnType<typeof vi.spyOn>;
beforeEach(() => { ouvrir = vi.spyOn(window, 'open').mockReturnValue({ opener: {} } as unknown as Window); });
afterEach(() => { ouvrir.mockRestore(); });

const afficher = (entrees: Partial<EntreesExpertIA> = {}, onValider = vi.fn()) => {
    const { elements, planExistant } = elementsExpertIA({ ...base, ...entrees });
    render(<ExpertIADialog isOpen onClose={() => {}} projetOuvert nomCarrefour="Carrefour test" nomPlan="PF1"
        elements={elements} planExistant={planExistant} onValider={onValider} />);
    return onValider;
};

describe('elementsExpertIA', () => {
    it('marque chaque élément selon le dossier et déduit la nature de l’étude', () => {
        const { elements, planExistant } = elementsExpertIA(base);
        const etat = Object.fromEntries(elements.map(e => [e.id, e.renseigne]));
        expect(etat).toEqual({ proprietes: true, formulaire: true, matrice: true, trafic: false,
            detecteurs: false, image: false, conditions: false, diagramme: false });
        expect(planExistant).toBe(false);
    });

    it('nouveau projet : 8 groupes sans type, lignes d’actions vides et dates automatiques ne comptent pas', () => {
        const { elements } = elementsExpertIA({ ...base, groups: Array(8).fill({ type: '' }),
            projectProperties: { commune: '', dateCreation: '2026-12-23', dateModification: '2026-12-23T10:00:00Z' } });
        expect(elements.find(e => e.id === 'proprietes')?.renseigne).toBe(false);
        expect(elements.find(e => e.id === 'formulaire')?.renseigne).toBe(false);
        expect(elements.find(e => e.id === 'conditions')?.renseigne).toBe(false);
        expect(elementsExpertIA({ ...base, actionData: [{ action: 'Escamotage' }, { action: '' }] })
            .elements.find(e => e.id === 'conditions')?.detail).toBe('1 action');
    });

    it('optimise à partir de 80 % des groupes avec début et fin, formulaire et matrice saisis', () => {
        const verts = (n: number) => [0, 1, 2, 3, 4].map(i => ({ greenDuration: i < n ? 20 : 0 }));
        expect(elementsExpertIA({ ...base, diagram: verts(3) }).planExistant).toBe(false);
        expect(elementsExpertIA({ ...base, diagram: verts(4) }).planExistant).toBe(true);
        expect(elementsExpertIA({ ...base, diagram: verts(5), conflictMatrix: [['', '']] }).planExistant).toBe(false);
        expect(elementsExpertIA({ ...base, diagram: verts(5), groups: Array(5).fill({ type: '' }) }).planExistant).toBe(false);
    });
});

describe('ExpertIADialog', () => {
    it('annonce une conception quand le diagramme est vide', () => {
        afficher();
        expect(screen.getByRole('heading', { name: 'Expert IA' })).toBeInTheDocument();
        expect(screen.getByText('Concevoir le plan de feux PF1')).toBeInTheDocument();
    });

    it('annonce une optimisation quand le plan a des verts', () => {
        afficher({ diagram: [20, 20, 20, 20, 0].map(greenDuration => ({ greenDuration })) });
        expect(screen.getByText('Optimiser le plan de feux PF1')).toBeInTheDocument();
    });

    it('coche d’office les éléments renseignés, permet d’en retirer un, et transmet la sélection', () => {
        const onValider = afficher();
        const matrice = screen.getByRole('button', { name: /^Matrice/ });
        expect(matrice).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: /^Trafic/ })).toBeDisabled();
        fireEvent.click(matrice);
        expect(matrice).toHaveAttribute('aria-pressed', 'false');
        fireEvent.click(screen.getByRole('button', { name: 'Valider et continuer' }));
        expect(onValider).toHaveBeenCalledWith({ mode: 'conception', elements: ['proprietes', 'formulaire'], objectif: '' });
        expect(screen.getByText('Demande prête')).toBeInTheDocument();
        // Pas d'onglet ouvert d'office : l'utilisateur lit la suite, puis ouvre Molted.
        expect(ouvrir).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
        // L'agent de la page Molted.studio connaît déjà TraCflux.
        expect(ouvrir).toHaveBeenCalledWith('https://molted.studio/fr/dreams/ai-agent-for-traffic-signal-design', '_blank');
        fireEvent.click(screen.getByRole('button', { name: 'J’ai déjà un compte' }));
        expect(ouvrir).toHaveBeenCalledWith('https://www.molted.cloud/fr/dashboard', '_blank');
    });

    it('propose de compléter un élément manquant', () => {
        const trafic = vi.fn();
        afficher({ ouvrir: { trafic } });
        fireEvent.click(screen.getByRole('button', { name: 'Compléter Trafic' }));
        expect(trafic).toHaveBeenCalled();
    });
});

describe('ExpertIADialog — signature Molted', () => {
    it('affiche Molted.cloud et son logo, lien vers le site', () => {
        afficher();
        const lien = screen.getByRole('link', { name: /Molted\.cloud/ });
        expect(lien).toHaveAttribute('href', 'https://molted.studio/fr/dreams/ai-agent-for-traffic-signal-design');
        expect(screen.getByAltText('Logo Molted')).toBeInTheDocument();
    });
});

describe('ExpertIADialog — champ de contexte', () => {
    it('explique en infobulle que la discussion avec l’agent affinera l’expertise', () => {
        afficher();
        expect(screen.getByLabelText('Objectif ou autre information')).toHaveAttribute('title', infobulleContexte());
        expect(screen.getByText(/^Molted/, { selector: 'label' })).toHaveAttribute('title', infobulleContexte());
    });
});

describe('ExpertIADialog — ouverture de Molted.cloud', () => {
    it('ouvre le site dans un nouvel onglet', () => {
        const onglet = { opener: {} };
        const open = vi.spyOn(window, 'open').mockReturnValue(onglet as unknown as Window);
        afficher();
        fireEvent.click(screen.getByRole('link', { name: /Molted\.cloud/ }));
        expect(open).toHaveBeenCalledWith('https://molted.studio/fr/dreams/ai-agent-for-traffic-signal-design', '_blank');
        expect(onglet.opener).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
        open.mockRestore();
    });

    it('dit que le cadre bloque l’onglet, au lieu de ne rien faire', () => {
        const open = vi.spyOn(window, 'open').mockReturnValue(null);
        afficher();
        fireEvent.click(screen.getByRole('link', { name: /Molted\.cloud/ }));
        expect(screen.getByRole('status')).toHaveTextContent('bloque l’ouverture d’un nouvel onglet');
        open.mockRestore();
    });
});

describe('ExpertIADialog — texte de la demande', () => {
    it('copie un résumé à coller dans la discussion', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        const { elements, planExistant } = elementsExpertIA(base);
        render(<ExpertIADialog isOpen onClose={() => {}} projetOuvert nomCarrefour="Carrefour test" nomPlan="PF1"
            elements={elements} planExistant={planExistant}
            resumer={d => resumeDemandeExpertIA(d, { nomCarrefour: 'Carrefour test', nomPlan: 'PF1', elements })} />);
        fireEvent.change(screen.getByLabelText('Objectif ou autre information'), { target: { value: 'Bus prioritaires' } });
        fireEvent.click(screen.getByRole('button', { name: 'Valider et continuer' }));
        // La demande est copiée dès la validation.
        const texte = writeText.mock.calls[0][0] as string;
        expect(texte).toContain('Expertise TraCflux : concevoir le plan de feux PF1');
        expect(texte).toContain('Carrefour : Carrefour test');
        expect(texte).toContain('- Matrice : 2 temps de dégagement saisis');
        expect(texte).toContain('Données d’entrée exploitées (fichier projet joint, complet) :');
        expect(texte).toContain('Données non renseignées :');
        expect(texte).toContain('Bus prioritaires');
        expect(await screen.findByRole('button', { name: 'Demande copiée' })).toBeInTheDocument();
    });
});

describe('ExpertIADialog — en anglais', () => {
    afterEach(() => definirLangue('fr'));

    it('traduit le bandeau, les tuiles et le bouton', () => {
        definirLangue('en');
        afficher();
        expect(screen.getByText('Design signal plan PF1')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Matrix/ })).toHaveTextContent('2 clearance times entered');
        expect(screen.getByRole('button', { name: 'Confirm and continue' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Confirm and continue' }));
        fireEvent.click(screen.getByRole('button', { name: 'I already have an account' }));
        expect(ouvrir).toHaveBeenCalledWith('https://www.molted.cloud/en/dashboard', '_blank');
        fireEvent.click(screen.getByRole('button', { name: 'Create my account' }));
        expect(ouvrir).toHaveBeenCalledWith('https://molted.studio/dreams/ai-agent-for-traffic-signal-design', '_blank');
    });
});

describe('ExpertIADialog — nouveau carrefour sans données', () => {
    it('se valide dès que le contexte est écrit', () => {
        const { elements, planExistant } = elementsExpertIA({ ...base, projectProperties: {}, groups: Array(8).fill({ type: '' }),
            conflictMatrix: [], diagram: [] });
        render(<ExpertIADialog isOpen onClose={() => {}} projetOuvert nomCarrefour="" nomPlan="PF1" elements={elements} planExistant={planExistant} />);
        const valider = screen.getByRole('button', { name: 'Valider et continuer' });
        expect(valider).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Objectif ou autre information'), { target: { value: 'Carrefour en T, 4 voies' } });
        expect(valider).toBeEnabled();
    });
});

describe('ExpertIADialog — prompt Molted et suggestions', () => {
    const phraseExcel = 'Importer les données du carrefour depuis un fichier CSV (joint, exporté du tableur).';

    it('garde la liste fermée par défaut, et une case cochée écrit sa phrase dans le prompt', () => {
        afficher();
        const bouton = screen.getByRole('button', { name: /Suggestions/ });
        expect(bouton).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByRole('checkbox')).toBeNull();
        fireEvent.click(bouton);
        const prompt = screen.getByLabelText('Objectif ou autre information') as HTMLTextAreaElement;
        fireEvent.change(prompt, { target: { value: 'Carrefour en T' } });
        const excel = screen.getByRole('checkbox', { name: phraseExcel });
        fireEvent.click(excel);
        expect(prompt.value).toBe(`Carrefour en T\n${phraseExcel}`);
        expect(excel).toBeChecked();
        fireEvent.click(excel);
        expect(prompt.value).toBe('Carrefour en T');
    });

    it('coche la case d’une phrase déjà tapée, et la décoche si on l’efface', () => {
        afficher();
        fireEvent.click(screen.getByRole('button', { name: /Suggestions/ }));
        const prompt = screen.getByLabelText('Objectif ou autre information');
        fireEvent.change(prompt, { target: { value: phraseExcel } });
        expect(screen.getByRole('checkbox', { name: phraseExcel })).toBeChecked();
        fireEvent.change(prompt, { target: { value: 'autre chose' } });
        expect(screen.getByRole('checkbox', { name: phraseExcel })).not.toBeChecked();
    });

    it('retire une phrase sans abîmer le reste du texte', () => {
        expect(basculerPhrase('', 'A.')).toBe('A.');
        expect(basculerPhrase('Début\nA.\nFin', 'A.')).toBe('Début\nFin');
        expect(basculerPhrase('Début A. suite', 'A.')).toBe('Début  suite');
    });
});

describe('ExpertIADialog — sans projet ouvert', () => {
    it('propose de concevoir un nouveau carrefour à partir du seul prompt', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        const onValider = vi.fn();
        render(<ExpertIADialog isOpen onClose={() => {}} projetOuvert={false} nomCarrefour="" nomPlan="" planExistant={false}
            elements={[]} onValider={onValider}
            resumer={d => resumeDemandeExpertIA(d, { nomCarrefour: '', nomPlan: '', elements: [], nouveau: true })} />);
        expect(screen.getByText('Concevoir un nouveau carrefour')).toBeInTheDocument();
        expect(screen.queryByText('Données d’entrée exploitées par l’expert :')).toBeNull();
        const valider = screen.getByRole('button', { name: 'Valider et continuer' });
        expect(valider).toBeDisabled();
        fireEvent.change(screen.getByLabelText('Objectif ou autre information'), { target: { value: 'X = 4,85 ; Y = 45,76' } });
        fireEvent.click(valider);
        expect(onValider).toHaveBeenCalledWith({ mode: 'conception', elements: [], objectif: 'X = 4,85 ; Y = 45,76' });
        expect(writeText).toHaveBeenCalledWith('Expertise TraCflux : concevoir un nouveau carrefour\n\nX = 4,85 ; Y = 45,76');
    });
});

describe('ExpertIADialog — fichier projet joint et étude rendue', () => {
    beforeEach(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
    });

    it('nomme le fichier joint d’après le projet', () => {
        expect(nomFichierExpertise('Carrefour A.json')).toBe('Carrefour A_expertise-ia.json');
        expect(nomFichierExpertise('A/B')).toBe('A_B_expertise-ia.json');
        expect(nomFichierExpertise('  ')).toBe('projet_expertise-ia.json');
    });

    it('enregistre le projet complet à la validation, même avec des tuiles décochées', () => {
        const enregistrerProjet = vi.fn();
        const { elements, planExistant } = elementsExpertIA(base);
        render(<ExpertIADialog isOpen onClose={() => {}} projetOuvert nomCarrefour="C" nomPlan="PF1"
            elements={elements} planExistant={planExistant} fichierProjet="C_expertise-ia.json" enregistrerProjet={enregistrerProjet} />);
        expect(screen.getByText(/Le fichier projet joint est complet/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: /Matrice/ }));
        fireEvent.click(screen.getByRole('button', { name: 'Valider et continuer' }));
        expect(enregistrerProjet).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/joignez le fichier projet enregistré \(C_expertise-ia\.json\)/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le fichier projet' }));
        expect(enregistrerProjet).toHaveBeenCalledTimes(2);
    });

    it('n’enregistre rien sans projet ouvert', () => {
        const enregistrerProjet = vi.fn();
        render(<ExpertIADialog isOpen onClose={() => {}} projetOuvert={false} nomCarrefour="" nomPlan=""
            elements={[]} planExistant={false} enregistrerProjet={enregistrerProjet} />);
        fireEvent.change(screen.getByLabelText('Objectif ou autre information'), { target: { value: 'Nouveau carrefour' } });
        fireEvent.click(screen.getByRole('button', { name: 'Valider et continuer' }));
        expect(enregistrerProjet).not.toHaveBeenCalled();
        expect(screen.getByText(/il s’ouvre comme un nouveau projet/)).toBeInTheDocument();
    });

    it('importe l’étude rendue depuis la fenêtre', () => {
        const importerEtude = vi.fn();
        const { elements, planExistant } = elementsExpertIA(base);
        render(<ExpertIADialog isOpen onClose={() => {}} projetOuvert nomCarrefour="C" nomPlan="PF1"
            elements={elements} planExistant={planExistant} importerEtude={importerEtude} />);
        fireEvent.click(screen.getByRole('button', { name: 'Importer l’étude rendue' }));
        expect(importerEtude).toHaveBeenCalledTimes(1);
    });
});

describe('resumeDemandeExpertIA — données décochées', () => {
    it('les cite en référence, distinctes des données non renseignées', () => {
        const { elements, planExistant } = elementsExpertIA(base);
        const coches = elements.filter(e => e.renseigne && e.id !== 'matrice').map(e => e.id);
        const texte = resumeDemandeExpertIA({ mode: planExistant ? 'optimisation' : 'conception', elements: coches, objectif: '' },
            { nomCarrefour: 'C', nomPlan: 'PF1', elements });
        const reference = texte.split('Autres données du fichier, en référence seulement :')[1] ?? '';
        expect(reference).toContain('- Matrice');
    });
});

describe('ExpertIADialog — Molted après la copie et l’enregistrement', () => {
    const preparer = (writeText: ReturnType<typeof vi.fn>, enregistrerProjet: () => Promise<boolean>) => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        const { elements, planExistant } = elementsExpertIA(base);
        render(<ExpertIADialog isOpen onClose={() => {}} projetOuvert nomCarrefour="C" nomPlan="PF1"
            elements={elements} planExistant={planExistant} resumer={() => 'demande'}
            fichierProjet="C_expertise-ia.json" enregistrerProjet={enregistrerProjet} />);
        fireEvent.click(screen.getByRole('button', { name: 'Valider et continuer' }));
    };

    it('passe les deux boutons au vert puis débloque Molted', async () => {
        preparer(vi.fn().mockResolvedValue(undefined), vi.fn().mockResolvedValue(true));
        expect(await screen.findByRole('button', { name: 'Demande copiée' })).toHaveClass('eia-btn-fait');
        expect(await screen.findByRole('button', { name: 'Fichier projet enregistré' })).toHaveClass('eia-btn-fait');
        expect(screen.getByRole('button', { name: 'Créer mon compte' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'J’ai déjà un compte' })).toBeEnabled();
    });

    it('garde Molted grisé tant que le fichier n’est pas enregistré', async () => {
        const enregistrerProjet = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
        preparer(vi.fn().mockResolvedValue(undefined), enregistrerProjet);
        await screen.findByRole('button', { name: 'Demande copiée' });
        const essai = screen.getByRole('button', { name: 'Créer mon compte' });
        expect(essai).toBeDisabled();
        expect(essai).toHaveAttribute('title', 'Copiez d’abord la demande et enregistrez le fichier projet.');
        expect(screen.getByRole('button', { name: 'J’ai déjà un compte' })).toBeDisabled();
        fireEvent.click(screen.getByRole('button', { name: 'Enregistrer le fichier projet' }));
        expect(await screen.findByRole('button', { name: 'Fichier projet enregistré' })).toBeInTheDocument();
        expect(essai).toBeEnabled();
    });

    it('affiche la demande à copier à la main si le navigateur refuse la copie', async () => {
        preparer(vi.fn().mockRejectedValue(new Error('refus')), vi.fn().mockResolvedValue(true));
        expect(await screen.findByLabelText('Texte de la demande')).toHaveValue('demande');
        await screen.findByRole('button', { name: 'Fichier projet enregistré' });
        expect(screen.getByRole('button', { name: 'Créer mon compte' })).toBeEnabled();
    });
});
