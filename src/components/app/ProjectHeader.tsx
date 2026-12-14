import type { RefObject } from 'react';
import { MAX_GROUPS } from '../../utils/pfHelpers';
import { PERMISSIONS } from '../../hooks/useAuth';
import { toast } from '../../utils/toast';
import { PF_EN_SERVICE, PF_INVALIDE, PF_VALIDE } from '../../utils/pfCouleurs';
import { selon, t } from '../../i18n';

type PermissionLevel = keyof typeof PERMISSIONS;
type PlanId = number;

interface ConfirmOptions {
    title: string;
    message: string;
    confirmLabel: string;
    danger: boolean;
}

interface ProjectHeaderProps {
    project: {
        projectName: string | null;
        intersectionName: string;
        setIntersectionName: (value: string) => void;
        isDirty: boolean;
        projectNameInputRef: RefObject<HTMLInputElement | null>;
    };
    groupCount: {
        groups: Array<{ id: number }>;
        groupCountInput: string;
        setGroupCountInput: (value: string) => void;
        setGroupCount: (value: number) => void;
        askConfirm: (options: ConfirmOptions) => Promise<boolean>;
    };
    history: {
        undo: () => unknown;
        redo: () => unknown;
        canUndo: boolean;
        canRedo: boolean;
    };
    dependencies: {
        showDependencies: boolean;
        setShowDependencies: (value: boolean) => void;
        dependencyGap: number;
        setDependencyGap: (value: number) => void;
        conflicts: unknown[];
    };
    plan: {
        pfTabs: Array<{ id: PlanId; color?: string | null }>;
        activePFId: PlanId;
        setPFColor: (id: PlanId, color: string | null) => void;
    };
    account: {
        accountsEnabled: boolean;
        currentUser: {
            username: string;
            permissions: PermissionLevel;
            isAdmin: boolean;
        } | null;
        logout: () => void;
    };
    help: {
        helpZoneRef: { current: string | null };
        tip: (label: string) => string | undefined;
    };
    example: boolean;
    readOnly: boolean;
}

