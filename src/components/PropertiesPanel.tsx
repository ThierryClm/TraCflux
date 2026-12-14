import { useRef } from 'react';
import type { ChangeEvent } from 'react';
import './PropertiesPanel.css';
import { LOGO_APP } from '../utils/logoApp';
import { ZoneVerrouSaisie, MentionVerrou } from '../utils/verrouSaisie';
import { localeIntl, t } from '../i18n';

const PHASE_OPTIONS = [
    { value: '', label: '--' },
    { value: 'ESQ', label: t('ESQ - Esquisse') },
    { value: 'AVP', label: t('AVP - Avant-projet') },
    { value: 'PRO', label: t('PRO - Projet') },
    { value: 'DCE', label: t('DCE - Consultation') },
    { value: 'ACT', label: t('ACT - Assistance') },
    { value: 'EXE', label: t('EXE - Exécution') },
    { value: 'DOE', label: t('DOE - Dossier ouvrage') }
];

export interface ProjectProperties {
    commune: string;
    idCommune: string;
    idCarrefour: string;
    controleur: string;
    programme: string;
    horsAgglomeration: boolean;
    carrefourCoordonne: boolean;
    moa: string;
    moe: string;
    bureauEtudes: string;
    auteur: string;
    logoMoa: string;
    logoMoe: string;
    dateCreation: string;
    dateModification: string;
    numeroDossier: string;
    phaseEtude: string;
    commentaires: string;
}

interface LogoBoxProps {
    logoPath?: string;
    onSelect: (dataUrl: string, fileName: string) => void;
    label: string;
}

interface PropertiesPanelProps {
    intersectionName: string;
    setIntersectionName: (name: string) => void;
    projectProperties: ProjectProperties;
    updateProjectProperty: <K extends keyof ProjectProperties>(field: K, value: ProjectProperties[K]) => void;
    appCommunes?: string[];
    appMoaLogos?: Record<string, string>;
    appMoeLogos?: Record<string, string>;
    onDetach?: () => void;
    tooltipsEnabled?: boolean;
}

const LogoBox = ({ logoPath, onSelect }: LogoBoxProps) => {
    const fileRef = useRef<HTMLInputElement>(null);

    const handleClick = () => {
        fileRef.current?.click();
    };

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (evt) => {
            if (typeof evt.target?.result === 'string') {
                onSelect(evt.target.result, file.name);
            }
        };
        reader.readAsDataURL(file);
        e.target.value = '';
    };

    return (
        <div className="logo-box" onClick={handleClick}>
            <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleFileChange}
            />
            {logoPath && logoPath.startsWith('data:') ? (
                <img src={logoPath} alt="" className="logo-img" />
            ) : (
                <span className="logo-placeholder">{t('Logo')}</span>
            )}
        </div>
    );
};

