import { useState } from 'react';
import type { FormEvent } from 'react';
import Modal from './Modal';
import { PERMISSIONS } from '../hooks/useAuth';
import type { AuthUser, PermissionLevel } from '../hooks/useAuth';
import { useConfirm } from './ConfirmProvider';
import './UserManagerModal.css';
import { t } from '../i18n';

interface ManagedUser extends AuthUser {
    createdAt: number;
}

type FailureResult = { success: false; error: string };
type BasicResult = { success: true } | FailureResult;
type CreateResult = { success: true; isFirstUser?: boolean } | FailureResult;
type ImportResult = { success: true; count: number } | FailureResult;

interface UserManagerModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentUser: AuthUser | null;
    getUsersList: () => ManagedUser[];
    createUser: (username: string, password: string, permissions: PermissionLevel) => Promise<CreateResult>;
    updateUser: (username: string, permissions: PermissionLevel) => BasicResult;
    deleteUser: (username: string) => BasicResult;
    resetPassword: (username: string, password: string) => Promise<BasicResult>;
    exportUsersToFile: () => Promise<BasicResult>;
    importUsersFromFile: () => Promise<ImportResult>;
    /** Case « Page principale » de Mise en page → Infobulles. */
    tooltipsEnabled?: boolean;
}

const UserManagerModal = ({
    isOpen,
    onClose,
    currentUser,
    getUsersList,
    createUser,
    updateUser,
    deleteUser,
    resetPassword,
    exportUsersToFile,
    importUsersFromFile,
    tooltipsEnabled = true
}: UserManagerModalProps) => {
    const tip = (text: string) => tooltipsEnabled ? text : undefined;
    const askConfirm = useConfirm();
    const [newUsername, setNewUsername] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [newPermissions, setNewPermissions] = useState<PermissionLevel>('lecture');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Password reset state
    const [resetPasswordUser, setResetPasswordUser] = useState<string | null>(null);
    const [newResetPassword, setNewResetPassword] = useState('');

    const users = getUsersList();

    const handleCreateUser = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError('');
        setSuccess('');
        setIsSubmitting(true);

        const result = await createUser(newUsername, newPassword, newPermissions);

        if (result.success) {
            setSuccess(t('Utilisateur "{nom}" créé avec succès', { nom: newUsername }));
            setNewUsername('');
            setNewPassword('');
            setNewPermissions('lecture');
        } else {
            setError(result.error);
        }

        setIsSubmitting(false);
    };

    const handleDeleteUser = async (username: string) => {
        const ok = await askConfirm({
            title: t("Supprimer l'utilisateur"),
            message: t("Êtes-vous sûr de vouloir supprimer l'utilisateur « {nom} » ?", { nom: username }),
            confirmLabel: t('Supprimer'),
            danger: true,
        });
        if (!ok) return;

        const result = deleteUser(username);
        if (result.success) {
            setSuccess(t('Utilisateur "{nom}" supprimé', { nom: username }));
        } else {
            setError(result.error);
        }
    };

    const handleUpdatePermissions = (username: string, newPerms: PermissionLevel) => {
        const result = updateUser(username, newPerms);
        if (!result.success) {
            setError(result.error);
        }
    };

    const handleResetPassword = async () => {
        if (!resetPasswordUser) return;
        if (!newResetPassword || newResetPassword.length < 4) {
            setError(t('Le mot de passe doit contenir au moins 4 caractères'));
            return;
        }

        const result = await resetPassword(resetPasswordUser, newResetPassword);
        if (result.success) {
            setSuccess(t('Mot de passe de "{nom}" réinitialisé', { nom: resetPasswordUser }));
            setResetPasswordUser(null);
            setNewResetPassword('');
        } else {
            setError(result.error);
        }
    };

    const handleExport = async () => {
        setError('');
        const result = await exportUsersToFile();
        if (result.success) {
            setSuccess(t('Liste des utilisateurs exportée'));
        } else if (result.error !== 'Annulé') {
            setError(result.error);
        }
    };

    const handleImport = async () => {
        setError('');
        const result = await importUsersFromFile();
        if (result.success) {
            setSuccess(t('{n} utilisateur(s) importé(s)', { n: result.count }));
        } else if (result.error !== 'Annulé') {
            setError(result.error);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={t('Gestion des utilisateurs')} overlayClassName="modal-menu-overlay modal-users-overlay">
            <div className="user-manager">
                {error && <div className="user-manager-error">{error}</div>}
                {success && <div className="user-manager-success">{success}</div>}

                {/* Liste des utilisateurs */}
                <div className="user-manager-section">
                    <h3>{t('Utilisateurs')}</h3>
                    <table className="user-table">
                        <thead>
                            <tr>
                                <th>{t('Nom')}</th>
                                <th>{t('Permissions')}</th>
                                <th>{t('Actions')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {users.map(user => (
                                <tr key={user.username}>
                                    <td>
                                        {user.username}
                                        {user.isAdmin && <span className="admin-badge">{t('Admin')}</span>}
                                        {user.username === currentUser?.username && <span className="current-badge">{t('Vous')}</span>}
                                    </td>
                                    <td>
                                        <select
                                            value={user.permissions}
                                            onChange={(e) => handleUpdatePermissions(user.username, e.target.value as PermissionLevel)}
                                            disabled={user.username === currentUser?.username}
                                        >
                                            <option value="lecture">{PERMISSIONS.lecture.label}</option>
                                            <option value="partiel">{PERMISSIONS.partiel.label}</option>
                                            <option value="total">{PERMISSIONS.total.label}</option>
                                        </select>
                                    </td>
                                    <td className="user-actions">
                                        <button
                                            className="user-action-btn"
                                            onClick={() => setResetPasswordUser(user.username)}
                                            title={tip(t('Réinitialiser le mot de passe'))}
                                        >
                                            🔑
                                        </button>
                                        <button
                                            className="user-action-btn delete"
                                            onClick={() => handleDeleteUser(user.username)}
                                            disabled={user.username === currentUser?.username}
                                            title={tip(t("Supprimer l'utilisateur"))}
                                        >
                                            🗑
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Réinitialisation mot de passe */}
                {resetPasswordUser && (
                    <div className="user-manager-section reset-password-section">
                        <h3>{t('Réinitialiser le mot de passe de "{nom}"', { nom: resetPasswordUser })}</h3>
                        <div className="reset-password-form">
                            <input
                                type="password"
                                value={newResetPassword}
                                onChange={(e) => setNewResetPassword(e.target.value)}
                                placeholder={t('Nouveau mot de passe')}
                            />
                            <button onClick={handleResetPassword}>{t('Réinitialiser')}</button>
                            <button className="cancel-btn" onClick={() => {
                                setResetPasswordUser(null);
                                setNewResetPassword('');
                            }}>{t('Annuler')}</button>
                        </div>
                    </div>
                )}

                {/* Formulaire de création */}
                <div className="user-manager-section">
                    <h3>{t('Créer un utilisateur')}</h3>
                    <form onSubmit={handleCreateUser} className="create-user-form">
                        <input
                            type="text"
                            value={newUsername}
                            onChange={(e) => setNewUsername(e.target.value)}
                            placeholder={t("Nom d'utilisateur")}
                            required
                        />
                        <input
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder={t('Mot de passe')}
                            required
                        />
                        <select
                            value={newPermissions}
                            onChange={(e) => setNewPermissions(e.target.value as PermissionLevel)}
                        >
                            <option value="lecture">{PERMISSIONS.lecture.label}</option>
                            <option value="partiel">{PERMISSIONS.partiel.label}</option>
                            <option value="total">{PERMISSIONS.total.label}</option>
                        </select>
                        <button type="submit" disabled={isSubmitting}>
                            {isSubmitting ? t('Création...') : t('Créer')}
                        </button>
                    </form>
                </div>

                {/* Import/Export */}
                <div className="user-manager-section">
                    <h3>{t('Import / Export')}</h3>
                    <div className="import-export-buttons">
                        <button onClick={handleExport}>{t('Exporter vers fichier JSON')}</button>
                        <button onClick={handleImport}>{t('Importer depuis fichier JSON')}</button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};

export default UserManagerModal;
