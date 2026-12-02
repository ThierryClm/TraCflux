import TimelineDiagram from '../TimelineDiagram';
import { instantsPhasageBulle } from '../../utils/suggestionCycle';
import type { TimelineDiagramProps } from '../TimelineDiagram';
import type { PhasageBulleProps } from '../PhasageBulle';
import type useUILayout from '../../hooks/useUILayout';
import PhasageBulle from '../PhasageBulle';
import IntersectionImage from '../IntersectionImage';
import type { IntersectionImageProps } from '../IntersectionImage';
import ActionTable from '../ActionTable';
import type { ActionTableProps } from '../ActionTable';
import { toast } from '../../utils/toast';
import { ECRAN_MOBILE } from '../../utils/ecranMobile';
import { ZoneVerrouSaisie } from '../../utils/verrouSaisie';
import { PF_EN_SERVICE, PF_INVALIDE, PF_VALIDE } from '../../utils/pfCouleurs';
import type {
    CSSProperties,
    Dispatch,
    MutableRefObject,
    RefObject,
    SetStateAction,
} from 'react';
import type { ActionMicro, Detecteur, Groupe, Matrice, PlanDeFeu, FlecheCarrefour } from '../../types/projet';
import type { SimulationResult } from '../../simulation';
import type { IntersectionDisplayOption, IntersectionDisplayOptions } from '../../hooks/useIntersectionDisplayOptions';

/** Signification de la couleur d'un onglet de plan de feu, pour son infobulle. */
const etatPlanTexte = (color?: string | null): string => color === PF_VALIDE
    ? 'Validé (vert) : plan vérifié'
    : color === PF_INVALIDE
        ? 'Invalidé (rouge) : plan écarté'
        : color === PF_EN_SERVICE
            ? 'En service (bleu) : plan actuellement exploité'
            : 'Sans état : ni validé, ni invalidé, ni en service';


type IntersectionArrow = FlecheCarrefour;

interface PhasageDraft {
    count: number;
    times: number[];
}

