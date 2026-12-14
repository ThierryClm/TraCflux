import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import type { CSSProperties, Dispatch, MouseEvent as ReactMouseEvent, SetStateAction } from 'react';
import usePopupWindow from '../hooks/usePopupWindow';
import NumericInput from './NumericInput';
import { useMicroVariables } from './MicroVariablesProvider';
import { tokenizeMicroText } from '../utils/microVariables';
import { DESCRIPTION_REPOS_DEFAUT, decouperDescription } from '../simulation/dureeRepos';
import type { ActionMicro } from '../types/projet';
import { ligneActionRemplie, LIGNES_ACTIONS_MAX } from '../utils/pfHelpers';
import { ZoneVerrouSaisie, MentionVerrou } from '../utils/verrouSaisie';
import './ActionTable.css';
import { t } from '../i18n';
import { libelleAction } from '../utils/groupesAction';

/** Champ modifiable d'une condition de micro-régulation. */
export type ChampAction = Exclude<keyof ActionMicro, 'id'>;

/** Colonnes dont l'utilisateur peut régler la largeur. */
export type ColonneRedimensionnable = 'description' | 'micro' | 'abrv';

/** Largeurs de colonnes mémorisées dans le projet, en pixels. */
export type LargeursColonnes = Partial<Record<ColonneRedimensionnable, number>>;

export interface ActionTableProps {
    actionData: ActionMicro[];
    updateActionRow: (rowId: number, field: ChampAction, value: string) => void;
    reorderActions?: (rows: ActionMicro[]) => void;
    cycleLength?: number;
    maxGroup?: number;
    hoveredActionId: number | null;
    setHoveredActionId: (id: number | null) => void;
    microCustomFields?: string[];
    updateMicroCustomField?: (index: number, value: string) => void;
    /** Redimensionne le panneau entier ; reçoit le déplacement vertical en pixels. */
    onResizePanel?: (deltaY: number) => void;
    showFloatingConditions: boolean;
    setShowFloatingConditions: Dispatch<SetStateAction<boolean>>;
    showFloatingVariables: boolean;
    setShowFloatingVariables: Dispatch<SetStateAction<boolean>>;
    showWrapFlash?: boolean;
    showDescription?: boolean;
    /** Mode essentiel : la section Variables micro est masquée. */
    masquerVariablesMicro?: boolean;
    /**
     * Une description vient d'être proposée (point de repos) : l'application
     * rend la colonne visible si elle était masquée.
     */
    onDescriptionProposee?: () => void;
    actionColWidths?: LargeursColonnes;
    setActionColWidths?: Dispatch<SetStateAction<LargeursColonnes>>;
    tooltipsEnabled?: boolean;
}

interface RedimensionEnCours {
    col: ColonneRedimensionnable;
    startX: number;
    startW: number;
    /** Fenêtre qui porte la poignée : principale ou détachée. */
    win: Window;
}

// Auto-resize textarea helper
const autoResizeTextarea = (textarea: HTMLTextAreaElement | null) => {
    if (textarea) {
        textarea.style.height = 'auto';
        textarea.style.height = textarea.scrollHeight + 'px';
    }
};

const ACTION_OPTIONS = [
    '',
    'Adaptatif vertical',
    'Contrôle de flot',
    'Début de bande passante',
    'Escamotage',
    'Escamotage de phase',
    'Fermeture anticipée',
    'Fin de bande passante',
    'Flèche d\'anticipation',
    'Instant Co',
    'Ouverture anticipée',
    'Point de repos',
    'Priorité piétons',
    'Seconde lucarne',
    'Signal aide conduite',
    'Synchro BTS'
];

// Actions where all Action GF fields (1, 2, 3, 4) should be disabled
const GF_DISABLED_ACTIONS = [
    'Adaptatif vertical',
    'Contrôle de flot',
    'Escamotage de phase',
    'Ouverture anticipée',
    'Point de repos',
    'Priorité piétons',
    'Seconde lucarne',
    'Signal aide conduite',
    'Synchro BTS'
];

// Actions where only Action GF 2, 3, 4 should be disabled (GF 1 remains enabled)
const GF234_DISABLED_ACTIONS = [
    'Début de bande passante',
    'Fin de bande passante'
];

// Actions where Plage 1 and Plage 2 fields should be disabled
const PLAGE_DISABLED_ACTIONS = [
    'Contrôle de flot',
    'Début de bande passante',
    'Escamotage',
    'Escamotage de phase',
    'Fermeture anticipée',
    'Fin de bande passante',
    'Ouverture anticipée',
    'Priorité piétons',
    'Seconde lucarne',
    'Signal aide conduite'
];

