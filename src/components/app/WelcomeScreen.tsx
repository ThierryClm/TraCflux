import { langue, selon, t } from '../../i18n';

interface WelcomeScreenProps {
    hasActiveProject: boolean;
    showExampleInvite: boolean;
}

function WelcomeScreen({ hasActiveProject, showExampleInvite }: WelcomeScreenProps) {
    // Pages statiques : leur version anglaise vit dans un sous-dossier en/.
    const suffixe = langue() === 'en' ? 'en/' : '';
    return (
        <>
            {!hasActiveProject && (
                <div className="welcome-screen">
                    <p className="welcome-hint">
                        {selon(
                            <>Commencez par <strong>Fichier → Nouveau projet</strong> ou <strong>Ouvrir un projet</strong>.</>,
                            <>Start with <strong>File → New project</strong> or <strong>Open a project</strong>.</>,
                        )}
                    </p>
                    {showExampleInvite && (
                    <p className="welcome-hint">
                        {t('Première visite ?')}{' '}
                        <button
                            type="button"
                            className="welcome-example-link"
                            onClick={() => window.open(`${window.location.pathname}?example=carrefour`, '_blank')}
                        >
                            {t('Découvrir avec un projet exemple')}
                        </button>
                        {' '}{t('(s\'ouvre dans une nouvelle fenêtre).')}
                    </p>
                    )}
                    {showExampleInvite && (
                    <p className="welcome-hint">
                        {/* Lien suivi par les moteurs de recherche : l'accueil n'a
                            presque pas de texte, la page de présentation le porte. */}
                        <a className="welcome-example-link" href={`presentation/${suffixe}`} target="_blank" rel="noopener">
                            {t('Qu\'est-ce que TraCflux ?')}
                        </a>
                        {' · '}
                        <a className="welcome-example-link" href={`faq/${suffixe}`} target="_blank" rel="noopener">
                            {t('Questions fréquentes')}
                        </a>
                    </p>
                    )}
                </div>
            )}

        </>
    );
}

export default WelcomeScreen;