interface WorkspaceMainModel {
    actionColWidths: NonNullable<ActionTableProps['actionColWidths']>;
    actionData: ActionMicro[];
    activePFId: number;
    activePfReadOnly: boolean;
    addRecentDirectory: NonNullable<IntersectionImageProps['addRecentDirectory']>;
    biCarrefourSeparator: number | null;
    brouillonPhasage: PhasageDraft | null;
    conflictMatrix: Matrice;
    currentRemarques: string;
    cycleLength: number;
    cycleLengthInput: string;
    cycleSimulationSpeed: () => void;
    dependencyGap: number;
    detecteurs: Detecteur[];
    setDetecteurs: Dispatch<SetStateAction<Detecteur[]>>;
    detecteurModule: boolean;
    pixelsParMetre: number;
    setPixelsParMetre: Dispatch<SetStateAction<number>>;
    getTrafficData: (groupId: number) => { trafficVol?: number | string } | undefined;
    diagramAreaRef: RefObject<HTMLElement | null>;
    diagramHeight: number | null;
    displayConflicts: TimelineDiagramProps['conflicts'];
    dossierReadOnly: boolean;
    draggedTabIndex: number | null;
    endDrag: NonNullable<TimelineDiagramProps['endDrag']>;
    globalTime: number;
    groups: Groupe[];
    handleActionPanelResize: ReturnType<typeof useUILayout>['handleActionPanelResize'];
    handleDiagramResizeStart: ReturnType<typeof useUILayout>['handleDiagramResizeStart'];
    handleResizeStart: ReturnType<typeof useUILayout>['handleResizeStart'];
    helpZoneRef: MutableRefObject<string | null>;
    hoveredActionId: number | null;
    hoveredArrowGroupId: number | null;
    /** Groupes de l'action survolée dans le panneau de simulation. */
    flechesActionSimulation: number[];
    hoveredArrowGroupSaturated: boolean;
    hoveredConflict: TimelineDiagramProps['hoveredConflict'];
    hoveredDiagramTime: number | null;
    hoveredPhasageGroupId: number | null;
    hoveredVUtile: TimelineDiagramProps['hoveredVUtile'];
    imageBrightness: number;
    imageContrast: number;
    imageFondClair: boolean;
    intersectionDisplay: IntersectionDisplayOptions;
    intersectionArrows: IntersectionArrow[];
    intersectionImage: string | null;
    intersectionName: string;
    isPlayingSimulation: boolean;
    isResizing: boolean;
    isResizingDiagram: boolean;
    lastImageDirectoryRef: NonNullable<IntersectionImageProps['lastImageDirectoryRef']>;
    microCustomFields: string[];
    pfTabs: PlanDeFeu[];
    phasageBubbleRatio: number;
    phasageBubbleScale: number;
    phasageBulleCount: number;
    phasageBulleEnabled: boolean;
    phasageBulleModal: boolean;
    phasageBulleTimes: number[];
    phasageBulleVersion: number;
    phasageBulleVisibleGroups: Set<number>;
    phasageEllipseScale: number;
    phasageModifie: boolean;
    pixelsPerSecond: number;
    recentImageDirs: NonNullable<IntersectionImageProps['recentImageDirs']>;
    renamePF: (id: number, name: string) => void;
    reorderActions: NonNullable<ActionTableProps['reorderActions']>;
    reorderPF: (fromIndex: number, toIndex: number) => void;
    resetDiagramHeight: () => void;
    saveDirectoryHandle: NonNullable<IntersectionImageProps['saveDirectoryHandle']>;
    setActionColWidths: NonNullable<ActionTableProps['setActionColWidths']>;
    setActivePFId: (id: number) => void;
    setBrouillonPhasage: Dispatch<SetStateAction<PhasageDraft | null>>;
    setCycleLength: NonNullable<TimelineDiagramProps['setCycleLength']>;
    setCycleLengthInput: NonNullable<TimelineDiagramProps['setCycleLengthInput']>;
    setDragConflictsFromDiagram: NonNullable<TimelineDiagramProps['onDragConflicts']>;
    setDraggedTabIndex: (index: number | null) => void;
    setHoveredActionId: ActionTableProps['setHoveredActionId'];
    setHoveredArrowGroupId: NonNullable<IntersectionImageProps['setHoveredArrowGroupId']>;
    setHoveredDiagramTime: (time: number | null) => void;
    setHoveredPhasageGroupId: NonNullable<PhasageBulleProps['setHoveredGroupId']>;
    setImageBrightness: NonNullable<IntersectionImageProps['setImageBrightness']>;
    setImageContrast: NonNullable<IntersectionImageProps['setImageContrast']>;
    setIntersectionArrows: IntersectionImageProps['onArrowsChange'];
    setIntersectionDisplayOption: (option: IntersectionDisplayOption, value: boolean) => void;
    setIntersectionImage: IntersectionImageProps['onImageChange'];
    setIsPlayingSimulation: NonNullable<IntersectionImageProps['setIsPlaying']>;
    setPhasageBubbleRatio: NonNullable<PhasageBulleProps['onBubbleRatioChange']>;
    setPhasageBubbleScale: NonNullable<PhasageBulleProps['onBubbleScaleChange']>;
    setPhasageBulleCount: (value: number) => void;
    setPhasageBulleEnabled: (value: boolean) => void;
    setPhasageBulleModal: (value: boolean) => void;
    setPhasageBulleTimes: (value: number[]) => void;
    setPhasageBulleVersion: Dispatch<SetStateAction<number>>;
    setPhasageEllipseScale: NonNullable<PhasageBulleProps['onEllipseScaleChange']>;
    setSelectedGroupId: (id: number) => void;
    setShowFloatingConditions: ActionTableProps['setShowFloatingConditions'];
    setShowFloatingDiagram: (value: boolean) => void;
    openFloatingImage: () => void;
    setShowFloatingVariables: ActionTableProps['setShowFloatingVariables'];
    setSidebarWidth: (value: number) => void;
    setSimulationCurrentTime: NonNullable<IntersectionImageProps['setCurrentTime']>;
    setSimulationEnabled: (value: boolean) => void;
    showActionDescription: boolean;
    /** Mode essentiel : le panneau des conditions et variables est masqué. */
    modeEssentiel: boolean;
    /** Description masquée et une description proposée : passer en Automatique. */
    revelerDescription: () => void;
    showComments: boolean;
    showDependencies: boolean;
    showFloatingConditions: boolean;
    showFloatingDiagram: boolean;
    showFloatingRemarks: boolean;
    showFloatingVariables: boolean;
    showGroupNamesDiagram: boolean;
    showMicroOnHover: boolean;
    showRemarks: boolean;
    showWrapFlash: boolean;
    sidebarVisible: boolean;
    simulationCurrentTime: number;
    simulationEnabled: boolean;
    simulationResult: SimulationResult | null;
    simulationSelectedActions: number[];
    simulationSpeed: number;
    startDrag: NonNullable<TimelineDiagramProps['startDrag']>;
    tip: (label: string) => string | undefined | undefined;
    tooltipPrefs: { main?: boolean; diagram?: boolean; micro?: boolean; actions?: boolean; image?: boolean };
    updateActionRow: ActionTableProps['updateActionRow'];
    updateGroupParams: TimelineDiagramProps['updateGroupParams'];
    updateMicroCustomField: NonNullable<ActionTableProps['updateMicroCustomField']>;
    updatePFRemarques: (remarques: string) => void;
}

