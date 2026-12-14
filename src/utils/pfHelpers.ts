import type {
    ActionMicro,
    Groupe,
    JeuTrafic,
    LigneDiagramme,
    Matrice,
    PlanDeFeu,
    Projet
} from '../types/projet';
import { t } from '../i18n';
/**
 * Pure helpers for Plan de Feu (PF) management.
 * No React, no side effects — safe to unit test.
 */

export const DEFAULT_CYCLE = 60;

// Limites maximales par projet : pas une contrainte technique, mais un
// garde-fou pour eviter qu'un projet ne devienne illisible (matrice
// intervert et onglets PF saturent au-dela de ces ordres de grandeur,
// 32 groupes etant deja a la limite du lisible a l'ecran).
export const MAX_PF = 15;
export const MAX_GROUPS = 32;

type CreatePfOptions = Partial<PlanDeFeu> & {
    sourceGroups?: Groupe[];
    groupCount?: number;
};

export interface MergePfResult {
    state?: Projet;
    warnings?: string[];
    addedCount?: number;
    error?: string;
}

/**
 * Create an empty action row with the given id.
 * @param {number} id
 * @returns {import('../types/projet.js').ActionMicro}
 */
export const createEmptyActionRow = (id: number): ActionMicro => ({
    id,
    gf: '',
    action: '',
    description: '',
    deb: '',
    fin: '',
    abrv: '',
    micro: '',
    plage1: '',
    plage2: '',
    actGf1: '',
    actGf1Gf2: '',
    actGf1Gf3: '',
    actGf1Gf4: ''
});

/** Une case de matrice vaut-elle la même chose qu'une autre (vide = contrainte absente) ? */
const memeCase = (a: unknown, b: unknown): boolean => {
    const norme = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
    return norme(a) === norme(b);
};

/**
 * Deux matrices portent-elles exactement les mêmes valeurs ? La comparaison
 * porte sur la grille des groupes : une case absente vaut une case vide, et
 * une ligne manquante (fichier plus ancien, groupe ajouté) vaut des cases
 * vides. Sert à ne pas recopier dans le fichier la matrice d'un plan quand
 * elle est identique à celle du projet.
 */
export const memesMatrices = (a?: Matrice | null, b?: Matrice | null): boolean => {
    const lignes = Math.max(Array.isArray(a) ? a.length : 0, Array.isArray(b) ? b.length : 0);
    for (let i = 0; i < lignes; i++) {
        const ra = Array.isArray(a) ? (a[i] ?? []) : [];
        const rb = Array.isArray(b) ? (b[i] ?? []) : [];
        const colonnes = Math.max(ra.length, rb.length);
        for (let j = 0; j < colonnes; j++) {
            if (!memeCase(ra[j], rb[j])) return false;
        }
    }
    return true;
};

/** Une ligne de la table d'actions contient-elle une saisie ? */
export const ligneActionRemplie = (row: ActionMicro): boolean => Boolean(
    row.gf || row.action || row.description || row.deb !== '' || row.fin !== '' ||
    row.abrv || row.micro || row.plage1 || row.plage2 ||
    row.actGf1 || row.actGf1Gf2 || row.actGf1Gf3 || row.actGf1Gf4);

/**
 * Une condition de micro-régulation est renseignée quand son groupe, son
 * action et au moins son début sont saisis ; la fin peut rester vide.
 */
export const conditionMicroRenseignee = (row: ActionMicro): boolean => {
    const gf = String(row.gf ?? '').trim();
    const action = String(row.action ?? '').trim();
    return !!gf && !!action
        && row.deb !== '' && row.deb !== null && row.deb !== undefined;
};

/** Nombre de lignes de la table d'actions d'un plan. */
export const LIGNES_ACTIONS_MAX = 60;

/**
 * Table neuve : une seule ligne vide à pré-remplir. Les suivantes sont
 * ajoutées au fil de la saisie (assurerLigneDeSaisie), dans la limite de
 * LIGNES_ACTIONS_MAX : le fichier ne contient pas de lignes vides inutiles.
 */
export const createEmptyActionData = (): ActionMicro[] => [createEmptyActionRow(1)];

