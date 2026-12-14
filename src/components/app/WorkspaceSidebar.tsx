import { useEffect } from 'react';
import SimulationPanel from '../SimulationPanel';
import TrafficTable from '../TrafficTable';
import PropertiesPanel from '../PropertiesPanel';
import GroupTable from '../GroupTable';
import DetecteursTable from '../DetecteursTable';
import IntergreenMatrix from '../IntergreenMatrix';
import DiagnosticPanel from '../DiagnosticPanel';
import ConflictList from '../ConflictList';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { ActionMicro, Detecteur, Groupe, Matrice, PlanDeFeu, ScenarioSimulation } from '../../types/projet';
import type { PlanSuppressionJeu } from '../../utils/trafficHelpers';
import type { SimulationResult } from '../../simulation';
import type { ConflictInfo, HoveredConflict } from '../ConflictList';
import type { ProjectProperties } from '../PropertiesPanel';
import { LARGEUR_CONFIGURATION } from '../../hooks/useUILayout';
import { MentionVerrou, ZoneVerrouSaisie } from '../../utils/verrouSaisie';
import { t } from '../../i18n';

type ActiveTab = 'properties' | 'config' | 'detecteurs' | 'matrix' | 'traffic';
type GroupUpdates = Omit<Partial<Groupe>, 'durations'> & {
    durations?: Partial<Groupe['durations']>;
};

interface IntersectionArrow {
    groupId: number;
}

interface DirectoryReference {
    name: string;
}

interface TrafficData {
    trafficVol?: number | string;
}

interface WorkspaceSidebarModel {
    sidebarVisible: boolean;
    phasageBulleEnabled: boolean;
    sidebarWidth: number;
    groups: Groupe[];
    detecteurs: Detecteur[];
    setDetecteurs: Dispatch<SetStateAction<Detecteur[]>>;
    detecteurModule: boolean;
    intersectionArrows: IntersectionArrow[];
    phasageBulleVisibleGroups: Set<number>;
    hoveredPhasageGroupId: number | null;
    setHoveredPhasageGroupId: (id: number | null) => void;
    togglePhasageBulleGroup: (id: number) => void;
    setPhasageBulleVisibleGroups: (ids: Set<number>) => void;
    tip: (label: string) => string | undefined | undefined;
    simulationEnabled: boolean;
    actionData: ActionMicro[];
    simulationSelectedActions: number[];
    compenserBts: boolean;
    setCompenserBts: (value: boolean) => void;
    toggleSimulationAction: (id: number) => void;
    cycleLength: number;
    conflictMatrix: Matrice;
    setMatrixValue: (from: number, to: number, value: string) => void;
    hoveredActionId: number | null;
    setHoveredActionId: (id: number | null) => void;
    /** Action survolée dans le panneau de simulation (flèches allumées sur l'image). */
    setSurvolActionSimulation: (id: number | null) => void;
    setHoveredConflict: (conflict: HoveredConflict | null) => void;
    simulationName: string;
    simulationScenarios: ScenarioSimulation[];
    choisirScenarioSimulation: (nom: string) => void;
    creerScenarioSimulation: (titre: string) => void;
    enregistrerScenarioSimulation: (titre: string) => void;
    supprimerScenarioSimulation: () => void;
    activeTrafficDataset: string;
    setActiveTrafficDataset: (name: string) => void;
    updateTrafficData: (groupId: number, field: 'trafficVol', value: number | string) => void;
    getTrafficData: (groupId: number) => TrafficData;
    updateGroupParams: (groupId: number, updates: GroupUpdates) => void;
    setHoveredArrowGroupId: (id: number | null) => void;
    hoveredArrowGroupId: number | null;
    setHoveredArrowGroupSaturated: (saturated: boolean) => void;
    trafficDatasetNames: string[];
    trafficDatasetSourceNames: string[];
    setHoveredVUtile: (value: { groupId: number; vUtile: number; capacityValue: number | null } | null) => void;
    copyTrafficDataset: (source: string, target: string) => void;
    addCustomTrafficDataset: (name: string) => void;
    infoSuppressionJeuTrafic: (name: string) => PlanSuppressionJeu;
    supprimerJeuTrafic: (name: string) => void;
    simulationResult: SimulationResult | null;
    setShowFloatingTraffic: Dispatch<SetStateAction<boolean>>;
    tooltipPrefs: {
        traffic?: boolean;
        config?: boolean;
        form?: boolean;
        matrix?: boolean;
        actions?: boolean;
    };
    activeTab: ActiveTab;
    setActiveTab: (tab: ActiveTab) => void;
    setSidebarWidth: (width: number) => void;
    intersectionName: string;
    setIntersectionName: (name: string) => void;
    projectProperties: ProjectProperties;
    updateProjectProperty: <K extends keyof ProjectProperties>(
        field: K,
        value: ProjectProperties[K],
    ) => void;
    appCommunes: string[];
    appMoaLogos: Record<string, string>;
    appMoeLogos: Record<string, string>;
    setShowFloatingProperties: Dispatch<SetStateAction<boolean>>;
    setShowFloatingDetecteurs: Dispatch<SetStateAction<boolean>>;
    showGroupNamesForm: boolean;
    setShowFloatingForm: Dispatch<SetStateAction<boolean>>;
    activePFId: number;
    pfTabs: PlanDeFeu[];
    biCarrefourSeparator: number | null;
    showGroupNamesMatrix: boolean;
    matricesLocked: boolean;
    setShowFloatingMatrix: Dispatch<SetStateAction<boolean>>;
    showCapacityReserve: boolean;
    showFloatingDiagnostic: boolean;
    setShowFloatingDiagnostic: (value: boolean) => void;
    displayConflicts: ConflictInfo[];
    isConflictGrayed: (conflict: ConflictInfo) => boolean;
    showFloatingConflicts: boolean;
    setShowFloatingConflicts: (value: boolean) => void;
    recentOpenDirs: DirectoryReference[];
    recentSaveDirs: DirectoryReference[];
    recentImportDirs: DirectoryReference[];
    helpZoneRef: MutableRefObject<string | null>;
}

