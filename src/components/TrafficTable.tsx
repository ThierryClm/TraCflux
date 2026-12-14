import React, { useState, useMemo, useRef, useCallback } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import EmptyState from './EmptyState';
import { useAlert, useConfirm } from './ConfirmProvider';
import { getTotalGreenTime as computeTotalGreenTime, parseTrafficVol, isCoordinated, groupesInhibes, groupesVehicules } from '../utils/trafficHelpers';
import type { PlanSuppressionJeu } from '../utils/trafficHelpers';
import type { ActionMicro, Groupe } from '../types/projet';
import type { SimulationResult } from '../simulation';
import './TrafficTable.css';
import { ZoneVerrouSaisie, MentionVerrou, usePrefsVerrou } from '../utils/verrouSaisie';
import { t } from '../i18n';

interface TrafficData {
    trafficVol?: number | string;
}

interface HoveredVUtile {
    groupId: number;
    vUtile: number;
    capacityValue: number | null;
}

interface TrafficTableProps {
    groups: Groupe[];
    cycleLength: number;
    activeTrafficDataset: string;
    setActiveTrafficDataset: (name: string) => void;
    updateTrafficData: (groupId: number, field: 'trafficVol', value: number | string) => void;
    getTrafficData: (groupId: number) => TrafficData;
    updateGroupParams: (groupId: number, params: Partial<Groupe>) => void;
    setHoveredGroupId?: (groupId: number | null) => void;
    hoveredGroupId?: number | null;
    setHoveredGroupSaturated?: (saturated: boolean) => void;
    trafficDatasetNames: string[];
    trafficDatasetSourceNames?: string[];
    setHoveredVUtile?: (value: HoveredVUtile | null) => void;
    copyTrafficDataset?: (source: string, target: string) => void;
    addCustomTrafficDataset: (name: string) => void;
    /** Ce que supprimer un jeu impliquerait (cf. planSuppressionJeu). Absent : pas de suppression. */
    infoSuppressionJeu?: (name: string) => PlanSuppressionJeu;
    supprimerJeu?: (name: string) => void;
    actionData?: ActionMicro[];
    simulationSelectedActions?: number[];
    simulationResult?: SimulationResult | null;
    readOnly?: boolean;
    onDetach?: () => void;
    tooltipsEnabled?: boolean;
}