/**
 * Garantit une ligne vide en bas du tableau, pour la prochaine saisie : si la
 * dernière ligne est remplie (ou s'il n'y en a aucune), une ligne vide est
 * ajoutée dans la limite de LIGNES_ACTIONS_MAX. Renvoie la table d'origine
 * quand rien ne change.
 */
export const assurerLigneDeSaisie = (data: ActionMicro[]): ActionMicro[] => {
    if (data.length === 0) return createEmptyActionData();
    if (data.length >= LIGNES_ACTIONS_MAX) return data;
    if (!ligneActionRemplie(data[data.length - 1])) return data;
    const idMax = data.reduce((m, row) => Math.max(m, row.id), 0);
    return [...data, createEmptyActionRow(idMax + 1)];
};

/**
 * Table telle qu'on l'enregistre : les seules lignes renseignées, plus la
 * ligne vide de saisie en bas. Les identifiants sont conservés.
 */
export const compacterActionData = (data: ActionMicro[]): ActionMicro[] =>
    assurerLigneDeSaisie(data.filter(ligneActionRemplie));

/**
 * Inscrit des conditions dans les lignes libres d'une table d'actions, après
 * avoir vidé celles que « remplacer » désigne (elles redeviennent libres, à
 * leur place). Crée des lignes vides s'il en manque, sans dépasser
 * LIGNES_ACTIONS_MAX. Renvoie la table d'origine si rien ne change.
 */
export const inscrireActions = (
    data: ActionMicro[],
    lignes: Partial<Omit<ActionMicro, 'id'>>[],
    remplacer?: (row: ActionMicro) => boolean,
): { data: ActionMicro[]; nb: number } => {
    const videes = remplacer ? data.map(row => (remplacer(row) ? createEmptyActionRow(row.id) : row)) : data;
    const aVide = videes.some((row, i) => row !== data[i]);
    const libres = videes.filter(row => !ligneActionRemplie(row)).map(row => row.id);
    let idMax = videes.reduce((m, row) => Math.max(m, row.id), 0);
    const nouvelles: ActionMicro[] = [];
    while (libres.length + nouvelles.length < lignes.length && videes.length + nouvelles.length < LIGNES_ACTIONS_MAX) {
        nouvelles.push(createEmptyActionRow(++idMax));
    }
    const cibles = [...libres, ...nouvelles.map(row => row.id)];
    const nb = Math.min(cibles.length, lignes.length);
    if (!nb && !aVide) return { data, nb: 0 };
    return {
        data: [...videes, ...nouvelles].map(row => {
            const k = cibles.indexOf(row.id);
            return k >= 0 && k < nb ? { ...row, ...lignes[k], id: row.id } : row;
        }),
        nb,
    };
};

/**
 * Build a diagram array from a list of groups.
 * Used to initialize pf.diagram when missing.
 */
/**
 * @param {import('../types/projet.js').Groupe[]|undefined} sourceGroups
 * @returns {import('../types/projet.js').LigneDiagramme[]}
 */
export const buildDiagramFromGroups = (sourceGroups: Groupe[] | undefined): LigneDiagramme[] => {
    if (!Array.isArray(sourceGroups)) return [];
    return sourceGroups.map(g => ({
        groupId: g.id,
        offset: (g.offset !== undefined && !isNaN(g.offset)) ? g.offset : 0,
        greenDuration: (g.durations?.green !== undefined && !isNaN(g.durations.green)) ? g.durations.green : 10,
        da: g.da || '',
        comment: g.comment || '',
        commentColor: g.commentColor || '',
        phaseFlag: g.phaseFlag || ''
    }));
};

/**
 * Build an empty conflict matrix sized to groupCount x groupCount.
 */
/**
 * @param {number} groupCount
 * @returns {import('../types/projet.js').Matrice}
 */
export const buildEmptyMatrix = (groupCount: number): Matrice => {
    const n = Math.max(0, groupCount || 0);
    return Array.from({ length: n }, () => new Array(n).fill(''));
};

/**
 * Create a new PF with all required fields guaranteed.
 */
/**
 * @param {Partial<import('../types/projet.js').PlanDeFeu> & {
 *   sourceGroups?: import('../types/projet.js').Groupe[], groupCount?: number }} [opts]
 * @returns {import('../types/projet.js').PlanDeFeu}
 */
