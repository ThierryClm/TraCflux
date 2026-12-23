import Modal from '../Modal';
import MicroVariablesDialog from '../MicroVariablesDialog';
import HelpContent from '../HelpContentDiffere';
import { APP_VERSION, APP_NAME, APP_DESCRIPTION } from '../../version';
import {
    buildDiagnosticReport,
    downloadDiagnosticReport,
    buildErrorJournal,
    buildDiagnosticJSON,
    downloadDiagnosticJSON,
} from '../../utils/diagnostics';
import { getInterceptedEntries, clearInterceptedEntries } from '../../utils/errorInterceptor';
import { toast } from '../../utils/toast';
import { t, selon } from '../../i18n';
import type { Dispatch, SetStateAction } from 'react';
import type { ActionMicro, Groupe, Matrice, PlanDeFeu } from '../../types/projet';
import ReglementationAppliquee from '../ReglementationAppliquee';

interface SupportDialogsModel {
    aboutModal: boolean;
    actionData: ActionMicro[];
    activePFId: number;
    activePfReadOnly: boolean;
    conflictMatrix: Matrice;
    cycleLength: number;
    diagnosticIncludeProject: boolean;
    diagnosticMaskNames: boolean;
    diagnosticModal: boolean;
    diagnosticRefresh: number;
    dossierReadOnly: boolean;
    groups: Groupe[];
    helpAnchor: string | null;
    helpModal: boolean;
    imageNaturalDims: { width: number; height: number } | null;
    intersectionImage: string | null;
    intersectionName: string;
    matricesLocked: boolean;
    microVariablesModal: boolean;
    optionsModal: boolean;
    pfTabs: PlanDeFeu[];
    projectName: string | null;
    setAboutModal: (value: boolean) => void;
    setDiagnosticIncludeProject: (value: boolean) => void;
    setDiagnosticMaskNames: (value: boolean) => void;
    setDiagnosticModal: (value: boolean) => void;
    setDiagnosticRefresh: Dispatch<SetStateAction<number>>;
    setHelpModal: (value: boolean) => void;
    setMicroVariablesModal: (value: boolean) => void;
    setOptionsModal: (value: boolean) => void;
    tip: (label: string) => string | undefined | undefined;
    tooltipPrefs: { main?: boolean; micro?: boolean };
}

interface SupportDialogsProps {
    model: SupportDialogsModel;
}


