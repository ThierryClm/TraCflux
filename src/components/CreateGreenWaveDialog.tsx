import React, { useState, useEffect, useRef } from 'react';
import { useAlert, useConfirm } from './ConfirmProvider';
import { safeShowOpenFilePicker } from '../utils/filePicker';
import { validateProject } from '../utils/projectValidator';
import type { ActionMicro, Groupe } from '../types/projet';
import type { GreenWavePf, GreenWaveProjectSource } from '../types/greenWave';
import './CreateGreenWaveDialog.css';
import { t } from '../i18n';

type PfSource = GreenWavePf;

/** Champs d'un dossier TraCflux utiles à la création de l'onde verte. */
export type ProjectSource = GreenWaveProjectSource;

/** Carrefour en cours de saisie dans la fenêtre de création. */
interface DraftIntersection {
    id: number;
    projectName: string;
    intersectionName?: string;
    /** Distance M (GF montant), en mètres. */
    distance: number;
    /** Distance D (GF descendant), en mètres ; vide tant qu'elle n'est pas saisie. */
    distanceD: number | '';
    groups: Groupe[];
    cycleLength: number;
    /** GF montant. */
    selectedGroup1: number;
    /** GF descendant. */
    selectedGroup2: number;
    pfTabs: PfSource[];
    selectedPfId: number;
    actionData: ActionMicro[];
}

/** Carrefour transmis à l'onde verte : GF et distances remis dans la convention de GreenWavePage. */
export type CreatedIntersection = DraftIntersection & { distanceG2: number };

type DraftNumberField = 'distance' | 'distanceD' | 'selectedGroup1' | 'selectedGroup2';

interface CreateGreenWaveDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (intersections: CreatedIntersection[]) => void;
    getAllSaves: () => Array<{ name: string }>;
    loadProjectData: (name: string) => ProjectSource | null;
}

