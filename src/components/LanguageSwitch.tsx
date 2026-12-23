import { changerLangue, langue, t } from '../i18n';
import './LanguageSwitch.css';

/**
 * Bascule FR / EN de la barre de menus. Le choix est mémorisé dans le
 * navigateur ; la page se recharge dans la langue choisie.
 */
function LanguageSwitch() {
    const courante = langue();
    return (
        <div className="language-switch" role="group" aria-label={t('Langue')}>
            {(['fr', 'en'] as const).map(l => (
                <button
                    key={l}
                    type="button"
                    lang={l}
                    className={`language-switch-btn${courante === l ? ' active' : ''}`}
                    aria-pressed={courante === l}
                    title={l === 'fr' ? 'Afficher l’interface en français' : 'Show the interface in English'}
                    onClick={() => changerLangue(l)}
                >
                    {l.toUpperCase()}
                </button>
            ))}
        </div>
    );
}

export default LanguageSwitch;
