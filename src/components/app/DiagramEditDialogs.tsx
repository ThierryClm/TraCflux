import Modal from '../Modal';
import { t } from '../../i18n';

interface GroupOption {
    id: number;
    name?: string;
}

interface BaseDialogModel {
    isOpen: boolean;
    onClose: () => void;
    touched: boolean;
    onConfirm: () => void;
}

interface SlideDialogModel extends BaseDialogModel {
    fromGroup: number;
    onFromGroupChange: (value: number) => void;
    toGroup: number;
    onToGroupChange: (value: number) => void;
    value: number;
    onValueChange: (value: number) => void;
}

interface RangeDialogModel extends BaseDialogModel {
    start: number;
    onStartChange: (value: number) => void;
    duration: number;
    onDurationChange: (value: number) => void;
}

interface MoveGroupDialogModel extends BaseDialogModel {
    groupId: string;
    onGroupChange: (value: string) => void;
    afterGroupId: string;
    onAfterGroupChange: (value: string) => void;
}

interface BiCarrefourDialogModel extends BaseDialogModel {
    groupId: string;
    onGroupChange: (value: string) => void;
}

interface DiagramEditDialogsProps {
    groups: GroupOption[];
    cycleLength: number;
    tip: (label: string) => string | undefined;
    slide: SlideDialogModel;
    insert: RangeDialogModel;
    reduce: RangeDialogModel;
    moveGroup: MoveGroupDialogModel;
    biCarrefour: BiCarrefourDialogModel;
}

interface DialogActionsProps {
    onClose: () => void;
    confirmLabel: string;
    onConfirm: () => void;
    disabled: boolean;
}

function DialogActions({ onClose, confirmLabel, onConfirm, disabled }: DialogActionsProps) {
    return (
        <div className="modal-actions">
            <button className="modal-btn modal-btn-secondary" onClick={onClose}>
                {t('Annuler')}
            </button>
            <button className="modal-btn modal-btn-primary" onClick={onConfirm} disabled={disabled}>
                {confirmLabel}
            </button>
        </div>
    );
}

function SlideDialog({ groups, tip, dialog }: {
    groups: GroupOption[];
    tip: (label: string) => string | undefined;
    dialog: SlideDialogModel;
}) {
    return (
        <Modal isOpen={dialog.isOpen} onClose={dialog.onClose} title={t('Glisser le diagramme')} overlayClassName="modal-menu-overlay modal-compact-overlay">
            <div className="form-row">
                <label>
                    {t('Du groupe :')}
                    <select value={dialog.fromGroup} onChange={(event) => dialog.onFromGroupChange(parseInt(event.currentTarget.value, 10))} style={{ marginLeft: '10px', padding: '5px' }} title={tip(t('Premier groupe de la plage à décaler'))}>
                        {groups.map((group) => <option key={group.id} value={group.id}>{group.name || t('Groupe {id}', { id: group.id })}</option>)}
                    </select>
                </label>
            </div>
            <div className="form-row">
                <label>
                    {t('Au groupe :')}
                    <select value={dialog.toGroup} onChange={(event) => dialog.onToGroupChange(parseInt(event.currentTarget.value, 10))} style={{ marginLeft: '10px', padding: '5px' }} title={tip(t('Dernier groupe de la plage à décaler'))}>
                        {groups.map((group) => <option key={group.id} value={group.id}>{group.name || t('Groupe {id}', { id: group.id })}</option>)}
                    </select>
                </label>
            </div>
            <div className="form-row">
                <label>
                    {t('Décalage (secondes) :')}
                    <input type="number" value={dialog.value} onChange={(event) => dialog.onValueChange(parseInt(event.currentTarget.value, 10) || 0)} title={tip(t('Positif : décale vers la droite / Négatif : décale vers la gauche'))} />
                </label>
            </div>
            <DialogActions onClose={dialog.onClose} confirmLabel={t('Appliquer')} onConfirm={dialog.onConfirm} disabled={!dialog.touched} />
        </Modal>
    );
}

function InsertDialog({ cycleLength, tip, dialog }: {
    cycleLength: number;
    tip: (label: string) => string | undefined;
    dialog: RangeDialogModel;
}) {
    return (
        <Modal isOpen={dialog.isOpen} onClose={dialog.onClose} title={t('Insérer une plage')} overlayClassName="modal-menu-overlay modal-compact-overlay">
            <div className="form-row">
                <label>
                    {t('À partir de la seconde :')}
                    <input type="number" min="0" max={cycleLength} value={dialog.start} onChange={(event) => dialog.onStartChange(parseInt(event.currentTarget.value, 10) || 0)} title={tip(t('Les groupes après cette seconde seront décalés. Cycle: {cycle}s', { cycle: cycleLength }))} />
                </label>
            </div>
            <div className="form-row">
                <label>
                    {t('Durée à insérer (s) :')}
                    <input type="number" min="1" value={dialog.duration} onChange={(event) => dialog.onDurationChange(parseInt(event.currentTarget.value, 10) || 1)} title={tip(t('Le cycle passera de {avant}s à {apres}s', { avant: cycleLength, apres: cycleLength + dialog.duration }))} />
                </label>
            </div>
            <DialogActions onClose={dialog.onClose} confirmLabel={t('Insérer')} onConfirm={dialog.onConfirm} disabled={!dialog.touched} />
        </Modal>
    );
}

