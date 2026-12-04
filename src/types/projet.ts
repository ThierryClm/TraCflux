/**
 * Modèle de données persistant de TraCflux.
 *
 * Tout champ ajouté à un projet enregistré doit être déclaré ici. Ce contrat
 * couvre à la fois les fichiers JSON et le cache du navigateur.
 */

import type { ModeAffichage } from '../utils/modeAffichage';
import type { PhasageCycle } from '../utils/suggestionCycle';

/** Durées d'un groupe de feu, en secondes. Leur somme vaut le cycle. */
export interface Durees {
    green: number;
    orange: number;
    red: number;
}

/** Nature du courant porté par un groupe de feu. */
export type TypeGroupe =
    | ''
    | 'V'
    | 'VL'
    | 'B'
    | 'TC'
    | 'P'
    | 'Piéton'
    | 'CY'
    | 'Cycliste'
    | 'FL'
    | 'PP';

/** Drapeau de phase : aiguillage, escamotage, ou rien. */
export type DrapeauPhase = '' | 'a' | 'e';

/** Un groupe de feu : une ligne du diagramme, un courant du carrefour. */
export interface Groupe {
    id: number;
    name: string;
    type: TypeGroupe;
    /** Signal de l'ISR, livre 1, 6e partie (R11v, R12, R14tg…). */
    signal?: string;
    courant?: string;
    minGreen: number;
    durations: Durees;
    offset: number;
    da?: string;
    phaseFlag?: DrapeauPhase;
    comment?: string;
    commentColor?: string;
    trafficStream?: string;
    laneCoef?: number;
    trafficVol?: number | string;
    effectiveGreen?: number;
    usedCapacity?: number;
    delay?: number;
    queueLength?: number;
}

/** Projection d'un groupe dans un plan de feu. */
export interface LigneDiagramme {
    groupId: number;
    offset: number;
    greenDuration: number;
    da?: string;
    comment?: string;
    commentColor?: string;
    phaseFlag?: DrapeauPhase;
}

/** Une case de la matrice des temps interverts : un entier, ou vide. */
export type CaseMatrice = number | string;

/** Matrice des temps interverts : matrice[de][vers]. */
export type Matrice = CaseMatrice[][];

/** Une action de micro-régulation. */
export interface ActionMicro {
    id: number;
    action: string;
    gf?: string | number;
    deb?: string | number;
    fin?: string | number;
    abrv?: string;
    description?: string;
    micro?: string;
    plage1?: string;
    plage2?: string;
    actGf1?: string;
    actGf1Gf2?: string;
    actGf1Gf3?: string;
    actGf1Gf4?: string;
}

/** Un scénario de simulation : un titre et les actions qu'il coche. */
export interface ScenarioSimulation {
    nom: string;
    actions: number[];
}

/** Un programme complet du carrefour. */
export interface PlanDeFeu {
    id: number;
    name: string;
    data: ActionMicro[];
    diagram: LigneDiagramme[];
    /** Matrice du plan ; null dans le fichier quand elle est identique à celle du projet. */
    conflictMatrix?: Matrice | null;
    cycleLength?: number;
    remarques?: string;
    microCustomFields?: string[];
    /** Couleur de validation de l'onglet ; null une fois la marque retirée. */
    color?: string | null;
    readOnly?: boolean;
    /** Titre du scénario choisi ; vide = « Sans titre ». */
    simulationName?: string;
    /** Cases cochées à l'écran, enregistrées ou non dans le scénario choisi. */
    simulationActions?: number[];
    /** Scénarios enregistrés du plan (cf. simulation/scenarios.ts). */
    simulationScenarios?: ScenarioSimulation[];
    phasageBulleCount?: number;
    phasageBulleTimes?: number[];
    phasageBubbleScale?: number;
    phasageEllipseScale?: number;
    phasageBubbleRatio?: number;
    /** Groupes déterminants et dégagements saisis pour la suggestion de durée du cycle. */
    phasageCycle?: PhasageCycle;
}

/** Une flèche de courant posée sur l'image du carrefour. */
export interface FlecheCarrefour {
    id: number;
    /** Groupe de feu dont la flèche prend la couleur. */
    groupId: number;
    /** Position du centre, en % de l'image. */
    x: number;
    y: number;
    /** Rotation en degrés ; 0 pointe vers le haut. */
    rotation?: number;
    scale?: number;
    /** Longueur de la hampe, 1 = normale. */
    length?: number;
    /** Portée de la branche tournante, de 0 à 1. */
    turnLength?: number;
}

/** Nature d'un détecteur de terrain. */
export type CategorieDetecteur =
    | 'bouclePiedFeu'
    | 'boucleEloignee'
    | 'boucleComptage'
    | 'radar'
    | 'boutonPoussoir';

/** Position d'un symbole sur l'image, en % de ses dimensions. */
export interface PositionDetecteur {
    x: number;
    y: number;
}

/**
 * Un détecteur de terrain rattaché à un groupe de feu : boucle, radar ou
 * bouton poussoir. Plusieurs détecteurs peuvent viser le même groupe.
 */
