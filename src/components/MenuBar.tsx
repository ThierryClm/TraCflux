import { useState, useRef, useEffect, useMemo } from 'react';
import type { ReactElement } from 'react';
import { setMainOverlayOpen } from '../hooks/usePopupWindow';
import type { PermissionFlag } from '../hooks/useAuth';
import type { ModeAffichage } from '../utils/modeAffichage';
import type { PrefsInfobulles } from '../hooks/usePreferencesEspaceTravail';
import { SECTIONS_VERROU, usePrefsVerrou } from '../utils/verrouSaisie';
import { definirOuvertureMenu, libelleMenu, trouverEntreeMenu } from '../utils/renvoiMenu';
import { toast } from '../utils/toast';
import './MenuBar.css';
import LanguageSwitch from './LanguageSwitch';
import { INFOBULLE_ASSISTANT } from '../utils/prerequisAssistant';

/** Une entrée de menu : action, case à cocher, séparateur, en-tête, sous-menu ou curseur. */
interface ElementMenu {
    label?: string;
    /** Libellé de l'autre état, pour une entrée dont le libellé bascule. */
    labelAlterne?: string;
    action?: string;
    /** 'separator', 'header', 'submenu' ou 'slider' ; absent pour une simple action. */
    type?: string;
    disabled?: boolean;
    title?: string;
    /** Case à cocher de premier niveau, avec sa colonne de coche réservée. */
    toggle?: boolean;
    checked?: boolean;
    /** Laisser le menu ouvert après le clic, pour enchaîner les réglages. */
    keepSubmenuOpen?: boolean;
    submenuId?: string;
    submenu?: ElementMenu[];
    /** Entrée de thème de couleur, cochée quand le thème est actif. */
    themeId?: string;
    min?: number;
    max?: number;
    value?: number;
    unit?: string;
    sliderId?: string;
}

/** Un menu de la barre : liste déroulante, ou action directe sans liste. */
interface Menu {
    label: string;
    disabled?: boolean;
    action?: string;
    items?: ElementMenu[];
}

/** Où conduit un chemin de l'aide : sous-menus à déplier et entrée à signaler. */
const resoudreCheminMenu = (menus: Record<string, Menu>, [tete, ...suite]: string[]) => {
    const trouve = Object.entries(menus).find(([, menu]) => libelleMenu(menu.label) === libelleMenu(tete));
    if (!trouve) return null;
    const [cle, menu] = trouve;
    const sousMenus: string[] = [];
    let entrees = menu.items ?? [];
    let cible: string | null = null;
    for (const libelle of suite) {
        const entree = trouverEntreeMenu(entrees, libelle);
        if (!entree) return null;
        cible = entree.label ?? null;
        // Une entrée grisée ne se déplie pas : c'est elle que l'on signale.
        if (entree.disabled) break;
        if (entree.submenuId) sousMenus.push(entree.submenuId);
        entrees = entree.submenu ?? [];
    }
    return { cle, sousMenus, cible };
};

/** État de l'application que la barre reflète (coches, entrées grisées). */
export interface OptionsMenuBar {
    projectModified?: boolean;
    isExampleProject?: boolean;
    dossierReadOnly?: boolean;
    phasageBulleEnabled?: boolean;
    simulationEnabled?: boolean;
    activeTab?: string;
    colorTheme?: string;
    showParameters?: boolean;
    showComments?: boolean;
    showRemarks?: boolean;
    commentsMode?: ModeAffichage;
    remarksMode?: ModeAffichage;
    showActionDescription?: boolean;
    descriptionMode?: ModeAffichage;
    showCapacityReserve?: boolean;
    detecteurModule?: boolean;
    showGroupNamesForm?: boolean;
    showGroupNamesMatrix?: boolean;
    showGroupNamesDiagram?: boolean;
    showFloatingProperties?: boolean;
    showFloatingDetecteurs?: boolean;
    showFloatingForm?: boolean;
    showFloatingMatrix?: boolean;
    showFloatingConflicts?: boolean;
    showFloatingTraffic?: boolean;
    showFloatingDiagnostic?: boolean;
    showFloatingDiagram?: boolean;
    showFloatingConditions?: boolean;
    showFloatingVariables?: boolean;
    showFloatingLegend?: boolean;
    showFloatingRemarks?: boolean;
    showFloatingImage?: boolean;
    hasIntersectionImage?: boolean;
    hasMultiplePf?: boolean;
    matricesLocked?: boolean;
    tooltipPrefs?: Partial<PrefsInfobulles>;
    toastPrefs?: Partial<Record<'success' | 'error' | 'info', boolean>>;
    openPropertiesOnNewProject?: boolean;
    showWrapFlash?: boolean;
    showSaveReminder?: boolean;
    /** L'appelant passe tout l'état de mise en page ; la barre n'en lit qu'une partie. */
    [autre: string]: unknown;
}

interface RepertoireRecent {
    name?: string;
    path?: string;
}

export interface MenuBarProps {
    onAction?: (action: string) => void;
    importedFiles?: { id: string | number; name: string }[];
    recentDirectories?: RepertoireRecent[];
    recentOpenDirs?: RepertoireRecent[];
    recentImportDirs?: RepertoireRecent[];
    recentSaveDirs?: RepertoireRecent[];
    currentUser?: { username?: string; isAdmin?: boolean } | null;
    hasPermission?: (permission: PermissionFlag) => boolean;
    hasActiveProject?: boolean;
    onManageUsers?: () => void;
    biCarrefourSeparator?: number | null;
    layoutOptions?: OptionsMenuBar;
    pixelsPerSecond?: number;
    onPixelsPerSecondChange?: (value: number) => void;
    showMicroOnHover?: boolean;
    /** Menu ouvert d'office (accueil, aucun projet chargé). */
    initialOpenMenu?: string | null;
    accountsEnabled?: boolean;
    pfCount?: number;
    /** Le plan affiché a du trafic : la suggestion de durée du cycle est possible. */
    traficRenseigne?: boolean;
    assistantPret?: boolean;
    assistantBlocage?: string;
    /** Scénarios enregistrés, plan de feu par plan de feu (menu Diagramme ▸ Scénarios). */
    scenariosPlans?: PlanScenariosMenu[];
    /** Aucun groupe n'a encore de vert : l'analyse n'a rien à examiner. */
    diagrammeSansValeur?: boolean;
    /** Aucune case de la matrice des temps interverts n'est renseignée. */
    matriceVide?: boolean;
}

