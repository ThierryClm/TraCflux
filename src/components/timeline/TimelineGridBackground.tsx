import React, { type ReactNode } from 'react';
import type { Groupe, Matrice } from '../../types/projet';
import EmptyState from '../EmptyState';
import type { TimelineSimulationResult } from './timelineTypes';
import { t } from '../../i18n';

interface TimelineEmptyStateProps {
    conflictMatrix: Matrice;
    groups: Array<Pick<Groupe, 'type' | 'durations'>>;
    /** Au moins une action de micro-régulation : le plan n'est pas vide. */
    aDesActions?: boolean;
}

// Le titre de l'état vide est un texte affiché, pas une infobulle : il ne
// dépend donc pas des préférences « Infobulles ».
export const TimelineEmptyState = ({ conflictMatrix, groups, aDesActions = false }: TimelineEmptyStateProps) => {
    // Une action de micro-régulation renseignée suffit à considérer le plan
    // comme non vide, même sans aucune durée de vert.
    if (aDesActions || groups.length === 0 || groups.some((group) => (group.durations?.green || 0) > 0)) return null;

    const formEmpty = groups.every((group) => !group.type);
    const matrixEmpty = Array.isArray(conflictMatrix)
        && conflictMatrix.length > 0
        && conflictMatrix.every((row) => row.every((value) => value === '' || value === null || value === undefined));
    const steps = [];
    if (formEmpty) steps.push(t('Renseigner le formulaire des groupes de feu (onglet Configuration)'));
    if (matrixEmpty) steps.push(t('Renseigner la matrice des temps interverts'));
    steps.push(t('Saisir les durées de vert pour voir les phases apparaître'));

    return (
        <div className="empty-state-overlay">
            <EmptyState
                icon="diagram"
                title={t('Diagramme vide')}
                hint={`${t('Veuillez :')}\n${steps.map((step) => `•  ${step}`).join('\n')}`}
            />
        </div>
    );
};

interface TimelineGridBackgroundProps {
    groups: Array<Pick<Groupe, 'type' | 'durations'>>;
    isPlayingSimulation: boolean;
    pixelsPerSecond: number;
    playbackTime: number | null;
    rowTotalHeight: number;
    rulerHeight: number;
    simulationCurrentTime: number | null;
    simulationResult: TimelineSimulationResult | null;
    timeWindow: number;
    tooltipsEnabled: boolean;
    /** Repères logés dans la barre des secondes : ils ne défilent pas avec les lignes. */
    reperesRegle?: ReactNode;
}

const TimelineGridBackground = ({
    groups,
    isPlayingSimulation,
    pixelsPerSecond,
    playbackTime,
    rowTotalHeight,
    rulerHeight,
    simulationCurrentTime,
    simulationResult,
    timeWindow,
    tooltipsEnabled,
    reperesRegle
}: TimelineGridBackgroundProps) => {
    const overlayHeight = rulerHeight + 1 + groups.length * rowTotalHeight + 30;
    const tip = (text: string) => tooltipsEnabled ? text : undefined;

    return (
        <>
            <div className="timeline-grid">
                {Array.from({ length: timeWindow + 1 }).map((_, index) => {
                    let gridClass = 'grid-line grid-1s';
                    if (index === timeWindow) gridClass = 'grid-line grid-cycle-end';
                    else if (index % 10 === 0) gridClass = 'grid-line grid-10s';
                    else if (index % 5 === 0) gridClass = 'grid-line grid-5s';
                    return <div key={index} className={gridClass} style={{ left: `${index * pixelsPerSecond}px` }} />;
                })}
            </div>

            <div className="timeline-ruler">
                {Array.from({ length: timeWindow / 5 + 1 }).map((_, index) => (
                    <div key={index} className="ruler-tick" style={{ left: `${index * 5 * pixelsPerSecond}px` }}>
                        {index * 5}
                    </div>
                ))}
                {playbackTime !== null && (
                    <div
                        className="ruler-playback"
                        style={{ width: `${(((playbackTime % timeWindow) + timeWindow) % timeWindow) * pixelsPerSecond}px` }}
                        title={tip(t('Animation en cours — {t}s / {total}s', { t: Math.floor(playbackTime), total: timeWindow }))}
                    />
                )}
                {reperesRegle}
            </div>

            {simulationResult?.restPoints?.map((restPoint, index) => (
                <div
                    key={`rest-${index}`}
                    className="rest-point-band"
                    style={{
                        left: `${restPoint.deb * pixelsPerSecond}px`,
                        width: `${restPoint.duration * pixelsPerSecond}px`,
                        height: `${overlayHeight}px`
                    }}
                    title={tip(restPoint.source === 'Synchro BTS'
                        ? t('Attente BTS — {d}s à t={deb}s', { d: restPoint.duration, deb: restPoint.originalDeb })
                        : t('Point de repos — {d}s à t={deb}s', { d: restPoint.duration, deb: restPoint.originalDeb }))}
                >
                    <span className="rest-point-label" style={restPoint.source === 'Synchro BTS' ? { top: `${rulerHeight + 4}px` } : undefined}>{restPoint.source === 'Synchro BTS' ? t('Attente BTS') : t('Repos')}</span>
                </div>
            ))}

            {simulationCurrentTime !== null && (
                <div
                    className={`simulation-playhead ${isPlayingSimulation ? 'playing' : ''}`}
                    style={{
                        left: `${simulationCurrentTime * pixelsPerSecond}px`,
                        height: `${overlayHeight}px`
                    }}
                >
                    <div className="playhead-time">{simulationCurrentTime}s</div>
                </div>
            )}
        </>
    );
};

export default TimelineGridBackground;
