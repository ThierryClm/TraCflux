import React, { useState } from 'react';
import Modal from './Modal';
import type { PlanDeFeu } from '../types/projet';
import './ExportPfModal.css';
import { selon, t } from '../i18n';

interface CopyMatrixModalProps {
    pfTabs?: PlanDeFeu[];
    activePFId: number;
    onCopy: (sourceId: number) => void;
    onClose: () => void;
    /** Case « Matrice » de Mise en page → Infobulles. */
    tooltipsEnabled?: boolean;
}

/**
 * Modale « Copier la matrice depuis… » : choisir le plan de feux SOURCE dont la
 * matrice d'interverts sera copiée dans le plan de feux actif. Le PF actif est
 * exclu de la liste (copier depuis soi-même n'a pas de sens).
 *
 * - pfTabs : plans de feux du projet ({ id, name, readOnly }).
 * - activePFId : PF actif (destination), exclu des sources.
 * - onCopy(sourceId) : lance la copie.
 * - onClose() : annule.
 */
const CopyMatrixModal = ({ pfTabs = [], activePFId, onCopy, onClose, tooltipsEnabled = true }: CopyMatrixModalProps) => {
    const sources = pfTabs.filter(p => p.id !== activePFId);
    const [sourceId, setSourceId] = useState(sources[0]?.id ?? null);
    const activeName = pfTabs.find(p => p.id === activePFId)?.name || t('actif');

    return (
        <Modal isOpen onClose={onClose} title={t('Copier la matrice depuis…')} className="export-pf-modal">
            <p className="export-pf-hint">
                {selon(
                    <>Copier la <strong>matrice d'interverts</strong> d'un autre plan de feux dans «&nbsp;{activeName}&nbsp;» (plan actif). Sa matrice actuelle sera remplacée.</>,
                    <>Copy the <strong>intergreen matrix</strong> of another signal plan into “{activeName}” (active plan). Its current matrix will be replaced.</>
                )}
            </p>

            <ul className="export-pf-list">
                {sources.map(p => (
                    <li key={p.id}>
                        <label>
                            <input
                                type="radio"
                                name="copy-matrix-source"
                                checked={sourceId === p.id}
                                onChange={() => setSourceId(p.id)}
                            />
                            <span>{p.name || `PF${p.id}`}</span>
                            {p.readOnly && <span className="pf-tab-lock" title={tooltipsEnabled ? t('Plan importé, en lecture seule') : undefined}>🔒</span>}
                        </label>
                    </li>
                ))}
            </ul>

            <div className="modal-actions">
                <button className="modal-btn modal-btn-secondary" onClick={onClose}>{t('Annuler')}</button>
                <button
                    className="modal-btn modal-btn-primary"
                    disabled={sourceId == null}
                    onClick={() => onCopy(sourceId)}
                >
                    {t('Copier')}
                </button>
            </div>
        </Modal>
    );
};

export default CopyMatrixModal;
