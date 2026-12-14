import { useState, useEffect } from 'react';
import { safeShowOpenFilePicker } from '../utils/filePicker';
import { useConfirm, useAlert } from './ConfirmProvider';
import { toast } from '../utils/toast';
import Modal from './Modal';
import './ExternalLinksModal.css';
import { t } from '../i18n';

export interface ExternalLink {
    id: number;
    name: string;
    path: string;
}

interface ExternalLinksModalProps {
    isOpen: boolean;
    onClose: () => void;
    links?: ExternalLink[];
    onLinksChange?: (links: ExternalLink[]) => void;
    /** Case « Page principale » de Mise en page → Infobulles. */
    tooltipsEnabled?: boolean;
}

const ExternalLinksModal = ({ isOpen, onClose, links = [], onLinksChange, tooltipsEnabled = true }: ExternalLinksModalProps) => {
    const tip = (text: string) => tooltipsEnabled ? text : undefined;
    const askConfirm = useConfirm();
    const showAlert = useAlert();
    const [localLinks, setLocalLinks] = useState<ExternalLink[]>([]);
    const [newLinkName, setNewLinkName] = useState('');
    const [newLinkPath, setNewLinkPath] = useState('');
    const [editingId, setEditingId] = useState<number | null>(null);

    // Sync local state with props when modal opens
    useEffect(() => {
        if (isOpen) {
            setLocalLinks(links);
        }
    }, [isOpen, links]);

    // Save links via callback
    const saveLinks = (newLinks: ExternalLink[]) => {
        setLocalLinks(newLinks);
        if (onLinksChange) {
            onLinksChange(newLinks);
        }
    };

    // Add a new link
    const handleAddLink = () => {
        if (!newLinkName.trim() || !newLinkPath.trim()) {
            showAlert({ title: t('Champs manquants'), message: t('Veuillez remplir le nom et le chemin du lien.') });
            return;
        }

        const newLink = {
            id: Date.now(),
            name: newLinkName.trim(),
            path: newLinkPath.trim()
        };

        saveLinks([...localLinks, newLink]);
        setNewLinkName('');
        setNewLinkPath('');
    };

    // Delete a link
    const handleDeleteLink = async (id: number) => {
        const ok = await askConfirm({
            title: t('Supprimer le lien'),
            message: t('Supprimer ce lien ?'),
            confirmLabel: t('Supprimer'),
            danger: true,
        });
        if (ok) {
            saveLinks(localLinks.filter(l => l.id !== id));
        }
    };

    // Start editing a link
    const handleEditLink = (link: ExternalLink) => {
        setEditingId(link.id);
        setNewLinkName(link.name);
        setNewLinkPath(link.path);
    };

    // Save edited link
    const handleSaveEdit = () => {
        if (!newLinkName.trim() || !newLinkPath.trim()) {
            showAlert({ title: t('Champs manquants'), message: t('Veuillez remplir le nom et le chemin du lien.') });
            return;
        }

        saveLinks(localLinks.map(l =>
            l.id === editingId
                ? { ...l, name: newLinkName.trim(), path: newLinkPath.trim() }
                : l
        ));
        setEditingId(null);
        setNewLinkName('');
        setNewLinkPath('');
    };

    // Cancel editing
    const handleCancelEdit = () => {
        setEditingId(null);
        setNewLinkName('');
        setNewLinkPath('');
    };

    // Open a link (file or URL)
    const handleOpenLink = (link: ExternalLink) => {
        try {
            // Try to open as URL or file path
            const path = link.path;

            // Check if it's a URL
            if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('file://')) {
                window.open(path, '_blank');
            } else {
                // For local files, use file:// protocol
                // Note: This may have limitations in browsers due to security restrictions
                const fileUrl = path.startsWith('/') || path.match(/^[A-Za-z]:/)
                    ? `file:///${path.replace(/\\/g, '/')}`
                    : path;
                window.open(fileUrl, '_blank');
            }
        } catch (e) {
            console.error('Error opening link:', e);
            showAlert({ title: t("Erreur d'ouverture"), message: t("Impossible d'ouvrir le lien : {erreur}", { erreur: e.message }) });
        }
    };

    // Browse for a file
    const handleBrowseFile = async () => {
        if (!window.showOpenFilePicker) {
            showAlert({ title: t('Navigateur non compatible'), message: t("La sélection de fichiers n'est pas supportée par ce navigateur.") });
            return;
        }

        try {
            const [fileHandle] = await safeShowOpenFilePicker({
                multiple: false
            });

            // We can only get the file name, not the full path for security reasons
            const file = await fileHandle.getFile();
            setNewLinkPath(file.name);
            if (!newLinkName) {
                setNewLinkName(file.name.replace(/\.[^/.]+$/, '')); // Remove extension for name
            }
        } catch (e) {
            if (e.name !== 'AbortError') {
                console.error('Error selecting file:', e);
            }
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={t('Liens externes')}
            className="external-links-modal"
            overlayClassName="modal-menu-overlay"
        >
            {/* List of existing links */}
            <div className="links-list">
                {localLinks.length === 0 ? (
                    <p className="no-links">{t('Aucun lien externe configuré.')}</p>
                ) : (
                    localLinks.map(link => (
                        <div key={link.id} className="link-item">
                            <div className="link-info" onDoubleClick={() => handleOpenLink(link)}>
                                <span className="link-name">{link.name}</span>
                                <span className="link-path" title={tip(link.path)}>{link.path}</span>
                            </div>
                            <div className="link-actions">
                                <button
                                    className="btn-copy"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        navigator.clipboard.writeText(link.path);
                                        toast.success(t('Chemin copié dans le presse-papiers'));
                                    }}
                                    title={tip(t('Copier le chemin'))}
                                >
                                    📋
                                </button>
                                <button
                                    className="btn-edit"
                                    onClick={(e) => { e.stopPropagation(); handleEditLink(link); }}
                                    title={tip(t('Modifier'))}
                                >
                                    ✎
                                </button>
                                <button
                                    className="btn-delete"
                                    onClick={(e) => { e.stopPropagation(); handleDeleteLink(link.id); }}
                                    title={tip(t('Supprimer'))}
                                >
                                    ×
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Add/Edit form */}
            <div className="link-form">
                <h4>{editingId ? t('Modifier le lien') : t('Ajouter un lien')}</h4>
                <div className="el-form-row">
                    <label>{t('Nom :')}</label>
                    <input
                        type="text"
                        value={newLinkName}
                        onChange={(e) => setNewLinkName(e.target.value)}
                        placeholder={t('Nom du raccourci')}
                    />
                </div>
                <div className="el-form-row">
                    <label>{t('Chemin :')}</label>
                    <div className="path-input-group">
                        <input
                            type="text"
                            value={newLinkPath}
                            onChange={(e) => setNewLinkPath(e.target.value)}
                            placeholder={t('Chemin du fichier ou URL')}
                        />
                        <button className="btn-browse" onClick={handleBrowseFile} title={tip(t('Parcourir...'))}>
                            ...
                        </button>
                    </div>
                </div>
                <div className="form-actions">
                    {editingId ? (
                        <>
                            <button className="btn-save" onClick={handleSaveEdit}>{t('Enregistrer')}</button>
                            <button className="btn-cancel" onClick={handleCancelEdit}>{t('Annuler')}</button>
                        </>
                    ) : (
                        <button className="btn-add" onClick={handleAddLink}>{t('Ajouter')}</button>
                    )}
                </div>
            </div>

            <div className="modal-actions el-footer">
                <p className="hint">{t("Double-cliquez sur un lien pour l'ouvrir dans une nouvelle fenêtre.")}</p>
                <button className="btn-close" onClick={onClose}>{t('Fermer')}</button>
            </div>
        </Modal>
    );
};

export default ExternalLinksModal;