const TrafficTable = ({
    groups,
    cycleLength,
    activeTrafficDataset,
    setActiveTrafficDataset,
    updateTrafficData,
    getTrafficData,
    updateGroupParams,
    setHoveredGroupId,
    hoveredGroupId,
    setHoveredGroupSaturated,
    trafficDatasetNames,
    trafficDatasetSourceNames = trafficDatasetNames,
    setHoveredVUtile,
    copyTrafficDataset,
    addCustomTrafficDataset,
    infoSuppressionJeu,
    supprimerJeu,
    actionData = [],
    simulationSelectedActions = [],
    // Mode simulation : valeurs recalculées sur le diagramme simulé, saisie fermée.
    simulationResult = null,
    readOnly = false,
    onDetach,
    tooltipsEnabled = true
}: TrafficTableProps) => {
    const tip = (text: string) => tooltipsEnabled ? text : undefined;
    const verrouille = usePrefsVerrou().trafic;
    const showAlert = useAlert();
    const confirmer = useConfirm();
    const [showPasteDropdown, setShowPasteDropdown] = useState(false);
    const [showAllGroups, setShowAllGroups] = useState(false);
    const [tooltipGroupId, setTooltipGroupId] = useState<number | null>(null);
    const tooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [datasetTooltip, setDatasetTooltip] = useState(false);
    const datasetTooltipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const handleTrafficMouseEnter = useCallback((groupId: number) => {
        tooltipTimerRef.current = setTimeout(() => {
            setTooltipGroupId(groupId);
        }, 2500);
    }, []);

    const handleTrafficMouseLeave = useCallback(() => {
        if (tooltipTimerRef.current) {
            clearTimeout(tooltipTimerRef.current);
            tooltipTimerRef.current = null;
        }
        setTooltipGroupId(null);
    }, []);

    const handleAddDataset = useCallback(() => {
        const defaultName = t('{nom} - copie', { nom: activeTrafficDataset });
        const name = prompt(t('Nom du nouveau jeu de données (17 car. max) :'), defaultName.slice(0, 17));
        if (name && name.trim()) {
            const trimmed = name.trim().slice(0, 17);
            if (trafficDatasetNames.includes(trimmed)) {
                showAlert({ title: t('Nom déjà utilisé'), message: t('Ce nom de jeu de données existe déjà.') });
                return;
            }
            addCustomTrafficDataset(trimmed);
            setActiveTrafficDataset(trimmed);
        }
    }, [activeTrafficDataset, trafficDatasetNames, addCustomTrafficDataset, setActiveTrafficDataset, showAlert]);

    // « − » sur le sélecteur : supprime le jeu affiché, après confirmation.
    // Les plans qui l'utilisaient passent sur un autre jeu, nommé dans la
    // fenêtre.
    const handleRemoveDataset = useCallback(async () => {
        if (!infoSuppressionJeu || !supprimerJeu) return;
        const nom = activeTrafficDataset;
        const { refus, plans, remplacement } = infoSuppressionJeu(nom);
        if (refus) {
            await showAlert({ title: t('Suppression impossible'), message: refus });
            return;
        }
        const usage = plans.length === 0
            ? t("Aucun plan de feux ne l'utilise ; l'affichage passera sur « {jeu} ».", { jeu: remplacement })
            : plans.length > 1
                ? t("Les plans {plans} l'utilisent : ils passeront sur « {jeu} ».", { plans: plans.join(', '), jeu: remplacement })
                : t("Le plan {plans} l'utilise : il passera sur « {jeu} ».", { plans: plans.join(', '), jeu: remplacement });
        const ok = await confirmer({
            title: t('Supprimer le jeu de données'),
            message: `${t('Supprimer le jeu de données « {nom} » ?\nSes volumes de trafic seront effacés.', { nom })}\n\n${usage}`,
            confirmLabel: t('Supprimer'),
            danger: true
        });
        if (ok) supprimerJeu(nom);
    }, [activeTrafficDataset, infoSuppressionJeu, supprimerJeu, showAlert, confirmer]);

    const datasetHoveredRef = useRef(false);

    const handleDatasetMouseEnter = useCallback(() => {
        datasetHoveredRef.current = true;
        datasetTooltipTimerRef.current = setTimeout(() => {
            setDatasetTooltip(true);
        }, 5000);
    }, []);

    const handleDatasetMouseLeave = useCallback(() => {
        datasetHoveredRef.current = false;
        if (datasetTooltipTimerRef.current) {
            clearTimeout(datasetTooltipTimerRef.current);
            datasetTooltipTimerRef.current = null;
        }
        setDatasetTooltip(false);
    }, []);

    // Écouter les touches "+" et "−" globalement : ajout ou suppression d'un
    // jeu, si le sélecteur est survolé.
    React.useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (readOnly || !datasetHoveredRef.current) return;
            if (e.key === '+' || e.key === '=') {
                e.preventDefault();
                handleAddDataset();
            } else if ((e.key === '-' || e.key === '_') && supprimerJeu) {
                e.preventDefault();
                handleRemoveDataset();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleAddDataset, handleRemoveDataset, supprimerJeu, readOnly]);

    // L'onglet Trafic affiche les données du plan, indépendamment des actions
    // cochées en simulation (décision de mars 2026) : c'est le plan qu'on y lit,
    // pas un scénario. Le tableau servi DANS l'onglet Simulation, lui, doit
    // suivre les actions cochées — il reçoit alors simulationResult, et les
    // groupes qu'une action inhibe repassent en grisé.
    const inhibitedGroups = useMemo(() => {
        if (!simulationResult) return new Set<number>();
        return groupesInhibes(actionData, simulationSelectedActions);
    }, [simulationResult, actionData, simulationSelectedActions]);

    // Bases de calcul : verts, décalages et cycle du diagramme SIMULÉ quand la
    // simulation est active, ceux du plan sinon. Les formules, elles, ne changent
    // pas — c'est le même tableau, nourri d'autres temps.
    const cycleEffectif = simulationResult?.simulatedCycleLength || cycleLength;
    const groupeSimule = (id: number) => simulationResult?.simulatedGroups?.find(sg => sg.id === id) || null;
    const vertDe = (g: Groupe): number => {
        const sim = groupeSimule(g.id);
        return sim ? (sim.simulatedGreen ?? g.durations?.green) : g.durations?.green;
    };
    const decalageDe = (g: Groupe): number => {
        const sim = groupeSimule(g.id);
        return sim ? (sim.simulatedOffset ?? g.offset) : g.offset;
    };

    // Update traffic volume (per dataset)
    const handleTrafficChange = (id: number, value: number | string) => {
        // Allow only digits and optional trailing 'c'
        const cleaned = String(value).replace(/[^0-9c]/gi, '');
        // Keep only one 'c' at the end
        const numPart = cleaned.replace(/c/gi, '');
        const hasC = /c/i.test(cleaned);
        const finalValue = numPart ? (hasC ? numPart + 'c' : (parseInt(numPart) || 0)) : (hasC ? 'c' : 0);
        updateTrafficData(id, 'trafficVol', finalValue);
    };

    // Handle keydown on traffic input: toggle 'c' suffix
    const handleTrafficKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>, id: number, currentVal: number | string | undefined) => {
        if (e.key === 'c' || e.key === 'C') {
            e.preventDefault();
            const str = String(currentVal || '');
            if (str.endsWith('c')) {
                // Remove 'c'
                const numPart = str.replace(/c$/, '');
                updateTrafficData(id, 'trafficVol', parseInt(numPart) || 0);
            } else {
                // Add 'c'
                const numPart = str.replace(/[^0-9]/g, '');
                updateTrafficData(id, 'trafficVol', numPart ? numPart + 'c' : 'c');
            }
        }
    };

    // Filter groups based on showAllGroups checkbox
    const vlGroups = showAllGroups ? groups : groupesVehicules(groups);
    const isDatasetEmpty = useMemo(() => {
        return vlGroups.every(g => {
            const data = getTrafficData(g.id);
            return !data.trafficVol;
        });
    }, [vlGroups, getTrafficData, activeTrafficDataset]);

    // Seuls les jeux réellement renseignés sont proposés comme sources.
    const otherDatasetsWithData = useMemo(() => {
        return trafficDatasetSourceNames.filter(ds => ds !== activeTrafficDataset);
    }, [trafficDatasetSourceNames, activeTrafficDataset]);

    // Handle paste from another dataset
    const handlePasteFrom = (sourceDataset: string) => {
        if (copyTrafficDataset) {
            copyTrafficDataset(sourceDataset, activeTrafficDataset);
        }
        setShowPasteDropdown(false);
    };

    // Update shared fields (same for all datasets)
    const handleSharedChange = (id: number, field: 'laneCoef', value: number) => {
        updateGroupParams(id, { [field]: value });
    };

    // Vert total (vert principal + secondes lucarnes, sauf en aiguillage) —
    // délègue à l'util partagé pour rester cohérent avec le panneau Diagnostic.
    const getTotalGreenTime = (g: Groupe, mainGreenTime: number) =>
        computeTotalGreenTime(g.id, mainGreenTime, actionData, cycleEffectif, g.phaseFlag);

    // Calculate V.Utile = trafic / (1800 * coef / cycle)
    const calculateVUtile = (trafficVol: number, laneCoef: number | undefined): number | null => {
        if (!trafficVol || !laneCoef || !cycleEffectif || laneCoef === 0) return null;
        // Valeur exacte : l'arrondi se fait à l'affichage (cf. capacityCalc).
        return trafficVol / (1800 * laneCoef / cycleEffectif);
    };

    // Calculate Cap.U = (V.Utile / green time) * 100 (percentage)
    const calculateCapacity = (greenTime: number, vUtile: number | null) => {
        if (!greenTime || !vUtile || greenTime === 0) return { value: null, display: '' };
        const result = Math.round((vUtile / greenTime) * 100);
        return { value: result, display: result + '%' };
    };

    // Calculate Retard = (cycle - vert)² / (2 * cycle * (1 - trafic / (1800 * coef)))
    // Si une action "Début de bande passante" a pour actGf1 le groupe, alors :
    // Retard = max(0, début_de_vert - fin_de_l'action)
    const calculateDelay = (greenTime: number, trafficVol: number, laneCoef: number | undefined, groupId: number, groupOffset: number): number | null => {
        // Vérifier s'il existe une action "Début de bande passante" pour ce groupe
        const bandeAction = actionData.find(
            action => action.action === 'Début de bande passante' &&
                     parseInt(String(action.actGf1)) === groupId &&
                     action.fin !== '' && action.fin !== null && action.fin !== undefined
        );

        if (bandeAction) {
            // Formule spéciale : max(0, début_de_vert - fin_de_l'action)
            const finValue = parseFloat(String(bandeAction.fin));
            if (!isNaN(finValue) && groupOffset !== undefined && groupOffset !== null) {
                return Math.max(0, Math.round(groupOffset - finValue));
            }
        }

        // Formule standard
        if (!greenTime || !trafficVol || !laneCoef || !cycleEffectif || laneCoef === 0) return null;
        const saturationFlow = 1800 * laneCoef;
        const ratio = trafficVol / saturationFlow;
        // Éviter division par zéro si ratio >= 1
        if (ratio >= 1) return null;
        const denominator = 2 * cycleEffectif * (1 - ratio);
        if (denominator === 0) return null;
        const redTime = cycleEffectif - greenTime;
        const result = (redTime * redTime) / denominator;
        return Math.round(result); // Arrondi à l'unité
    };

    // Calculate File d'attente = (Math.floor(Trafic × (Cycle - Vert) / 3600 / Coef) + 1) × 6
    // Si une action "Début de bande passante" a pour actGf1 le groupe, alors :
    // File d'attente = max(0, début_de_vert - fin_de_l'action)
    const calculateQueue = (greenTime: number, trafficVol: number, laneCoef: number | undefined, groupId: number, groupOffset: number): number | null => {
        // Vérifier s'il existe une action "Début de bande passante" pour ce groupe
        const bandeAction = actionData.find(
            action => action.action === 'Début de bande passante' &&
                     parseInt(String(action.actGf1)) === groupId &&
                     action.fin !== '' && action.fin !== null && action.fin !== undefined
        );

        if (bandeAction) {
            // Formule spéciale : max(0, début_de_vert - fin_de_l'action)
            const finValue = parseFloat(String(bandeAction.fin));
            if (!isNaN(finValue) && groupOffset !== undefined && groupOffset !== null) {
                return Math.max(0, Math.round(groupOffset - finValue));
            }
        }

        // Formule standard
        if (!greenTime || !trafficVol || !laneCoef || !cycleEffectif || laneCoef === 0) return null;
        const redTime = cycleEffectif - greenTime;
        // Formule : (partie entière de (Trafic * (cycle - vert) / 3600 / Coef) + 1) * 6
        const innerValue = trafficVol * redTime / 3600 / laneCoef;
        const result = (Math.floor(innerValue) + 1) * 6;
        return result;
    };

    // Get capacity color class based on value
    const getCapacityColorClass = (value: number | null) => {
        if (value === null) return '';
        if (value < 76) return 'capacity-green';
        if (value <= 85) return 'capacity-orange';
        if (value <= 100) return 'capacity-red';
        return 'capacity-black';
    };

    return (<ZoneVerrouSaisie section="trafic">
        <div className="traffic-table-container">
            <div className="traffic-header">
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {t('Données Trafic')}
                    {onDetach && (
                        <button
                            className="detach-btn"
                            onClick={onDetach}
                            title={tip(t("Détacher dans une fenêtre séparée"))}
                        >
                            {t('Détacher')}
                        </button>
                    )}
                </h3>
                {verrouille ? <MentionVerrou section="trafic" /> : <label className="traffic-all-groups-checkbox">
                    <input
                        type="checkbox"
                        checked={showAllGroups}
                        onChange={(e) => setShowAllGroups(e.target.checked)}
                    />
                    {t('Tous les Grp')}
                </label>}
                <div className="traffic-dataset-group" onMouseEnter={handleDatasetMouseEnter} onMouseLeave={handleDatasetMouseLeave}>
                    <span
                        className="traffic-dataset-label"
                        title={tip(t("Jeu de données de trafic à associer"))}
                    >{t('Donnée')}</span>
                    {readOnly ? (
                        <span className="traffic-dataset-nom">{activeTrafficDataset}</span>
                    ) : (
                        <select
                            className="traffic-dataset-selector"
                            value={activeTrafficDataset}
                            onChange={(e) => setActiveTrafficDataset(e.target.value)}
                        >
                            {trafficDatasetNames.map(ds => (
                                <option key={ds} value={ds}>{ds}</option>
                            ))}
                        </select>
                    )}
                    {/* Infobulles maison : elles suivent aussi la case « Trafic ». */}
                    {tooltipsEnabled && datasetTooltip && (
                        <div className="traffic-dataset-tooltip">
                            {supprimerJeu
                                ? t('Appuyez sur + pour ajouter un jeu de données personnalisé, sur − pour supprimer le jeu affiché')
                                : t('Appuyez sur + pour ajouter un jeu de données personnalisé')}
                        </div>
                    )}
                </div>
            </div>
            <div style={{ position: 'relative' }}>
            {isDatasetEmpty && (
                <div className="empty-state-overlay" style={{ alignItems: 'flex-start', paddingTop: '120px' }}>
                    <EmptyState
                        icon="traffic"
                        title={t('Données trafic non renseignées')}
                        hint={t("Saisissez les volumes de trafic (véh/h) dans la colonne \"{jeu}\" pour les groupes véhicules. Les coefficients de voie permettent d'affiner le calcul de capacité.", { jeu: activeTrafficDataset })}
                    />
                </div>
            )}
            <table className="traffic-table">
                <thead>
                    <tr>
                        <th className="col-grp">GF</th>
                        <th className="col-nom">{t('Nom')}</th>
                        <th title={tip(t("Coefficient de voie correspondant aux courants de circulation du groupe de feu"))}>{t('Coef')}</th>
                        <th className="col-trafic-header">
                            {!readOnly && isDatasetEmpty && otherDatasetsWithData.length > 0 ? (
                                <div className="paste-button-container">
                                    <button
                                        className="paste-button"
                                        onClick={() => setShowPasteDropdown(!showPasteDropdown)}
                                    >
                                        {t('Coller...')}
                                    </button>
                                    {showPasteDropdown && (
                                        <div className="paste-dropdown">
                                            {otherDatasetsWithData.map(ds => (
                                                <div
                                                    key={ds}
                                                    className="paste-dropdown-item"
                                                    onClick={() => handlePasteFrom(ds)}
                                                >
                                                    {ds}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <>{t('Trafic')}<br/>{t('UVP')}</>
                            )}
                        </th>
                        <th title={tip(t("Durée de vert nécessaire pour passer le trafic"))}>{t('V.')}<br/>{t('Utile')}</th>
                        <th title={tip(t("Capacité utilisée pour passer le trafic affecté au groupe de feu"))}>{t('Cap.')}<br/>{t('U')}</th>
                        <th title={tip(t("Retard uniforme par véhicule, hors saturation : terme 1 de Webster seul. Le panneau Capacité affiche l'attente moyenne, qui ajoute le terme aléatoire et donne donc une valeur plus élevée."))}>{t('Retard')}<br/>{t('unif.')}</th>
                        <th title={tip(t("File d'attente théorique MAXIMALE hors saturation. Le panneau Capacité affiche la file moyenne, plus faible."))}>{t('File')}<br/>{t('max')}</th>
                    </tr>
                </thead>
                <tbody>
                    {vlGroups.map(g => {
                        const trafficData = getTrafficData(g.id);
                        // Check if this group is inhibited by a selected simulation action
                        const isInhibited = inhibitedGroups.has(g.id);
                        return (
                            <tr
                                key={g.id}
                                className={`${hoveredGroupId === g.id ? 'row-highlighted' : ''} ${isInhibited ? 'row-inhibited' : ''}`}
                                onMouseEnter={() => {
                                    setHoveredGroupId && setHoveredGroupId(g.id);
                                    if (setHoveredGroupSaturated) {
                                        const totalGreen = getTotalGreenTime(g, vertDe(g));
                                        const numericVol = parseTrafficVol(trafficData.trafficVol);
                                        const vUtile = isInhibited ? null : calculateVUtile(numericVol, g.laneCoef);
                                        const cap = isInhibited ? null : calculateCapacity(totalGreen, vUtile).value;
                                        setHoveredGroupSaturated(cap != null && cap > 100);
                                    }
                                }}
                                onMouseLeave={() => { setHoveredGroupId && setHoveredGroupId(null); setHoveredGroupSaturated && setHoveredGroupSaturated(false); }}
                            >
                                <td className="col-id">{g.id}</td>
                                <td className="col-name-readonly">{g.name}</td>

                                {/* Coef Voie (shared across all datasets) */}
                                {(() => {
                                    const totalGreen = getTotalGreenTime(g, vertDe(g));
                                    const numericVol = parseTrafficVol(trafficData.trafficVol);
                                    const vUtile = isInhibited ? null : calculateVUtile(numericVol, g.laneCoef);
                                    const capacity = isInhibited ? { value: null, display: '' } : calculateCapacity(totalGreen, vUtile);
                                    return (
                                        <td
                                            onMouseEnter={() => setHoveredVUtile && vUtile && setHoveredVUtile({ groupId: g.id, vUtile, capacityValue: capacity.value })}
                                            onMouseLeave={() => setHoveredVUtile && setHoveredVUtile(null)}
                                        >
                                            {readOnly ? (
                                                <span className="valeur-lecture-seule">{g.laneCoef || ''}</span>
                                            ) : (
                                                <input
                                                    type="number"
                                                    step="0.1"
                                                    className="input-trafic-num"
                                                    value={g.laneCoef || ''}
                                                    onFocus={(e) => e.target.select()}
                                                    onChange={(e) => handleSharedChange(g.id, 'laneCoef', parseFloat(e.target.value) || 0)}
                                                />
                                            )}
                                        </td>
                                    );
                                })()}
                                {/* Trafic (per dataset) */}
                                {(() => {
                                    const totalGreen = getTotalGreenTime(g, vertDe(g));
                                    const numericVol = parseTrafficVol(trafficData.trafficVol);
                                    const vUtile = isInhibited ? null : calculateVUtile(numericVol, g.laneCoef);
                                    const capacity = isInhibited ? { value: null, display: '' } : calculateCapacity(totalGreen, vUtile);
                                    return (
                                        <td
                                            onMouseEnter={() => setHoveredVUtile && vUtile && setHoveredVUtile({ groupId: g.id, vUtile, capacityValue: capacity.value })}
                                            onMouseLeave={() => setHoveredVUtile && setHoveredVUtile(null)}
                                        >
                                            <div
                                                className="trafic-input-wrapper"
                                                onMouseEnter={() => handleTrafficMouseEnter(g.id)}
                                                onMouseLeave={handleTrafficMouseLeave}
                                            >
                                                {readOnly ? (
                                                    <span className="valeur-lecture-seule">{numericVol || ''}</span>
                                                ) : (
                                                    <input
                                                        type="text"
                                                        className="input-trafic-num"
                                                        value={numericVol || ''}
                                                        onFocus={(e) => e.target.select()}
                                                        onChange={(e) => {
                                                            const val = e.target.value;
                                                            const coordinated = isCoordinated(trafficData.trafficVol);
                                                            const num = parseInt(val) || 0;
                                                            handleTrafficChange(g.id, coordinated ? num + 'c' : num);
                                                        }}
                                                        onKeyDown={(e) => handleTrafficKeyDown(e, g.id, trafficData.trafficVol)}
                                                    />
                                                )}
                                                {isCoordinated(trafficData.trafficVol) && (
                                                    <span className="trafic-coordinated-c">c</span>
                                                )}
                                                {/* Rien à saisir en lecture seule : la touche « c » n'y agit pas. */}
                                                {tooltipsEnabled && !readOnly && tooltipGroupId === g.id && (
                                                    <div className="trafic-custom-tooltip">
                                                        {t("Touche « c » : trafic coordonné (retard et file d'attente à 0) — « c » de nouveau pour l'annuler")}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                    );
                                })()}
                                {/* Vert Utile (calculé) */}
                                {(() => {
                                    const totalGreen = getTotalGreenTime(g, vertDe(g));
                                    const numericVol = parseTrafficVol(trafficData.trafficVol);
                                    const vUtile = isInhibited ? null : calculateVUtile(numericVol, g.laneCoef);
                                    const capacity = isInhibited ? { value: null, display: '' } : calculateCapacity(totalGreen, vUtile);
                                    return (
                                        <td
                                            className="col-calculated col-vutile"
                                            onMouseEnter={() => setHoveredVUtile && vUtile && setHoveredVUtile({ groupId: g.id, vUtile, capacityValue: capacity.value })}
                                            onMouseLeave={() => setHoveredVUtile && setHoveredVUtile(null)}
                                        >
                                            {vUtile ? `${Math.round(vUtile)}''` : ''}
                                        </td>
                                    );
                                })()}
                                {/* Capacité Utilisée (calculée: V.Utile / temps vert * 100) */}
                                {(() => {
                                    const totalGreen = getTotalGreenTime(g, vertDe(g));
                                    const numericVol = parseTrafficVol(trafficData.trafficVol);
                                    const vUtile = isInhibited ? null : calculateVUtile(numericVol, g.laneCoef);
                                    const capacity = isInhibited ? { value: null, display: '' } : calculateCapacity(totalGreen, vUtile);
                                    return (
                                        <td
                                            className={`col-calculated ${getCapacityColorClass(capacity.value)}`}
                                            onMouseEnter={() => setHoveredVUtile && vUtile && setHoveredVUtile({ groupId: g.id, vUtile, capacityValue: capacity.value })}
                                            onMouseLeave={() => setHoveredVUtile && setHoveredVUtile(null)}
                                        >
                                            {capacity.display}
                                        </td>
                                    );
                                })()}
                                {/* Retard (calculé) = (cycle - vert)² / (2 * cycle * (1 - trafic / (1800 * coef))) */}
                                {/* Ou si action "Début de bande passante" avec actGf1 = groupe : max(0, début_vert - fin_action) */}
                                {/* Si trafic coordonné (suffixe 'c'), retard = 0 */}
                                {(() => {
                                    const totalGreen = getTotalGreenTime(g, vertDe(g));
                                    const numericVol = parseTrafficVol(trafficData.trafficVol);
                                    const coordinated = isCoordinated(trafficData.trafficVol);
                                    const vUtile = isInhibited ? null : calculateVUtile(numericVol, g.laneCoef);
                                    const capacity = isInhibited ? { value: null, display: '' } : calculateCapacity(totalGreen, vUtile);
                                    const delay = isInhibited ? null : (coordinated && numericVol ? 0 : calculateDelay(totalGreen, numericVol, g.laneCoef, g.id, decalageDe(g)));
                                    return (
                                        <td
                                            className="col-calculated"
                                            onMouseEnter={() => setHoveredVUtile && vUtile && setHoveredVUtile({ groupId: g.id, vUtile, capacityValue: capacity.value })}
                                            onMouseLeave={() => setHoveredVUtile && setHoveredVUtile(null)}
                                        >
                                            {delay !== null ? `${delay}''` : ''}
                                        </td>
                                    );
                                })()}
                                {/* File d'attente (calculé) = (Trafic * (cycle - vert) / (3600 / Coef)) * 6 */}
                                {/* Ou si action "Début de bande passante" avec actGf1 = groupe : max(0, début_vert - fin_action) */}
                                {/* Si trafic coordonné (suffixe 'c'), file d'attente = 0 */}
                                {(() => {
                                    const totalGreen = getTotalGreenTime(g, vertDe(g));
                                    const numericVol = parseTrafficVol(trafficData.trafficVol);
                                    const coordinated = isCoordinated(trafficData.trafficVol);
                                    const vUtile = isInhibited ? null : calculateVUtile(numericVol, g.laneCoef);
                                    const capacity = isInhibited ? { value: null, display: '' } : calculateCapacity(totalGreen, vUtile);
                                    const queue = isInhibited ? null : (coordinated && numericVol ? 0 : calculateQueue(totalGreen, numericVol, g.laneCoef, g.id, decalageDe(g)));
                                    return (
                                        <td
                                            className="col-calculated"
                                            onMouseEnter={() => setHoveredVUtile && vUtile && setHoveredVUtile({ groupId: g.id, vUtile, capacityValue: capacity.value })}
                                            onMouseLeave={() => setHoveredVUtile && setHoveredVUtile(null)}
                                        >
                                            {queue !== null ? `${queue}m` : ''}
                                        </td>
                                    );
                                })()}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            </div>
        </div>
    </ZoneVerrouSaisie>);
};

export default TrafficTable;