function ReduceDialog({ cycleLength, tip, dialog }: {
    cycleLength: number;
    tip: (label: string) => string | undefined;
    dialog: RangeDialogModel;
}) {
    return (
        <Modal isOpen={dialog.isOpen} onClose={dialog.onClose} title={t('Réduire une plage')} overlayClassName="modal-menu-overlay modal-compact-overlay">
            <div className="form-row">
                <label>
                    {t('À partir de la seconde :')}
                    <input type="number" min="0" max={cycleLength - 1} value={dialog.start} onChange={(event) => dialog.onStartChange(parseInt(event.currentTarget.value, 10) || 0)} title={tip(t('Les groupes après cette position seront décalés. Cycle: {cycle}s', { cycle: cycleLength }))} />
                </label>
            </div>
            <div className="form-row">
                <label>
                    {t('Durée à supprimer (s) :')}
                    <input type="number" min="1" max={cycleLength - dialog.start} value={dialog.duration} onChange={(event) => dialog.onDurationChange(parseInt(event.currentTarget.value, 10) || 1)} title={tip(t('Le cycle passera de {avant}s à {apres}s', { avant: cycleLength, apres: Math.max(1, cycleLength - dialog.duration) }))} />
                </label>
            </div>
            <DialogActions onClose={dialog.onClose} confirmLabel={t('Réduire')} onConfirm={dialog.onConfirm} disabled={!dialog.touched} />
        </Modal>
    );
}

function MoveGroupDialog({ groups, tip, dialog }: {
    groups: GroupOption[];
    tip: (label: string) => string | undefined;
    dialog: MoveGroupDialogModel;
}) {
    return (
        <Modal isOpen={dialog.isOpen} onClose={dialog.onClose} title={t('Déplacer un groupe de feu')} overlayClassName="modal-menu-overlay modal-compact-overlay">
            <div className="form-row">
                <label>
                    {t('Groupe à déplacer :')}
                    <select value={dialog.groupId} onChange={(event) => dialog.onGroupChange(event.currentTarget.value)} style={{ marginLeft: '10px', padding: '5px' }} title={tip(t('Sélectionnez le groupe à repositionner'))}>
                        {groups.map((group) => <option key={group.id} value={group.id}>{group.name || t('Groupe {id}', { id: group.id })}</option>)}
                    </select>
                </label>
            </div>
            <div className="form-row">
                <label>
                    {t('Insérer après :')}
                    <select value={dialog.afterGroupId} onChange={(event) => dialog.onAfterGroupChange(event.currentTarget.value)} style={{ marginLeft: '10px', padding: '5px' }} title={tip(t('Met à jour la matrice, le diagramme et le tableau des actions'))}>
                        <option value="0">{t('Au début (première position)')}</option>
                        {groups.filter((group) => group.id.toString() !== dialog.groupId).map((group) => <option key={group.id} value={group.id}>{group.name || t('Groupe {id}', { id: group.id })}</option>)}
                    </select>
                </label>
            </div>
            <DialogActions onClose={dialog.onClose} confirmLabel={t('Déplacer')} onConfirm={dialog.onConfirm} disabled={!dialog.touched} />
        </Modal>
    );
}

function BiCarrefourDialog({ groups, tip, dialog }: {
    groups: GroupOption[];
    tip: (label: string) => string | undefined;
    dialog: BiCarrefourDialogModel;
}) {
    return (
        <Modal isOpen={dialog.isOpen} onClose={dialog.onClose} title={t('Intégrer un bi-Carrefour')} overlayClassName="modal-menu-overlay modal-compact-overlay">
            <div className="form-row">
                <label>
                    {t('Séparation après le groupe :')}
                    <select value={dialog.groupId} onChange={(event) => dialog.onGroupChange(event.currentTarget.value)} style={{ marginLeft: '10px', padding: '5px' }} title={tip(t('Une ligne de séparation sera affichée dans la matrice et le diagramme après ce groupe'))}>
                        {groups.slice(0, -1).map((group) => <option key={group.id} value={group.id}>{group.name || t('Groupe {id}', { id: group.id })}</option>)}
                    </select>
                </label>
            </div>
            <DialogActions onClose={dialog.onClose} confirmLabel="OK" onConfirm={dialog.onConfirm} disabled={!dialog.touched} />
        </Modal>
    );
}

export default function DiagramEditDialogs({
    groups,
    cycleLength,
    tip,
    slide,
    insert,
    reduce,
    moveGroup,
    biCarrefour,
}: DiagramEditDialogsProps) {
    return (
        <>
            <SlideDialog groups={groups} tip={tip} dialog={slide} />
            <InsertDialog cycleLength={cycleLength} tip={tip} dialog={insert} />
            <ReduceDialog cycleLength={cycleLength} tip={tip} dialog={reduce} />
            <MoveGroupDialog groups={groups} tip={tip} dialog={moveGroup} />
            <BiCarrefourDialog groups={groups} tip={tip} dialog={biCarrefour} />
        </>
    );
}