function ProjectHeader({
    project,
    groupCount,
    history,
    dependencies,
    plan,
    account,
    help,
    example,
    readOnly,
}: ProjectHeaderProps) {
    const { intersectionName, setIntersectionName, isDirty, projectNameInputRef } = project;
    const { groups, groupCountInput, setGroupCountInput, setGroupCount, askConfirm } = groupCount;
    const { undo, redo, canUndo, canRedo } = history;
    const { showDependencies, setShowDependencies, dependencyGap, setDependencyGap, conflicts } = dependencies;
    const { pfTabs, activePFId, setPFColor } = plan;
    const { accountsEnabled, currentUser, logout } = account;
    const { helpZoneRef, tip } = help;
    const isExample = example;
    const dossierReadOnly = readOnly;
    const displayActiveConflicts = conflicts;
    const permissionLabel = currentUser
        ? PERMISSIONS[currentUser.permissions]?.label
        : undefined;

    return (
        <>

            {isExample && (
                <div className="example-banner" role="status">
                    {selon(
                        <>🧪 Projet exemple — librement modifiable, mais <strong>non enregistrable</strong> (sauvegarde et stockage désactivés). Faites <strong>Fichier → Nouveau projet</strong> pour démarrer le vôtre.</>,
                        <>🧪 Example project — free to edit, but <strong>cannot be saved</strong> (saving and storage disabled). Use <strong>File → New project</strong> to start your own.</>,
                    )}
                </div>
            )}
            {dossierReadOnly && (
                <div className="readonly-banner" role="status">
                    {selon(
                        <>🔒 Dossier en <strong>lecture seule</strong> — les données d'entrée sont verrouillées et la sauvegarde est désactivée, pour préserver l'intégrité du dossier transmis. Consultation, simulation et fenêtres détachées restent disponibles.</>,
                        <>🔒 <strong>Read-only</strong> file — input data is locked and saving is disabled to preserve the integrity of the file supplied. Viewing, simulation and detached windows remain available.</>,
                    )}
                </div>
            )}
            <header className="app-header" onMouseEnter={() => { helpZoneRef.current = 'interface'; }}>
                <div className="header-inputs">
                    <input
                        ref={projectNameInputRef}
                        className="input-name"
                        type="text"
                        value={intersectionName}
                        onChange={(e) => setIntersectionName(e.currentTarget.value)}
                        placeholder={t("Nom du carrefour")}
                        aria-label={t("Nom du carrefour")}
                        size={60}
                        title={tip(t("Nom du carrefour — indépendant du nom du fichier JSON"))}
                    />
                    {isDirty && (
                        <span
                            className="unsaved-indicator"
                            title={tip(t("Modifications non sauvegardées"))}
                            aria-label={t("Modifications non sauvegardées")}
                        >*</span>
                    )}
                    <label className="gfx-label">
                        GFx
                        <input
                            type="number"
                            min="1" max={MAX_GROUPS}
                            value={groupCountInput}
                            onChange={(e) => setGroupCountInput(e.currentTarget.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.currentTarget.blur();
                                }
                            }}
                            onBlur={async () => {
                                const newCount = parseInt(groupCountInput, 10);
                                if (!isNaN(newCount) && newCount >= 1 && newCount <= MAX_GROUPS && newCount !== groups.length) {
                                    const isReduce = newCount < groups.length;
                                    const ok = await askConfirm({
                                        title: isReduce ? t('Réduire le nombre de groupes') : t('Ajouter des groupes'),
                                        message: isReduce
                                            ? t("Réduire de {avant} à {apres} groupes de feu supprimera les paramètres des groupes supprimés sur l'ensemble des plans de feu.\n\nConfirmer ?", { avant: groups.length, apres: newCount })
                                            : t("L'ajout de groupes de feux s'appliquera pour l'ensemble des plans de feu.\n\nConfirmer ?"),
                                        confirmLabel: t('Confirmer'),
                                        danger: isReduce,
                                    });
                                    if (ok) {
                                        setGroupCount(newCount);
                                    } else {
                                        setGroupCountInput(groups.length.toString());
                                    }
                                } else {
                                    setGroupCountInput(groups.length.toString());
                                }
                            }}
                            className="input-count"
                        />
                    </label>
                </div>

                <div className="header-actions">
                    <button
                        className="undo-btn"
                        onClick={() => { if (undo() !== false) toast.info(t('Action annulée')); }}
                        disabled={!canUndo}
                        title={tip(t("Annuler (Ctrl+Z)"))}
                    >
                        {t('↶ Annuler')}
                    </button>
                    <button
                        className="undo-btn"
                        onClick={() => { if (redo() !== false) toast.info(t('Action rétablie')); }}
                        disabled={!canRedo}
                        title={tip(t("Refaire (Ctrl+Y)"))}
                    >
                        {t('↷ Refaire')}
                    </button>
                    <button
                        className={`toggle-btn ${showDependencies ? 'active' : ''}`}
                        onClick={() => setShowDependencies(!showDependencies)}
                        title={tip(t("Afficher/masquer les temps de dégagement"))}
                    >
                        {t('⟷ Dépendance')}
                    </button>
                    {showDependencies && (
                        <input
                            type="number"
                            min="1"
                            max="99"
                            value={dependencyGap}
                            onChange={(e) => {
                                const val = parseInt(e.currentTarget.value, 10) || 20;
                                setDependencyGap(Math.max(1, Math.min(99, val)));
                            }}
                            className="input-dependency-gap"
                            title={tip(t("Écart maximum pour afficher les dépendances (secondes)"))}
                        />
                    )}
                </div>

                <div className="status-bar">
                    {displayActiveConflicts.length > 0 ? (
                        <div className="status-error">
                            {t('{n} CONFLITS !', { n: displayActiveConflicts.length })}
                        </div>
                    ) : (
                        <button
                            className={`toggle-btn validate-btn ${pfTabs.find(pf => pf.id === activePFId)?.color === PF_VALIDE ? 'validated' : ''} ${pfTabs.find(pf => pf.id === activePFId)?.color === PF_INVALIDE ? 'invalidated' : ''} ${pfTabs.find(pf => pf.id === activePFId)?.color === PF_EN_SERVICE ? 'en-service' : ''}`}
                            onClick={(e) => {
                                const activePF = pfTabs.find(pf => pf.id === activePFId);
                                if (e.altKey) {
                                    // Alt+clic : bascule « en service » (bleu).
                                    setPFColor(activePFId, activePF?.color === PF_EN_SERVICE ? null : PF_EN_SERVICE);
                                } else if (e.ctrlKey && !activePF?.color) {
                                    // Ctrl+clic depuis neutre → invalidé (rouge)
                                    setPFColor(activePFId, PF_INVALIDE);
                                } else if (activePF?.color) {
                                    // Clic simple sur un état → neutre
                                    setPFColor(activePFId, null);
                                } else {
                                    // Clic simple sur neutre → validé (vert)
                                    setPFColor(activePFId, PF_VALIDE);
                                }
                            }}
                            title={tip(t("Clic : valider / Ctrl+clic : invalider / Alt+clic : plan de feu en service"))}
                        >
                            {pfTabs.find(pf => pf.id === activePFId)?.color === PF_INVALIDE ? t('Invalidé')
                            : pfTabs.find(pf => pf.id === activePFId)?.color === PF_VALIDE ? t('Validé')
                            : pfTabs.find(pf => pf.id === activePFId)?.color === PF_EN_SERVICE ? t('En service')
                            : t('Valider')}
                        </button>
                    )}
                </div>

                {accountsEnabled && (<div className="user-info">
                    <span className="user-name" title={tip(t('Permissions: {niveau}', { niveau: permissionLabel || t('Inconnues') }))}>
                        {currentUser?.username}
                        {currentUser?.isAdmin && ' (Admin)'}
                    </span>
                    {/* Le visiteur d'un projet exemple n'a pas de compte : lui offrir
                        « Déconnexion » le renverrait sur l'écran de création de compte,
                        justement ce que la session exemple évite. */}
                    {!isExample && (
                        <button
                            className="logout-btn"
                            onClick={logout}
                            title={tip(t("Se déconnecter"))}
                        >
                            {t('Déconnexion')}
                        </button>
                    )}
                </div>)}
            </header>


        </>
    );
}

export default ProjectHeader;