export default function SupportDialogs({ model }: SupportDialogsProps) {
    const {
        aboutModal, actionData, activePFId, activePfReadOnly, conflictMatrix,
        cycleLength, diagnosticIncludeProject, diagnosticMaskNames, diagnosticModal, diagnosticRefresh,
        dossierReadOnly, groups, helpAnchor, helpModal, imageNaturalDims,
        intersectionImage, intersectionName, matricesLocked, microVariablesModal, optionsModal,
        pfTabs, projectName, setAboutModal, setDiagnosticIncludeProject, setDiagnosticMaskNames,
        setDiagnosticModal, setDiagnosticRefresh, setHelpModal, setMicroVariablesModal, setOptionsModal,
        tip, tooltipPrefs,
    } = model;
    return (
        <>
            {/* Fenêtre « Variables Priorité Bus » (référence éditable, persistée) */}
            <MicroVariablesDialog
                isOpen={microVariablesModal}
                onClose={() => setMicroVariablesModal(false)}
                tooltipsEnabled={tooltipPrefs.micro}
            />

            {/* Modal Options - Légende des actions */}
            <Modal isOpen={optionsModal} onClose={() => setOptionsModal(false)} title={t('Options - Légende des actions')}>
                <div className="legend-container">
                    <div className="legend-item">
                        <div className="legend-preview legend-adaptatif"></div>
                        <span>{t('Adaptatif vertical')}</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-escamotage"></div>
                        <span>{t('Escamotage de phase')}</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-ouverture"></div>
                        <span>{t('Ouverture anticipée')}</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-fermeture"></div>
                        <span>{t('Fermeture anticipée')}</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-signa">
                            <div className="legend-signa-orange"></div>
                            <div className="legend-signa-blue"></div>
                        </div>
                        <span>{t('Signal aide conduite')}</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-bande-debut"></div>
                        <span>{t('Début de bande passante')}</span>
                    </div>
                    <div className="legend-item">
                        <div className="legend-preview legend-bande-fin"></div>
                        <span>{t('Fin de bande passante')}</span>
                    </div>
                </div>
                <div className="modal-actions" style={{ marginTop: '20px' }}>
                    <button className="modal-btn modal-btn-primary" onClick={() => setOptionsModal(false)}>
                        {t('Fermer')}
                    </button>
                </div>
            </Modal>

            {/* Modal Aide en ligne */}
            <Modal isOpen={helpModal} onClose={() => setHelpModal(false)} title={t('Aide - TraCflux')} className="modal-wide">
                <HelpContent initialAnchor={helpAnchor} tooltipsEnabled={tooltipPrefs.main} onFermer={() => setHelpModal(false)} />
            </Modal>

            {/* Comparateur de capacité : rendu dans une fenêtre détachée
                (usePopupWindow ci-dessus), non modale et déplaçable. */}

            {/* Modal À propos */}
            <Modal isOpen={aboutModal} onClose={() => setAboutModal(false)} title={t('À propos — {nom}', { nom: APP_NAME })} className="modal-apropos">
                <div style={{ padding: '2px 4px', textAlign: 'center', position: 'relative' }}>
                    <img
                        src="./logo.svg"
                        alt=""
                        style={{
                            position: 'absolute',
                            top: '0',
                            right: '8px',
                            width: '80px',
                            height: '80px',
                            userSelect: 'none',
                            pointerEvents: 'none'
                        }}
                    />
                    <div style={{ fontSize: '1.4em', fontWeight: 'bold', color: '#4ecdc4', marginBottom: '4px' }}>
                        {APP_NAME}
                    </div>
                    <div style={{ fontSize: '1.1em', color: '#aaa', marginBottom: '4px' }}>
                        {t('Version {version}', { version: APP_VERSION })}
                    </div>
                    <div style={{ fontSize: '0.9em', color: '#888' }}>
                        {APP_DESCRIPTION}
                    </div>
                    <hr style={{ border: 'none', borderTop: '1px solid #444', margin: '10px 0' }} />
                    <div style={{ fontSize: '0.85em', color: '#888', lineHeight: '1.6' }}>
                        <div>
                            {selon(
                                <>Développée en <strong>TypeScript</strong> avec <strong>React</strong> et <strong>Vite</strong> · application web installable (PWA)</>,
                                <>Built in <strong>TypeScript</strong> with <strong>React</strong> and <strong>Vite</strong> · installable web app (PWA)</>,
                            )}
                        </div>
                        <div style={{ marginTop: '4px' }}>© 2026 Thierry Colmon</div>
                        <div style={{ marginTop: '4px' }}>
                            {t('Licence')}{' '}
                            <a
                                href="https://www.gnu.org/licenses/agpl-3.0.html"
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: '#4ecdc4' }}
                            >
                                GNU AGPL v3
                            </a>
                            {' '}· {t('Code source :')}{' '}
                            <a
                                href="https://github.com/ThierryClm/TraCflux"
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: '#4ecdc4' }}
                            >
                                github.com/ThierryClm/TraCflux
                            </a>
                        </div>
                        <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #444' }}>
                            <strong style={{ color: '#aaa' }}>{t('Confidentialité')}</strong>
                            <div style={{ marginTop: '4px' }}>
                                {t('Les données de vos projets restent sur votre ordinateur et ne sont jamais envoyées par la mesure d’audience. Sur tracflux.com uniquement, une mesure agrégée des ouvertures, des performances et des sources de visite est réalisée avec Cloudflare Web Analytics, sans cookie ni identifiant persistant. Elle est désactivée lorsque le navigateur active Do Not Track ou Global Privacy Control.')}
                            </div>
                        </div>
                        <ReglementationAppliquee />
                    </div>
                </div>
            </Modal>

            {/* Modal Rapport de diagnostic */}
            <Modal isOpen={diagnosticModal} onClose={() => setDiagnosticModal(false)} title={t('Rapport de diagnostic')} className="modal-wide">
                {(() => {
                    // diagnosticRefresh is read here so the modal re-renders when the journal is cleared
                    void diagnosticRefresh;
                    const report = buildDiagnosticReport({
                        intersectionName,
                        projectName,
                        groups,
                        pfTabs,
                        activePFId,
                        cycleLength,
                        actionData,
                        conflictMatrix,
                        intersectionImage,
                        imageNaturalDims,
                        dossierReadOnly,
                        activePfReadOnly,
                        matricesLocked,
                        includeProject: diagnosticIncludeProject,
                        maskNames: diagnosticMaskNames
                    });
                    const journalEntries = getInterceptedEntries();
                    const journalCount = journalEntries.length;
                    const hasErrors = journalEntries.some(e => e.type === 'error' || e.type === 'runtime' || e.type === 'promise');
                    return (
                        <div style={{ padding: '8px 4px' }}>
                            <div style={{ fontSize: '0.9em', color: '#aaa', marginBottom: '12px' }}>
                                {selon(<>Ce rapport contient des informations techniques utiles pour signaler un bug.
                                Aucune donnée n'est envoyée — le contenu reste sur votre poste. Vous pouvez le
                                copier dans le presse-papiers ou le télécharger comme fichier texte.
                                {' '}<strong>Une issue GitHub est publique</strong> : les noms de projet
                                et de carrefour sont masqués par défaut, car ils désignent une commune
                                et des rues réelles.</>, <>This report contains technical information useful for reporting a bug.
                                No data is sent — the content stays on your computer. You can copy it to the
                                clipboard or download it as a text file.
                                {' '}<strong>A GitHub issue is public</strong>: project and intersection
                                names are masked by default, as they identify a real town and real streets.</>)}
                            </div>
                            <div style={{
                                fontSize: '0.85em',
                                marginBottom: '10px',
                                padding: '6px 10px',
                                background: hasErrors ? '#3a2020' : journalCount > 0 ? '#3a3320' : '#203a20',
                                border: `1px solid ${hasErrors ? '#8a4a4a' : journalCount > 0 ? '#8a8a4a' : '#4a8a4a'}`,
                                borderRadius: '4px',
                                color: '#e0e0e0'
                            }}>
                                {selon(<>Journal d'erreurs : <strong>{journalCount}</strong> entrée(s) interceptée(s) depuis l'ouverture de l'application.</>, <>Error log: <strong>{journalCount}</strong> entry(ies) captured since the application was opened.</>)}
                            </div>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', cursor: 'pointer' }}>
                                <input
                                    type="checkbox"
                                    checked={diagnosticIncludeProject}
                                    onChange={(e) => setDiagnosticIncludeProject(e.target.checked)}
                                />
                                {t('Inclure le projet en cours (données détaillées — ne pas partager si sensibles)')}
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', cursor: 'pointer' }}>
                                <input
                                    type="checkbox"
                                    checked={diagnosticMaskNames}
                                    onChange={(e) => setDiagnosticMaskNames(e.target.checked)}
                                />
                                {t('Masquer les noms de projet et de carrefour (recommandé pour une issue publique)')}
                            </label>
                            <textarea
                                readOnly
                                value={report}
                                style={{
                                    width: '100%',
                                    height: '360px',
                                    fontFamily: 'monospace',
                                    fontSize: '12px',
                                    background: '#1a1a2e',
                                    color: '#e0e0e0',
                                    border: '1px solid #444',
                                    borderRadius: '4px',
                                    padding: '8px',
                                    resize: 'vertical'
                                }}
                            />
                            <div className="modal-actions" style={{ marginTop: '12px', display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                <button
                                    className="modal-btn modal-btn-secondary"
                                    onClick={() => setDiagnosticModal(false)}
                                >
                                    {t('Fermer')}
                                </button>
                                <button
                                    className="modal-btn modal-btn-secondary"
                                    disabled={journalCount === 0}
                                    title={tip(journalCount === 0 ? t('Aucune entrée à copier') : t('Copier uniquement le journal d\'erreurs'))}
                                    onClick={async () => {
                                        try {
                                            await navigator.clipboard.writeText(buildErrorJournal());
                                            toast.success(journalCount > 1 ? t('Journal copié ({n} entrées)', { n: journalCount }) : t('Journal copié ({n} entrée)', { n: journalCount }));
                                        } catch (e) {
                                            toast.error(t('Copie impossible : {erreur}', { erreur: e.message }));
                                        }
                                    }}
                                >
                                    {t('Copier le journal ({n})', { n: journalCount })}
                                </button>
                                <button
                                    className="modal-btn modal-btn-secondary"
                                    disabled={journalCount === 0}
                                    title={tip(journalCount === 0 ? t('Journal déjà vide') : t('Vider le journal — utile pour repartir propre avant de reproduire un bug'))}
                                    onClick={() => {
                                        const n = journalCount;
                                        clearInterceptedEntries();
                                        setDiagnosticRefresh(v => v + 1);
                                        toast.success(n > 1 ? t('Journal vidé ({n} entrées supprimées)', { n }) : t('Journal vidé ({n} entrée supprimée)', { n }));
                                    }}
                                >
                                    {t('Vider le journal')}
                                </button>
                                <button
                                    className="modal-btn modal-btn-primary"
                                    onClick={async () => {
                                        try {
                                            await navigator.clipboard.writeText(report);
                                            toast.success(t('Rapport copié dans le presse-papiers'));
                                        } catch (e) {
                                            toast.error(t('Copie impossible : {erreur}', { erreur: e.message }));
                                        }
                                    }}
                                >
                                    {t('Copier le rapport')}
                                </button>
                                <button
                                    className="modal-btn modal-btn-primary"
                                    onClick={() => {
                                        downloadDiagnosticReport(report, 'diagnostic');
                                        toast.success(t('Rapport téléchargé (.txt)'));
                                    }}
                                >
                                    {t('Télécharger .txt')}
                                </button>
                                <button
                                    className="modal-btn modal-btn-primary"
                                    title={tip(t('Version structurée (JSON) — plus facile à parser ou analyser'))}
                                    onClick={() => {
                                        const obj = buildDiagnosticJSON({
                                            intersectionName,
                                            projectName,
                                            groups,
                                            pfTabs,
                                            activePFId,
                                            cycleLength,
                                            actionData,
                                            conflictMatrix,
                                            intersectionImage,
                                            imageNaturalDims,
                                            dossierReadOnly,
                                            activePfReadOnly,
                                            matricesLocked,
                                            includeProject: diagnosticIncludeProject,
                                            maskNames: diagnosticMaskNames
                                        });
                                        downloadDiagnosticJSON(obj, 'diagnostic');
                                        toast.success(t('Rapport téléchargé (.json)'));
                                    }}
                                >
                                    {t('Télécharger .json')}
                                </button>
                            </div>
                        </div>
                    );
                })()}
            </Modal>


        </>
    );
}
