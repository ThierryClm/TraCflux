import { useState, useRef, useEffect, useMemo } from 'react';
import type { ReactElement } from 'react';
import { setMainOverlayOpen } from '../hooks/usePopupWindow';
import type { PermissionFlag } from '../hooks/useAuth';
import type { ModeAffichage } from '../utils/modeAffichage';
import type { PrefsInfobulles } from '../hooks/usePreferencesEspaceTravail';
import { SECTIONS_VERROU, usePrefsVerrou } from '../utils/verrouSaisie';
import { definirOuvertureMenu, memeLibelle, trouverEntreeMenu } from '../utils/renvoiMenu';
import { t } from '../i18n';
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
    const trouve = Object.entries(menus).find(([, menu]) => memeLibelle(menu.label, tete));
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
        const entree = [...entrees].reverse().find(el => memeLibelle(el.textContent ?? '', repere.libelle));
        entree?.classList.add('menu-repere');
        entree?.scrollIntoView?.({ block: 'nearest' });
        const minuteur = setTimeout(() => entree?.classList.remove('menu-repere'), 2500);
        return () => { clearTimeout(minuteur); entree?.classList.remove('menu-repere'); };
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
        { label: t('Parcourir...'), action: 'open' },
        ...(recentOpenDirs.length > 0 ? [
            { type: 'separator' },
            { label: t('Répertoires récents'), type: 'header' },
            ...recentOpenDirs.map((dir, idx) => ({
                label: dir.name,
                action: `openFromRecentDir:${idx}`
            }))
        ] : [])
    ];

    // Build recent import directories submenu

    // Build recent save directories submenu
    const recentSaveDirsSubmenu: ElementMenu[] = [
        { label: t('Parcourir...'), action: 'save' },
        ...(recentSaveDirs.length > 0 ? [
            { type: 'separator' },
            { label: t('Répertoires récents'), type: 'header' },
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
            title: t('Ouvrir « {nom} » dans le plan de feu {plan} et rendre ce plan actif', { nom, plan: plan.nom })
        })));
    }, [scenariosPlans]);

    const menus: Record<string, Menu> = {
        fichier: {
            label: t('Fichier'),
            items: [
                // Grisé seulement si un projet est ouvert et non modifié.
                // Sur l'écran d'accueil (aucun projet), l'entrée reste active
                // pour permettre de démarrer un projet.
                { label: t('Nouveau projet'), action: 'new', disabled: hasActiveProject && !layoutOptions.projectModified },
                ...(recentOpenDirs.length > 0 ? [{
                    label: t('Ouvrir un projet...'),
                    type: 'submenu',
                    submenuId: 'openRecent',
                    submenu: recentOpenDirsSubmenu
                }] : [{ label: t('Ouvrir un projet...'), action: 'open' }]),
                { label: t('Restaurer un projet récent...'), action: 'openLocalStorage' },
                ...(recentSaveDirs.length > 0 ? [{
                    label: t('Sauvegarder...'),
                    type: 'submenu',
                    submenuId: 'saveRecent',
                    submenu: recentSaveDirsSubmenu,
                    disabled: !hasPermission('canSave') || !hasActiveProject || layoutOptions.isExampleProject || layoutOptions.dossierReadOnly,
                    title: layoutOptions.dossierReadOnly ? t('Dossier en lecture seule : non enregistrable') : (layoutOptions.isExampleProject ? t('Projet exemple : non enregistrable') : (!hasActiveProject ? t('Aucun projet ouvert') : ''))
                }] : [{
                    label: t('Sauvegarder'),
                    action: 'save',
                    disabled: !hasPermission('canSave') || !hasActiveProject || layoutOptions.isExampleProject || layoutOptions.dossierReadOnly,
                    title: layoutOptions.dossierReadOnly ? t('Dossier en lecture seule : non enregistrable') : (layoutOptions.isExampleProject ? t('Projet exemple : non enregistrable') : (!hasActiveProject ? t('Aucun projet ouvert') : ''))
                }]),
                { type: 'separator' },
                {
                    label: t('Importer'),
                    type: 'submenu',
                    submenuId: 'importer',
                    submenu: [
                        {
                            label: t('Projet TraCflux externe...'),
                            action: 'importProjectPf',
                            disabled: !hasActiveProject,
                            title: !hasActiveProject ? t('Aucun projet ouvert') : t('Ajouter les plans de feux d\'un autre projet TraCflux (même carrefour) pour comparer. Ils sont renommés « _ext ».')
                        },
                        {
                            label: t('Projet DiagFeux (.dfe)... (ébauche)'),
                            action: 'importDiagfeux',
                            title: t('Importer le plan de feux d\'un projet DiagFeux (CEREMA). Fichier .dfe (contenu XML ouvert). La géométrie n\'est pas reprise. Fonction en cours de développement : jamais confrontée à un fichier réel, le résultat demande vérification.')
                        },
                        {
                            label: t('Projet Excel...'),
                            action: 'import',
                            disabled: !hasPermission('canImportExcel') || !excelImportEnabled,
                            title: !excelImportEnabled ? t('Fonctionnalité envisageable selon modèle — non opérationnelle dans cette version') : t('Importation sur mesure pour une collectivité.')
                        },
                        {
                            label: t('Fichier contrôleur...'),
                            disabled: true,
                            title: t('À venir : import d\'un fichier de programmation de contrôleur de carrefour. Évolution prévue pour l\'interopérabilité — non opérationnelle dans cette version.')
                        }
                    ]
                },
                {
                    label: t('Exporter'),
                    type: 'submenu',
                    submenuId: 'exporter',
                    disabled: !hasActiveProject,
                    submenu: [
                        {
                            label: t('Projet TraCflux...'),
                            action: 'exportPfSubset',
                            title: t('Exporter une copie du projet ne contenant que les plans de feux sélectionnés. Le projet courant n\'est pas modifié.')
                        },
                        {
                            label: t('Projet DiagFeux (.dfe)...'),
                            action: 'exportDiagfeux',
                            disabled: true,
                            title: t('À venir : export au format DiagFeux. Nécessite de reconstruire un modèle par phases (2 à 3 phases) depuis le modèle par groupes de TraCflux, plus général — chantier dédié, après validation de l\'import sur un fichier réel.')
                        }
                    ]
                },
                { label: t('Liens externes...'), action: 'externalLinks', disabled: !hasActiveProject, title: !hasActiveProject ? t('Aucun projet ouvert') : '' },
                { type: 'separator' },
                { label: t('Imprimer le projet...'), action: 'printDossier', disabled: !hasActiveProject, title: !hasActiveProject ? t('Aucun projet ouvert') : '' },
                {
                    label: t('Exporter en PNG'),
                    disabled: !hasActiveProject,
                    title: !hasActiveProject ? t('Aucun projet ouvert') : '',
                    type: 'submenu',
                    submenuId: 'exportPng',
                    submenu: ((): ElementMenu[] => {
                        const inEditMode = !layoutOptions.phasageBulleEnabled && !layoutOptions.simulationEnabled;
                        return [
                            {
                                label: t('Formulaire'),
                                action: 'exportPngFormulaire',
                                disabled: layoutOptions.activeTab !== 'config',
                                title: layoutOptions.activeTab !== 'config' ? t('Activez l\'onglet Configuration pour rendre cet export disponible') : ''
                            },
                            {
                                label: t('Diagramme'),
                                action: 'exportPngDiagramme',
                                disabled: !inEditMode,
                                title: !inEditMode ? t('Désactivez le mode Phasage bulle / Simulation pour afficher le diagramme') : ''
                            },
                            {
                                label: t('Matrice interverts'),
                                action: 'exportPngMatrice',
                                disabled: layoutOptions.activeTab !== 'matrix',
                                title: layoutOptions.activeTab !== 'matrix' ? t('Activez l\'onglet Matrice pour rendre cet export disponible') : ''
                            },
                            {
                                label: t('Conditions de micro-régulation'),
                                action: 'exportPngMicroRegulation',
                                disabled: !inEditMode,
                                title: !inEditMode ? t('Désactivez le mode Phasage bulle / Simulation pour afficher la table') : ''
                            },
                            {
                                label: t('Image du carrefour'),
                                action: 'exportPngImageCarrefour',
                                disabled: !layoutOptions.simulationEnabled,
                                title: !layoutOptions.simulationEnabled ? t('Activez le mode Simulation pour afficher l\'image') : ''
                            },
                            {
                                label: t('Capacité utilisée'),
                                action: 'exportPngCapaciteUtilisee',
                                disabled: layoutOptions.activeTab !== 'traffic',
                                title: layoutOptions.activeTab !== 'traffic' ? t('Activez l\'onglet Trafic pour rendre cet export disponible') : ''
                            },
                            {
                                label: t('Phasage bulle'),
                                action: 'exportPngPhasageBulle',
                                disabled: !layoutOptions.phasageBulleEnabled,
                                title: !layoutOptions.phasageBulleEnabled ? t('Activez le mode Phasage bulle pour rendre cet export disponible') : ''
                            }
                        ];
                    })()
                },
                { type: 'separator' },
                { label: t('Fermer'), action: 'close' }
            ]
        },
        miseEnPage: {
            label: t('Mise en page'),
            disabled: !hasActiveProject,
            items: [
                {
                    // Masque d'un coup les éléments de confort (commentaires,
                    // remarques, réserve, noms GF, détecteurs, conditions micro,
                    // variables) sans rien changer aux données.
                    label: t('Mode essentiel'),
                    action: 'toggleModeEssentiel',
                    toggle: true,
                    checked: !!layoutOptions.modeEssentiel,
                    keepSubmenuOpen: true,
                    title: t('Allège la fenêtre de travail : masque commentaires, remarques, réserve de capacité, noms GF sur la matrice et le diagramme, détecteurs, conditions micro et variables.')
                },
                { type: 'separator' },
                /* Trois groupes, un par partie de la fenêtre : configuration
                   générale, diagramme, matrice. Chacun porte sa case « Nom des
                   GFx », qui ne vaut que pour lui — l'ancien sous-menu à trois
                   sections obligeait à choisir section par section. */
                {
                    label: t('Configuration'),
                    type: 'submenu',
                    submenuId: 'configuration',
                    submenu: [
                        { label: t('Affichage'), action: 'toggleParameters', checked: layoutOptions.showParameters, keepSubmenuOpen: true },
                        { label: t('Nom des GFx'), action: 'toggleGroupNamesForm', checked: layoutOptions.showGroupNamesForm, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: t('Réserve de capacité'), action: 'toggleCapacityReserve', checked: layoutOptions.showCapacityReserve, keepSubmenuOpen: true },
                            { label: t('Détecteur'), action: 'toggleDetecteurModule', checked: layoutOptions.detecteurModule, keepSubmenuOpen: true }
                        ])
                    ]
                },
                {
                    label: t('Diagramme'),
                    type: 'submenu',
                    submenuId: 'diagramme',
                    submenu: [
                        ...(layoutOptions.modeEssentiel ? [] : [
                        { label: t('Nom des GFx'), action: 'toggleGroupNamesDiagram', checked: layoutOptions.showGroupNamesDiagram, keepSubmenuOpen: true },
                        {
                            label: t('Commentaires'),
                            type: 'submenu',
                            submenuId: 'commentaires',
                            submenu: [
                                { label: t('Afficher'), action: 'commentsShow', checked: layoutOptions.commentsMode === 'afficher', keepSubmenuOpen: true },
                                { label: t('Masquer'), action: 'commentsHide', checked: layoutOptions.commentsMode === 'masquer', keepSubmenuOpen: true },
                                { label: t('Automatique (plans qui en ont)'), action: 'commentsAuto', checked: layoutOptions.commentsMode === 'auto', keepSubmenuOpen: true }
                            ]
                        },
                        {
                            label: t('Remarques'),
                            type: 'submenu',
                            submenuId: 'remarques',
                            submenu: [
                                { label: t('Afficher'), action: 'remarksShow', checked: layoutOptions.remarksMode === 'afficher', keepSubmenuOpen: true },
                                { label: t('Masquer'), action: 'remarksHide', checked: layoutOptions.remarksMode === 'masquer', keepSubmenuOpen: true },
                                { label: t('Automatique (plans qui en ont)'), action: 'remarksAuto', checked: layoutOptions.remarksMode === 'auto', keepSubmenuOpen: true }
                            ]
                        },
                        {
                            label: t('Description des conditions micro'),
                            type: 'submenu',
                            submenuId: 'descriptionConditions',
                            submenu: [
                                { label: t('Afficher'), action: 'descriptionShow', checked: layoutOptions.descriptionMode === 'afficher', keepSubmenuOpen: true },
                                { label: t('Masquer'), action: 'descriptionHide', checked: layoutOptions.descriptionMode === 'masquer', keepSubmenuOpen: true },
                                { label: t('Automatique (plans qui en ont)'), action: 'descriptionAuto', checked: layoutOptions.descriptionMode === 'auto', keepSubmenuOpen: true }
                            ]
                        }
                        ]),
                        {
                            label: t('Dilatation (zoom)'),
                            type: 'submenu',
                            submenuId: 'dilatation',
                            submenu: [
                                { type: 'slider', label: t('Zoom'), min: 4, max: 20, value: pixelsPerSecond, unit: 'px/s', sliderId: 'pixelsPerSecond' }
                            ]
                        }
                    ]
                },
                ...(layoutOptions.modeEssentiel ? [] : [{
                    label: t('Matrice'),
                    type: 'submenu',
                    submenuId: 'matrice',
                    submenu: [
                        { label: t('Nom des GFx'), action: 'toggleGroupNamesMatrix', checked: layoutOptions.showGroupNamesMatrix, keepSubmenuOpen: true }
                    ]
                }]),
                { type: 'separator' },
                {
                    label: t('Détachement'),
                    type: 'submenu',
                    submenuId: 'detachement',
                    submenu: [
                        { label: t('Propriétés'), action: 'toggleFloatingProperties', checked: layoutOptions.showFloatingProperties, keepSubmenuOpen: true },
                        { label: t('Formulaire'), action: 'toggleFloatingForm', checked: layoutOptions.showFloatingForm, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: t('Détecteurs'), action: 'toggleFloatingDetecteurs', checked: layoutOptions.showFloatingDetecteurs, disabled: !layoutOptions.detecteurModule, keepSubmenuOpen: true }
                        ]),
                        { label: t('Matrice interverts'), action: 'toggleFloatingMatrix', checked: layoutOptions.showFloatingMatrix, keepSubmenuOpen: true },
                        { label: t('Conflits'), action: 'toggleFloatingConflicts', checked: layoutOptions.showFloatingConflicts, keepSubmenuOpen: true },
                        { label: t('Données trafic'), action: 'toggleFloatingTraffic', checked: layoutOptions.showFloatingTraffic, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: t('Réserve de capacité'), action: 'toggleFloatingDiagnostic', checked: layoutOptions.showFloatingDiagnostic, keepSubmenuOpen: true }
                        ]),
                        { label: t('Diagramme (miroir lecture seule)'), action: 'toggleFloatingDiagram', checked: layoutOptions.showFloatingDiagram, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: t('Conditions de micro-régulation'), action: 'toggleFloatingConditions', checked: layoutOptions.showFloatingConditions, keepSubmenuOpen: true },
                            { label: t('Variables micro'), action: 'toggleFloatingVariables', checked: layoutOptions.showFloatingVariables, keepSubmenuOpen: true }
                        ]),
                        { label: t('Légende'), action: 'toggleLegend', checked: layoutOptions.showFloatingLegend, keepSubmenuOpen: true },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: t('Remarques du diagramme'), action: 'toggleFloatingRemarks', checked: layoutOptions.showFloatingRemarks, disabled: !layoutOptions.showRemarks, keepSubmenuOpen: true }
                        ]),
                        { label: t('Image du carrefour'), action: 'toggleFloatingImage', checked: layoutOptions.showFloatingImage, disabled: !layoutOptions.hasIntersectionImage, keepSubmenuOpen: true }
                    ]
                },
                { type: 'separator' },
                {
                    label: t('Options de contraste'),
                    type: 'submenu',
                    submenuId: 'contraste',
                    submenu: [
                        { label: t('Blanc sur fond noir'), action: 'themeDark', themeId: 'dark', keepSubmenuOpen: true },
                        { label: t('Noir sur fond blanc'), action: 'themeLight', themeId: 'light', keepSubmenuOpen: true },
                        { label: t('Haut contraste'), action: 'themeHighContrast', themeId: 'high-contrast', keepSubmenuOpen: true },
                        { label: t('Contraste ambre'), action: 'themeAmber', themeId: 'amber', keepSubmenuOpen: true },
                        { label: t('Daltonien'), action: 'themeDaltonian', themeId: 'daltonian', keepSubmenuOpen: true },
                        { label: t('Sépia'), action: 'themeSepia', themeId: 'sepia', keepSubmenuOpen: true },
                        { label: t('Bleu nuit'), action: 'themeBlueNight', themeId: 'blue-night', keepSubmenuOpen: true }
                    ]
                },
                {
                    // Utile surtout sur smartphone : toucher un champ ouvre le clavier.
                    label: t('Verrouillage saisie...'),
                    type: 'submenu',
                    submenuId: 'verrouSaisie',
                    submenu: [
                        { label: toutVerrouille ? t('Tout déverrouiller') : t('Tout verrouiller'), action: 'verrouSaisie:tout', keepSubmenuOpen: true },
                        { type: 'separator' },
                        { label: t('Propriétés'),    action: 'verrouSaisie:proprietes',    checked: verrou.proprietes,    keepSubmenuOpen: true },
                        { label: t('Formulaire'),    action: 'verrouSaisie:configuration', checked: verrou.configuration, keepSubmenuOpen: true },
                        { label: t('Détecteurs'),    action: 'verrouSaisie:detecteurs',    checked: verrou.detecteurs,    keepSubmenuOpen: true },
                        { label: t('Matrice'),       action: 'verrouSaisie:matrice',       checked: verrou.matrice,       keepSubmenuOpen: true },
                        { label: t('Trafic'),        action: 'verrouSaisie:trafic',        checked: verrou.trafic,        keepSubmenuOpen: true },
                        { label: t('Diagramme'),     action: 'verrouSaisie:diagramme',     checked: verrou.diagramme,     keepSubmenuOpen: true },
                        { label: t('Conditions de micro-régulation'), action: 'verrouSaisie:conditions', checked: verrou.conditions, keepSubmenuOpen: true },
                        { label: t('Variables micro'), action: 'verrouSaisie:variables', checked: verrou.variables, keepSubmenuOpen: true },
                        { label: t('Image du carrefour'), action: 'verrouSaisie:image', checked: verrou.image, keepSubmenuOpen: true },
                        { label: t('Scénarios'), action: 'verrouSaisie:scenarios', checked: verrou.scenarios, keepSubmenuOpen: true },
                        { label: t('Phasages bulles'), action: 'verrouSaisie:phasages', checked: verrou.phasages, keepSubmenuOpen: true }
                    ]
                },
                {
                    label: t('Infobulles'),
                    type: 'submenu',
                    submenuId: 'tooltips',
                    submenu: [
                        { label: t('Menu'), action: 'toggleTooltipsMenu', checked: layoutOptions.tooltipPrefs?.menu !== false, keepSubmenuOpen: true },
                        { label: t('Page principale'),                 action: 'toggleTooltipsMain',    checked: !!layoutOptions.tooltipPrefs?.main,    keepSubmenuOpen: true },
                        { label: t('Configuration'),                   action: 'toggleTooltipsConfig',  checked: !!layoutOptions.tooltipPrefs?.config,  keepSubmenuOpen: true },
                        { label: t('Formulaire'),                      action: 'toggleTooltipsForm',    checked: layoutOptions.tooltipPrefs?.form !== false, keepSubmenuOpen: true },
                        { label: t('Diagramme'),                       action: 'toggleTooltipsDiagram', checked: !!layoutOptions.tooltipPrefs?.diagram, keepSubmenuOpen: true },
                        { label: t('Matrice'),                         action: 'toggleTooltipsMatrix',  checked: !!layoutOptions.tooltipPrefs?.matrix,  keepSubmenuOpen: true },
                        { label: t('Trafic'),                          action: 'toggleTooltipsTraffic', checked: !!layoutOptions.tooltipPrefs?.traffic, keepSubmenuOpen: true },
                        { label: t('Conditions de micro-régulation'),  action: 'toggleTooltipsMicro',   checked: !!layoutOptions.tooltipPrefs?.micro,   keepSubmenuOpen: true },
                        { label: t('Actions micro'),                   action: 'toggleTooltipsActions', checked: !!layoutOptions.tooltipPrefs?.actions, keepSubmenuOpen: true },
                        { label: t('Assistant conception'),            action: 'toggleTooltipsAssistant', checked: !!layoutOptions.tooltipPrefs?.assistant, keepSubmenuOpen: true },
                        { label: t('Image du carrefour'),              action: 'toggleTooltipsImage',   checked: !!layoutOptions.tooltipPrefs?.image, keepSubmenuOpen: true }
                    ]
                },
                {
                    label: t('Notifications'),
                    type: 'submenu',
                    submenuId: 'notifications',
                    submenu: [
                        { label: t('Messages de succès'), action: 'toggleToastSuccess', checked: !!layoutOptions.toastPrefs?.success, keepSubmenuOpen: true },
                        { label: t('Messages d\'erreur'), action: 'toggleToastError', checked: !!layoutOptions.toastPrefs?.error, keepSubmenuOpen: true },
                        { label: t('Messages d\'info'), action: 'toggleToastInfo', checked: !!layoutOptions.toastPrefs?.info, keepSubmenuOpen: true },
                        { label: t('Nouveau projet'), action: 'toggleOpenPropertiesOnNewProject', checked: !!layoutOptions.openPropertiesOnNewProject, keepSubmenuOpen: true },
                        { label: t('Valeur hors cycle dans le diagramme'), action: 'toggleShowWrapFlash', checked: !!layoutOptions.showWrapFlash, keepSubmenuOpen: true },
                        { label: t('Rappel de sauvegarde'), action: 'toggleSaveReminder', checked: !!layoutOptions.showSaveReminder, keepSubmenuOpen: true }
                    ]
                }
            ]
        },
        diagramme: {
            label: t('Diagramme'),
            items: [
                {
                    label: t('Nouveau plan de feu...'),
                    action: 'newPF',
                    disabled: !hasPermission('canDuplicate'),
                    title: t('Plan vierge (verts, DA, conditions et variables micro vides), puis choix du jeu de trafic')
                },
                { label: t('Dupliquer le diagramme actif'), action: 'duplicate', disabled: !hasPermission('canDuplicate') },
                {
                    label: t('Supprimer le diagramme actif'),
                    action: 'deleteActiveDiagram',
                    disabled: !hasPermission('canModifyDiagram') || pfCount < 2,
                    title: pfCount < 2 ? t('Il faut au moins deux plans de feu pour en supprimer un') : undefined
                },
                {
                    // Opérations qui remanient la structure du diagramme, regroupées.
                    label: t('Modification du diagramme'),
                    type: 'submenu',
                    submenuId: 'modificationDiagramme',
                    submenu: [
                        { label: t('Déplacer un groupe de feu...'), action: 'moveGroup', disabled: !hasPermission('canModifyDiagram') },
                        { label: t('Glisser...'), action: 'slide', disabled: !hasPermission('canModifyDiagram') },
                        { label: t('Insérer...'), action: 'insert', disabled: !hasPermission('canModifyDiagram') },
                        { label: t('Réduire...'), action: 'reduce', disabled: !hasPermission('canModifyDiagram') },
                        biCarrefourSeparator
                            ? { label: t('Rétablir en uni-carrefour'), labelAlterne: t('Intégrer un bi-Carrefour'), action: 'uniCarrefour', disabled: !hasPermission('canModifyDiagram') }
                            : { label: t('Intégrer un bi-Carrefour...'), labelAlterne: t('Rétablir en uni-carrefour'), action: 'biCarrefour', disabled: !hasPermission('canModifyDiagram') }
                    ]
                },
                {
                    label: t('Matrice'),
                    type: 'submenu',
                    submenuId: 'matrice',
                    disabled: matriceVide,
                    title: matriceVide ? t('Matrice vide : renseignez les temps interverts dans l\'onglet Matrice') : t('Matrice des temps interverts'),
                    submenu: [
                        { label: t('Verrouiller les matrices'), action: 'lockMatrices', toggle: true, checked: layoutOptions.matricesLocked, keepSubmenuOpen: true },
                        {
                            label: t('Copier la matrice depuis...'),
                            action: 'copyMatrixFromPf',
                            disabled: !layoutOptions.hasMultiplePf || !hasPermission('canModifyDiagram'),
                            title: !layoutOptions.hasMultiplePf ? t('Nécessite au moins deux plans de feux (une source à copier)') : t('Copier la matrice d\'interverts d\'un autre plan de feux dans le plan actif.')
                        }
                    ]
                },
                { type: 'separator' },
                {
                    label: t('Capacité des plans de feu...'),
                    action: 'compareCapacity',
                    disabled: pfCount < 2,
                    title: pfCount < 2 ? t('Nécessite au moins 2 plans de feu') : t('Tableau comparatif du vert utile et de la capacité utilisée')
                },
                {
                    // Accès direct aux scénarios de simulation préparés, sans
                    // passer par l'onglet Simulation. Grisé par défaut : tant
                    // qu'aucun plan de feu n'a de scénario enregistré, il n'y
                    // a rien à lister.
                    label: scenariosEnregistres.length === 0 ? t('Scénarios — aucun enregistré') : t('Scénarios'),
                    type: 'submenu',
                    submenuId: 'scenariosEnregistres',
                    disabled: scenariosEnregistres.length === 0,
                    title: scenariosEnregistres.length === 0
                        ? t('Aucun scénario enregistré : créez-en un dans l’onglet Simulation (Enregistrer…), il apparaîtra ici.')
                        : t('Choisir un scénario préparé ; le plan de feu qui le porte devient le plan actif.'),
                    submenu: scenariosEnregistres
                },
                {
                    label: t('Assistant conception...'),
                    action: 'cycleSuggestion',
                    disabled: !traficRenseigne || !assistantPret,
                    title: [INFOBULLE_ASSISTANT, assistantBlocage, !traficRenseigne ? t('Renseignez le trafic du plan de feu (onglet Trafic).') : ''].filter(Boolean).join('\n\n')
                },
                {
                    // Expertise IA : fenêtre « Expert IA » qui prépare la demande
                    // confiée à l'agent Molted. Toujours active : sans projet,
                    // elle sert à concevoir un nouveau carrefour.
                    label: t('Expertise IA'),
                    action: 'expertiseIA',
                    title: t('Faire appel à un agent IA Molted pour concevoir ou optimiser le plan de feu.')
                },
                {
                    // Règles et recommandations (ISR, guide Certu, règles de
                    // conception) que le plan de feu actif n'applique pas.
                    label: t('Analyse du diagramme...'),
                    action: 'analyseDiagramme',
                    disabled: diagrammeSansValeur,
                    title: diagrammeSansValeur
                        ? t('Le diagramme n’a pas encore de valeurs : renseignez le formulaire (type, vert, début) pour lancer l’analyse.')
                        : t('Liste les règles et recommandations que le plan de feu actif n’applique pas : durées, attentes, piétons, matrice, signaux, image (flèches) et capacité.')
                },
                { type: 'separator' },
                {
                    label: t('Options'),
                    type: 'submenu',
                    submenuId: 'options',
                    submenu: [
                        { label: t('Condition micro au survol'), action: 'toggleMicroOnHover', checked: showMicroOnHover },
                        ...(layoutOptions.modeEssentiel ? [] : [
                            { label: t('Variables Priorité Bus...'), action: 'microVariables' }
                        ]),
                        { type: 'separator' },
                        {
                            // Seuils que l'analyse du diagramme compare aux données
                            // du projet, enregistrés pour l'application entière.
                            label: t('Réglage des seuils...'),
                            action: 'reglageSeuils',
                            title: t('Modifier les seuils de l’analyse du diagramme (vert minimum, attentes, retard piéton, refuge, capacité…).')
                        }
                    ]
                }
            ]
        },
        ondeVerte: {
            label: t('Onde verte'),
            // Action directe (sans sous-menu) : un clic lance le module Onde
            // verte dans un nouvel onglet, vide. La création/ouverture d'une
            // onde verte se fait depuis le menu Fichier de cette nouvelle fenêtre.
            action: 'launchGreenWave'
        },
        apropos: {
            label: t('A propos'),
            items: [
                { label: t('Aide'), action: 'help' },
                { label: t('Questions fréquentes (FAQ)'), action: 'faq' },
                { label: t('Rapport de diagnostic...'), action: 'diagnosticReport' },
                {
                    label: 'Molted.studio',
                    action: 'moltedStudio',
                    title: t('Présentation de l’agent Molted pour TraCflux : ce qu’il apporte, ses limites (nouvel onglet).')
                },
                { label: t('À propos'), action: 'credit' },
                // Les comptes sont un dispositif pour poste partagé, éteint par
                // défaut : on propose de l'activer plutôt que de le subir.
                ...(currentUser?.isAdmin ? [
                    { type: 'separator' },
                    { label: t('Utilisateurs'), type: 'submenu', submenuId: 'utilisateurs', submenu: (
                        accountsEnabled
                            ? [
                                { label: t('Gérer les utilisateurs...'), action: 'manageUsers' },
                                { type: 'separator' },
                                { label: t('Désactiver les comptes...'), action: 'disableAccounts' }
                              ]
                            : [
                                { label: t('Activer les comptes...'), action: 'enableAccounts' }
                              ]
                    )}
                ] : [])
            ]
        }
    };
    // Sans projet ouvert, le menu Diagramme reste ouvrable pour l'Expertise IA
    // (conception d'un nouveau carrefour) ; ses autres entrées sont grisées.
    if (!hasActiveProject) {
        menus.diagramme.items = menus.diagramme.items?.map(item =>
            item.action === 'expertiseIA' || item.type === 'separator' || item.type === 'header'
                ? item
                : { ...item, disabled: true, title: t('Aucun projet ouvert') });
    }

    // Render submenu item (for Options submenu)
    // L'aide en ligne ouvre le menu à l'entrée dont elle parle.
    const menusRef = useRef(menus);
    menusRef.current = menus;
    useEffect(() => {
        definirOuvertureMenu((chemin) => {
            const resolu = resoudreCheminMenu(menusRef.current, chemin);
            if (!resolu) return false;
            if (menusRef.current[resolu.cle].disabled) {
                toast.info(t('Le menu {menu} s\'active une fois un projet ouvert.', { menu: menusRef.current[resolu.cle].label }));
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
                title={tip(t('À propos de TraCflux'))}
                aria-label={t('À propos')}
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
                        title={tip(menu.disabled && !hasActiveProject ? t('Aucun projet ouvert') : undefined)}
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