export const createEmptyPF = (opts: CreatePfOptions = {}): PlanDeFeu => {
    const { id, name, sourceGroups, groupCount } = opts;
    return {
        id: id ?? 1,
        name: name ?? `PF${id ?? 1}`,
        data: Array.isArray(opts.data) && opts.data.length > 0 ? opts.data : createEmptyActionData(),
        diagram: Array.isArray(opts.diagram) && opts.diagram.length > 0
            ? opts.diagram
            : buildDiagramFromGroups(sourceGroups),
        cycleLength: opts.cycleLength ?? DEFAULT_CYCLE,
        microCustomFields: Array.isArray(opts.microCustomFields) ? opts.microCustomFields : [],
        conflictMatrix: Array.isArray(opts.conflictMatrix) && opts.conflictMatrix.length > 0
            ? opts.conflictMatrix
            : buildEmptyMatrix(groupCount ?? (sourceGroups?.length || 0)),
        remarques: opts.remarques ?? ''
    };
};

/**
 * Ensure every PF in the array has a complete structure.
 * Idempotent: preserves existing valid fields, fills only what's missing.
 */
/**
 * @param {import('../types/projet.js').PlanDeFeu[]|undefined} pfTabsArr
 * @param {import('../types/projet.js').Groupe[]|undefined} fallbackGroups
 * @param {import('../types/projet.js').Matrice|undefined} fallbackMatrix
 * @param {number} [fallbackCycle]
 * @returns {import('../types/projet.js').PlanDeFeu[]}
 */
export const ensurePFIntegrity = (
    pfTabsArr: PlanDeFeu[] | undefined,
    fallbackGroups: Groupe[] | undefined,
    fallbackMatrix: Matrice | undefined,
    fallbackCycle = DEFAULT_CYCLE
): PlanDeFeu[] => {
    if (!Array.isArray(pfTabsArr)) return [];
    const groupCount = fallbackGroups?.length || 0;
    return pfTabsArr.map((pf): PlanDeFeu | null => {
        if (!pf || typeof pf !== 'object') return null;
        const hasDiagram = Array.isArray(pf.diagram) && pf.diagram.length > 0;
        const hasMatrix = Array.isArray(pf.conflictMatrix) && pf.conflictMatrix.length > 0;
        return {
            // Tout ce que porte le plan est conservé, puis les champs connus sont
            // normalisés par-dessus.
            //
            // Cette fonction reconstruisait le plan à partir d'une liste blanche :
            // tout champ absent de la liste disparaissait à l'ouverture du projet,
            // sans avertissement. Le verrou « lecture seule » en a fait les frais,
            // puis les réglages du phasage bulle — instants, nombre de phases,
            // taille des bulles. Une liste blanche oblige à penser à chaque nouveau
            // champ ; l'inverse ne perd rien.
            ...pf,
            id: pf.id,
            name: pf.name || `PF${pf.id}`,
            data: assurerLigneDeSaisie(Array.isArray(pf.data) && pf.data.length > 0 ? pf.data : createEmptyActionData()),
            diagram: hasDiagram
                ? pf.diagram.map(d => ({
                    ...d,
                    offset: (d.offset !== undefined && !isNaN(d.offset)) ? d.offset : 0,
                    greenDuration: (d.greenDuration !== undefined && !isNaN(d.greenDuration)) ? d.greenDuration : 10
                }))
                : buildDiagramFromGroups(fallbackGroups),
            // Un plan sans durée de cycle hérite de CELLE DU PROJET, pas d'une
            // valeur par défaut. Le cycle vit à deux endroits — au niveau du
            // projet et dans chaque plan — et les plans créés avant que cette
            // seconde copie existe n'ont pas le champ, comme ceux qui arrivent
            // par import. Leur imposer 60 s ici écrasait la vraie durée : elle
            // oscillait d'un emplacement à l'autre au fil des enregistrements
            // avant d'être perdue.
            cycleLength: pf.cycleLength ?? fallbackCycle ?? DEFAULT_CYCLE,
            microCustomFields: Array.isArray(pf.microCustomFields) ? pf.microCustomFields : [],
            conflictMatrix: hasMatrix
                ? pf.conflictMatrix
                : (Array.isArray(fallbackMatrix) && fallbackMatrix.length > 0
                    ? fallbackMatrix.map(row => [...row])
                    : buildEmptyMatrix(groupCount)),
            remarques: pf.remarques ?? '',
            ...(pf.color !== undefined ? { color: pf.color } : {})
        };
    }).filter((pf): pf is PlanDeFeu => pf !== null);
};

