import LocalInput from './LocalInput';
import NumericInput from './NumericInput';
import EmptyState from './EmptyState';
import type { Groupe, TypeGroupe } from '../types/projet';
import './GroupTable.css';
import { ZoneVerrouSaisie, MentionVerrou } from '../utils/verrouSaisie';
import { libelleSignalIsr, signalAdmis, typeFormulaire } from '../utils/signauxIsr';
import SignalSelect from './SignalSelect';
import { t } from '../i18n';

type GroupUpdates = Omit<Partial<Groupe>, 'durations'> & {
    durations?: Partial<Groupe['durations']>;
};

interface GroupTableProps {
    groups: Groupe[];
    updateGroupParams: (id: number, updates: GroupUpdates) => void;
    cycleLength: number;
    showGroupNames?: boolean;
    onDetach?: () => void;
    hoveredGroupId?: number | null;
    tooltipsEnabled?: boolean;
    titreEnBandeau?: boolean;
}

// Infobulles des colonnes Mini et Jaune, d'après l'ISR (livre 1, 6e partie,
// art. 110 C1). Les feux piétons R12 n'ont pas de jaune : pour un piéton (et
// un cycle géré par R12m), la colonne Jaune porte le temps de dégagement,
// dessiné en rouge après le vert.
const INFOBULLE_SIGNAL = t("Signal lumineux de circulation du groupe (ISR, livre 1, 6e partie, art. 109-3)");
const INFOBULLE_MINI = t("Durée minimale du vert : 6 s au moins (ISR, 6e partie, art. 110 C1)");
const INFOBULLE_JAUNE_ENTETE = t("Véhicules : jaune fixe de 3 s (agglomération) ou 5 s (hors agglomération, feu au jaune clignotant). Piétons : temps de dégagement, les feux piétons n'ayant pas de jaune (ISR, 6e partie, art. 110 C1)");
const infobulleJaune = (type: string | undefined): string => {
    if (type === 'P' || type === 'Piéton') {
        return t("Temps de dégagement piéton : les feux piétons R12 n'ont pas de jaune (ISR, 6e partie, art. 110 C1). Durée de traversée à 1 m/s, dessinée en rouge après le vert");
    }
    if (type === 'CY' || type === 'Cycliste') {
        return t("Temps de dégagement du cycle, dessiné en pointillé rouge après le vert. Sur feu tricolore cycles (R13c), jaune fixe de 3 s ou 5 s (ISR, 6e partie, art. 110 C1)");
    }
    return t("Jaune fixe : 3 s en agglomération, 5 s hors agglomération ou pour un feu au jaune clignotant (ISR, 6e partie, art. 110 C1)");
};

/** Signal et courant proposés au choix du type, quand ces champs sont libres. */
const PREREMPLISSAGE: Partial<Record<string, { signal: string; courant?: string }>> = {
    V: { signal: 'R11v', courant: 'TD' },
    P: { signal: 'R12', courant: 'Piéton' },
    CY: { signal: 'R13c', courant: 'Cycle' },
    B: { signal: 'R13b', courant: 'TD' },
    FL: { signal: 'A13b' },
    PP: { signal: 'A13b' }
};

