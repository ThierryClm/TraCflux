import { useMemo } from 'react';
import Modal from './Modal';
import type { ActionMicro, FlecheCarrefour, Groupe, Matrice } from '../types/projet';
import { analyserDiagramme, ORDRE_NIVEAUX } from '../utils/analyseDiagramme';
import type { NiveauConstat } from '../utils/analyseDiagramme';
import type { SeuilsAnalyse } from '../utils/seuilsAnalyse';
import './AnalyseDiagrammeDialog.css';
import { t } from '../i18n';

interface AnalyseDiagrammeDialogProps {
    isOpen: boolean;
    onClose: () => void;
    planName: string;
    groups: Groupe[];
    cycleLength: number;
    conflictMatrix: Matrice;
    intersectionArrows?: FlecheCarrefour[];
    getTrafficData?: (groupId: number) => { trafficVol?: number | string };
    actionData?: ActionMicro[];
    /** Seuils réglés par l'utilisateur (menu Diagramme ▸ Réglage des seuils...). */
    seuils?: Partial<SeuilsAnalyse>;
    tooltipsEnabled?: boolean;
    /** Rendu dans une fenêtre détachée du navigateur (déplaçable sur un autre écran). */
    detachee?: boolean;
}

const LIBELLES: Record<NiveauConstat, string> = {
    obligation: t('Règles non respectées'),
    recommandation: t('Recommandations et points d\'attention'),
    information: t('Suggestions')
};

/**
 * Fenêtre « Analyse du diagramme » : les règles et recommandations que le plan
 * de feu actif n'applique pas. Non modale, recalculée à chaque modification.
 * Les règles non respectées (rouge) viennent toujours en premier.
 */
const AnalyseDiagrammeDialog = ({
    isOpen, onClose, planName, groups, cycleLength, conflictMatrix, intersectionArrows, getTrafficData, actionData, seuils,
    tooltipsEnabled = true, detachee = false
}: AnalyseDiagrammeDialogProps) => {
    const { constats, controles, groupesIgnores } = useMemo(
        () => isOpen
            ? analyserDiagramme({ groups, cycleLength, conflictMatrix, intersectionArrows, getTrafficData, actionData, seuils })
            : { constats: [], controles: 0, groupesIgnores: 0 },
        [isOpen, groups, cycleLength, conflictMatrix, intersectionArrows, getTrafficData, actionData, seuils]
    );
    // Aucun groupe renseigné : rien à contrôler, même si le plan porte des
    // actions de micro-régulation.
    const aucunGroupeRenseigne = groups.length > 0
        && groups.every(g => !g.type || (g.durations?.green ?? 0) <= 0);
    const parNiveau = ORDRE_NIVEAUX
        .map(n => ({
            n,
            liste: constats
                .filter(c => c.niveau === n)
                // Dans l'orange, les points d'attention passent avant les recommandations.
                .sort((a, b) => Number(!!b.pointAttention) - Number(!!a.pointAttention))
        }))
        .filter(x => x.liste.length);

    const corps = (
        <>
            <p className="analyse-resume">
                {constats.length === 0
                    ? (aucunGroupeRenseigne
                        ? t("Aucun groupe renseigné : l'analyse n'a rien à contrôler pour l'instant.")
                        : t('Les {n} contrôles sont respectés pour ce plan de feu.', { n: controles }))
                    : (constats.length > 1
                        ? t('{n} points à examiner sur {controles} contrôles.', { n: constats.length, controles })
                        : t('{n} point à examiner sur {controles} contrôles.', { n: constats.length, controles }))}
                {' '}{t('Les règles non respectées, à corriger en priorité, sont en rouge et viennent en premier ; les recommandations et points d\'attention en orange ; les suggestions en bleu.')}
                {' '}{t('Règlement : ISR, 6e partie ; recommandations : guide Certu 2010. L\'analyse signale, le concepteur décide.')}
            </p>
            {groupesIgnores > 0 && (
                <p className="analyse-ignores">
                    {groupesIgnores > 1
                        ? t('{n} groupes sans type ou sans vert sont ignorés : l\'analyse ne porte que sur les groupes renseignés.', { n: groupesIgnores })
                        : t('{n} groupe sans type ou sans vert est ignoré : l\'analyse ne porte que sur les groupes renseignés.', { n: groupesIgnores })}
                </p>
            )}
            {parNiveau.map(({ n, liste }) => (
                <section key={n} className={`analyse-niveau analyse-${n}`}>
                    <h4>{LIBELLES[n]} ({liste.length})</h4>
                    <ul>
                        {liste.map(c => (
                            <li key={c.id} data-testid={`constat-${c.id}`}>
                                <div className="analyse-entete">
                                    <span className={`analyse-theme${c.pointAttention ? ' analyse-point-attention' : ''}`}>
                                        {c.pointAttention ? t('Point d\'attention · {theme}', { theme: c.theme }) : c.theme}
                                    </span>
                                    <span className="analyse-message">{c.message}</span>
                                </div>
                                {c.details && c.details.length > 0 && (
                                    <ul className="analyse-details">
                                        {c.details.map((d, i) => <li key={`${c.id}-${i}`}>{d}</li>)}
                                    </ul>
                                )}
                                <div className="analyse-suggestion">{c.suggestion}</div>
                                <div className="analyse-source">{c.source}</div>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </>
    );

    // Fenêtre détachée : le contenu seul, la fenêtre du navigateur porte le titre.
    if (detachee) {
        return isOpen ? (
            <div className="modal-content analyse-diagramme-dialog analyse-detachee">
                <div className="modal-body">{corps}</div>
            </div>
        ) : null;
    }
    return (
        <Modal isOpen={isOpen} onClose={onClose} nonModale tooltipsEnabled={tooltipsEnabled}
            className="analyse-diagramme-dialog" title={titreAnalyseDiagramme(planName)}>
            {corps}
        </Modal>
    );
};

export const titreAnalyseDiagramme = (planName: string) => t('Analyse du diagramme — {plan}', { plan: planName || t('plan actif') });

export default AnalyseDiagrammeDialog;