/**
 * Projet tel qu'on l'écrit dans un fichier ou dans le cache : la matrice d'un
 * plan identique, case pour case, à celle du projet n'est pas recopiée, elle
 * vaut null. Le lecteur la complète avec celle du projet.
 *
 * Cette mise en forme ne s'applique QU'À l'écriture : l'état partagé, les
 * exports de sous-ensembles et les fusions gardent toutes les matrices. Une
 * référence implicite qui voyagerait dans l'état serait faussée dès qu'une
 * transformation change le plan actif.
 */
export const preparerProjetEnregistre = (projet: Projet): Projet => ({
    ...projet,
    pfTabs: (projet.pfTabs || []).map(pf => (
        memesMatrices(pf.conflictMatrix, projet.conflictMatrix)
            ? { ...pf, conflictMatrix: null }
            : pf
    ))
});

/**
 * Restreint un état de projet complet (issu de getFullState) à un sous-ensemble
 * de plans de feux, pour l'export sélectif. Fonction PURE : ne modifie pas
 * l'entrée, ne touche à rien d'autre (pas de cache, pas de projet courant).
 *
 * - pfTabs filtré aux ids sélectionnés ;
 * - activePFId recalé sur le 1er PF conservé si l'actif n'est pas retenu, avec
 *   le miroir top-level (cycleLength, conflictMatrix) réaligné sur ce PF ;
 * - pfTrafficDatasetMap réduit aux PF conservés (nettoie au passage les clés
 *   orphelines) ;
 * - capacityCompareSelection filtré aux PF conservés (null s'il ne reste rien).
 *
 * Les données partagées (groups, trafficDatasets, propriétés, image…) sont
 * conservées telles quelles. Renvoie null si la sélection est vide.
 *
 * @param {import('../types/projet.js').Projet} fullState état complet (getFullState)
 * @param {Array<number>} selectedIds ids de PF à conserver
 * @returns {import('../types/projet.js').Projet|null}
 */
export const selectPfSubset = (fullState: Projet, selectedIds: number[]): Projet | null => {
    if (!fullState || !Array.isArray(fullState.pfTabs)) return null;
    const ids = new Set((selectedIds || []).map(Number));
    const pfTabs = fullState.pfTabs.filter(p => ids.has(Number(p.id)));
    if (pfTabs.length === 0) return null;

    const activePFId = ids.has(Number(fullState.activePFId))
        ? fullState.activePFId
        : pfTabs[0].id;
    const active = pfTabs.find(p => Number(p.id) === Number(activePFId));

    const pfTrafficDatasetMap: Record<string, string> = {};
    Object.entries(fullState.pfTrafficDatasetMap || {}).forEach(([k, v]) => {
        if (ids.has(Number(k))) pfTrafficDatasetMap[k] = v;
    });

    let capacityCompareSelection = fullState.capacityCompareSelection;
    if (Array.isArray(capacityCompareSelection)) {
        capacityCompareSelection = capacityCompareSelection.filter(id => ids.has(Number(id)));
        if (capacityCompareSelection.length === 0) capacityCompareSelection = null;
    }

    // Réaligner les groupes (offset, vert, DA…) sur le diagramme du PF actif
    // retenu. INDISPENSABLE quand le PF actif d'origine est exclu : sinon les
    // groupes top-level gardent la géométrie de l'ancien PF actif, l'état
    // exporté est incohérent, et au rechargement la synchro écrase le diagramme
    // du nouveau PF actif (verts faussés, « fermeture anticipée » décalée).
    // Reproduit exactement la reconstitution du reverse-sync (useTrafficLight).
    let groups = fullState.groups;
    if (active && Array.isArray(active.diagram) && Array.isArray(groups)) {
        const byId = new Map<number, LigneDiagramme>(active.diagram.map(d => [d.groupId, d]));
        groups = groups.map((g): Groupe => {
            const d = byId.get(g.id);
            if (!d) return g;
            return {
                ...g,
                offset: (d.offset !== undefined && !isNaN(d.offset)) ? d.offset : g.offset,
                da: d.da !== undefined ? d.da : g.da,
                comment: d.comment !== undefined ? d.comment : g.comment,
                commentColor: d.commentColor !== undefined ? d.commentColor : g.commentColor,
                phaseFlag: d.phaseFlag !== undefined ? d.phaseFlag : g.phaseFlag,
                durations: {
                    ...g.durations,
                    green: (d.greenDuration !== undefined && !isNaN(d.greenDuration)) ? d.greenDuration : g.durations?.green
                }
            };
        });
    }

    return {
        ...fullState,
        groups,
        pfTabs,
        activePFId,
        cycleLength: active?.cycleLength ?? fullState.cycleLength,
        conflictMatrix: active?.conflictMatrix ?? fullState.conflictMatrix,
        pfTrafficDatasetMap,
        capacityCompareSelection
    };
};