const CreateGreenWaveDialog = ({ isOpen, onClose, onConfirm, getAllSaves, loadProjectData }: CreateGreenWaveDialogProps) => {
    const showAlert = useAlert();
    const askConfirm = useConfirm();
    const [intersections, setIntersections] = useState<DraftIntersection[]>([]);
    const [availableProjects, setAvailableProjects] = useState<Array<{ name: string }>>([]);
    const [selectedProject, setSelectedProject] = useState('');

    // Ref pour ne réinitialiser que sur la transition fermé→ouvert. Sans ça,
    // tout re-render du parent qui change la référence de getAllSaves (ex.
    // quand askConfirm fait re-render App via le ConfirmProvider) ré-exécute
    // l'effet et écrase les carrefours déjà ajoutés.
    const wasOpenRef = useRef(false);
    useEffect(() => {
        if (isOpen && !wasOpenRef.current) {
            setIntersections([]);
            setSelectedProject('');
            setAvailableProjects(getAllSaves());
        }
        wasOpenRef.current = isOpen;
    }, [isOpen, getAllSaves]);

    // Helper : construit et ajoute une intersection à partir des données déjà
    // parsées d'un projet. Utilisé à la fois par handleCachePick (depuis le
    // dropdown localStorage) et handleBrowseFile (depuis un .json sur disque).
    // Distances par défaut basées sur l'index : Distance M = N × 200, Distance D
    // = N × 200 + 20 (ébauche régulière, ajustée ensuite dans la vue principale).
    const addIntersectionFromData = (projectName: string, projectData: ProjectSource) => {
        // Get pfTabs (plans de feu) from project
        // Note: pfTabs stores actions under the key 'data', not 'actions'
        const pfTabs: PfSource[] = projectData.pfTabs || [{ id: 1, name: 'PF1', data: projectData.actionData || [] }];
        const selectedPfId = pfTabs[0]?.id || 1;
        const selectedPf = pfTabs.find(pf => pf.id === selectedPfId);

        const indexBasedM = intersections.length * 200;

        const newIntersection: DraftIntersection = {
            id: Date.now(),
            projectName: projectName,
            intersectionName: projectData.intersectionName || undefined,
            distance: indexBasedM,
            distanceD: indexBasedM + 20,
            groups: projectData.groups || [],
            cycleLength: projectData.cycleLength || 100,
            selectedGroup1: projectData.groups?.[0]?.id || 1,
            selectedGroup2: projectData.groups?.[1]?.id || 2,
            pfTabs: pfTabs,
            selectedPfId: selectedPfId,
            actionData: selectedPf?.data || []
        };

        setIntersections([...intersections, newIntersection]);
    };

    // Ajout depuis le dropdown « Depuis le cache… » : déclenche immédiatement
    // l'ajout du carrefour sélectionné, puis remet le dropdown sur son
    // placeholder pour permettre d'enchaîner. La suppression d'un ajout
    // erroné se fait via la croix rouge de la ligne correspondante.
    const handleCachePick = (name: string) => {
        if (!name) return;
        const projectData = loadProjectData(name);
        if (projectData) {
            addIntersectionFromData(name, projectData);
        }
        setSelectedProject('');
    };

    // Parcourir le disque pour ajouter un projet absent du cache localStorage
    // (typiquement : projets vivant sur SharePoint, dossier réseau, USB…).
    // Le projet est mis en cache pour que la synchronisation onde verte
    // fonctionne ensuite normalement.
    const handleBrowseFile = async () => {
        try {
            const [fileHandle] = await safeShowOpenFilePicker({
                types: [{
                    description: t('Projet TraCflux (.json)'),
                    accept: { 'application/json': ['.json'] }
                }],
                multiple: false
            });
            const file = await fileHandle.getFile();
            const text = await file.text();

            if (!text || text.trim() === '') {
                showAlert({ title: t('Fichier vide'), message: t('Le fichier sélectionné est vide.') });
                return;
            }

            let projectData: ProjectSource;
            try {
                projectData = JSON.parse(text);
            } catch {
                showAlert({ title: t('JSON invalide'), message: t('Le fichier sélectionné ne contient pas un JSON valide.') });
                return;
            }

            const validation = validateProject(projectData);
            if (!validation.ok) {
                showAlert({ title: t('Projet non reconnu'), message: validation.error });
                return;
            }

            // Nom du projet : champ JSON `projectName` ou `intersectionName`, sinon nom de fichier.
            const fileName = fileHandle.name.replace(/\.json$/i, '');
            const projectName = projectData.projectName || projectData.intersectionName || fileName;
            const storageKey = `traffic_project_${projectName}`;

            // Confirmation si une entrée du même nom existe déjà en cache.
            const existing = localStorage.getItem(storageKey);
            if (existing) {
                const ok = await askConfirm({
                    title: t('Projet déjà en cache'),
                    message: t('Un projet « {projet} » existe déjà dans le cache local.\n\nLe remplacer par celui chargé depuis « {fichier} » ?\n\nLes éventuelles modifications locales non sauvegardées seront perdues.', { projet: projectName, fichier: fileHandle.name }),
                    confirmLabel: t('Remplacer'),
                    danger: true
                });
                if (!ok) return;
            }

            // Mise en cache localStorage + mise à jour de l'ordre (plus récent en tête).
            try {
                localStorage.setItem(storageKey, text);
                const orderRaw = localStorage.getItem('traffic_project_order');
                let order: string[] = orderRaw ? JSON.parse(orderRaw) : [];
                order = order.filter(n => n !== projectName);
                order.unshift(projectName);
                localStorage.setItem('traffic_project_order', JSON.stringify(order));
            } catch (storageErr) {
                showAlert({ title: t('Stockage insuffisant'), message: t("Impossible d'ajouter ce projet au cache local : {message}", { message: storageErr.message }) });
                return;
            }

            // Rafraîchit le dropdown et ajoute directement comme nouveau carrefour.
            setAvailableProjects(getAllSaves());
            addIntersectionFromData(projectName, projectData);
        } catch (e) {
            if (e.name !== 'AbortError') {
                console.error('Erreur Parcourir:', e);
                showAlert({ title: t('Erreur'), message: t('Erreur lors de la lecture du fichier : {message}', { message: e.message }) });
            }
        }
    };

    const removeIntersection = (id: number) => {
        setIntersections(intersections.filter(i => i.id !== id));
    };

    const updateIntersection = (id: number, field: DraftNumberField, value: number) => {
        setIntersections(intersections.map(i =>
            i.id === id ? { ...i, [field]: value } : i
        ));
    };

    // Auto-fill Distance D when Distance M is validated (onBlur)
    const handleDistanceMBlur = (id: number) => {
        setIntersections(intersections.map(i => {
            if (i.id !== id) return i;

            // If Distance D is empty, set it to Distance M + 20
            if (i.distanceD === undefined || i.distanceD === '' || i.distanceD === 0) {
                return { ...i, distanceD: i.distance + 20 };
            }

            return i;
        }));
    };

    const updateSelectedPf = (id: number, pfId: number) => {
        setIntersections(intersections.map(i => {
            if (i.id === id) {
                const selectedPf = i.pfTabs.find(pf => pf.id === pfId);
                return {
                    ...i,
                    selectedPfId: pfId,
                    actionData: selectedPf?.data || []
                };
            }
            return i;
        }));
    };

    const handleConfirm = () => {
        if (intersections.length < 2) {
            showAlert({ title: t('Carrefours insuffisants'), message: t('Veuillez ajouter au moins 2 carrefours.') });
            return;
        }
        // Map and sort intersections by distance (descending)
        // In CreateGreenWaveDialog: selectedGroup1 = GF montant, selectedGroup2 = GF descendant
        // In GreenWavePage: selectedGroup2 = GF montant (distanceG2), selectedGroup1 = GF descendant (distance)
        const mappedIntersections = intersections.map((i): CreatedIntersection => ({
            ...i,
            // Swap group selections for GreenWavePage compatibility
            selectedGroup2: i.selectedGroup1, // GF montant -> selectedGroup2
            selectedGroup1: i.selectedGroup2, // GF descendant -> selectedGroup1
            // Map distances
            distanceG2: i.distance,           // Distance M -> distanceG2 (for GF montant)
            distance: i.distanceD || i.distance // Distance D -> distance (for GF descendant)
        }));
        const sortedIntersections = mappedIntersections.sort((a, b) => b.distance - a.distance);
        onConfirm(sortedIntersections);
    };

    if (!isOpen) return null;

    return (
        <div className="dialog-overlay">
            <div className="dialog-container green-wave-dialog">
                <div className="dialog-header">
                    <h2>{t('Créer une onde verte')}</h2>
                    <button className="dialog-close" onClick={onClose}>×</button>
                </div>

                <div className="dialog-content">
                    <div className="add-project-section">
                        <label>{t('Ajouter un carrefour : (en commençant par le carrefour sud, origine 0)')}</label>
                        <div className="add-project-row">
                            <select
                                value={selectedProject}
                                onChange={(e) => handleCachePick(e.target.value)}
                                title={t('Ajouter un projet déjà présent dans le cache local')}
                                style={{ background: 'transparent', border: '1px solid #4CAF50', color: '#4CAF50' }}
                            >
                                <option value="">{t('Depuis le cache…')}</option>
                                {availableProjects.map(project => (
                                    <option key={project.name} value={project.name}>{project.name}</option>
                                ))}
                            </select>
                            <button
                                className="btn-add"
                                onClick={handleBrowseFile}
                                title={t('Sélectionner un projet TraCflux (.json) sur le disque ou un réseau partagé')}
                                style={{ background: 'transparent', border: '1px solid #4CAF50', color: '#4CAF50' }}
                            >
                                {t('Parcourir…')}
                            </button>
                        </div>
                    </div>

                    {intersections.length > 0 && (
                        <div className="intersections-list">
                            <div className="intersections-header">
                                <span className="col-order">#</span>
                                <span className="col-name">{t('Carrefour')}</span>
                                <span className="col-pf">{t('Plan de feu')}</span>
                                <span className="col-distance" title={t('en mètres')}>{t('Distance M')}</span>
                                <span className="col-group">{t('GF montant')}</span>
                                <span className="col-distance-d" title={t('en mètres')}>{t('Distance D')}</span>
                                <span className="col-group">{t('GF descendant')}</span>
                                <span className="col-actions">{t('Actions')}</span>
                            </div>
                            {[...intersections].sort((a, b) => b.distance - a.distance).map((intersection, index) => (
                                <div key={intersection.id} className="intersection-row">
                                    <span className="col-order">{index + 1}</span>
                                    <span className="col-name">{intersection.projectName}</span>
                                    <select
                                        className="col-pf"
                                        value={intersection.selectedPfId}
                                        onChange={(e) => updateSelectedPf(
                                            intersection.id,
                                            parseInt(e.target.value)
                                        )}
                                    >
                                        {intersection.pfTabs?.map(pf => (
                                            <option key={pf.id} value={pf.id}>
                                                {pf.name}
                                            </option>
                                        ))}
                                    </select>
                                    <input
                                        type="number"
                                        className="col-distance"
                                        value={intersection.distance}
                                        onChange={(e) => updateIntersection(
                                            intersection.id,
                                            'distance',
                                            parseInt(e.target.value) || 0
                                        )}
                                        onBlur={() => handleDistanceMBlur(intersection.id)}
                                        title={t('en mètres (valeurs négatives autorisées)')}
                                    />
                                    <select
                                        className="col-group"
                                        value={intersection.selectedGroup1}
                                        onChange={(e) => updateIntersection(
                                            intersection.id,
                                            'selectedGroup1',
                                            parseInt(e.target.value)
                                        )}
                                    >
                                        {intersection.groups.map(g => (
                                            <option key={g.id} value={g.id}>
                                                G{g.id} - {g.name}
                                            </option>
                                        ))}
                                    </select>
                                    <input
                                        type="number"
                                        className="col-distance-d"
                                        value={intersection.distanceD || ''}
                                        onChange={(e) => updateIntersection(
                                            intersection.id,
                                            'distanceD',
                                            parseInt(e.target.value) || 0
                                        )}
                                        title={t('en mètres (valeurs négatives autorisées)')}
                                    />
                                    <select
                                        className="col-group"
                                        value={intersection.selectedGroup2}
                                        onChange={(e) => updateIntersection(
                                            intersection.id,
                                            'selectedGroup2',
                                            parseInt(e.target.value)
                                        )}
                                    >
                                        {intersection.groups.map(g => (
                                            <option key={g.id} value={g.id}>
                                                G{g.id} - {g.name}
                                            </option>
                                        ))}
                                    </select>
                                    <div className="col-actions">
                                        <button
                                            className="btn-remove"
                                            onClick={() => removeIntersection(intersection.id)}
                                            title={t('Supprimer')}
                                        >
                                            ×
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {intersections.length === 0 && (
                        <p className="empty-message">
                            {t("Aucun carrefour ajouté. Sélectionnez des projets pour créer l'onde verte.")}
                        </p>
                    )}
                </div>

                <div className="dialog-footer">
                    <button className="btn-cancel" onClick={onClose}>
                        {t('Annuler')}
                    </button>
                    <button
                        className="btn-confirm"
                        onClick={handleConfirm}
                        disabled={intersections.length < 2}
                    >
                        {t("Créer l'onde verte")}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CreateGreenWaveDialog;