const PropertiesPanel = ({ intersectionName, setIntersectionName, projectProperties, updateProjectProperty, appCommunes, appMoaLogos, appMoeLogos, onDetach, tooltipsEnabled = true }: PropertiesPanelProps) => {
    const tip = (text: string) => tooltipsEnabled ? text : undefined;

    const handleIntField = (field: 'idCommune' | 'idCarrefour', value: string) => {
        const val = value.replace(/[^0-9]/g, '');
        if (val === '') { updateProjectProperty(field, ''); return; }
        const num = parseInt(val);
        if (num >= 0 && num <= 255) updateProjectProperty(field, val);
    };

    const handleCommuneBlur = () => {
        const commune = projectProperties.commune?.trim();
        if (commune && !projectProperties.moa) {
            updateProjectProperty('moa', commune);
            // Si un logo est associé à cette commune en tant que MOA, le suggérer
            if (appMoaLogos && appMoaLogos[commune] && !projectProperties.logoMoa) {
                updateProjectProperty('logoMoa', appMoaLogos[commune]);
            }
        }
    };

    const handleMoaBlur = () => {
        const moaName = projectProperties.moa?.trim();
        if (moaName && appMoaLogos && appMoaLogos[moaName] && !projectProperties.logoMoa) {
            updateProjectProperty('logoMoa', appMoaLogos[moaName]);
        }
    };

    const handleMoeBlur = () => {
        const moeName = projectProperties.moe?.trim();
        if (moeName && appMoeLogos && appMoeLogos[moeName] && !projectProperties.logoMoe) {
            updateProjectProperty('logoMoe', appMoeLogos[moeName]);
        }
    };

    return (<ZoneVerrouSaisie section="proprietes">
        <div className="properties-panel">
            <h3 className="properties-title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {t('Propriétés du projet')} <MentionVerrou section="proprietes" />
                {onDetach && (
                    <button
                        className="detach-btn"
                        onClick={onDetach}
                        title={tip(t("Détacher dans une fenêtre séparée"))}
                    >
                        {t('Détacher')}
                    </button>
                )}
                {/* Hors du flux : le titre garde exactement sa hauteur, donc les
                    champs dessous ne bougent pas, quelle que soit la taille du
                    logo. Le débord vertical tient dans la marge basse du titre. */}
                <img src={LOGO_APP} alt="TraCflux" className="properties-title-logo" />
            </h3>
            <div className="properties-form">
                <div className="property-field">
                    <label>{t("Nom du carrefour")}</label>
                    <input type="text" value={intersectionName} onChange={(e) => setIntersectionName(e.target.value)} />
                </div>
                <div className="property-field">
                    <label>{t("Commune")}</label>
                    <input
                        type="text"
                        list="communes-list"
                        value={projectProperties.commune || ''}
                        onChange={(e) => updateProjectProperty('commune', e.target.value)}
                        onBlur={handleCommuneBlur}
                        placeholder={t('Saisir ou choisir...')}
                    />
                    <datalist id="communes-list">
                        {(appCommunes || []).map(c => (
                            <option key={c} value={c} />
                        ))}
                    </datalist>
                </div>
                <div className="property-field">
                    <label>{t("Id. commune")}</label>
                    <input type="number" min="0" max="255" value={projectProperties.idCommune || ''} onChange={(e) => handleIntField('idCommune', e.target.value)} />
                </div>
                <div className="property-field">
                    <label>{t("Id. carrefour")}</label>
                    <input type="number" min="0" max="255" value={projectProperties.idCarrefour || ''} onChange={(e) => handleIntField('idCarrefour', e.target.value)} />
                </div>
                <div className="property-field">
                    <label>{t("Contrôleur")}</label>
                    <input type="text" value={projectProperties.controleur || ''} onChange={(e) => updateProjectProperty('controleur', e.target.value)} placeholder={t('Type de contrôleur')} />
                </div>
                <div className="property-field">
                    <label>{t("Programme")}</label>
                    <input type="text" value={projectProperties.programme || ''} onChange={(e) => updateProjectProperty('programme', e.target.value)} placeholder={t('Nom du programme')} />
                </div>
                <div className="property-field">
                    <label htmlFor="horsAgglomeration">{t('Hors agglomération')}</label>
                    <input
                        type="checkbox"
                        id="horsAgglomeration"
                        checked={!!projectProperties.horsAgglomeration}
                        onChange={(e) => updateProjectProperty('horsAgglomeration', e.target.checked)}
                        title={tip(t('Hors agglomération : le temps de jaune des groupes VL et Bus passe à 5 secondes'))}
                        style={{ width: '18px', height: '18px', flex: '0 0 auto', cursor: 'pointer', accentColor: '#3498db' }}
                    />
                </div>
                <div className="property-field">
                    <label htmlFor="carrefourCoordonne">{t('Carrefour coordonné')}</label>
                    <input type="checkbox" id="carrefourCoordonne"
                        checked={!!projectProperties.carrefourCoordonne}
                        onChange={(e) => updateProjectProperty('carrefourCoordonne', e.target.checked)}
                        style={{ width: '18px', height: '18px', flex: '0 0 auto', cursor: 'pointer', accentColor: '#3498db' }} />
                </div>
                <div className="property-field">
                    <label>{t('Numéro de dossier')}</label>
                    <input type="text" value={projectProperties.numeroDossier} onChange={(e) => updateProjectProperty('numeroDossier', e.target.value)} />
                </div>
                <div className="property-field">
                    <label>{t("Phase d'étude")}</label>
                    <select value={projectProperties.phaseEtude} onChange={(e) => updateProjectProperty('phaseEtude', e.target.value)}>
                        {PHASE_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                    </select>
                </div>
                <div className="property-separator" />
                <div className="property-field">
                    <label>{t("Maître d'ouvrage")}</label>
                    <input
                        type="text"
                        value={projectProperties.moa}
                        onChange={(e) => updateProjectProperty('moa', e.target.value)}
                        onBlur={handleMoaBlur}
                    />
                    <LogoBox
                        logoPath={projectProperties.logoMoa}
                        onSelect={(url) => updateProjectProperty('logoMoa', url)}
                        label="MOA"
                    />
                </div>
                <div className="property-field">
                    <label>{t("Concepteur")}</label>
                    <input
                        type="text"
                        value={projectProperties.moe}
                        onChange={(e) => updateProjectProperty('moe', e.target.value)}
                        onBlur={handleMoeBlur}
                    />
                    <LogoBox
                        logoPath={projectProperties.logoMoe}
                        onSelect={(url) => updateProjectProperty('logoMoe', url)}
                        label="MOE"
                    />
                </div>
                <div className="property-field">
                    <label>{t("Entreprise")}</label>
                    <input type="text" value={projectProperties.bureauEtudes} onChange={(e) => updateProjectProperty('bureauEtudes', e.target.value)} />
                </div>
                <div className="property-field">
                    <label>{t("Auteur")}</label>
                    <input type="text" value={projectProperties.auteur} onChange={(e) => updateProjectProperty('auteur', e.target.value)} />
                </div>
                <div className="property-separator" />
                <div className="property-field">
                    <label>{t("Date de création")}</label>
                    <input type="date" value={projectProperties.dateCreation} onChange={(e) => updateProjectProperty('dateCreation', e.target.value)} />
                </div>
                <div className="property-field">
                    <label>{t("Dernière modification")}</label>
                    <span className="property-readonly">
                        {projectProperties.dateModification
                            ? new Date(projectProperties.dateModification).toLocaleString(localeIntl())
                            : '—'}
                    </span>
                </div>
                <div className="property-separator" />
                <div className="property-field-full">
                    <label>{t("Commentaires")}</label>
                    <textarea rows={4} value={projectProperties.commentaires} onChange={(e) => updateProjectProperty('commentaires', e.target.value)} placeholder={t('Notes et commentaires...')} />
                </div>
            </div>
        </div>
    </ZoneVerrouSaisie>);
};

export default PropertiesPanel;