// Actions where Fin field should be disabled
const FIN_DISABLED_ACTIONS = [
    'Point de repos',
    'Instant Co',
    'Synchro BTS'
];

const isRowFilled = ligneActionRemplie;

const ActionTable = ({ actionData, updateActionRow, reorderActions, cycleLength = 100, maxGroup = 16, hoveredActionId, setHoveredActionId, microCustomFields = [], updateMicroCustomField, onResizePanel, showFloatingConditions, setShowFloatingConditions, showFloatingVariables, setShowFloatingVariables, showWrapFlash = true, showDescription = true, masquerVariablesMicro = false, onDescriptionProposee, actionColWidths = { description: 160, micro: 420 }, setActionColWidths = () => {}, tooltipsEnabled = true }: ActionTableProps) => {
    const tip = (text: string | undefined) => tooltipsEnabled ? text : undefined;
    const { names: microVariableNames } = useMicroVariables();
    // Confirmation locale : elle se place au centre du panneau des conditions,
    // y compris quand celui-ci est détaché dans sa propre fenêtre.
    const [suppressionLigne, setSuppressionLigne] = useState<number | null>(null);

    // Colonnes redimensionnables (poignee a droite de l'en-tete). Bornes :
    // Desc 100-350 (def 160), Action_Micro 300-700 (def 420), Abrv 38-75
    // (def 38, non reductible). Largeur memorisee dans le projet.
    const COL_SPEC: Record<ColonneRedimensionnable, { def: number; min: number; max: number; cssVar: string }> = {
        description: { def: 160, min: 100, max: 350, cssVar: '--col-desc-w' },
        micro:       { def: 420, min: 300, max: 700, cssVar: '--col-micro-w' },
        abrv:        { def: 38,  min: 38,  max: 75,  cssVar: '--col-abrv-w' }
    };
    const colWidth = (k: ColonneRedimensionnable) => {
        const n = Number(actionColWidths?.[k]);
        return isFinite(n) ? n : COL_SPEC[k].def;
    };
    const [liveResize, setLiveResize] = useState<{ col: ColonneRedimensionnable; w: number } | null>(null); // pendant le drag
    const resizeRef = useRef<RedimensionEnCours | null>(null);
    const onResizeMove = useCallback((e: MouseEvent) => {
        const d = resizeRef.current;
        if (!d) return;
        const s = COL_SPEC[d.col];
        const w = Math.min(s.max, Math.max(s.min, Math.round(d.startW + (e.clientX - d.startX))));
        setLiveResize({ col: d.col, w });
    }, []);
    const onResizeEnd = useCallback((): void => {
        const d = resizeRef.current;
        // Détacher les listeners de la MÊME fenêtre que celle où ils ont été
        // posés (popup détachée le cas échéant — cf. startResize).
        const win = (d && d.win) || window;
        win.removeEventListener('mousemove', onResizeMove);
        win.removeEventListener('mouseup', onResizeEnd);
        resizeRef.current = null;
        setLiveResize(prev => {
            if (d && prev && prev.col === d.col) {
                setActionColWidths(cur => ({ ...cur, [d.col]: prev.w }));
            }
            return null;
        });
    }, [onResizeMove, setActionColWidths]);
    const startResize = (col: ColonneRedimensionnable) => (e: ReactMouseEvent<HTMLSpanElement>) => {
        e.preventDefault();
        e.stopPropagation();
        // Le composant tourne dans le contexte JS principal mais peut être rendu
        // dans une fenêtre détachée : on attache les listeners à la fenêtre qui
        // possède la poignée cliquée, sinon le drag dans la popup n'est jamais reçu.
        const win = e.currentTarget.ownerDocument.defaultView || window;
        resizeRef.current = { col, startX: e.clientX, startW: colWidth(col), win };
        win.addEventListener('mousemove', onResizeMove);
        win.addEventListener('mouseup', onResizeEnd);
    };
    const resetCol = (col: ColonneRedimensionnable) => (e: ReactMouseEvent<HTMLSpanElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setActionColWidths(cur => ({ ...cur, [col]: COL_SPEC[col].def }));
    };
    const dispWidth = (k: ColonneRedimensionnable) => (liveResize && liveResize.col === k) ? liveResize.w : colWidth(k);
    // Poignée de redimensionnement de colonne. Masquée en fenêtre détachée :
    // le drag y est non fiable (le composant tourne dans le contexte JS
    // principal, rendu dans le DOM de la popup) et le redimensionnement reste
    // disponible dans la vue inline. Le projet conserve les largeurs choisies.
    const resizeHandle = (col: ColonneRedimensionnable) => showFloatingConditions ? null : (
        <span className="col-resize-handle" title={tip(t("Glisser pour ajuster · double-clic : largeur par défaut"))} onMouseDown={startResize(col)} onDoubleClick={resetCol(col)} />
    );
    useEffect(() => () => {
        const win = (resizeRef.current && resizeRef.current.win) || window;
        win.removeEventListener('mousemove', onResizeMove);
        win.removeEventListener('mouseup', onResizeEnd);
    }, [onResizeMove, onResizeEnd]);
    // Refs for textarea auto-resize
    const textareaRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});
    // La description est multiligne elle aussi : elle doit se redimensionner
    // comme Action_Micro, y compris à l'ouverture d'un projet.
    const descriptionRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});
    // Premier champ de la ligne vide en fin de tableau (celle qui sert à ajouter
    // une condition). Cible du bouton « Ajouter une condition » : la ligne peut
    // être hors de vue quand l'ascenseur est actif, ou tout simplement difficile
    // à atteindre selon la barre de défilement — le bouton la ramène et y met le
    // focus de façon fiable, sans dépendre du positionnement.
    const addRowInputRef = useRef<HTMLInputElement>(null);

    // Reste-t-il une ligne vide où saisir ? La table garde toujours une ligne
    // vide en bas, dans la limite de LIGNES_ACTIONS_MAX.
    const hasEmptyRow = useMemo(() => actionData.some(row => !isRowFilled(row)), [actionData]);

    const handleAddCondition = useCallback(() => {
        const el = addRowInputRef.current;
        if (!el) return; // limite de LIGNES_ACTIONS_MAX atteinte : aucune ligne vide
        el.scrollIntoView({ block: 'nearest' });
        el.focus();
    }, []);

    // Bouton partagé par la vue intégrée (barre de titre) et la vue détachée
    // (fenêtre séparée), pour un comportement identique dans les deux.
    const addConditionButton = (
        <button
            className="detach-btn add-condition-btn"
            onClick={handleAddCondition}
            disabled={!hasEmptyRow}
            title={tip(hasEmptyRow
                ? t('Aller à la ligne de saisie pour ajouter une condition')
                : t('Limite de {n} conditions atteinte', { n: LIGNES_ACTIONS_MAX }))}
        >
            {t('+ Ajouter une condition')}
        </button>
    );

    // Horizontal separator position (height of variables micro section)
    const [variablesHeight, setVariablesHeight] = useState(() => {
        const saved = localStorage.getItem('action_table_variables_height');
        const defaultHeight = 130;
        if (saved) {
            const parsed = parseInt(saved, 10);
            // Clamp saved value to valid range (0-400)
            return Math.max(0, Math.min(400, parsed));
        }
        return defaultHeight;
    });
    const [isResizing, setIsResizing] = useState(false);
    const [isResizingPanel, setIsResizingPanel] = useState(false);
    const startYRef = useRef(0);
    const startHeightRef = useRef(0);
    const panelResizeStartY = useRef(0);

    // showFloatingConditions and showFloatingVariables are now passed as props

    // Compute visible micro fields: filled fields + 1 empty, max MAX_MICRO_FIELDS=60 (aligne sur la limite de stockage dans useTrafficLight.ts)
    const visibleMicroFields = useMemo(() => {
        const lastFilledIndex = microCustomFields.reduce((acc, f, i) => f !== '' ? i : acc, -1);
        // Show all filled fields + 1 empty field (min 1 field shown)
        const count = Math.min(Math.max(lastFilledIndex + 2, 1), 60);
        return microCustomFields.slice(0, count);
    }, [microCustomFields]);

    const handleDetach = useCallback(() => {
        setShowFloatingConditions(prev => !prev);
    }, []);

    const handleDetachVariables = useCallback(() => {
        setShowFloatingVariables(prev => !prev);
    }, []);

    // Popup windows
    const conditionsPopup = usePopupWindow({
        geometryKey: 'conditions',
        sectionVerrou: 'conditions',
        isOpen: showFloatingConditions,
        onClose: () => setShowFloatingConditions(false),
        title: t('Conditions de micro-régulation'),
        // 1220 px quand la colonne Description est affichée, 970 sinon —
        // la colonne Description fait ~250 px à elle seule.
        width: showDescription ? 1220 : 970,
        height: 420
    });

    const variablesPopup = usePopupWindow({
        geometryKey: 'variables',
        sectionVerrou: 'variables',
        isOpen: showFloatingVariables,
        onClose: () => setShowFloatingVariables(false),
        title: t('Variables micro'),
        width: 510,
        height: 320
    });

    // Handle separator resize
    const handleSeparatorMouseDown = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsResizing(true);
        startYRef.current = e.clientY;
        startHeightRef.current = variablesHeight;
    }, [variablesHeight]);

    // Ref to track current height for localStorage save
    const currentHeightRef = useRef(variablesHeight);

    useEffect(() => {
        currentHeightRef.current = variablesHeight;
    }, [variablesHeight]);

    useEffect(() => {
        if (!isResizing) return;

        const handleMouseMove = (e: MouseEvent) => {
            const deltaY = startYRef.current - e.clientY;
            const newHeight = startHeightRef.current + deltaY;
            // Clamp between min and max values (0px min to hide variables, 400px max)
            const clampedHeight = Math.max(0, Math.min(400, newHeight));
            setVariablesHeight(clampedHeight);
            currentHeightRef.current = clampedHeight;
        };

        const handleMouseUp = () => {
            setIsResizing(false);
            localStorage.setItem('action_table_variables_height', currentHeightRef.current.toString());
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);

        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizing]);

    // Handle panel resize (bottom separator to expand/shrink entire panel)
    const handlePanelResizeStart = useCallback((e: ReactMouseEvent<HTMLDivElement>) => {
        if (!onResizePanel) return;
        e.preventDefault();
        setIsResizingPanel(true);
        panelResizeStartY.current = e.clientY;
    }, [onResizePanel]);

    useEffect(() => {
        if (!isResizingPanel || !onResizePanel) return;

        const handleMouseMove = (e: MouseEvent) => {
            const deltaY = e.clientY - panelResizeStartY.current;
            panelResizeStartY.current = e.clientY;
            onResizePanel(deltaY);
        };

        const handleMouseUp = () => {
            setIsResizingPanel(false);
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);

        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizingPanel, onResizePanel]);

    // Validate group field value (0 to maxGroup, or empty)
    const handleGroupFieldChange = useCallback((rowId: number, field: ChampAction, value: string) => {
        // Allow empty value
        if (value === '') {
            updateActionRow(rowId, field, '');
            return;
        }
        // Parse as number and validate (0 is allowed for GF field)
        const numValue = parseInt(value, 10);
        if (!isNaN(numValue) && numValue >= 0 && numValue <= maxGroup) {
            updateActionRow(rowId, field, value);
        }
        // Reject invalid values silently
    }, [updateActionRow, maxGroup]);

    const viderLigne = useCallback((rowId: number) => {
        (['action', 'gf', 'description', 'deb', 'fin', 'abrv', 'micro', 'plage1', 'plage2',
            'actGf1', 'actGf1Gf2', 'actGf1Gf3', 'actGf1Gf4'] as ChampAction[])
            .forEach(champ => updateActionRow(rowId, champ, ''));
    }, [updateActionRow]);

    const confirmerSuppression = useCallback(() => {
        if (suppressionLigne !== null) viderLigne(suppressionLigne);
        setSuppressionLigne(null);
    }, [suppressionLigne, viderLigne]);

    // Handle action change - clear disabled fields when action changes
    const handleActionChange = useCallback((rowId: number, newAction: string, currentRow: ActionMicro) => {
        // Si l'action est supprimée et que la ligne contient des données, proposer de supprimer toute la ligne
        if (newAction === '' && currentRow?.action) {
            const hasData = currentRow.gf || currentRow.description || currentRow.deb ||
                           currentRow.fin || currentRow.abrv || currentRow.micro ||
                           currentRow.plage1 || currentRow.plage2 || currentRow.actGf1 ||
                           currentRow.actGf1Gf2 || currentRow.actGf1Gf3 || currentRow.actGf1Gf4;

            if (hasData) {
                // La confirmation s'affiche dans le panneau ; la ligne n'est
                // vidée qu'après validation.
                setSuppressionLigne(rowId);
                return;
            }
        }

        updateActionRow(rowId, 'action', newAction);

        // Clear plage fields if they become disabled
        if (PLAGE_DISABLED_ACTIONS.includes(newAction)) {
            updateActionRow(rowId, 'plage1', '');
            updateActionRow(rowId, 'plage2', '');
        }

        // Clear fin field if it becomes disabled
        if (FIN_DISABLED_ACTIONS.includes(newAction)) {
            updateActionRow(rowId, 'fin', '');
        }

        // Set default micro text for Point de repos if micro is empty
        if (newAction === 'Point de repos' && (!currentRow?.micro || currentRow.micro === '')) {
            updateActionRow(rowId, 'micro', 'Attente quittée si ');
        }
        // Durée du repos proposée dans la description (lue par la simulation,
        // cf. simulation/dureeRepos), sans écraser une description déjà saisie.
        if (newAction === 'Point de repos' && !currentRow?.description) {
            updateActionRow(rowId, 'description', DESCRIPTION_REPOS_DEFAUT);
            onDescriptionProposee?.();
        }

        // Clear all Action GF fields if they become disabled
        if (GF_DISABLED_ACTIONS.includes(newAction)) {
            updateActionRow(rowId, 'actGf1', '');
            updateActionRow(rowId, 'actGf1Gf2', '');
            updateActionRow(rowId, 'actGf1Gf3', '');
            updateActionRow(rowId, 'actGf1Gf4', '');
        }
        // Clear only Action GF 2, 3, 4 if they become disabled
        else if (GF234_DISABLED_ACTIONS.includes(newAction)) {
            updateActionRow(rowId, 'actGf1Gf2', '');
            updateActionRow(rowId, 'actGf1Gf3', '');
            updateActionRow(rowId, 'actGf1Gf4', '');
        }
    }, [updateActionRow, onDescriptionProposee]);

    // Handle sort - actually reorder the data permanently
    const handleSort = useCallback((field: 'gf' | 'action' | 'deb', direction: 'asc' | 'desc' = 'asc') => {
        if (!reorderActions) return;

        // Sort all data (filled rows first, then empty)
        const filledRows = actionData.filter(isRowFilled);
        const emptyRows = actionData.filter(row => !isRowFilled(row));

        // Clé numérique de tri. Un début vide passe en dernier.
        const cleNumerique = (row: ActionMicro) => field === 'gf'
            ? parseInt(String(row.gf), 10) || 0
            : (row.deb !== '' ? parseInt(String(row.deb), 10) : 999);

        filledRows.sort((a, b) => {
            if (field === 'action') {
                // String comparison
                const cmp = (a.action || '').localeCompare(b.action || '', 'fr');
                return direction === 'asc' ? cmp : -cmp;
            }
            // Numeric comparison
            const valA = cleNumerique(a);
            const valB = cleNumerique(b);
            return direction === 'asc' ? valA - valB : valB - valA;
        });

        // Apply the new order permanently
        reorderActions([...filledRows, ...emptyRows]);
    }, [actionData, reorderActions]);

    // Lignes affichées : toutes les lignes remplies, puis une ligne vide de saisie.
    // Une condition supprimée laisse une ligne vide à sa place, au milieu des
    // données : la proposer en bas faisait remonter la nouvelle condition à
    // cette place dès le premier chiffre tapé, et une autre ligne vide
    // apparaissait en bas. La ligne de saisie est donc la première ligne vide
    // située après la dernière ligne remplie ; un trou du milieu ne sert qu'en
    // dernier recours, quand il n'en reste pas d'autre.
    const visibleRows = useMemo(() => {
        const filledRows = actionData.filter(isRowFilled);
        let derniereRemplie = -1;
        actionData.forEach((row, i) => { if (isRowFilled(row)) derniereRemplie = i; });
        const ligneDeSaisie = actionData.slice(derniereRemplie + 1).find(row => !isRowFilled(row))
            ?? actionData.find(row => !isRowFilled(row));
        return ligneDeSaisie ? [...filledRows, ligneDeSaisie] : filledRows;
    }, [actionData]);

    // Auto-resize all textareas when data changes
    useEffect(() => {
        Object.values(textareaRefs.current).forEach(autoResizeTextarea);
        Object.values(descriptionRefs.current).forEach(autoResizeTextarea);
    }, [actionData]);

    // Shared table JSX builder (used in main view and portal)
    const renderTableContent = () => (<ZoneVerrouSaisie section="conditions">
        <div className="action-table-scroll">
        <table className="action-table" style={{ '--col-desc-w': dispWidth('description') + 'px', '--col-micro-w': dispWidth('micro') + 'px', '--col-abrv-w': dispWidth('abrv') + 'px' } as CSSProperties}>
            <thead>
                <tr className="header-group">
                    <th rowSpan={2} title={tip(t("Groupe de feu / ligne de feu - Cliquer pour trier (croissant)"))} className="sortable" onClick={() => handleSort('gf', 'asc')}>GF ↕</th>
                    <th rowSpan={2} title={tip(t("Action - Cliquer pour trier (alphabétique)"))} className="sortable" onClick={() => handleSort('action', 'asc')}>{t('Action ↕')}</th>
                    {showDescription && <th rowSpan={2} className="col-resizable">{t('Description')}{resizeHandle('description')}</th>}
                    <th rowSpan={2} title={tip(t("Début - Cliquer pour trier (croissant)"))} className="sortable" onClick={() => handleSort('deb', 'asc')}>{t('Déb ↕')}</th>
                    <th rowSpan={2}>{t('Fin')}</th>
                    <th rowSpan={2} className="col-resizable">{t('Abrv')}{resizeHandle('abrv')}</th>
                    <th rowSpan={2} className="col-resizable">{t('Action_Micro')}{resizeHandle('micro')}</th>
                    <th colSpan={2} className="header-grouped">{t('Plage')}</th>
                    <th colSpan={4} className="header-grouped">{t('Action GF')}</th>
                </tr>
                <tr className="header-sub">
                    <th>1</th><th>2</th><th>1</th><th>2</th><th>3</th><th>4</th>
                </tr>
            </thead>
            <tbody>
                {visibleRows.map((row) => (
                    <tr key={row.id} className={`${hoveredActionId === row.id ? 'row-highlighted' : ''} ${suppressionLigne === row.id ? 'row-suppression' : ''}`} onMouseEnter={() => isRowFilled(row) && setHoveredActionId(row.id)} onMouseLeave={() => setHoveredActionId(null)}>
                        <td><input ref={isRowFilled(row) ? undefined : addRowInputRef} type="number" min="0" max={maxGroup} className="input-gf" value={row.gf} onChange={(e) => handleGroupFieldChange(row.id, 'gf', e.target.value)} /></td>
                        <td><select className="input-action" value={row.action} onChange={(e) => handleActionChange(row.id, e.target.value, row)}>{ACTION_OPTIONS.map((opt) => (<option key={opt} value={opt}>{libelleAction(opt) || '—'}</option>))}</select></td>
                        {showDescription && <td>{row.action === 'Point de repos' ? (
                            // Point de repos : la durée d'attente lue par la simulation apparaît en violet,
                            // comme les variables d'Action_Micro (calque d'affichage sous un texte transparent).
                            <div className="desc-highlight-container"><div className="micro-highlight-backdrop desc-highlight-backdrop" aria-hidden="true">{decouperDescription(row.description).map((m, i) => m.duree ? <span key={i} className="micro-keyword">{m.texte}</span> : m.texte)}</div><textarea ref={(el) => { descriptionRefs.current[row.id] = el; autoResizeTextarea(el); }} maxLength={60} className="input-desc micro-has-backdrop" value={row.description || ''} onChange={(e) => { updateActionRow(row.id, 'description', e.target.value); autoResizeTextarea(e.target); }} rows={1} /></div>
                        ) : <textarea ref={(el) => { descriptionRefs.current[row.id] = el; autoResizeTextarea(el); }} maxLength={60} className="input-desc" value={row.description || ''} onChange={(e) => { updateActionRow(row.id, 'description', e.target.value); autoResizeTextarea(e.target); }} rows={1} />}</td>}
                        <td><NumericInput className="input-time-xs" value={row.deb} onCommit={(val) => updateActionRow(row.id, 'deb', val)} wrapAt={cycleLength} showWrapFlash={showWrapFlash} selectOnFocus /></td>
                        <td><NumericInput className={`input-time-xs ${FIN_DISABLED_ACTIONS.includes(row.action) ? 'input-disabled' : ''}`} value={row.fin} onCommit={(val) => updateActionRow(row.id, 'fin', val)} disabled={FIN_DISABLED_ACTIONS.includes(row.action)} wrapAt={cycleLength} showWrapFlash={showWrapFlash} selectOnFocus /></td>
                        <td><input type="text" maxLength={10} className="input-abrv" value={row.abrv || ''} onChange={(e) => updateActionRow(row.id, 'abrv', e.target.value)} /></td>
                        <td><div className="micro-highlight-container"><div className="micro-highlight-backdrop" aria-hidden="true">{tokenizeMicroText(row.micro, microVariableNames).map((tok, i) => tok.type === 'keyword' ? <span key={i} className="micro-keyword">{tok.text}</span> : tok.type === 'bold' ? <span key={i} className="micro-bold">{tok.text}</span> : tok.text)}</div><textarea ref={(el) => { textareaRefs.current[row.id] = el; autoResizeTextarea(el); }} className="input-micro micro-has-backdrop" value={row.micro || ''} onChange={(e) => { updateActionRow(row.id, 'micro', e.target.value); autoResizeTextarea(e.target); }} rows={1} /></div></td>
                        <td><input type="number" min="1" max={maxGroup} className={`input-small ${PLAGE_DISABLED_ACTIONS.includes(row.action) ? 'input-disabled' : ''}`} value={row.plage1} onChange={(e) => handleGroupFieldChange(row.id, 'plage1', e.target.value)} disabled={PLAGE_DISABLED_ACTIONS.includes(row.action)} /></td>
                        <td><input type="number" min="1" max={maxGroup} className={`input-small ${PLAGE_DISABLED_ACTIONS.includes(row.action) ? 'input-disabled' : ''}`} value={row.plage2} onChange={(e) => handleGroupFieldChange(row.id, 'plage2', e.target.value)} disabled={PLAGE_DISABLED_ACTIONS.includes(row.action)} /></td>
                        <td><input type="number" min="1" max={maxGroup} className={`input-small ${GF_DISABLED_ACTIONS.includes(row.action) ? 'input-disabled' : ''}`} value={row.actGf1} onChange={(e) => handleGroupFieldChange(row.id, 'actGf1', e.target.value)} disabled={GF_DISABLED_ACTIONS.includes(row.action)} title={tip(row.action === 'Fermeture anticipée' && row.actGf1 ? t('Glissement sur GF {n}', { n: row.actGf1 }) : undefined)} /></td>
                        <td><input type="number" min="1" max={maxGroup} className={`input-small ${(GF_DISABLED_ACTIONS.includes(row.action) || GF234_DISABLED_ACTIONS.includes(row.action)) ? 'input-disabled' : ''}`} value={row.actGf1Gf2} onChange={(e) => handleGroupFieldChange(row.id, 'actGf1Gf2', e.target.value)} disabled={GF_DISABLED_ACTIONS.includes(row.action) || GF234_DISABLED_ACTIONS.includes(row.action)} title={tip(row.action === 'Fermeture anticipée' && row.actGf1Gf2 ? t('Glissement sur GF {n}', { n: row.actGf1Gf2 }) : undefined)} /></td>
                        <td><input type="number" min="1" max={maxGroup} className={`input-small ${(GF_DISABLED_ACTIONS.includes(row.action) || GF234_DISABLED_ACTIONS.includes(row.action)) ? 'input-disabled' : ''}`} value={row.actGf1Gf3} onChange={(e) => handleGroupFieldChange(row.id, 'actGf1Gf3', e.target.value)} disabled={GF_DISABLED_ACTIONS.includes(row.action) || GF234_DISABLED_ACTIONS.includes(row.action)} title={tip(row.action === 'Fermeture anticipée' && row.actGf1Gf3 ? t('Glissement sur GF {n}', { n: row.actGf1Gf3 }) : undefined)} /></td>
                        <td><input type="number" min="1" max={maxGroup} className={`input-small ${(GF_DISABLED_ACTIONS.includes(row.action) || GF234_DISABLED_ACTIONS.includes(row.action)) ? 'input-disabled' : ''}`} value={row.actGf1Gf4} onChange={(e) => handleGroupFieldChange(row.id, 'actGf1Gf4', e.target.value)} disabled={GF_DISABLED_ACTIONS.includes(row.action) || GF234_DISABLED_ACTIONS.includes(row.action)} title={tip(row.action === 'Fermeture anticipée' && row.actGf1Gf4 ? t('Glissement sur GF {n}', { n: row.actGf1Gf4 }) : undefined)} /></td>
                    </tr>
                ))}
            </tbody>
        </table>
        </div>
    </ZoneVerrouSaisie>);

    const renderVariablesMicroFields = (fields: string[]) => (<ZoneVerrouSaisie section="variables">
        <div className="custom-fields-list">
            {fields.map((field, index) => (
                <input key={index} type="text" maxLength={60} className="custom-field-input" value={field} onChange={(e) => updateMicroCustomField && updateMicroCustomField(index, e.target.value)} placeholder={t('Variable {n}', { n: index + 1 })} />
            ))}
        </div>
    </ZoneVerrouSaisie>);

    // Confirmation de suppression : dans la page, elle se centre sur le
    // panneau ; dans la fenêtre détachée, en position fixe pour couvrir toute
    // la fenêtre du navigateur. La ligne visée reste surlignée.
    const ligneASupprimer = suppressionLigne === null ? null : actionData.find(row => row.id === suppressionLigne) ?? null;
    const confirmationSuppression = (fixed: boolean) => suppressionLigne !== null && (
        <div
            className={`action-confirm-overlay${fixed ? ' fixed' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label={t('Supprimer une action de micro-régulation')}
            onKeyDown={(e) => {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    setSuppressionLigne(null);
                }
            }}
        >
            <div className="action-confirm-box">
                <h4>{t('Supprimer une action de micro-régulation')}</h4>
                <p>
                    {ligneASupprimer?.action
                        ? (ligneASupprimer.gf
                            ? t("Voulez-vous supprimer l'action {action} du GF{gf} ?", { action: libelleAction(ligneASupprimer.action), gf: ligneASupprimer.gf })
                            : t("Voulez-vous supprimer l'action {action} ?", { action: libelleAction(ligneASupprimer.action) }))
                        : t('Voulez-vous supprimer toute la ligne ?')}
                </p>
                <div className="action-confirm-actions">
                    <button className="modal-btn modal-btn-secondary" onClick={() => setSuppressionLigne(null)}>
                        {t('Annuler')}
                    </button>
                    <button className="modal-btn action-confirm-danger" onClick={confirmerSuppression} autoFocus>
                        {t('Supprimer')}
                    </button>
                </div>
            </div>
        </div>
    );

    // Render content into popup windows when open
    useEffect(() => {
        if (showFloatingConditions) {
            conditionsPopup.renderToPopup(
                <>
                    <div className="popup-content-wrapper">
                        <div className="popup-add-condition-row">{addConditionButton}</div>
                        {renderTableContent()}
                    </div>
                    {confirmationSuppression(true)}
                </>
            );
        }
    }, [showFloatingConditions, visibleRows, actionData, hoveredActionId, tooltipsEnabled, suppressionLigne, conditionsPopup.renderToPopup]);

    useEffect(() => {
        if (showFloatingVariables) {
            variablesPopup.renderToPopup(
                <div className="popup-content-wrapper">
                    {renderVariablesMicroFields(visibleMicroFields)}
                </div>
            );
        }
    }, [showFloatingVariables, visibleMicroFields, variablesPopup.renderToPopup]);

    return (
        <div className={`action-table-container ${showFloatingConditions ? 'conditions-detached' : ''} ${showFloatingVariables ? 'variables-detached' : ''}`}>
            {!showFloatingConditions && (
                <>
                    <div className="action-table-title-row">
                        <h3 className="action-table-title">{t('Conditions de micro-régulation')} <MentionVerrou section="conditions" /></h3>
                        <button className="detach-btn" onClick={handleDetach} title={tip(t("Ouvrir dans une fenêtre séparée"))}>{t('Détacher')}</button>
                        {addConditionButton}
                    </div>
                    {renderTableContent()}
                </>
            )}

            {/* Resizable horizontal separator */}
            {!masquerVariablesMicro && !showFloatingConditions && !showFloatingVariables && (
                <div
                    className={`action-table-separator-horizontal ${isResizing ? 'resizing' : ''}`}
                    onMouseDown={handleSeparatorMouseDown}
                    title={tip(t("Glissez pour redimensionner la section Variables micro"))}
                />
            )}

            {/* Bottom section: Variables micro - title row with button */}
            {!masquerVariablesMicro && !showFloatingVariables && (
                <div className="action-table-bottom-section" style={{
                    height: showFloatingConditions ? 'auto' : (variablesHeight > 0 ? `${variablesHeight}px` : '0px'),
                    flex: showFloatingConditions ? 1 : undefined,
                    padding: variablesHeight < 20 && !showFloatingConditions ? '0' : undefined
                }}>
                    <div className="variables-micro-header">
                        <h3>{t('Variables micro')} <MentionVerrou section="variables" /></h3>
                        <button className="detach-btn" onClick={handleDetachVariables} title={tip(t("Ouvrir dans une fenêtre séparée"))}>{t('Détacher')}</button>
                    </div>
                    <div className="variables-micro-scroll" style={{ overflow: variablesHeight < 50 && !showFloatingConditions ? 'hidden' : 'auto' }}>
                        {renderVariablesMicroFields(visibleMicroFields)}
                    </div>
                </div>
            )}

            {/* Bottom resize handle to expand/shrink panel */}
            {onResizePanel && (
                <div
                    className={`action-table-panel-resize ${isResizingPanel ? 'resizing' : ''}`}
                    onMouseDown={handlePanelResizeStart}
                    title={tip(t("Faites glisser pour redimensionner la zone Plan de feu"))}
                />
            )}

            {!showFloatingConditions && confirmationSuppression(false)}
        </div>
    );
};

export default ActionTable;