/** Jeux de données trafic standard (toujours présents, non « personnalisés »). */
const STANDARD_TRAFFIC_DATASETS = ['HPM', 'HPS', 'HC', 'Estimation', 'Projection'];

/**
 * Fusionne les plans de feux d'un projet importé DANS le projet courant, pour
 * comparaison. Fonction PURE (ne modifie pas les entrées).
 *
 * - Bloque si les GROUPES diffèrent (nombre ou numérotation) : un PF référence
 *   les groupes du projet, la comparaison n'a de sens qu'entre deux versions
 *   d'un même carrefour. -> renvoie { error }.
 * - PF importés renommés « <nom>_ext » (collisions : _ext, _ext2…), avec de
 *   nouveaux ids, ajoutés à la suite. Chacun garde sa matrice et son cycle.
 * - Jeux de données trafic référencés : rapatriés s'ils manquent.
 * - Respecte la limite MAX_PF (avertissement + troncature si dépassement).
 * - opts.readOnly : marque les PF importés en lecture seule (par PF).
 *
 * @param {import('../types/projet.js').Projet} current projet ouvert
 * @param {import('../types/projet.js').Projet} imported projet lu dans le fichier
 * @param {{ readOnly?: boolean }} [opts]
 * @returns {{ state?: import('../types/projet.js').Projet, warnings?: string[], addedCount?: number, error?: string }}
 */