const GroupTable = ({ groups, updateGroupParams, cycleLength, showGroupNames = true, onDetach, hoveredGroupId, tooltipsEnabled = true, titreEnBandeau = false }: GroupTableProps) => {
    const tip = (text: string) => tooltipsEnabled ? text : undefined;

    const handleTypeChange = (id: number, value: TypeGroupe) => {
        const groupe = groups.find(g => g.id === id);
        const updates: GroupUpdates = { type: value };
        const avant = PREREMPLISSAGE[typeFormulaire(groupe?.type)];
        const apres = PREREMPLISSAGE[value];
        // Un champ vide, ou resté à la valeur proposée pour l'ancien type, prend
        // celle du nouveau ; un choix fait à la main est conservé. Un signal
        // absent de la liste du nouveau type est remplacé.
        const libre = (actuel: string | undefined, propose: string | undefined) => !actuel || actuel === propose;
        if (apres && (libre(groupe?.signal, avant?.signal) || !signalAdmis(value, groupe?.signal))) updates.signal = apres.signal;
        if (apres?.courant && libre(groupe?.courant, avant?.courant)) updates.courant = apres.courant;
        // Piétons et cycles : flèche imposée, comme auparavant.
        if (value === 'P') {
            updates.courant = 'Piéton';
        } else if (value === 'CY') {
            updates.courant = 'Cycle';
        }
        updateGroupParams(id, updates);
    };

    const handleMinGreenChange = (id: number, value: string) => {
        updateGroupParams(id, { minGreen: parseInt(value) || 0 });
    };

    const handleYellowChange = (id: number, value: string) => {
        updateGroupParams(id, { durations: { orange: parseInt(value) || 0 } });
    };

    return (<ZoneVerrouSaisie section="configuration">
        <div className="group-table-container">
            {/* En fenêtre détachée, le bandeau porte déjà ce titre. */}
            {!titreEnBandeau && (
                <h3 className="group-table-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {t('Formulaire')} <MentionVerrou section="configuration" />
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
            )}
            <div style={{ position: 'relative' }}>
            {groups.length > 0 && groups.every(g => !g.type) && (
                <div className="empty-state-overlay">
                    <EmptyState
                        icon="list"
                        title={t('Formulaire non renseigné')}
                        hint={t("Saisissez les noms des groupes de feu ainsi que les types (Véhicules, Piéton, Cycliste, etc.) dans la colonne « Type ».")}
                    />
                </div>
            )}
            <table className="group-table">
                <thead>
                    <tr>
                        <th>GF</th>
                        {showGroupNames && <th>{t('Nom')}</th>}
                        <th>{t('Type')}</th>
                        <th title={tip(INFOBULLE_SIGNAL)}>{t('Signal')}</th>
                        <th>{t('Courant')}</th>
                        <th title={tip(INFOBULLE_MINI)}>{t('Mini')}</th>
                        <th title={tip(INFOBULLE_JAUNE_ENTETE)}>{t('Jaune')}</th>
                    </tr>
                </thead>
                <tbody>
                    {groups.map((g) => {

                        return (
                            <tr key={g.id} className={hoveredGroupId === g.id ? 'form-hovered-row' : ''}>
                                <td className="col-id">{g.id}</td>
                                {/* Name Input */}
                                {showGroupNames && (
                                    <td>
                                        <LocalInput
                                            className="input-name-cell"
                                            value={g.name}
                                            onCommit={(val) => updateGroupParams(g.id, { name: val })}
                                            selectOnFocus={/^Groupe \d+$/.test(g.name)}
                                        />
                                    </td>
                                )}
                                {/* Type Selection */}
                                <td>
                                    <select
                                        value={g.type}
                                        onChange={(e) => handleTypeChange(g.id, e.target.value as TypeGroupe)}
                                        className="input-type"
                                    >
                                        <option value=""></option>
                                        <option value="V">V</option>
                                        <option value="B">B</option>
                                        <option value="P">P</option>
                                        <option value="CY">CY</option>
                                        <option value="FL">FL</option>
                                        <option value="PP">PP</option>
                                    </select>
                                </td>
                                {/* Signal ISR */}
                                <td>
                                    <SignalSelect
                                        value={g.signal || ''}
                                        type={g.type}
                                        courant={g.courant}
                                        onChange={(signal) => updateGroupParams(g.id, { signal })}
                                        label={t('Signal du groupe {n}', { n: g.id })}
                                        title={tip(libelleSignalIsr(g.signal) ?? INFOBULLE_SIGNAL)}
                                        tooltipsEnabled={tooltipsEnabled}
                                    />
                                </td>
                                {/* Courant */}
                                <td>
                                    <select
                                        className="input-courant"
                                        value={g.courant || ''}
                                        onChange={(e) => updateGroupParams(g.id, { courant: e.target.value })}
                                        title={tip(
                                            g.courant === 'TD' ? t('Flèche tout droit') :
                                            g.courant === 'TàD' ? t('Flèche tourne à droite') :
                                            g.courant === 'TàG' ? t('Flèche tourne à gauche') :
                                            g.courant === 'TD_TàD' ? t('Flèche tout droit - tourne à droite') :
                                            g.courant === 'TD_TàG' ? t('Flèche tout droit - tourne à gauche') :
                                            g.courant === 'TD_G_D' ? t('Flèche tout droit - tourne à gauche et à droite') :
                                            g.courant === 'Piéton' ? t('Flèche 2 sens') :
                                            g.courant === 'Cycle' ? t('Flèche 1 sens, trait fin') :
                                            g.courant === 'PP' ? t('Triangle de priorité piéton') : ''
                                        )}
                                    >
                                        <option value=""></option>
                                        <option value="TD">TD</option>
                                        <option value="TàD">TàD</option>
                                        <option value="TàG">TàG</option>
                                        <option value="TD_TàD">TD_TàD</option>
                                        <option value="TD_TàG">TD_TàG</option>
                                        <option value="TD_G_D">TD_G_D</option>
                                        <option value="Piéton">{t('Piéton')}</option>
                                        <option value="Cycle">{t('Cycle')}</option>
                                        <option value="PP">PP</option>
                                    </select>
                                </td>
                                {/* Min Green */}
                                <td>
                                    <NumericInput
                                        className="input-mini"
                                        value={g.minGreen}
                                        onCommit={(val) => handleMinGreenChange(g.id, val)}
                                        selectOnFocus
                                        min={0}
                                        max={cycleLength}
                                        allowEmpty={false}
                                        title={tip(INFOBULLE_MINI)}
                                    />
                                </td>
                                {/* Yellow Duration */}
                                <td>
                                    <NumericInput
                                        className="input-yellow"
                                        value={g.durations.orange}
                                        onCommit={(val) => handleYellowChange(g.id, val)}
                                        selectOnFocus
                                        min={0}
                                        max={cycleLength}
                                        allowEmpty={false}
                                        title={tip(infobulleJaune(g.type))}
                                    />
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            </div>
        </div>
    </ZoneVerrouSaisie>);
};

export default GroupTable;