/** Scénarios enregistrés d'un plan de feu, pour le menu Diagramme ▸ Scénarios. */
export interface PlanScenariosMenu {
    id: number;
    nom: string;
    scenarios: string[];
}

const MenuBar = ({
    onAction,
    recentOpenDirs = [],
    recentSaveDirs = [],
    currentUser = null,
    hasPermission = () => true,
    hasActiveProject = true,
    onManageUsers,
    biCarrefourSeparator = null,
    layoutOptions = {},
    pixelsPerSecond = 10,
    onPixelsPerSecondChange,
    showMicroOnHover = true,
    initialOpenMenu = null,
    accountsEnabled = false,
    pfCount = 0,
    traficRenseigne = false,
    assistantPret = false,
    assistantBlocage = '',
    scenariosPlans = [],
    diagrammeSansValeur = false,
    matriceVide = false
}: MenuBarProps) => {
    const tip = (texte: string | undefined) => layoutOptions.tooltipPrefs?.menu !== false ? texte : undefined;
    const [openMenu, setOpenMenu] = useState<string | null>(initialOpenMenu);
    const verrou = usePrefsVerrou();
    // L'entrée de tête du sous-menu « Verrouillage saisie » bascule avec l'état.
    const toutVerrouille = SECTIONS_VERROU.every(section => verrou[section]);
    const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
    // Troisième niveau : un sous-menu ouvert à l'intérieur d'un sous-menu
    // (ex. Diagramme ▸ Options ▸ Style de flèche).
    const [openNestedSubmenu, setOpenNestedSubmenu] = useState<string | null>(null);
    // Entrée à signaler après un renvoi de l'aide ; `n` relance le signal sur la même entrée.
    const [repere, setRepere] = useState<{ libelle: string; n: number } | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    // Timer pour l'ouverture différée au survol (filtre les passages rapides)

    // Drapeau « import Excel » : la fonctionnalité dépend du modèle de
    // fichier Excel (mises en page variables d'un éditeur à l'autre) et n'est
    // pas généralisée. Désactivée par défaut pour tous les utilisateurs.
    //
    // Débloquée automatiquement quand l'utilisateur connecté est « ThierryClm »
    // (compte de l'auteur, qui en a un usage actif sur ses propres projets).
    //
    // Secours : drapeau localStorage pour les besoins de développement /
    // test sans authentification :
    //   localStorage.setItem('excelImportEnabled', 'true');
    //
    // Note : le code étant publié sous AGPL v3, le nom de compte ci-dessous
    // est visible publiquement. C'est une convention de visibilité, pas une
    // sécurité — quiconque créerait un compte « ThierryClm » sur son
    // installation locale pourrait débloquer la fonctionnalité (cas d'usage
    // attendu pour un développeur qui contribue à améliorer l'import).
    const excelImportEnabled = (() => {
        if (currentUser?.username === 'ThierryClm') return true;
        try {
            return localStorage.getItem('excelImportEnabled') === 'true';
        } catch {
            return false;
        }
    })();

    // Le menu d'accueil (Fichier, ouvert d'office tant qu'aucun projet n'est
    // chargé) doit se refermer dès qu'un projet arrive. Sans cela il restait
    // ouvert indéfiniment : la barre demeurait en mode « bascule au survol »,
    // et le premier clic de l'utilisateur refermait le menu au lieu de
    // l'ouvrir — d'où l'impression qu'il s'ouvre et se referme aussitôt.
    useEffect(() => {
        setOpenMenu(initialOpenMenu);
        setOpenSubmenu(null);
        setOpenNestedSubmenu(null);
    }, [initialOpenMenu]);

    // Tant qu'un menu est déployé, les fenêtres détachées ne remontent pas au
    // premier plan : ce sont des fenêtres de l'OS, elles masqueraient le menu
    // une seconde après son ouverture.
    useEffect(() => {
        setMainOverlayOpen('menubar', !!openMenu);
        return () => setMainOverlayOpen('menubar', false);
    }, [openMenu]);

    // Signale l'entrée visée par l'aide, le temps de la repérer dans le menu ouvert.
    useEffect(() => {
        if (!repere) return;
        const entrees = menuRef.current?.querySelectorAll<HTMLElement>('.menu-item') ?? [];
        const entree = [...entrees].reverse().find(el => libelleMenu(el.textContent ?? '') === libelleMenu(repere.libelle));
        entree?.classList.add('menu-repere');
        entree?.scrollIntoView?.({ block: 'nearest' });
        const t = setTimeout(() => entree?.classList.remove('menu-repere'), 2500);
        return () => { clearTimeout(t); entree?.classList.remove('menu-repere'); };
    }, [repere]);

    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node | null)) {
                setOpenMenu(null);
                setOpenSubmenu(null);
                setOpenNestedSubmenu(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleMenuClick = (menuName: string) => {
        setOpenMenu(openMenu === menuName ? null : menuName);
        setOpenSubmenu(null);
        setOpenNestedSubmenu(null);
    };

    const handleItemClick = (action: string | undefined, keepSubmenuOpen = false) => {
        if (!keepSubmenuOpen) {
            setOpenMenu(null);
            setOpenSubmenu(null);
            setOpenNestedSubmenu(null);
        }

        // Handle special actions
        if (action === 'manageUsers' && onManageUsers) {
            onManageUsers();
            return;
        }

        if (onAction && action) {
            onAction(action);
        }
    };

    const handleSubmenuHover = (submenuId: string | undefined) => {
        setOpenSubmenu(submenuId ?? null);
    };

    // Build imported files submenu dynamically

    // Build recent directories submenu dynamically

    // Build recent open directories submenu
    const recentOpenDirsSubmenu: ElementMenu[] = [
        { label: 'Parcourir...', action: 'open' },
        ...(recentOpenDirs.length > 0 ? [
            { type: 'separator' },
            { label: 'Répertoires récents', type: 'header' },
            ...recentOpenDirs.map((dir, idx) => ({
                label: dir.name,
                action: `openFromRecentDir:${idx}`
            }))
        ] : [])
    ];

    // Build recent import directories submenu

    // Build recent save directories submenu
    const recentSaveDirsSubmenu: ElementMenu[] = [
        { label: 'Parcourir...', action: 'save' },
        ...(recentSaveDirs.length > 0 ? [
            { type: 'separator' },
            { label: 'Répertoires récents', type: 'header' },
            ...recentSaveDirs.map((dir, idx) => ({
                label: dir.name,
                action: `saveToRecentDir:${idx}`
            }))
        ] : [])
    ];

    // Scénarios enregistrés de tous les plans de feu. Le sous-menu les liste
    // plan par plan ; il reste grisé tant qu'aucun plan n'en a enregistré,
    // puisqu'il n'y aurait rien à proposer. Le nom du plan ne paraît que
    // lorsqu'il y en a plusieurs : sinon c'est du bruit.
    const scenariosEnregistres = useMemo<ElementMenu[]>(() => {
        const plans = scenariosPlans.filter(p => p.scenarios.length > 0);
        const plusieursPlans = plans.length > 1;
        return plans.flatMap(plan => plan.scenarios.map(nom => ({
            label: plusieursPlans ? `${plan.nom} — ${nom}` : nom,
            action: `scenario:${plan.id}:${nom}`,
            title: `Ouvrir « ${nom} » dans le plan de feu ${plan.nom} et rendre ce plan actif`
        })));
    }, [scenariosPlans]);

    const menus: Record<string, Menu> = {
        fichier: {
            label: 'Fichier',
            items: [
                // Grisé seulement si un projet est ouvert et non modifié.
                // Sur l'écran d'accueil (aucun projet), l'entrée reste active
                // pour permettre de démarrer un projet.
                { label: 'Nouveau projet', action: 'new', disabled: hasActiveProject && !layoutOptions.projectModified },
                ...(recentOpenDirs.length > 0 ? [{
                    label: 'Ouvrir un projet...',
                    type: 'submenu',
                    submenuId: 'openRecent',
                    submenu: recentOpenDirsSubmenu
                }] : [{ label: 'Ouvrir un projet...', action: 'open' }]),
                { label: 'Restaurer un projet récent...', action: 'openLocalStorage' },
                ...(recentSaveDirs.length > 0 ? [{
                    label: 'Sauvegarder...',
                    type: 'submenu',
                    submenuId: 'saveRecent',
                    submenu: recentSaveDirsSubmenu,
                    disabled: !hasPermission('canSave') || !hasActiveProject || layoutOptions.isExampleProject || layoutOptions.dossierReadOnly,
                    title: layoutOptions.dossierReadOnly ? 'Dossier en lecture seule : non enregistrable' : (layoutOptions.isExampleProject ? 'Projet exemple : non enregistrable' : (!hasActiveProject ? 'Aucun projet ouvert' : ''))
                }] : [{
                    label: 'Sauvegarder',
                    action: 'save',
                    disabled: !hasPermission('canSave') || !hasActiveProject || layoutOptions.isExampleProject || layoutOptions.dossierReadOnly,
                    title: layoutOptions.dossierReadOnly ? 'Dossier en lecture seule : non enregistrable' : (layoutOptions.isExampleProject ? 'Projet exemple : non enregistrable' : (!hasActiveProject ? 'Aucun projet ouvert' : ''))
                }]),
                { type: 'separator' },
                {
                    label: 'Importer',
                    type: 'submenu',
                    submenuId: 'importer',
                    submenu: [
                        {
                            label: 'Projet TraCflux externe...',
                            action: 'importProjectPf',
                            disabled: !hasActiveProject,
                            title: !hasActiveProject ? 'Aucun projet ouvert' : 'Ajouter les plans de feux d\'un autre projet TraCflux (même carrefour) pour comparer. Ils sont renommés « _ext ».'
                        },
                        {
                            label: 'Projet DiagFeux (.dfe)... (ébauche)',
                            action: 'importDiagfeux',
                            title: 'Importer le plan de feux d\'un projet DiagFeux (CEREMA). Fichier .dfe (contenu XML ouvert). La géométrie n\'est pas reprise. Fonction en cours de développement : jamais confrontée à un fichier réel, le résultat demande vérification.'
                        },
                        {
                            label: 'Projet Excel...',
                            action: 'import',
                            disabled: !hasPermission('canImportExcel') || !excelImportEnabled,
                            title: !excelImportEnabled ? 'Fonctionnalité envisageable selon modèle — non opérationnelle dans cette version' : 'Importation sur mesure pour une collectivité.'
                        },
                        {
                            label: 'Fichier contrôleur...',
                            disabled: true,
                            title: 'À venir : import d\'un fichier de programmation de contrôleur de carrefour. Évolution prévue pour l\'interopérabilité — non opérationnelle dans cette version.'
                        }
                    ]
                },
                {
                    label: 'Exporter',
                    type: 'submenu',
                    submenuId: 'exporter',
                    disabled: !hasActiveProject,
                    submenu: [
                        {
                            label: 'Projet TraCflux...',
                            action: 'exportPfSubset',
                            title: 'Exporter une copie du projet ne contenant que les plans de feux sélectionnés. Le projet courant n\'est pas modifié.'
                        },
                        {
                            label: 'Projet DiagFeux (.dfe)...',
                            action: 'exportDiagfeux',
                            disabled: true,
                            title: 'À venir : export au format DiagFeux. Nécessite de reconstruire un modèle par phases (2 à 3 phases) depuis le modèle par groupes de TraCflux, plus général — chantier dédié, après validation de l\'import sur un fichier réel.'
                        }
                    ]
                },
                { label: 'Liens externes...', action: 'externalLinks', disabled: !hasActiveProject, title: !hasActiveProject ? 'Aucun projet ouvert' : '' },
                { type: 'separator' },
                { label: 'Imprimer le projet...', action: 'printDossier', disabled: !hasActiveProject, title: !hasActiveProject ? 'Aucun projet ouvert' : '' },
                {
                    label: 'Exporter en PNG',
                    disabled: !hasActiveProject,
                    title: !hasActiveProject ? 'Aucun projet ouvert' : '',
                    type: 'submenu',
                    submenuId: 'exportPng',
                    submenu: ((): ElementMenu[] => {
                        const inEditMode = !layoutOptions.phasageBulleEnabled && !layoutOptions.simulationEnabled;
                        return [
                            {
                                label: 'Formulaire',
                                action: 'exportPngFormulaire',
                                disabled: layoutOptions.activeTab !== 'config',
                                title: layoutOptions.activeTab !== 'config' ? 'Activez l\'onglet Configuration pour rendre cet export disponible' : ''
                            },
                            {
                                label: 'Diagramme',
                                action: 'exportPngDiagramme',
                                disabled: !inEditMode,
                                title: !inEditMode ? 'Désactivez le mode Phasage bulle / Simulation pour afficher le diagramme' : ''
                            },
                            {
                                label: 'Matrice interverts',
                                action: 'exportPngMatrice',
                                disabled: layoutOptions.activeTab !== 'matrix',
                                title: layoutOptions.activeTab !== 'matrix' ? 'Activez l\'onglet Matrice pour rendre cet export disponible' : ''
                            },
                            {
                                label: 'Conditions de micro-régulation',
                                action: 'exportPngMicroRegulation',
                                disabled: !inEditMode,
                                title: !inEditMode ? 'Désactivez le mode Phasage bulle / Simulation pour afficher la table' : ''
                            },
                            {
                                label: 'Image du carrefour',
                                action: 'exportPngImageCarrefour',
                                disabled: !layoutOptions.simulationEnabled,
                                title: !layoutOptions.simulationEnabled ? 'Activez le mode Simulation pour afficher l\'image' : ''
                            },
                            {
                                label: 'Capacité utilisée',
                                action: 'exportPngCapaciteUtilisee',
                                disabled: layoutOptions.activeTab !== 'traffic',
                                title: layoutOptions.activeTab !== 'traffic' ? 'Activez l\'onglet Trafic pour rendre cet export disponible' : ''
                            },
                            {
                                label: 'Phasage bulle',
                                action: 'exportPngPhasageBulle',
                                disabled: !layoutOptions.phasageBulleEnabled,
                                title: !layoutOptions.phasageBulleEnabled ? 'Activez le mode Phasage bulle pour rendre cet export disponible' : ''
                            }
                        ];
                    })()
                },
                { type: 'separator' },
                { label: 'Fermer', action: 'close' }
            ]
        },
        miseEnPage: {
            label: 'Mise en page',
            disabled: !hasActiveProject,
            items: [
                {
                    // Masque d'un coup les éléments de confort (commentaires,
                    // remarques, réserve, noms GF, détecteurs, conditions micro,
                    // variables) sans rien changer aux données.
                    label: 'Mode essentiel',
                    action: 'toggleModeEssentiel',
                    toggle: true,
                    checked: !!layoutOptions.modeEssentiel,
                    keepSubmenuOpen: true,
                    title: 'Allège la fenêtre de travail : masque commentaires, remarques, réserve de capacité, noms GF sur la matrice et le diagramme, détecteurs, conditions micro et variables.'
                },
                { type: 'separator' },
                /* Trois groupes, un par partie de la fenêtre : configuration
                   générale, diagramme, matrice. Chacun porte sa case « Nom des
                   GFx », qui ne vaut que pour lui — l'ancien sous-menu à trois
                   sections obligeait à choisir section par section. */
                {
                    label: 'Configuration',
                    type: 'submenu',
                    submenuId: 'configuration',
                    submenu: [
                        { label: 'Affichage', action: 'toggleParameters', checked: layoutOptions.showParameters, keepSubmenuOpen: true },
                        { label: 'Nom des GFx', action: 'toggleGroupNamesForm', checked: layoutOptions.showGroupNamesForm, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: 'Réserve de capacité', action: 'toggleCapacityReserve', checked: layoutOptions.showCapacityReserve, keepSubmenuOpen: true },
                            { label: 'Détecteur', action: 'toggleDetecteurModule', checked: layoutOptions.detecteurModule, keepSubmenuOpen: true }
                        ])
                    ]
                },
                {
                    label: 'Diagramme',
                    type: 'submenu',
                    submenuId: 'diagramme',
                    submenu: [
                        ...(layoutOptions.modeEssentiel ? [] : [
                        { label: 'Nom des GFx', action: 'toggleGroupNamesDiagram', checked: layoutOptions.showGroupNamesDiagram, keepSubmenuOpen: true },
                        {
                            label: 'Commentaires',
                            type: 'submenu',
                            submenuId: 'commentaires',
                            submenu: [
                                { label: 'Afficher', action: 'commentsShow', checked: layoutOptions.commentsMode === 'afficher', keepSubmenuOpen: true },
                                { label: 'Masquer', action: 'commentsHide', checked: layoutOptions.commentsMode === 'masquer', keepSubmenuOpen: true },
                                { label: 'Automatique (plans qui en ont)', action: 'commentsAuto', checked: layoutOptions.commentsMode === 'auto', keepSubmenuOpen: true }
                            ]
                        },
                        {
                            label: 'Remarques',
                            type: 'submenu',
                            submenuId: 'remarques',
                            submenu: [
                                { label: 'Afficher', action: 'remarksShow', checked: layoutOptions.remarksMode === 'afficher', keepSubmenuOpen: true },
                                { label: 'Masquer', action: 'remarksHide', checked: layoutOptions.remarksMode === 'masquer', keepSubmenuOpen: true },
                                { label: 'Automatique (plans qui en ont)', action: 'remarksAuto', checked: layoutOptions.remarksMode === 'auto', keepSubmenuOpen: true }
                            ]
                        },
                        {
                            label: 'Description des conditions micro',
                            type: 'submenu',
                            submenuId: 'descriptionConditions',
                            submenu: [
                                { label: 'Afficher', action: 'descriptionShow', checked: layoutOptions.descriptionMode === 'afficher', keepSubmenuOpen: true },
                                { label: 'Masquer', action: 'descriptionHide', checked: layoutOptions.descriptionMode === 'masquer', keepSubmenuOpen: true },
                                { label: 'Automatique (plans qui en ont)', action: 'descriptionAuto', checked: layoutOptions.descriptionMode === 'auto', keepSubmenuOpen: true }
                            ]
                        }
                        ]),
                        {
                            label: 'Dilatation (zoom)',
                            type: 'submenu',
                            submenuId: 'dilatation',
                            submenu: [
                                { type: 'slider', label: 'Zoom', min: 4, max: 20, value: pixelsPerSecond, unit: 'px/s', sliderId: 'pixelsPerSecond' }
                            ]
                        }
                    ]
                },
                ...(layoutOptions.modeEssentiel ? [] : [{
                    label: 'Matrice',
                    type: 'submenu',
                    submenuId: 'matrice',
                    submenu: [
                        { label: 'Nom des GFx', action: 'toggleGroupNamesMatrix', checked: layoutOptions.showGroupNamesMatrix, keepSubmenuOpen: true }
                    ]
                }]),
                { type: 'separator' },
                {
                    label: 'Détachement',
                    type: 'submenu',
                    submenuId: 'detachement',
                    submenu: [
                        { label: 'Propriétés', action: 'toggleFloatingProperties', checked: layoutOptions.showFloatingProperties, keepSubmenuOpen: true },
                        { label: 'Formulaire', action: 'toggleFloatingForm', checked: layoutOptions.showFloatingForm, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: 'Détecteurs', action: 'toggleFloatingDetecteurs', checked: layoutOptions.showFloatingDetecteurs, disabled: !layoutOptions.detecteurModule, keepSubmenuOpen: true }
                        ]),
                        { label: 'Matrice interverts', action: 'toggleFloatingMatrix', checked: layoutOptions.showFloatingMatrix, keepSubmenuOpen: true },
                        { label: 'Conflits', action: 'toggleFloatingConflicts', checked: layoutOptions.showFloatingConflicts, keepSubmenuOpen: true },
                        { label: 'Données trafic', action: 'toggleFloatingTraffic', checked: layoutOptions.showFloatingTraffic, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: 'Réserve de capacité', action: 'toggleFloatingDiagnostic', checked: layoutOptions.showFloatingDiagnostic, keepSubmenuOpen: true }
                        ]),
                        { label: 'Diagramme (miroir lecture seule)', action: 'toggleFloatingDiagram', checked: layoutOptions.showFloatingDiagram, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: 'Conditions de micro-régulation', action: 'toggleFloatingConditions', checked: layoutOptions.showFloatingConditions, keepSubmenuOpen: true },
                            { label: 'Variables micro', action: 'toggleFloatingVariables', checked: layoutOptions.showFloatingVariables, keepSubmenuOpen: true }
                        ]),
                        { label: 'Légende', action: 'toggleLegend', checked: layoutOptions.showFloatingLegend, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: 'Remarques du diagramme', action: 'toggleFloatingRemarks', checked: layoutOptions.showFloatingRemarks, disabled: !layoutOptions.showRemarks, keepSubmenuOpen: true }
                        ]),
                        { label: 'Image du carrefour', action: 'toggleFloatingImage', checked: layoutOptions.showFloatingImage, disabled: !layoutOptions.hasIntersectionImage, keepSubmenuOpen: true }
                    ]
                },
                { type: 'separator' },
                {
                    label: 'Options de contraste',
                    type: 'submenu',
                    submenuId: 'contraste',
                    submenu: [
                        { label: 'Blanc sur fond noir', action: 'themeDark', themeId: 'dark', keepSubmenuOpen: true },
                        { label: 'Noir sur fond blanc', action: 'themeLight', themeId: 'light', keepSubmenuOpen: true },
                        { label: 'Haut contraste', action: 'themeHighContrast', themeId: 'high-contrast', keepSubmenuOpen: true },
                        { label: 'Contraste ambre', action: 'themeAmber', themeId: 'amber', keepSubmenuOpen: true },
                        { label: 'Daltonien', action: 'themeDaltonian', themeId: 'daltonian', keepSubmenuOpen: true },
                        { label: 'Sépia', action: 'themeSepia', themeId: 'sepia', keepSubmenuOpen: true },
                        { label: 'Bleu nuit', action: 'themeBlueNight', themeId: 'blue-night', keepSubmenuOpen: true }
                    ]
                },
                {
                    // Utile surtout sur smartphone : toucher un champ ouvre le clavier.
                    label: 'Verrouillage saisie...',
                    type: 'submenu',
                    submenuId: 'verrouSaisie',
                    submenu: [
                        { label: toutVerrouille ? 'Tout déverrouiller' : 'Tout verrouiller', action: 'verrouSaisie:tout', keepSubmenuOpen: true },
                        { type: 'separator' },
                        { label: 'Propriétés',    action: 'verrouSaisie:proprietes',    checked: verrou.proprietes,    keepSubmenuOpen: true },
                        { label: 'Formulaire',    action: 'verrouSaisie:configuration', checked: verrou.configuration, keepSubmenuOpen: true },
                        { label: 'Détecteurs',    action: 'verrouSaisie:detecteurs',    checked: verrou.detecteurs,    keepSubmenuOpen: true },
                        { label: 'Matrice',       action: 'verrouSaisie:matrice',       checked: verrou.matrice,       keepSubmenuOpen: true },
                        { label: 'Trafic',        action: 'verrouSaisie:trafic',        checked: verrou.trafic,        keepSubmenuOpen: true },
                        { label: 'Diagramme',     action: 'verrouSaisie:diagramme',     checked: verrou.diagramme,     keepSubmenuOpen: true },
                        { label: 'Conditions de micro-régulation', action: 'verrouSaisie:conditions', checked: verrou.conditions, keepSubmenuOpen: true },
                        { label: 'Variables micro', action: 'verrouSaisie:variables', checked: verrou.variables, keepSubmenuOpen: true },
                        { label: 'Image du carrefour', action: 'verrouSaisie:image', checked: verrou.image, keepSubmenuOpen: true },
                        { label: 'Scénarios', action: 'verrouSaisie:scenarios', checked: verrou.scenarios, keepSubmenuOpen: true },
                        { label: 'Phasages bulles', action: 'verrouSaisie:phasages', checked: verrou.phasages, keepSubmenuOpen: true }
                    ]
                },
                {
                    label: 'Infobulles',
                    type: 'submenu',
                    submenuId: 'tooltips',
                    submenu: [
                        { label: 'Menu', action: 'toggleTooltipsMenu', checked: layoutOptions.tooltipPrefs?.menu !== false, keepSubmenuOpen: true },
                        { label: 'Page principale',                 action: 'toggleTooltipsMain',    checked: !!layoutOptions.tooltipPrefs?.main,    keepSubmenuOpen: true },
                        { label: 'Configuration',                   action: 'toggleTooltipsConfig',  checked: !!layoutOptions.tooltipPrefs?.config,  keepSubmenuOpen: true },
                        { label: 'Formulaire',                      action: 'toggleTooltipsForm',    checked: layoutOptions.tooltipPrefs?.form !== false, keepSubmenuOpen: true },
                        { label: 'Diagramme',                       action: 'toggleTooltipsDiagram', checked: !!layoutOptions.tooltipPrefs?.diagram, keepSubmenuOpen: true },
                        { label: 'Matrice',                         action: 'toggleTooltipsMatrix',  checked: !!layoutOptions.tooltipPrefs?.matrix,  keepSubmenuOpen: true },
                        { label: 'Trafic',                          action: 'toggleTooltipsTraffic', checked: !!layoutOptions.tooltipPrefs?.traffic, keepSubmenuOpen: true },
                        { label: 'Conditions de micro-régulation',  action: 'toggleTooltipsMicro',   checked: !!layoutOptions.tooltipPrefs?.micro,   keepSubmenuOpen: true },
                        { label: 'Actions micro',                   action: 'toggleTooltipsActions', checked: !!layoutOptions.tooltipPrefs?.actions, keepSubmenuOpen: true },
                        { label: 'Assistant conception',            action: 'toggleTooltipsAssistant', checked: !!layoutOptions.tooltipPrefs?.assistant, keepSubmenuOpen: true },
                        { label: 'Image du carrefour',              action: 'toggleTooltipsImage',   checked: !!layoutOptions.tooltipPrefs?.image, keepSubmenuOpen: true }
                    ]
                },
                {
                    label: 'Notifications',
                    type: 'submenu',
                    submenuId: 'notifications',
                    submenu: [
                        { label: 'Messages de succès', action: 'toggleToastSuccess', checked: !!layoutOptions.toastPrefs?.success, keepSubmenuOpen: true },
                        { label: 'Messages d\'erreur', action: 'toggleToastError', checked: !!layoutOptions.toastPrefs?.error, keepSubmenuOpen: true },
                        { label: 'Messages d\'info', action: 'toggleToastInfo', checked: !!layoutOptions.toastPrefs?.info, keepSubmenuOpen: true },
                        { label: 'Nouveau projet', action: 'toggleOpenPropertiesOnNewProject', checked: !!layoutOptions.openPropertiesOnNewProject, keepSubmenuOpen: true },
                        { label: 'Valeur hors cycle dans le diagramme', action: 'toggleShowWrapFlash', checked: !!layoutOptions.showWrapFlash, keepSubmenuOpen: true },
                        { label: 'Rappel de sauvegarde', action: 'toggleSaveReminder', checked: !!layoutOptions.showSaveReminder, keepSubmenuOpen: true }
                    ]
                }
            ]
        },
        diagramme: {
            label: 'Diagramme',
            disabled: !hasActiveProject,
            items: [
                {
                    label: 'Nouveau plan de feu...',
                    action: 'newPF',
                    disabled: !hasPermission('canDuplicate'),
                    title: 'Plan vierge (verts, DA, conditions et variables micro vides), puis choix du jeu de trafic'
                },
                { label: 'Dupliquer le diagramme actif', action: 'duplicate', disabled: !hasPermission('canDuplicate') },
                {
                    label: 'Supprimer le diagramme actif',
                    action: 'deleteActiveDiagram',
                    disabled: !hasPermission('canModifyDiagram') || pfCount < 2,
                    title: pfCount < 2 ? 'Il faut au moins deux plans de feu pour en supprimer un' : undefined
                },
                {
                    // Opérations qui remanient la structure du diagramme, regroupées.
                    label: 'Modification du diagramme',
                    type: 'submenu',
                    submenuId: 'modificationDiagramme',
                    submenu: [
                        { label: 'Déplacer un groupe de feu...', action: 'moveGroup', disabled: !hasPermission('canModifyDiagram') },
                        { label: 'Glisser...', action: 'slide', disabled: !hasPermission('canModifyDiagram') },
                        { label: 'Insérer...', action: 'insert', disabled: !hasPermission('canModifyDiagram') },
                        { label: 'Réduire...', action: 'reduce', disabled: !hasPermission('canModifyDiagram') },
                        biCarrefourSeparator
                            ? { label: 'Rétablir en uni-carrefour', labelAlterne: 'Intégrer un bi-Carrefour', action: 'uniCarrefour', disabled: !hasPermission('canModifyDiagram') }
                            : { label: 'Intégrer un bi-Carrefour...', labelAlterne: 'Rétablir en uni-carrefour', action: 'biCarrefour', disabled: !hasPermission('canModifyDiagram') }
                    ]
                },
                {
                    label: 'Matrice',
                    type: 'submenu',
                    submenuId: 'matrice',
                    disabled: matriceVide,
                    title: matriceVide ? 'Matrice vide : renseignez les temps interverts dans l\'onglet Matrice' : 'Matrice des temps interverts',
                    submenu: [
                        { label: 'Verrouiller les matrices', action: 'lockMatrices', toggle: true, checked: layoutOptions.matricesLocked, keepSubmenuOpen: true },
                        {
                            label: 'Copier la matrice depuis...',
                            action: 'copyMatrixFromPf',
                            disabled: !layoutOptions.hasMultiplePf || !hasPermission('canModifyDiagram'),
                            title: !layoutOptions.hasMultiplePf ? 'Nécessite au moins deux plans de feux (une source à copier)' : 'Copier la matrice d\'interverts d\'un autre plan de feux dans le plan actif.'
                        }
                    ]
                },
                { type: 'separator' },
                {
                    label: 'Capacité des plans de feu...',
                    action: 'compareCapacity',
                    disabled: pfCount < 2,
                    title: pfCount < 2 ? 'Nécessite au moins 2 plans de feu' : 'Tableau comparatif du vert utile et de la capacité utilisée'
                },
                {
                    // Accès direct aux scénarios de simulation préparés, sans
                    // passer par l'onglet Simulation. Grisé par défaut : tant
                    // qu'aucun plan de feu n'a de scénario enregistré, il n'y
                    // a rien à lister.
                    label: scenariosEnregistres.length === 0 ? 'Scénarios — aucun enregistré' : 'Scénarios',
                    type: 'submenu',
                    submenuId: 'scenariosEnregistres',
                    disabled: scenariosEnregistres.length === 0,
                    title: scenariosEnregistres.length === 0
                        ? 'Aucun scénario enregistré : créez-en un dans l’onglet Simulation (Enregistrer…), il apparaîtra ici.'
                        : 'Choisir un scénario préparé ; le plan de feu qui le porte devient le plan actif.',
                    submenu: scenariosEnregistres
                },
                {
                    label: 'Assistant conception...',
                    action: 'cycleSuggestion',
                    disabled: !traficRenseigne || !assistantPret,
                    title: [INFOBULLE_ASSISTANT, assistantBlocage, !traficRenseigne ? 'Renseignez le trafic du plan de feu (onglet Trafic).' : ''].filter(Boolean).join('\n\n')
                },
                {
                    // Annonce de la future expertise IA : la ligne est là pour
                    // réserver sa place, sans action tant que le module n'existe pas.
                    label: 'Expertise IA',
                    action: 'expertiseIA',
                    disabled: true,
                    title: 'En cours de développement'
                },
                {
                    // Règles et recommandations (ISR, guide Certu, règles de
                    // conception) que le plan de feu actif n'applique pas.
                    label: 'Analyse du diagramme...',
                    action: 'analyseDiagramme',
                    disabled: diagrammeSansValeur,
                    title: diagrammeSansValeur
                        ? 'Le diagramme n’a pas encore de valeurs : renseignez le formulaire (type, vert, début) pour lancer l’analyse.'
                        : 'Liste les règles et recommandations que le plan de feu actif n’applique pas : durées, attentes, piétons, matrice, signaux, image (flèches) et capacité.'
                },
                { type: 'separator' },
                {
                    label: 'Options',
                    type: 'submenu',
                    submenuId: 'options',
                    submenu: [
                        { label: 'Condition micro au survol', action: 'toggleMicroOnHover', checked: showMicroOnHover },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: 'Variables Priorité Bus...', action: 'microVariables' }
                        ]),
                        { type: 'separator' },
                        {
                            // Seuils que l'analyse du diagramme compare aux données
                            // du projet, enregistrés pour l'application entière.
                            label: 'Réglage des seuils...',
                            action: 'reglageSeuils',
                            title: 'Modifier les seuils de l’analyse du diagramme (vert minimum, attentes, retard piéton, refuge, capacité…).'
                        }
                    ]
                }
            ]
        },
        ondeVerte: {
            label: 'Onde verte',
            // Action directe (sans sous-menu) : un clic lance le module Onde
            // verte dans un nouvel onglet, vide. La création/ouverture d'une
            // onde verte se fait depuis le menu Fichier de cette nouvelle fenêtre.
            action: 'launchGreenWave'
        },
        apropos: {
            label: 'A propos',
            items: [
                { label: 'Aide', action: 'help' },
                { label: 'Questions fréquentes (FAQ)', action: 'faq' },
                { label: 'Rapport de diagnostic...', action: 'diagnosticReport' },
                { label: 'À propos', action: 'credit' },
                // Les comptes sont un dispositif pour poste partagé, éteint par
                // défaut : on propose de l'activer plutôt que de le subir.
                ...(currentUser?.isAdmin ? [
                    { type: 'separator' },
                    { label: 'Utilisateurs', type: 'submenu', submenuId: 'utilisateurs', submenu: (
                        accountsEnabled
                            ? [
                                { label: 'Gérer les utilisateurs...', action: 'manageUsers' },
                                { type: 'separator' },
                                { label: 'Désactiver les comptes...', action: 'disableAccounts' }
                              ]
                            : [
                                { label: 'Activer les comptes...', action: 'enableAccounts' }
                              ]
                    )}
                ] : [])
            ]
        }
    };

    // Render submenu item (for Options submenu)
    // L'aide en ligne ouvre le menu à l'entrée dont elle parle.
    const menusRef = useRef(menus);
    menusRef.current = menus;
    useEffect(() => {
        definirOuvertureMenu((chemin) => {
            const resolu = resoudreCheminMenu(menusRef.current, chemin);
            if (!resolu) return false;
            if (menusRef.current[resolu.cle].disabled) {
                toast.info(`Le menu ${chemin[0]} s'active une fois un projet ouvert.`);
                return false;
            }
            setOpenMenu(resolu.cle);
            setOpenSubmenu(resolu.sousMenus[0] ?? null);
            setOpenNestedSubmenu(resolu.sousMenus[1] ?? null);
            setRepere(resolu.cible ? { libelle: resolu.cible, n: Date.now() } : null);
            return true;
        });
        return () => definirOuvertureMenu(null);
    }, []);

    const renderSubmenuItem = (subItem: ElementMenu, subIdx: number): ReactElement => {
        if (subItem.type === 'separator') {
            return <div key={subIdx} className="menu-separator" />;
        }

        if (subItem.type === 'header') {
            return (
                <div key={subIdx} className="menu-header">
                    {subItem.label}
                </div>
            );
        }

        // Sous-menu imbriqué (3e niveau) : ex. Options ▸ Style de flèche.
        if (subItem.type === 'submenu') {
            return (
                <div
                    key={subIdx}
                    className="menu-item-with-submenu nested-submenu"
                    onMouseEnter={() => setOpenNestedSubmenu(subItem.submenuId ?? null)}
                    onMouseLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                            setOpenNestedSubmenu(null);
                        }
                    }}
                >
                    <button className="menu-item has-submenu">
                        {subItem.label}
                        <span className="submenu-arrow">▶</span>
                    </button>
                    {openNestedSubmenu === subItem.submenuId && (
                        <div className="submenu-dropdown nested">
                            {(subItem.submenu ?? []).map((child, childIdx) =>
                                renderSubmenuItem(child, childIdx)
                            )}
                        </div>
                    )}
                </div>
            );
        }

        if (subItem.type === 'slider') {
            return (
                <div key={subIdx} className="menu-slider-item" onClick={(e) => e.stopPropagation()}>
                    <span className="menu-slider-label">{subItem.label}</span>
                    <input
                        type="range"
                        min={subItem.min}
                        max={subItem.max}
                        value={subItem.value}
                        onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (subItem.sliderId === 'pixelsPerSecond' && onPixelsPerSecondChange) {
                                onPixelsPerSecondChange(val);
                            }
                        }}
                        className="menu-slider-input"
                    />
                    <span className="menu-slider-value">{subItem.value}{subItem.unit}</span>
                </div>
            );
        }

        // Check if this is a theme item
        if (subItem.themeId) {
            const isActive = layoutOptions.colorTheme === subItem.themeId;
            return (
                <button
                    key={subIdx}
                    className={`menu-item ${isActive ? 'checked' : ''}`}
                    onClick={() => handleItemClick(subItem.action, subItem.keepSubmenuOpen)}
                >
                    {isActive && <span className="checkmark">✓</span>}
                    {subItem.label}
                </button>
            );
        }

        return (
            <button
                key={subIdx}
                className={`menu-item ${subItem.checked ? 'checked' : ''} ${subItem.disabled ? 'disabled' : ''}`}
                onClick={() => !subItem.disabled && handleItemClick(subItem.action, subItem.keepSubmenuOpen)}
                disabled={subItem.disabled}
                title={tip(subItem.title)}
            >
                {subItem.checked !== undefined && subItem.checked && <span className="checkmark" style={{ color: '#2ecc71' }}>✓</span>}
                {subItem.label}
            </button>
        );
    };

    const renderMenuItem = (item: ElementMenu, idx: number) => {
        if (item.type === 'separator') {
            return <div key={idx} className="menu-separator" />;
        }

        if (item.type === 'submenu') {
            return (
                <div
                    key={idx}
                    className={`menu-item-with-submenu ${item.disabled ? 'disabled' : ''}`}
                    onMouseEnter={() => !item.disabled && handleSubmenuHover(item.submenuId)}
                    onMouseLeave={(e) => {
                        // Only close if not moving to submenu
                        const relatedTarget = e.relatedTarget as Node | null;
                        if (!e.currentTarget.contains(relatedTarget)) {
                            setOpenSubmenu(null);
                        }
                    }}
                >
                    <button className={`menu-item has-submenu ${item.disabled ? 'disabled' : ''}`} disabled={item.disabled} title={tip(item.title)}>
                        {item.label}
                        <span className="submenu-arrow">▶</span>
                    </button>
                    {openSubmenu === item.submenuId && !item.disabled && (
                        <div className="submenu-dropdown">
                            {(item.submenu ?? []).map((subItem, subIdx) =>
                                renderSubmenuItem(subItem, subIdx)
                            )}
                        </div>
                    )}
                </div>
            );
        }

        if (item.toggle) {
            return (
                <button
                    key={idx}
                    className={`menu-item ${item.checked ? 'checked' : ''} ${item.disabled ? 'disabled' : ''}`}
                    onClick={() => !item.disabled && handleItemClick(item.action, item.keepSubmenuOpen)}
                    onMouseEnter={() => setOpenSubmenu(null)}
                    disabled={item.disabled}
                    title={tip(item.title)}
                >
                    <span className="checkmark">{item.checked ? '✓' : '\u00A0\u00A0'}</span>
                    {item.label}
                </button>
            );
        }

        return (
            <button
                key={idx}
                className={`menu-item ${item.disabled ? 'disabled' : ''}`}
                onClick={() => !item.disabled && handleItemClick(item.action)}
                onMouseEnter={() => setOpenSubmenu(null)}
                disabled={item.disabled}
                title={tip(item.title)}
            >
                {item.label}
            </button>
        );
    };

    return (
        <div className="menu-bar" ref={menuRef}>
            <button
                type="button"
                className="menu-bar-logo-btn"
                onClick={() => handleItemClick('credit')}
                title={tip("À propos de TraCflux")}
                aria-label="À propos"
            >
                <img src="./logo.svg" className="menu-bar-logo" alt="TraCflux" />
            </button>
            {Object.entries(menus).map(([key, menu]) => (
                <div key={key} className="menu-container">
                    <button
                        className={`menu-button ${openMenu === key ? 'active' : ''}`}
                        onClick={() => {
                            if (menu.disabled) return;
                            if (menu.action) handleItemClick(menu.action);
                            else handleMenuClick(key);
                        }}
                        onMouseEnter={() => {
                            // Si un menu est déjà ouvert : bascule immédiate (pas de délai).
                            if (openMenu) {
                                if (menu.items && !menu.disabled) {
                                    setOpenMenu(key);
                                } else {
                                    // Menu-action direct (ex. Onde verte) ou menu désactivé :
                                    // rien à montrer, on ferme les dropdowns ouverts.
                                    setOpenMenu(null);
                                    setOpenSubmenu(null);
                                }
                                return;
                            }
                            // Aucun menu ouvert : on n'ouvre PAS au survol. Le
                            // survol et le clic se disputaient sinon le même
                            // geste — le survol ouvrait le menu, puis le clic le
                            // refermait en le trouvant déjà ouvert, d'où un
                            // clignotement. C'est le clic qui ouvre, comme dans
                            // toute barre de menus.
                        }}
                        disabled={menu.disabled}
                        title={tip(menu.disabled && !hasActiveProject ? 'Aucun projet ouvert' : undefined)}
                    >
                        {menu.label}
                    </button>
                    {openMenu === key && menu.items && !menu.disabled && (
                        <div className="menu-dropdown">
                            {menu.items.map((item, idx) => renderMenuItem(item, idx))}
                        </div>
                    )}
                </div>
            ))}
            <LanguageSwitch />
        </div>
    );
};

export default MenuBar;