export const mergePfFromProject = (
    current: Projet,
    imported: Projet,
    opts: { readOnly?: boolean } = {}
): MergePfResult => {
    const warnings: string[] = [];
    if (!current || !Array.isArray(current.pfTabs)) {
        return { error: t('Projet courant invalide.') };
    }
    if (!imported || !Array.isArray(imported.pfTabs) || imported.pfTabs.length === 0) {
        return { error: t('Le fichier importé ne contient aucun plan de feux.') };
    }

    // Compatibilité des groupes : mêmes ids (nombre + numérotation).
    const curIds = (current.groups || []).map(g => g.id).slice().sort((a, b) => a - b);
    const impIds = (imported.groups || []).map(g => g.id).slice().sort((a, b) => a - b);
    const sameGroups = curIds.length === impIds.length && curIds.every((id, i) => id === impIds[i]);
    if (!sameGroups) {
        return {
            error: t("Groupes de feux incompatibles : {courant} dans le projet courant, {importe} dans le fichier importé. L'import de plans de feux n'est possible qu'entre deux versions d'un même carrefour (mêmes groupes).",
                { courant: curIds.length, importe: impIds.length })
        };
    }

    // Limite MAX_PF.
    const existing = current.pfTabs;
    const room = MAX_PF - existing.length;
    if (room <= 0) {
        return { error: t("Limite de {n} plans de feux déjà atteinte : supprimez-en avant d'importer.", { n: MAX_PF }) };
    }
    let toImport = imported.pfTabs;
    if (toImport.length > room) {
        warnings.push(t('{total} plans de feux dans le fichier, mais seuls {place} peuvent être ajoutés (limite {max}) : les {ignores} derniers sont ignorés.', { total: toImport.length, place: room, max: MAX_PF, ignores: toImport.length - room }));
        toImport = toImport.slice(0, room);
    }

    // Nouveaux ids + noms « _ext » (gestion des collisions).
    let nextId = existing.reduce((m, p) => Math.max(m, p.id), 0) + 1;
    const usedNames = new Set(existing.map(p => p.name));
    const readOnly = !!opts.readOnly;

    const newPfs = toImport.map(pf => {
        const base = `${pf.name || 'PF'}_ext`;
        let name = base;
        let n = 2;
        while (usedNames.has(name)) { name = `${base}${n++}`; }
        usedNames.add(name);
        const newId = nextId++;
        const clone = { ...pf, id: newId, name };
        if (readOnly) clone.readOnly = true; else delete clone.readOnly;
        return { source: pf, clone };
    });

    // Rapatriement des jeux de données trafic référencés par les PF importés.
    const trafficDatasets: Record<string, JeuTrafic> = { ...current.trafficDatasets };
    const customNames = new Set<string>(current.customTrafficDatasetNames || []);
    const pfTrafficDatasetMap: Record<string, string> = { ...current.pfTrafficDatasetMap };
    newPfs.forEach(({ source, clone }) => {
        const dsName = imported.pfTrafficDatasetMap && imported.pfTrafficDatasetMap[source.id];
        if (!dsName) return;
        if (!(dsName in trafficDatasets)) {
            if (imported.trafficDatasets && dsName in imported.trafficDatasets) {
                trafficDatasets[dsName] = imported.trafficDatasets[dsName];
                if (!STANDARD_TRAFFIC_DATASETS.includes(dsName)) customNames.add(dsName);
            } else {
                return; // pas de données pour ce jeu : on n'associe rien
            }
        }
        pfTrafficDatasetMap[clone.id] = dsName;
    });

    const pfTabs = [...existing, ...newPfs.map(x => x.clone)];

    const state: Projet = {
        ...current,
        pfTabs,
        trafficDatasets,
        customTrafficDatasetNames: Array.from(customNames),
        pfTrafficDatasetMap
        // activePFId, groups, cycleLength, conflictMatrix : inchangés (on reste
        // sur le projet courant ; l'utilisateur navigue vers les PF _ext).
    };
    return { state, warnings, addedCount: newPfs.length };
};

/**
 * Copie profonde d'une matrice (tableau de tableaux). Utilisée pour copier la
 * matrice d'interverts d'un plan de feux à un autre sans partage de référence.
 */
/**
 * @param {import('../types/projet.js').Matrice} m
 * @returns {import('../types/projet.js').Matrice}
 */
export const deepCopyMatrix = (m: Matrice): Matrice =>
    Array.isArray(m) ? m.map(row => (Array.isArray(row) ? [...row] : row)) : m;

/**
 * La durée de cycle à installer en ouvrant un projet.
 *
 * Deux valeurs cohabitent dans un projet enregistré : celle du projet, qui est
 * l'état vivant au moment de l'enregistrement, et celle que chaque plan de feu
 * garde pour lui. Elles devraient toujours s'accorder — mais il suffit qu'elles
 * divergent une fois pour que le désaccord s'installe.
 *
 * C'est le plan de feu qui fait foi : c'est sa valeur que l'application
 * réinstalle à chaque changement d'onglet. En ouvrant un projet, on prenait
 * pourtant celle du projet. La recopie « diagramme → plan actif » écrivait
 * alors ce cycle-là DANS le plan actif, effaçant le sien : un plan à 122 s
 * rouvert dans un projet à 120 repartait à 120 la fois d'après, avec des
 * actions calées sur 122 qui débordaient du cycle.
 */
/**
 * @param {Partial<import('../types/projet.js').Projet>|null|undefined} state
 * @param {number} defaut
 * @returns {number}
 */
export const cycleDuPlanActif = (
    state: Pick<Partial<Projet>, 'pfTabs' | 'activePFId' | 'cycleLength'> | null | undefined,
    defaut: number
): number => {
    const plans = Array.isArray(state?.pfTabs) ? state.pfTabs : [];
    const actif = plans.find(pf => pf.id === (state?.activePFId || 1));
    return actif?.cycleLength || state?.cycleLength || defaut;
};