interface WorkspaceMainProps {
    model: WorkspaceMainModel;
}


export default function WorkspaceMain({ model }: WorkspaceMainProps) {
    const {
        actionColWidths, actionData, activePFId, activePfReadOnly, addRecentDirectory,
        biCarrefourSeparator, brouillonPhasage, conflictMatrix, currentRemarques, cycleLength,
        cycleLengthInput, cycleSimulationSpeed, dependencyGap, detecteurs, setDetecteurs,
        detecteurModule, pixelsParMetre, setPixelsParMetre, getTrafficData, diagramAreaRef, diagramHeight,
        displayConflicts, dossierReadOnly, draggedTabIndex, endDrag,
        globalTime, groups, handleActionPanelResize, handleDiagramResizeStart, handleResizeStart,
        helpZoneRef, hoveredActionId, hoveredArrowGroupId, flechesActionSimulation, hoveredArrowGroupSaturated, hoveredConflict,
        hoveredDiagramTime, hoveredPhasageGroupId, hoveredVUtile, imageBrightness, imageContrast,
        imageFondClair, intersectionArrows, intersectionDisplay, intersectionImage, intersectionName, isPlayingSimulation,
        isResizing, isResizingDiagram, lastImageDirectoryRef, microCustomFields, pfTabs,
        phasageBubbleRatio, phasageBubbleScale, phasageBulleCount, phasageBulleEnabled, phasageBulleModal,
        phasageBulleTimes, phasageBulleVersion, phasageBulleVisibleGroups, phasageEllipseScale, phasageModifie,
        pixelsPerSecond, recentImageDirs, renamePF, reorderActions, reorderPF,
        resetDiagramHeight, saveDirectoryHandle, setActionColWidths, setActivePFId, setBrouillonPhasage,
        setCycleLength, setCycleLengthInput, setDragConflictsFromDiagram, setDraggedTabIndex, setHoveredActionId,
        setHoveredArrowGroupId, setHoveredDiagramTime, setHoveredPhasageGroupId, setImageBrightness, setImageContrast,
        setIntersectionArrows, setIntersectionDisplayOption, setIntersectionImage, setIsPlayingSimulation, setPhasageBubbleRatio, setPhasageBubbleScale,
        setPhasageBulleCount, setPhasageBulleEnabled, setPhasageBulleModal, setPhasageBulleTimes, setPhasageBulleVersion,
        setPhasageEllipseScale, setSelectedGroupId, setShowFloatingConditions, setShowFloatingDiagram, openFloatingImage,
        setShowFloatingVariables, setSidebarWidth, setSimulationCurrentTime, setSimulationEnabled, showActionDescription,
        revelerDescription, showComments, showDependencies, showFloatingConditions, showFloatingDiagram, showFloatingRemarks,
        showFloatingVariables, showGroupNamesDiagram, showMicroOnHover, modeEssentiel, showRemarks, showWrapFlash,
        sidebarVisible, simulationCurrentTime, simulationEnabled, simulationResult, simulationSelectedActions,
        simulationSpeed, startDrag, tip, tooltipPrefs, updateActionRow,
        updateGroupParams, updateMicroCustomField, updatePFRemarques,
    } = model;
    return (
        <>
                {/* Resizable divider — présent aussi en simulation, dont le
                    panneau reste affiché quand les paramètres sont masqués. */}
                {(sidebarVisible || simulationEnabled) && (
                    <div
                        className={`resize-divider ${isResizing ? 'resizing' : ''}`}
                        onMouseDown={handleResizeStart}
                    />
                )}

                <section className="diagram-area" ref={diagramAreaRef} style={{ display: 'flex', flexDirection: 'column' }}>
                    {/* PF Tabs */}
                    <div className="pf-tabs-bar">
                        {pfTabs.map((pf, index) => (
                            <div
                                key={pf.id}
                                className={`pf-tab ${activePFId === pf.id ? 'active' : ''} ${draggedTabIndex === index ? 'dragging' : ''} ${pf.color === PF_VALIDE ? 'pf-validated' : ''} ${pf.color === PF_INVALIDE ? 'pf-invalidated' : ''} ${pf.color === PF_EN_SERVICE ? 'pf-en-service' : ''}`}
                                style={{}}
                                draggable="true"
                                onDragStart={(e) => {
                                    setDraggedTabIndex(index);
                                    e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                }}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    if (draggedTabIndex !== null && draggedTabIndex !== index) {
                                        reorderPF(draggedTabIndex, index);
                                    }
                                    setDraggedTabIndex(null);
                                }}
                                onDragEnd={() => {
                                    setDraggedTabIndex(null);
                                }}
                                onClick={() => {
                                    setSimulationEnabled(false);
                                    setPhasageBulleEnabled(false);
                                    setActivePFId(pf.id);
                                }}
                                onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    const newName = prompt('Nouveau nom de l\'onglet:', pf.name);
                                    if (newName && newName.trim() !== '') {
                                        renamePF(pf.id, newName.trim());
                                    }
                                }}
                                // Bulle CSS (App.css) : sans l'attribut, rien ne s'affiche.
                                data-pf-tooltip={tip(pf.readOnly
                                    ? '🔒 Importé — lecture seule (référence de comparaison)'
                                    : `${etatPlanTexte(pf.color)}. Glissez pour réordonner, double-cliquez pour renommer`)}
                            >
                                <span className="pf-tab-name">
                                    {pf.readOnly && <span className="pf-tab-lock">🔒</span>}
                                    {pf.name}
                                </span>
                            </div>
                        ))}
                        <div
                            className={`pf-tab simulation-tab ${simulationEnabled && !phasageBulleEnabled ? 'active' : ''}`}
                            onClick={() => {
                                setPhasageBulleEnabled(false);
                                const newSimState = !simulationEnabled;
                                setSimulationEnabled(newSimState);
                                if (newSimState) {
                                    // Largeur du tableau Données Trafic, désormais
                                    // celui de l'onglet Trafic : GF + Nom + Coef +
                                    // Trafic + V.Utile + Cap.U + Retard + File.
                                    setSidebarWidth(395);
                                    // Sur un téléphone, le panneau est empilé au-dessus du
                                    // diagramme, hors de vue quand on touche cet onglet :
                                    // on l'amène à l'écran avec ses actions à cocher.
                                    if (window.matchMedia?.(ECRAN_MOBILE).matches) {
                                        requestAnimationFrame(() => {
                                            const panneau = document.querySelector('.simulation-panel');
                                            if (!panneau) return;
                                            // Juste sous la barre de menu, qui reste collée en haut.
                                            const menu = document.querySelector('.menu-bar')?.getBoundingClientRect().height ?? 0;
                                            window.scrollTo({ left: 0, top: panneau.getBoundingClientRect().top + window.scrollY - menu - 8 });
                                        });
                                    }
                                }
                            }}
                            title={tip("Activer/désactiver le mode simulation")}
                        >
                            <span className="pf-tab-name">Simulation</span>
                        </div>
                        <div
                            className={`pf-tab phasage-tab ${phasageBulleEnabled ? 'active' : ''}`}
                            onClick={() => {
                                setSimulationEnabled(false);
                                if (!phasageBulleEnabled) {
                                    // Ouvrir la configuration quand on active le phasage bulle
                                    setBrouillonPhasage(null); // repart des valeurs du plan
                                    setPhasageBulleModal(true);
                                }
                                setPhasageBulleEnabled(!phasageBulleEnabled);
                            }}
                            title={tip("Afficher le phasage en bulles")}
                        >
                            <span className="pf-tab-name">Phasage bulle</span>
                        </div>

                        <div className="pf-tabs-spacer"></div>
                    </div>

                    {!phasageBulleEnabled && (
                        <div
                            className="diagram-panel"
                            onMouseEnter={() => { helpZoneRef.current = 'diagramme'; }}
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                height: diagramHeight !== null ? `${diagramHeight}px` : 'auto',
                                minHeight: diagramHeight !== null ? `${diagramHeight}px` : 'auto',
                                maxHeight: diagramHeight !== null ? `${diagramHeight}px` : 'none',
                                // Le défilement appartient désormais au diagramme lui-même
                                // (prop scrollable) : le panneau ne doit pas en ajouter un second.
                                overflow: 'hidden',
                                // Sans hauteur imposée par le séparateur horizontal, on borne le
                                // diagramme à la place disponible : il défile chez lui au lieu de
                                // faire défiler toute la zone centrale, en-têtes compris.
                                '--timeline-max-height': diagramHeight !== null ? undefined : 'calc(100vh - 320px)'
                            } as CSSProperties}
                        >
                            <TimelineDiagram
                                scrollable
                                readOnly={dossierReadOnly || activePfReadOnly}
                                showDA={!modeEssentiel}
                                groups={groups}
                                globalTime={globalTime}
                                onGroupClick={(g: Groupe) => setSelectedGroupId(g.id)}
                                pixelsPerSecond={pixelsPerSecond}
                                conflicts={displayConflicts}
                                onDragConflicts={setDragConflictsFromDiagram}
                                conflictMatrix={conflictMatrix}
                                updateGroupParams={updateGroupParams}
                                cycleLength={cycleLength}
                                actionData={actionData}
                                updateActionRow={updateActionRow}
                                startDrag={startDrag}
                                endDrag={endDrag}
                                showDependencies={showDependencies}
                                dependencyGap={dependencyGap}
                                hoveredActionId={hoveredActionId}
                                setHoveredActionId={setHoveredActionId}
                                simulationFilter={simulationEnabled ? new Set(simulationSelectedActions) : null}
                                simulationResult={simulationResult}
                                simulationCurrentTime={simulationEnabled ? simulationCurrentTime : null}
                                isPlayingSimulation={simulationEnabled && isPlayingSimulation}
                                playbackTime={isPlayingSimulation ? simulationCurrentTime : null}
                                setIsPlayingSimulation={setIsPlayingSimulation}
                                simulationSpeed={simulationSpeed}
                                cycleSimulationSpeed={cycleSimulationSpeed}
                                setSimulationCurrentTime={setSimulationCurrentTime}
                                hoveredArrowGroupId={hoveredArrowGroupId}
                                hoveredArrowGroupSaturated={hoveredArrowGroupSaturated}
                                hoveredConflict={hoveredConflict}
                                setHoveredGroupId={setHoveredArrowGroupId}
                                setHoveredDiagramTime={setHoveredDiagramTime}
                                hoveredVUtile={hoveredVUtile}
                                planName={simulationEnabled ? (pfTabs.find(pf => pf.id === activePFId)?.name || '') : ''}
                                activePFName={pfTabs.find(pf => pf.id === activePFId)?.name || ''}
                                remarques={currentRemarques}
                                updateRemarques={updatePFRemarques}
                                biCarrefourSeparator={biCarrefourSeparator}
                                cycleLengthInput={cycleLengthInput}
                                setCycleLengthInput={setCycleLengthInput}
                                setCycleLength={setCycleLength}
                                showComments={simulationEnabled ? false : showComments}
                                showRemarks={simulationEnabled ? false : showRemarks}
                                remarquesDetached={showFloatingRemarks}
                                showGroupNames={showGroupNamesDiagram}
                                showMicroOnHover={showMicroOnHover}
                                showWrapFlash={showWrapFlash}
                            tooltipsEnabled={tooltipPrefs.diagram}
                            actionTooltipsEnabled={tooltipPrefs.actions}
                                onDetach={showFloatingDiagram ? null : () => setShowFloatingDiagram(true)}
                            />
                        </div>
                    )}

                    {/* Horizontal resizable divider */}
                    {!phasageBulleEnabled && (
                        <div
                            className={`horizontal-resize-divider ${isResizingDiagram ? 'resizing' : ''}`}
                            onMouseDown={handleDiagramResizeStart}
                            onDoubleClick={resetDiagramHeight}
                            // Séparateur du diagramme : rangé sous la case « Diagramme ».
                            title={tooltipPrefs.diagram === false ? undefined : "Faites glisser pour redimensionner. Double-clic pour réinitialiser."}
                        >
                            <div className="horizontal-resize-handle"></div>
                        </div>
                    )}

                    <div className="action-panel" onMouseEnter={() => { helpZoneRef.current = 'actions'; }} style={{
                        borderTop: phasageBulleEnabled ? 'none' : 'none',
                        marginTop: phasageBulleEnabled ? 0 : 0,
                        flex: diagramHeight !== null ? '1' : '0 0 auto',
                        overflow: (phasageBulleEnabled || simulationEnabled) ? 'auto' : 'hidden'
                    }}>
                        <div style={{ display: phasageBulleEnabled ? 'block' : 'none', position: 'relative', height: '100%' }}>
                            <PhasageBulle
                                key={phasageBulleVersion}
                                groups={groups}
                                cycleLength={cycleLength}
                                intersectionImage={intersectionImage}
                                intersectionArrows={intersectionArrows.filter(a => phasageBulleVisibleGroups.has(a.groupId))}
                                simulationResult={simulationResult}
                                actionData={actionData}
                                selectedActions={simulationSelectedActions}
                                intersectionName={intersectionName}
                                planName={pfTabs.find(pf => pf.id === activePFId)?.name || ''}
                                initialTimes={phasageBulleTimes}
                                initialCount={phasageBulleCount}
                                hoveredGroupId={hoveredPhasageGroupId}
                                setHoveredGroupId={setHoveredPhasageGroupId}
                                imageBrightness={imageBrightness}
                                imageContrast={imageContrast}
                                initialBubbleScale={phasageBubbleScale}
                                initialEllipseScale={phasageEllipseScale}
                                initialBubbleRatio={phasageBubbleRatio}
                                onBubbleScaleChange={setPhasageBubbleScale}
                                onEllipseScaleChange={setPhasageEllipseScale}
                                onBubbleRatioChange={setPhasageBubbleRatio}
                            />
                            {/* Panneau de configuration flottant en haut à gauche */}
                            <ZoneVerrouSaisie section="phasages">{phasageBulleModal && (
                                <div className="phasage-config-panel">
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85em' }}>
                                            Phases :
                                            <select
                                                value={brouillonPhasage?.count ?? phasageBulleCount}
                                                onChange={(e) => setBrouillonPhasage(b => ({
                                                    count: parseInt(e.target.value),
                                                    times: b?.times ?? phasageBulleTimes,
                                                }))}
                                                style={{ padding: '3px' }}
                                            >
                                                {[2, 3, 4, 5, 6].map(n => (
                                                    <option key={n} value={n}>{n}</option>
                                                ))}
                                            </select>
                                        </label>
                                        <span style={{ color: '#888', fontSize: '0.85em' }}>Cycle : {cycleLength}s</span>
                                    </div>
                                    {/* Le plan concerné, nommé pendant la saisie : ces instants sont
                                        propres à chaque plan de feu (cf. phasageBulleTimes, stocké sur
                                        le PF actif), et rien ne le disait à l'écran. */}
                                    <div style={{ color: '#dc4edc', fontSize: '0.8em', marginBottom: '6px' }}>
                                        Phasage du plan {pfTabs.find(p => p.id === activePFId)?.name || ''}
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, auto)', gap: '3px 6px', justifyContent: 'start' }}>
                                        {Array.from({ length: brouillonPhasage?.count ?? phasageBulleCount }, (_, i) => (
                                            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                                                <span style={{ color: '#dc4edc', fontWeight: 'bold', fontSize: '0.85em' }}>P{i + 1}:</span>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    max={cycleLength - 1}
                                                    value={(brouillonPhasage?.times ?? phasageBulleTimes)[i] || 0}
                                                    onChange={(e) => {
                                                        const valeur = Math.max(0, Math.min(cycleLength - 1, parseInt(e.target.value) || 0));
                                                        setBrouillonPhasage(b => {
                                                            const times = [...(b?.times ?? phasageBulleTimes)];
                                                            times[i] = valeur;
                                                            return { count: b?.count ?? phasageBulleCount, times };
                                                        });
                                                    }}
                                                    style={{ width: '30px', padding: '2px', textAlign: 'center' }}
                                                />
                                                <span style={{ color: '#888', fontSize: '0.85em' }}>s</span>
                                            </div>
                                        ))}
                                    </div>
                                    {(() => {
                                        // Groupes déterminants saisis dans « Assistant conception » :
                                        // une bulle par phase, au milieu du vert de son déterminant.
                                        const phasage = pfTabs.find(p => p.id === activePFId)?.phasageCycle;
                                        if (!phasage || phasage.determinants.length < 2) return null;
                                        return (
                                            <button
                                                className="modal-btn modal-btn-secondary phasage-depuis-determinants"
                                                style={{ padding: '3px 10px', fontSize: '0.8em', marginTop: '8px', width: '100%' }}
                                                title={tip("Une bulle par phase, placée au milieu du vert de son groupe déterminant (menu Diagramme → Assistant conception)")}
                                                onClick={() => {
                                                    const instants = instantsPhasageBulle(phasage.determinants, groups, cycleLength);
                                                    const times = [...instants, 0, 0, 0, 0, 0, 0].slice(0, 6);
                                                    setBrouillonPhasage({ count: phasage.determinants.length, times });
                                                }}
                                            >
                                                Initialiser depuis les groupes déterminants
                                            </button>
                                        );
                                    })()}
                                    <div style={{ display: 'flex', gap: '6px', marginTop: '8px', justifyContent: 'flex-end' }}>
                                        <button
                                            className="modal-btn modal-btn-secondary"
                                            style={{ padding: '3px 10px', fontSize: '0.85em' }}
                                            disabled={!phasageModifie}
                                            title={tip("Abandonner les modifications en cours : les champs retrouvent les valeurs du plan de feu.")}
                                            onClick={() => {
                                                // Le projet n'a rien reçu : il suffit de jeter le brouillon
                                                // pour que les champs repartent des valeurs du plan. Le
                                                // panneau reste ouvert, comme après OK.
                                                setBrouillonPhasage(null);
                                            }}
                                        >
                                            Annuler
                                        </button>
                                        <button
                                            className="modal-btn modal-btn-primary"
                                            style={{ padding: '3px 10px', fontSize: '0.85em' }}
                                            title={tip("Valider ces valeurs pour le plan de feu courant")}
                                            onClick={() => {
                                                // C'est ce clic, et lui seul, qui écrit dans le projet.
                                                if (brouillonPhasage) {
                                                    setPhasageBulleCount(brouillonPhasage.count);
                                                    setPhasageBulleTimes(brouillonPhasage.times);
                                                }
                                                // Le brouillon revient à null : les champs repartent des
                                                // valeurs du plan, qui sont désormais celles qu'on vient
                                                // de valider. Le panneau reste ouvert — valider n'est pas
                                                // fermer, et on enchaîne souvent plusieurs essais.
                                                setBrouillonPhasage(null);
                                                setPhasageBulleEnabled(true);
                                                setSimulationEnabled(false);
                                                setPhasageBulleVersion(v => v + 1);
                                                const nomPlan = pfTabs.find(p => p.id === activePFId)?.name;
                                                toast.success(nomPlan
                                                    ? `Phasage enregistré pour le plan de feu ${nomPlan}`
                                                    : 'Phasage enregistré pour le plan de feu courant');
                                            }}
                                        >
                                            OK
                                        </button>
                                    </div>
                                </div>
                            )}</ZoneVerrouSaisie>
                        </div>
                        <div style={{ display: simulationEnabled && !phasageBulleEnabled ? 'contents' : 'none' }}>
                            <IntersectionImage
                                groups={groups}
                                imageData={intersectionImage}
                                onImageChange={setIntersectionImage}
                                arrows={intersectionArrows}
                                onArrowsChange={setIntersectionArrows}
                                detecteurs={detecteurs}
                                onDetecteursChange={setDetecteurs}
                                detecteurModule={detecteurModule}
                                pixelsParMetre={pixelsParMetre}
                                onPixelsParMetreChange={setPixelsParMetre}
                                getTrafficData={getTrafficData}
                                cycleLength={cycleLength}
                                simulationResult={simulationResult}
                                isPlaying={isPlayingSimulation}
                                playbackSpeed={simulationSpeed}
                                setIsPlaying={setIsPlayingSimulation}
                                currentTime={simulationCurrentTime}
                                setCurrentTime={setSimulationCurrentTime}
                                hoveredArrowGroupId={hoveredArrowGroupId}
                                hoveredArrowGroupIds={flechesActionSimulation}
                                setHoveredArrowGroupId={setHoveredArrowGroupId}
                                imageFondClair={imageFondClair}
                                hoveredDiagramTime={hoveredDiagramTime}
                                actionData={actionData}
                                selectedActions={simulationSelectedActions}
                                conflictMatrix={conflictMatrix}
                                lastImageDirectoryRef={lastImageDirectoryRef}
                                saveDirectoryHandle={saveDirectoryHandle}
                                recentImageDirs={recentImageDirs}
                                addRecentDirectory={addRecentDirectory}
                                onShowFloatingImage={openFloatingImage}
                                intersectionName={intersectionName}
                                imageBrightness={imageBrightness}
                                setImageBrightness={setImageBrightness}
                                imageContrast={imageContrast}
                                setImageContrast={setImageContrast}
                                displayOptions={intersectionDisplay}
                                onDisplayOptionChange={setIntersectionDisplayOption}
                                tooltipsEnabled={tooltipPrefs.image}
                            />
                        </div>
                        <div style={{ display: !phasageBulleEnabled && !simulationEnabled ? 'contents' : 'none' }}>
                            <ActionTable
                                actionData={actionData}
                                updateActionRow={updateActionRow}
                                reorderActions={reorderActions}
                                cycleLength={cycleLength}
                                maxGroup={groups.length}
                                hoveredActionId={hoveredActionId}
                                setHoveredActionId={setHoveredActionId}
                                microCustomFields={microCustomFields}
                                updateMicroCustomField={updateMicroCustomField}
                                onResizePanel={handleActionPanelResize}
                                showFloatingConditions={showFloatingConditions}
                                setShowFloatingConditions={setShowFloatingConditions}
                                showFloatingVariables={showFloatingVariables}
                                setShowFloatingVariables={setShowFloatingVariables}
                                showWrapFlash={showWrapFlash}
                                masquerVariablesMicro={modeEssentiel}
                                showDescription={showActionDescription}
                                onDescriptionProposee={revelerDescription}
                                actionColWidths={actionColWidths}
                                setActionColWidths={setActionColWidths}
                            tooltipsEnabled={tooltipPrefs.micro}
                            />
                        </div>
                    </div>
                </section>
        </>
    );
}
