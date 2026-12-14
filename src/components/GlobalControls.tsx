import type { Dispatch, SetStateAction } from 'react';
import type { Durees, Groupe } from '../types/projet';
import './Controls.css';
import { t } from '../i18n';

interface GlobalControlsProps {
    isPlaying: boolean;
    setIsPlaying: Dispatch<SetStateAction<boolean>>;
    reset: () => void;
    onEditGroup?: (group: Groupe) => void;
    selectedGroup: Groupe | null;
    updateGroupDuration: (groupId: number, phase: keyof Durees, value: string) => void;
    updateGroupOffset: (groupId: number, value: string) => void;
}

const GlobalControls = ({ isPlaying, setIsPlaying, reset, selectedGroup, updateGroupDuration, updateGroupOffset }: GlobalControlsProps) => {
    return (
        <div className="controls-panel">

            {/* Simulation Controls */}
            <div className="main-actions">
                <button
                    className={`btn-play ${isPlaying ? 'pause' : 'play'}`}
                    onClick={() => setIsPlaying(!isPlaying)}
                >
                    {isPlaying ? t('PAUSE') : t('DÉMARRER TOUT')}
                </button>
                <button className="btn-reset" onClick={reset}>
                    {t('RÉINITIALISER')}
                </button>
            </div>

            {/* Selected Group Editor */}
            {selectedGroup ? (
                <div className="group-editor">
                    <h3>{t('Édition Groupe {n}', { n: selectedGroup.id })}</h3>
                    <div className="durations-config">
                        <div className="input-group">
                            <label className="label-green">{t('Vert (s)')}</label>
                            <input
                                type="number"
                                value={selectedGroup.durations.green}
                                onChange={(e) => updateGroupDuration(selectedGroup.id, 'green', e.target.value)}
                            />
                        </div>
                        <div className="input-group">
                            <label className="label-orange">{t('Orange (s)')}</label>
                            <input
                                type="number"
                                value={selectedGroup.durations.orange}
                                onChange={(e) => updateGroupDuration(selectedGroup.id, 'orange', e.target.value)}
                            />
                        </div>
                        <div className="input-group">
                            <label className="label-red">{t('Rouge (s)')}</label>
                            <input
                                type="number"
                                value={selectedGroup.durations.red}
                                onChange={(e) => updateGroupDuration(selectedGroup.id, 'red', e.target.value)}
                            />
                        </div>
                        <div className="input-group">
                            <label className="label-offset">{t('Décalage (s)')}</label>
                            <input
                                type="number"
                                value={selectedGroup.offset}
                                onChange={(e) => updateGroupOffset(selectedGroup.id, e.target.value)}
                            />
                        </div>
                    </div>
                </div>
            ) : (
                <div className="select-hint">{t('Cliquez sur une ligne pour éditer un groupe')}</div>
            )}
        </div>
    );
};

export default GlobalControls;
