import { useEffect, useState } from 'react';
import { useConfirm } from './ConfirmProvider';
import './ProjectManager.css';
import { localeIntl, t } from '../i18n';

interface SavedProject {
    name: string;
    savedAt?: string;
    size?: number;
}

interface RecentDirectory {
    name: string;
}

interface ProjectManagerProps {
    loadProject: (name: string) => boolean;
    getAllSaves: () => SavedProject[];
    deleteSave: (name: string) => void;
    currentName: string | null;
    recentOpenDirs?: RecentDirectory[];
    recentSaveDirs?: RecentDirectory[];
}

const ProjectManager = ({
    loadProject,
    getAllSaves,
    deleteSave,
    currentName,
    recentOpenDirs = [],
    recentSaveDirs = []
}: ProjectManagerProps) => {
    const askConfirm = useConfirm();
    const [savedProjects, setSavedProjects] = useState<SavedProject[]>([]);
    const [message, setMessage] = useState('');

    const refreshList = () => {
        setSavedProjects(getAllSaves());
    };

    useEffect(() => {
        refreshList();
    }, []);

    const handleLoad = async (name: string) => {
        const ok = await askConfirm({
            title: t('Charger le projet'),
            message: t('Charger « {name} » ? La configuration actuelle sera perdue.', { name }),
            confirmLabel: t('Charger'),
            danger: true,
        });
        if (ok) {
            const success = loadProject(name);
            if (success) {
                setMessage(t('Chargé: {name}', { name }));
                setTimeout(() => setMessage(''), 2000);
            } else {
                setMessage(t('Erreur chargement'));
            }
        }
    };

    const handleDelete = async (name: string) => {
        const ok = await askConfirm({
            title: t('Supprimer du cache'),
            message: t('Supprimer « {name} » du cache local ?', { name }),
            confirmLabel: t('Supprimer'),
            danger: true,
        });
        if (ok) {
            deleteSave(name);
            refreshList();
        }
    };

    const formatDate = (isoString?: string) => {
        if (!isoString) return '-';
        const date = new Date(isoString);
        return date.toLocaleDateString(localeIntl(), {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatSize = (bytes?: number) => {
        if (!bytes) return '-';
        const kb = bytes / 1024;
        return t('{n} Ko', { n: kb.toFixed(1) });
    };

    return (
        <div className="project-manager">
            <h3>{t('Projets Récents')}</h3>

            <p className="cache-info">
                {t('Cache local (projets disponibles)')}
            </p>

            {message && <div className="pm-message">{message}</div>}

            <div className="files-list">
                {savedProjects.length === 0 ? (
                    <p className="no-saves">{t('Aucun projet récent')}</p>
                ) : (
                    <ul>
                        {savedProjects.map(project => (
                            <li key={project.name} className={project.name === currentName ? 'current' : ''}>
                                <div className="project-info">
                                    <span className="project-name">{project.name}</span>
                                    <span className="project-details">
                                        {formatDate(project.savedAt)} - {formatSize(project.size)}
                                    </span>
                                </div>
                                <div className="actions">
                                    <button onClick={() => handleLoad(project.name)} className="btn-load">{t('Charger')}</button>
                                    <button onClick={() => handleDelete(project.name)} className="btn-del">X</button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Répertoires mémorisés */}
            {(recentOpenDirs.length > 0 || recentSaveDirs.length > 0) && (
                <div className="directories-section">
                    <h4>{t('Répertoires mémorisés')}</h4>
                    {recentOpenDirs.length > 0 && (
                        <div className="directory-item">
                            <span className="dir-label">{t('Ouvrir:')}</span>
                            <span className="dir-name" title={recentOpenDirs[0].name}>
                                {recentOpenDirs[0].name}
                            </span>
                        </div>
                    )}
                    {recentSaveDirs.length > 0 && (
                        <div className="directory-item">
                            <span className="dir-label">{t('Enregistrer:')}</span>
                            <span className="dir-name" title={recentSaveDirs[0].name}>
                                {recentSaveDirs[0].name}
                            </span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default ProjectManager;
