import CreateGreenWaveDialog, { type CreatedIntersection, type ProjectSource } from '../CreateGreenWaveDialog';
import GreenWaveViewer, { type ViewerIntersection } from '../GreenWaveViewer';
import { t } from '../../i18n';

interface SavedGreenWave {
    name: string;
    intersections?: unknown[];
    speedUp?: number;
    speed?: number;
    savedAt?: string | number | null;
}

interface OpenGreenWaveDialogModel {
    isOpen: boolean;
    onClose: () => void;
    savedGreenWaves: SavedGreenWave[];
    selectedName: string | null;
    onSelect: (name: string) => void;
    onOpen: (name: string | null) => void;
    onDelete: (name: string) => void;
    formatDate: (value: string | number) => string;
}

interface CreateGreenWaveDialogModel {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (intersections: CreatedIntersection[]) => void;
    getAllSaves: () => Array<{ name: string }>;
    loadProjectData: (name: string) => ProjectSource | null;
}

interface GreenWaveViewerModel {
    isOpen: boolean;
    onClose: () => void;
    intersections: ViewerIntersection[] | null;
    folderName?: string;
}

interface GreenWaveDialogsProps {
    openDialog: OpenGreenWaveDialogModel;
    createDialog: CreateGreenWaveDialogModel;
    viewer: GreenWaveViewerModel;
    tip: (label: string) => string | undefined;
}

function OpenGreenWaveDialog({
    dialog,
    tip,
}: Pick<GreenWaveDialogsProps, 'tip'> & { dialog: OpenGreenWaveDialogModel }) {
    if (!dialog.isOpen) return null;

    return (
        <div className="modal-overlay" onClick={dialog.onClose}>
            <div className="modal-content open-greenwave-modal" onClick={(event) => event.stopPropagation()}>
                <div className="modal-header">
                    <h3>{t('Ouvrir une onde verte')}</h3>
                    <button className="modal-close" onClick={dialog.onClose} aria-label={t('Fermer la fenêtre')}>×</button>
                </div>
                <div className="modal-body">
                    {dialog.savedGreenWaves.length > 0 ? (
                        <div className="project-list">
                            {dialog.savedGreenWaves.map((greenWave) => (
                                <div
                                    key={greenWave.name}
                                    className={`project-item ${dialog.selectedName === greenWave.name ? 'selected' : ''}`}
                                    onClick={() => dialog.onSelect(greenWave.name)}
                                    onDoubleClick={() => dialog.onOpen(greenWave.name)}
                                >
                                    <div className="project-icon green-wave-icon"></div>
                                    <div className="project-info">
                                        <span className="project-name">{greenWave.name}</span>
                                        <span className="project-details">
                                            {t('{n} carrefours • {vitesse} km/h', { n: greenWave.intersections?.length || 0, vitesse: greenWave.speedUp || greenWave.speed || 50 })}
                                            {greenWave.savedAt && ` • ${dialog.formatDate(greenWave.savedAt)}`}
                                        </span>
                                    </div>
                                    <button
                                        className="btn-delete-item"
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            dialog.onDelete(greenWave.name);
                                        }}
                                        title={tip(t('Supprimer'))}
                                        aria-label={t('Supprimer {nom}', { nom: greenWave.name })}
                                    >
                                        ×
                                    </button>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="no-projects">{t('Aucune onde verte sauvegardée.')}</p>
                    )}
                </div>
                <div className="modal-footer">
                    <button className="btn-cancel" onClick={dialog.onClose}>{t('Annuler')}</button>
                    <button className="btn-confirm" onClick={() => dialog.onOpen(dialog.selectedName)} disabled={!dialog.selectedName}>{t('Ouvrir')}</button>
                </div>
            </div>
        </div>
    );
}

export default function GreenWaveDialogs({ openDialog, createDialog, viewer, tip }: GreenWaveDialogsProps) {
    return (
        <>
            <OpenGreenWaveDialog dialog={openDialog} tip={tip} />
            <CreateGreenWaveDialog
                isOpen={createDialog.isOpen}
                onClose={createDialog.onClose}
                onConfirm={createDialog.onConfirm}
                getAllSaves={createDialog.getAllSaves}
                loadProjectData={createDialog.loadProjectData}
            />
            <GreenWaveViewer
                isOpen={viewer.isOpen}
                onClose={viewer.onClose}
                intersections={viewer.intersections}
                folderName={viewer.folderName}
            />
        </>
    );
}