export interface Detecteur {
    id: number;
    nom: string;
    categorie: CategorieDetecteur;
    /** Groupe de feu concerné ; null quand le détecteur n'en dépend pas. */
    gf: number | null;
    /** Longueur d'une boucle ou portée d'un radar, en mètres ; null si sans objet. */
    dimension: number | null;
    /**
     * Retrait de la boucle : distance à la ligne d'arrêt, en mètres. Vaut 0
     * pour une boucle de pied de feu ; null (ou absent) laisse l'animation
     * mesurer la distance sur l'image.
     */
    retrait?: number | null;
    position?: PositionDetecteur | null;
    /** Rotation du symbole en degrés ; 0 pointe vers le haut. */
    orientation?: number;
    note?: string;
}

/** Lien vers un document externe au projet (fenêtre « Liens externes »). */
export interface LienExterne {
    id: number;
    name: string;
    path: string;
}

/** Rognage de l'image détachée du carrefour, en % de chaque bord. */
export interface CadrageImage {
    top: number;
    bottom: number;
    left: number;
    right: number;
}

/** Données de trafic d'un jeu donné, indexées par groupe. */
export type JeuTrafic = Record<string, { trafficVol?: number | string }>;

/** Options de mise en page enregistrées avec le projet. */
export interface OptionsMiseEnPage {
    showParameters?: boolean;
    showComments?: boolean;
    showRemarks?: boolean;
    /** Afficher / masquer / automatique ; prime sur showComments. */
    commentsMode?: ModeAffichage;
    /** Afficher / masquer / automatique ; prime sur showRemarks. */
    remarksMode?: ModeAffichage;
    showActionDescription?: boolean;
    /** Afficher / masquer / automatique ; prime sur showActionDescription. */
    actionDescriptionMode?: ModeAffichage;
    showFloatingForm?: boolean;
    showFloatingMatrix?: boolean;
    showFloatingTraffic?: boolean;
    showFloatingImage?: boolean;
    showFloatingConditions?: boolean;
    showFloatingVariables?: boolean;
    showFloatingRemarks?: boolean;
    /** Image du carrefour : numéros des groupes affichés. */
    showImageGroupNumbers?: boolean;
    /** Image du carrefour : noms des groupes affichés. */
    showImageGroupNames?: boolean;
    /** Image du carrefour : ajout de flèches au clic (« Ajouter un courant de circulation »). */
    showImageArrows?: boolean;
    /** Image du carrefour : signal ISR à la place de la flèche, si le champ Signal est renseigné. */
    showImageSignals?: boolean;
    /** Image du carrefour : afficher le calque des détecteurs. */
    showImageDetecteurs?: boolean;
    /** Image du carrefour : afficher le calque des courants de circulation. */
    showImageCurrents?: boolean;
    /** Image du carrefour : afficher le nom des détecteurs. */
    showImageDetecteurNames?: boolean;
    /** Module Détecteur activé pour le projet (onglet et colonne de l'image). */
    detecteurModule?: boolean;
    /** Sections dont la saisie est verrouillée (Mise en page → Verrouillage saisie). */
    verrouSaisie?: Partial<Record<'proprietes' | 'configuration' | 'matrice' | 'trafic' | 'diagramme' | 'conditions' | 'variables' | 'image' | 'scenarios' | 'phasages' | 'detecteurs', boolean>>;
}

/** Un projet enregistré, tel que getFullState le produit. */
export interface Projet {
    projectName: string | null;
    intersectionName: string;
    groups: Groupe[];
    cycleLength: number;
    conflictMatrix: Matrice;
    pfTabs: PlanDeFeu[];
    activePFId: number;
    intersectionImage?: string | null;
    intersectionArrows?: FlecheCarrefour[];
    /** Détecteurs de terrain du carrefour (onglet Détecteurs). */
    detecteurs?: Detecteur[];
    /** Échelle de l'image : nombre de pixels de l'image pour un mètre. */
    pixelsParMetre?: number;
    imageBrightness?: number;
    imageContrast?: number;
    trafficDatasets?: Record<string, JeuTrafic>;
    activeTrafficDataset?: string;
    customTrafficDatasetNames?: string[];
    pfTrafficDatasetMap?: Record<string, string>;
    dependencyGap?: number;
    biCarrefourSeparator?: number | null;
    matricesLocked?: boolean;
    actionColWidths?: Record<string, unknown>;
    externalLinks?: LienExterne[];
    capacityCompareSelection?: number[] | null;
    capacityCompareDataset?: string;
    /** Scénarios cochés dans le comparateur de capacité (« idPF:titre »). */
    capacityCompareScenarios?: string[];
    /** Colonne V.Utile affichée dans le comparateur (vrai par défaut). */
    capacityCompareVUtile?: boolean;
    projectProperties?: Record<string, unknown> & { carrefourCoordonne?: boolean };
    /** Cases cochées de la boîte « Imprimer le projet ». */
    dossierSections?: Record<string, boolean>;
    diagramHeight?: number | null;
    floatingCrop?: CadrageImage;
    floatingCropBasis?: string;
    floatingZoom?: number;
    layoutOptions?: OptionsMiseEnPage;
    directoryNames?: Record<string, string | null>;
    savedAt?: string;
}