interface WorkspaceSidebarProps {
    model: WorkspaceSidebarModel;
}

export default function WorkspaceSidebar({ model }: WorkspaceSidebarProps) {
    const {
        sidebarVisible,
        phasageBulleEnabled,
        sidebarWidth,
        groups,
        detecteurs,
        setDetecteurs,
        detecteurModule,
        intersectionArrows,
        phasageBulleVisibleGroups,
        hoveredPhasageGroupId,
        setHoveredPhasageGroupId,
        togglePhasageBulleGroup,
        setPhasageBulleVisibleGroups,
        tip,
        simulationEnabled,
        actionData,
        simulationSelectedActions, compenserBts, setCompenserBts,
        toggleSimulationAction,
        cycleLength,
        conflictMatrix,
        setMatrixValue,
        hoveredActionId,
        setHoveredActionId, setSurvolActionSimulation,
        setHoveredConflict,
        simulationName,
        simulationScenarios,
        choisirScenarioSimulation,
        creerScenarioSimulation,
        enregistrerScenarioSimulation,
        supprimerScenarioSimulation,
        activeTrafficDataset,
        setActiveTrafficDataset,
        updateTrafficData,
        getTrafficData,
        updateGroupParams,
        setHoveredArrowGroupId,
        hoveredArrowGroupId,
        setHoveredArrowGroupSaturated,
        trafficDatasetNames,
        trafficDatasetSourceNames,
        setHoveredVUtile,
        copyTrafficDataset,
        addCustomTrafficDataset,
        infoSuppressionJeuTrafic,
        supprimerJeuTrafic,
        simulationResult,
        setShowFloatingTraffic,
        tooltipPrefs,
        activeTab,
        setActiveTab,
        setSidebarWidth,
        intersectionName,
        setIntersectionName,
        projectProperties,
        updateProjectProperty,
        appCommunes,
        appMoaLogos,
        appMoeLogos,
        setShowFloatingProperties,
        setShowFloatingDetecteurs,
        showGroupNamesForm,
        setShowFloatingForm,
        activePFId,
        pfTabs,
        biCarrefourSeparator,
        showGroupNamesMatrix,
        matricesLocked,
        setShowFloatingMatrix,
        showCapacityReserve,
        showFloatingDiagnostic,
        setShowFloatingDiagnostic,
        displayConflicts,
        isConflictGrayed,
        showFloatingConflicts,
        setShowFloatingConflicts,
        recentOpenDirs,
        recentSaveDirs,
        recentImportDirs,
        helpZoneRef,
    } = model;

    // Module désactivé : l'onglet disparaît, on revient au formulaire.
    useEffect(() => {
        if (!detecteurModule && activeTab === 'detecteurs') setActiveTab('config');
    }, [detecteurModule, activeTab, setActiveTab]);

    // Le panneau de la simulation porte ses commandes — scénario, actions à
    // cocher : masquer les paramètres ne doit pas le replier avec eux.
    const panneauVisible = sidebarVisible || simulationEnabled;

    // Infobulles rangées sous d'autres cases que « Page principale » (`tip`) :
    // la réserve de capacité suit « Trafic », l'avertissement de l'onglet
    // Formulaire suit la case « Configuration » des infobulles.
    const tipTrafic = (text: string) => tooltipPrefs.traffic === false ? undefined : text;
    const tipConfig = (text: string) => tooltipPrefs.config === false ? undefined : text;

    return (
                <aside className={`sidebar${panneauVisible ? '' : ' repliee'}`} style={{
                    width: panneauVisible ? `${phasageBulleEnabled ? Math.min(sidebarWidth, 350) : sidebarWidth}px` : '0px',
                    minWidth: panneauVisible ? (phasageBulleEnabled ? '200px' : '300px') : '0px',
                    padding: panneauVisible ? '1rem' : '0',
                    overflow: 'hidden'
                }}>
                    {phasageBulleEnabled ? (
                        <ZoneVerrouSaisie section="phasages"><div className="phasage-bulle-sidebar">
                            <div className="sidebar-header">
                                <h3>{t('Groupe de feux')} <MentionVerrou section="phasages" /></h3>
                                <p className="sidebar-subtitle">{t('Sélectionnez les groupes à afficher')}</p>
                            </div>
                            <div className="phasage-group-list">
                                {groups.map(g => {
                                    const hasArrow = intersectionArrows.some(a => a.groupId === g.id);
                                    const isVisible = phasageBulleVisibleGroups.has(g.id);
                                    return (
                                        <label
                                            key={g.id}
                                            className={`phasage-group-item ${isVisible ? 'checked' : ''} ${!hasArrow ? 'no-arrow' : ''} ${hoveredPhasageGroupId === g.id ? 'hovered' : ''}`}
                                            onMouseEnter={() => hasArrow && setHoveredPhasageGroupId(g.id)}
                                            onMouseLeave={() => setHoveredPhasageGroupId(null)}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={isVisible}
                                                onChange={() => togglePhasageBulleGroup(g.id)}
                                                disabled={!hasArrow}
                                            />
                                            <span className="phasage-group-id">GF{g.id}</span>
                                            <span className="phasage-group-name">{g.name || '-'}</span>
                                            <span className="phasage-group-courant">{g.courant || '-'}</span>
                                            {!hasArrow && (
                                                <span className="phasage-no-arrow-hint" title={tip(t("Aucune flèche définie pour ce groupe"))}>∅</span>
                                            )}
                                        </label>
                                    );
                                })}
                            </div>
                            <div className="phasage-group-actions">
                                <button
                                    className="phasage-btn-select-all"
                                    onClick={() => {
                                        const allArrowGroups = new Set(intersectionArrows.map(a => a.groupId));
                                        setPhasageBulleVisibleGroups(allArrowGroups);
                                    }}
                                >
                                    {t('Tout cocher')}
                                </button>
                                <button
                                    className="phasage-btn-deselect-all"
                                    onClick={() => setPhasageBulleVisibleGroups(new Set())}
                                >
                                    {t('Tout décocher')}
                                </button>
                            </div>
                        </div></ZoneVerrouSaisie>
                    ) : simulationEnabled ? (
                        <>
                            <SimulationPanel
                                compenserBts={compenserBts}
                                onCompenserBts={setCompenserBts}
                                actionData={actionData}
                                selectedActions={simulationSelectedActions}
                                onToggle={toggleSimulationAction}
                                groups={groups}
                                cycleLength={cycleLength}
                                conflictMatrix={conflictMatrix}
                                hoveredActionId={hoveredActionId}
                                setHoveredActionId={setHoveredActionId}
                                onSurvolAction={setSurvolActionSimulation}
                                setHoveredConflict={setHoveredConflict}
                                scenarioName={simulationName}
                                scenarios={simulationScenarios}
                                onChoisirScenario={choisirScenarioSimulation}
                                onCreerScenario={creerScenarioSimulation}
                                onEnregistrerScenario={enregistrerScenarioSimulation}
                                onSupprimerScenario={supprimerScenarioSimulation}
                                tooltipsEnabled={tooltipPrefs.actions}
                            />
                            {/* Même tableau que l'onglet Trafic, aux mêmes formules :
                                seuls les temps changent (diagramme simulé), et la
                                saisie est fermée. Le panneau en portait une copie
                                réduite, aux colonnes et aux calculs divergents. */}
                            <div onMouseEnter={() => { helpZoneRef.current = 'trafic'; }}>
                                <TrafficTable
                                    groups={groups}
                                    cycleLength={cycleLength}
                                    activeTrafficDataset={activeTrafficDataset}
                                    setActiveTrafficDataset={setActiveTrafficDataset}
                                    updateTrafficData={updateTrafficData}
                                    getTrafficData={getTrafficData}
                                    updateGroupParams={updateGroupParams}
                                    setHoveredGroupId={setHoveredArrowGroupId}
                                    hoveredGroupId={hoveredArrowGroupId}
                                    setHoveredGroupSaturated={setHoveredArrowGroupSaturated}
                                    trafficDatasetNames={trafficDatasetNames}
                                    trafficDatasetSourceNames={trafficDatasetSourceNames}
                                    setHoveredVUtile={setHoveredVUtile}
                                    copyTrafficDataset={copyTrafficDataset}
                                    addCustomTrafficDataset={addCustomTrafficDataset}
                                    actionData={actionData}
                                    simulationSelectedActions={simulationSelectedActions}
                                    simulationResult={simulationResult}
                                    readOnly
                                    onDetach={() => setShowFloatingTraffic(v => !v)}
                                    tooltipsEnabled={tooltipPrefs.traffic}
                                />
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="sidebar-tabs">
                                <button
                                    className={`tab-btn ${activeTab === 'properties' ? 'active' : ''}`}
                                    onClick={() => {
                                        setActiveTab('properties');
                                        setSidebarWidth(450);
                                    }}
                                >
                                    {t('Propriétés')}
                                </button>
                                <button
                                    className={`tab-btn ${activeTab === 'config' ? 'active' : ''}`}
                                    onClick={() => {
                                        setActiveTab('config');
                                        setSidebarWidth(LARGEUR_CONFIGURATION);
                                    }}
                                >
                                    {t('Formulaire')}
                                    {groups.length > 0 && groups.every(g => !g.type) && (
                                        <span className="tab-warning-icon" title={tipConfig(t("Formulaire non renseigné"))} role="img" aria-label={t("Formulaire non renseigné")}> ⚠</span>
                                    )}
                                </button>
                                {detecteurModule && (
                                    <button
                                        className={`tab-btn ${activeTab === 'detecteurs' ? 'active' : ''}`}
                                        onClick={() => {
                                            setActiveTab('detecteurs');
                                            setSidebarWidth(560);
                                        }}
                                    >
                                        {t('Détecteurs')}
                                    </button>
                                )}
                                <button
                                    className={`tab-btn ${activeTab === 'matrix' ? 'active' : ''}`}
                                    onClick={() => {
                                        setActiveTab('matrix');
                                        // Calculate optimal width for matrix:
                                        // Find longest group name to calculate Nom column width
                                        const maxNameLength = Math.max(3, ...groups.map(g => (g.name || '').length));
                                        const nomColWidth = Math.max(70, maxNameLength * 7); // ~7px per character at 0.75em font-size
                                        // Row header (24px) + Nom col (variable) + data cells (19px each with border) + first header col (19px) + padding (51px)
                                        const matrixWidth = 24 + nomColWidth + (groups.length * 19) + 19 + 51;
                                        setSidebarWidth(Math.min(1200, Math.max(300, matrixWidth)));
                                    }}
                                >
                                    {t('Matrice')}
                                </button>
                                <button
                                    className={`tab-btn ${activeTab === 'traffic' ? 'active' : ''}`}
                                    onClick={() => {
                                        setActiveTab('traffic');
                                        // Set width to display full traffic table (optimized)
                                        // Grp(28) + Nom(160) + inputs(38*6) + padding
                                        setSidebarWidth(520);
                                    }}
                                >
                                    {t('Trafic')}
                                </button>
                            </div>

                            {activeTab === 'properties' && (
                                <div onMouseEnter={() => { helpZoneRef.current = 'properties'; }}>
                                    <PropertiesPanel
                                        intersectionName={intersectionName}
                                        setIntersectionName={setIntersectionName}
                                        projectProperties={projectProperties}
                                        updateProjectProperty={updateProjectProperty}
                                        appCommunes={appCommunes}
                                        appMoaLogos={appMoaLogos}
                                        appMoeLogos={appMoeLogos}
                                        onDetach={() => setShowFloatingProperties(v => !v)}
                                        tooltipsEnabled={tooltipPrefs.config}
                                    />
                                </div>
                            )}

                            {activeTab === 'config' && (
                                <>
                                    <div onMouseEnter={() => { helpZoneRef.current = 'config-groupes'; }}>
                                    <GroupTable
                                        groups={groups}
                                        updateGroupParams={updateGroupParams}
                                        cycleLength={cycleLength}
                                        showGroupNames={showGroupNamesForm}
                                        onDetach={() => setShowFloatingForm(v => !v)}
                                        hoveredGroupId={hoveredArrowGroupId}
                                        tooltipsEnabled={tooltipPrefs.form}
                                    />
                                    </div>
                                    <div style={{ marginTop: '2rem' }} onMouseEnter={() => { helpZoneRef.current = 'matrice'; }}>
                                        <IntergreenMatrix
                                            conflictMatrix={conflictMatrix}
                                            setMatrixValue={setMatrixValue}
                                            groups={groups}
                                            cycleLength={cycleLength}
                                            actionData={actionData}
                                            activePFId={activePFId}
                                            pfTabs={pfTabs}
                                            biCarrefourSeparator={biCarrefourSeparator}
                                            onCellHover={setHoveredConflict}
                                            showGroupNames={showGroupNamesMatrix}
                                            locked={matricesLocked}
                                            onDetach={() => setShowFloatingMatrix(v => !v)}
                                            hoveredGroupId={hoveredArrowGroupId}
                                        tooltipsEnabled={tooltipPrefs.matrix}
                                        />
                                    </div>
                                </>
                            )}

                            {detecteurModule && activeTab === 'detecteurs' && (
                                <div onMouseEnter={() => { helpZoneRef.current = 'detecteurs'; }}>
                                    <DetecteursTable
                                        detecteurs={detecteurs}
                                        groups={groups}
                                        onChange={setDetecteurs}
                                        onDetach={() => setShowFloatingDetecteurs(v => !v)}
                                    />
                                </div>
                            )}

                            {activeTab === 'matrix' && (
                                <div onMouseEnter={() => { helpZoneRef.current = 'matrice'; }}>
                                <IntergreenMatrix
                                    conflictMatrix={conflictMatrix}
                                    setMatrixValue={setMatrixValue}
                                    groups={groups}
                                    cycleLength={cycleLength}
                                    actionData={actionData}
                                    activePFId={activePFId}
                                    pfTabs={pfTabs}
                                    biCarrefourSeparator={biCarrefourSeparator}
                                    onCellHover={setHoveredConflict}
                                    showGroupNames={showGroupNamesMatrix}
                                    locked={matricesLocked}
                                    onDetach={() => setShowFloatingMatrix(v => !v)}
                                    hoveredGroupId={hoveredArrowGroupId}
                                tooltipsEnabled={tooltipPrefs.matrix}
                                />
                                </div>
                            )}

                            {activeTab === 'traffic' && (
                                <div onMouseEnter={() => { helpZoneRef.current = 'trafic'; }}>
                                <TrafficTable
                                    groups={groups}
                                    cycleLength={cycleLength}
                                    activeTrafficDataset={activeTrafficDataset}
                                    setActiveTrafficDataset={setActiveTrafficDataset}
                                    updateTrafficData={updateTrafficData}
                                    getTrafficData={getTrafficData}
                                    updateGroupParams={updateGroupParams}
                                    setHoveredGroupId={setHoveredArrowGroupId}
                                    hoveredGroupId={hoveredArrowGroupId}
                                    setHoveredGroupSaturated={setHoveredArrowGroupSaturated}
                                    trafficDatasetNames={trafficDatasetNames}
                                    trafficDatasetSourceNames={trafficDatasetSourceNames}
                                    setHoveredVUtile={setHoveredVUtile}
                                    copyTrafficDataset={copyTrafficDataset}
                                    addCustomTrafficDataset={addCustomTrafficDataset}
                                    infoSuppressionJeu={infoSuppressionJeuTrafic}
                                    supprimerJeu={supprimerJeuTrafic}
                                    actionData={actionData}
                                    simulationSelectedActions={simulationSelectedActions}
                                    onDetach={() => setShowFloatingTraffic(v => !v)}
                                tooltipsEnabled={tooltipPrefs.traffic}
                                />
                                {showCapacityReserve && (
                                    <DiagnosticPanel
                                        groups={groups}
                                        cycleLength={cycleLength}
                                        getTrafficData={getTrafficData}
                                        actionData={actionData}
                                        activeTrafficDataset={activeTrafficDataset}
                                        onDetach={showFloatingDiagnostic ? null : () => setShowFloatingDiagnostic(true)}
                                        tip={tipTrafic}
                                    />
                                )}
                                </div>
                            )}

                            {activeTab !== 'detecteurs' && displayConflicts.length > 0 && (
                                <ConflictList
                                    conflicts={displayConflicts}
                                    groups={groups}
                                    isConflictGrayed={isConflictGrayed}
                                    setHoveredConflict={setHoveredConflict}
                                    onDetach={showFloatingConflicts ? null : () => setShowFloatingConflicts(true)}
                                    tip={tip}
                                />
                            )}

                            {/* Répertoires mémorisés */}
                            {(recentOpenDirs.length > 0 || recentSaveDirs.length > 0) && (
                                <div className="directories-info">
                                    <h4>{t('Répertoires mémorisés')}</h4>
                                    {recentOpenDirs.length > 0 && (
                                        <div className="dir-row">
                                            <span className="dir-label">{t('Ouvrir:')}</span>
                                            <span className="dir-value" title={tip(recentOpenDirs[0].name)}>{recentOpenDirs[0].name}</span>
                                        </div>
                                    )}
                                    {recentSaveDirs.length > 0 && (
                                        <div className="dir-row">
                                            <span className="dir-label">{t('Enregistrer:')}</span>
                                            <span className="dir-value" title={tip(recentSaveDirs[0].name)}>{recentSaveDirs[0].name}</span>
                                        </div>
                                    )}
                                    {recentImportDirs.length > 0 && (
                                        <div className="dir-row">
                                            <span className="dir-label">{t('Importer:')}</span>
                                            <span className="dir-value" title={tip(recentImportDirs[0].name)}>{recentImportDirs[0].name}</span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </aside>
    );
}
