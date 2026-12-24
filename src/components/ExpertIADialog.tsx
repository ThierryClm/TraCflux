import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Modal from './Modal';
import './ExpertIADialog.css';
import logoMolted from '../assets/molted-logo.svg';
import { t, selon } from '../i18n';

/** Site de Molted dans la langue de TraCflux (molted.net n'existe qu'en anglais). */
export const adresseMolted = (page = '') => selon('https://www.molted.cloud/fr', 'https://www.molted.cloud/en') + page;
/** Abonné : son espace (connexion d'abord si besoin). */
export const PAGE_ESPACE = '/dashboard';
/** Page Molted.studio consacrée à TraCflux : son agent connaît déjà l'outil. Point d'entrée vers Molted. */
export const adresseMoltedStudio = () => selon(
    'https://molted.studio/fr/dreams/ai-agent-for-traffic-signal-design',
    'https://molted.studio/dreams/ai-agent-for-traffic-signal-design');

/** Nom du fichier projet joint à la demande : « Carrefour_expertise-ia.json ». */
export const nomFichierExpertise = (nom: string) =>
    `${(nom.trim().replace(/\.json$/i, '') || 'projet').replace(/[\\/:*?"<>|]/g, '_')}_expertise-ia.json`;

/** Un élément d'entrée du dossier (Propriétés, Formulaire, Matrice…). */
export interface ElementEntree {
    id: string;
    label: string;
    /** Le dossier contient déjà cet élément. */
    renseigne: boolean;
    /** Ce que l'élément contient, ou ce qui manque. */
    detail: string;
    /** Ouvre la fenêtre où l'on saisit cet élément. */
    onOuvrir?: () => void;
}

/** Infobulle du champ libre : il amorce l'étude, la discussion avec l'agent l'affine. */
export const infobulleContexte = () => t('Déterminez les premiers éléments de contexte et de contraintes. Ensuite, l’agent entrera en discussion avec vous pour affiner l’expertise.');

/** Phrases toutes faites de la liste « Suggestions » : cochée, la phrase rejoint le prompt. */
export const suggestionsPrompt = (): { id: string; texte: string }[] => [
    { id: 'xy-equipe', texte: t('Récupérer les données d’un carrefour équipé avec ses coordonnées XY :') },
    { id: 'xy-non-equipe', texte: t('Récupérer les données d’un carrefour non équipé avec ses coordonnées XY :') },
    { id: 'csv', texte: t('Importer les données du carrefour depuis un fichier CSV (joint, exporté du tableur).') },
    { id: 'diagfeux', texte: t('Importer les données du carrefour depuis l’application DiagFeux (fichier joint).') },
    { id: 'tc', texte: t('Mettre en place une priorité aux transports en commun.') },
    { id: 'pietons', texte: t('Favoriser les piétons aux dépens de la circulation générale.') },
    { id: 'cycle', texte: t('Réduire la durée du cycle dans la limite de 85 % de capacité utilisée.') },
    { id: 'micro', texte: t('Proposer des équations de micro-régulation.') },
    { id: 'creuse-nuit', texte: t('Proposer des plans de feux d’heure creuse et de nuit découlant du diagramme d’heure de pointe.') },
    { id: 'isr', texte: t('Vérifier la conformité à l’IISR, 6e partie.') },
];

/** Ajoute la phrase au prompt sur sa propre ligne, ou l'en retire si elle y est déjà. */
export const basculerPhrase = (prompt: string, phrase: string): string => {
    if (prompt.includes(phrase)) {
        return prompt.split('\n')
            .filter(l => l.trim() !== phrase)
            .map(l => l.split(phrase).join(''))
            .join('\n').replace(/\n{3,}/g, '\n\n').trim();
    }
    const base = prompt.replace(/\s+$/, '');
    return base ? `${base}\n${phrase}` : phrase;
};

export interface DemandeExpertIA {
    mode: 'conception' | 'optimisation';
    elements: string[];
    objectif: string;
}

export interface ExpertIADialogProps {
    isOpen: boolean;
    onClose: () => void;
    /** Aucun projet ouvert : rien à transmettre. */
    projetOuvert: boolean;
    nomCarrefour: string;
    nomPlan: string;
    /** Formulaire, matrice et 80 % des verts saisis : on optimise, sinon on conçoit. */
    planExistant: boolean;
    elements: ElementEntree[];
    /** Demande validée, avant l'ouverture de Molted. */
    onValider?: (demande: DemandeExpertIA) => void;
    /** Texte de la demande, à coller dans la discussion avec l'agent. */
    resumer?: (demande: DemandeExpertIA) => string;
    /** Nom du fichier projet joint à la demande (projet ouvert seulement). */
    fichierProjet?: string;
    /** Enregistre le projet complet, à joindre dans la discussion avec l'agent. */
    enregistrerProjet?: () => Promise<boolean> | boolean | void;
    /** Relit l'étude rendue par l'agent : plans ajoutés en onglets, ou projet ouvert. */
    importerEtude?: () => void;
    tooltipsEnabled?: boolean;
}

/**
 * Menu Diagramme ▸ Expertise IA : fenêtre non modale « Expert IA ».
 * Un seul écran : la nature de l'étude se déduit du plan actif (conception
 * s'il n'a encore aucun vert, optimisation sinon), et chaque élément d'entrée
 * du dossier est coché d'office s'il est renseigné. L'utilisateur peut en
 * retirer un, ou ouvrir la fenêtre d'un élément manquant pour le compléter.
 */
const ExpertIADialog = ({
    isOpen, onClose, projetOuvert, nomCarrefour, nomPlan, planExistant, elements, onValider, resumer,
    fichierProjet, enregistrerProjet, importerEtude, tooltipsEnabled = true,
}: ExpertIADialogProps) => {
    const [retires, setRetires] = useState<string[]>([]);
    const [objectif, setObjectif] = useState('');
    const [listeOuverte, setListeOuverte] = useState(false);
    const liste = useRef<HTMLDivElement>(null);
    const listeDeroulante = useRef<HTMLDivElement>(null);
    // La liste s'ouvre par-dessus le prompt et s'arrête au-dessus des boutons de
    // validation, qui restent visibles : la fenêtre s'allonge vers le bas pour
    // lui faire place, jusqu'au bas de l'écran ; au-delà, ascenseur de la liste.
    useLayoutEffect(() => {
        const el = listeDeroulante.current;
        const fenetre = el?.closest<HTMLElement>('.expert-ia');
        const champ = el?.closest<HTMLElement>('.eia-champ');
        const actions = fenetre?.querySelector<HTMLElement>('.eia-etape > .modal-actions');
        if (!el || !fenetre || !champ || !actions) return;
        const corps = el.closest<HTMLElement>('.modal-body');
        // Jamais plus bas que le bas visible du corps, s'il défile déjà (petit écran).
        const limite = Math.min(actions.getBoundingClientRect().top, corps ? corps.getBoundingClientRect().bottom : Infinity) - 8;
        const placeLibre = limite - el.getBoundingClientRect().top;
        // La fenêtre peut grandir tant qu'elle tient dans l'écran et que son corps ne défile pas.
        const marge = window.innerHeight - 24 - fenetre.getBoundingClientRect().height
            - (corps ? corps.scrollHeight - corps.clientHeight : 0);
        const besoin = el.scrollHeight + el.offsetHeight - el.clientHeight; // bordures comprises
        const ajout = Math.max(0, Math.min(besoin - placeLibre, marge));
        champ.style.paddingBottom = `${Math.floor(ajout)}px`;
        el.style.maxHeight = `${Math.max(80, Math.floor(placeLibre + ajout))}px`;
        return () => { champ.style.paddingBottom = ''; };
    }, [listeOuverte]);
    useEffect(() => {
        if (!listeOuverte) return;
        const fermer = (ev: MouseEvent) => { if (!liste.current?.contains(ev.target as Node)) setListeOuverte(false); };
        document.addEventListener('mousedown', fermer);
        return () => document.removeEventListener('mousedown', fermer);
    }, [listeOuverte]);
    const [envoye, setEnvoye] = useState<DemandeExpertIA | null>(null);
    const [copie, setCopie] = useState(false);
    // Presse-papiers refusé : la demande s'affiche, à copier à la main.
    const [copieRefusee, setCopieRefusee] = useState(false);
    const [fichierEnregistre, setFichierEnregistre] = useState(false);
    const copierTexte = (texte: string) => {
        if (!navigator.clipboard) { setCopieRefusee(true); return; }
        navigator.clipboard.writeText(texte).then(() => setCopie(true), () => setCopieRefusee(true));
    };
    const enregistrer = async () => {
        if (!enregistrerProjet) return;
        if (await enregistrerProjet()) setFichierEnregistre(true);
    };
    // Ouverture de Molted refusée (TraCflux affiché dans un cadre qui
    // interdit les nouveaux onglets, comme le panneau Aperçu) : on le dit.
    const [moltedBloque, setMoltedBloque] = useState<'copiee' | 'bloque' | null>(null);
    const ouvrirMolted = (ev?: { preventDefault: () => void }, adresse = adresseMoltedStudio()) => {
        ev?.preventDefault();
        const onglet = window.open(adresse, '_blank');
        if (onglet) { onglet.opener = null; setMoltedBloque(null); return; }
        setMoltedBloque('bloque');
        navigator.clipboard?.writeText(adresse).then(() => setMoltedBloque('copiee'), () => {});
    };
    const [ouverte, setOuverte] = useState(isOpen);
    if (ouverte !== isOpen) {
        setOuverte(isOpen);
        if (isOpen) { setRetires([]); setObjectif(''); setListeOuverte(false); setEnvoye(null); setCopie(false); setCopieRefusee(false); setFichierEnregistre(false); setMoltedBloque(null); }
    }

    const mode: DemandeExpertIA['mode'] = planExistant ? 'optimisation' : 'conception';
    const retenus = elements.filter(e => e.renseigne && !retires.includes(e.id));
    const basculer = (id: string) => setRetires(r => r.includes(id) ? r.filter(x => x !== id) : [...r, id]);
    const manquants = elements.filter(e => !e.renseigne).length;
    const valider = () => {
        const demande: DemandeExpertIA = { mode, elements: nouveau ? [] : retenus.map(e => e.id), objectif: objectif.trim() };
        onValider?.(demande);
        setEnvoye(demande);
        setCopie(false);
        setMoltedBloque(null);
        // Pas d'ouverture d'onglet ici : l'étape suivante explique la suite,
        // l'utilisateur ouvre Molted quand il est prêt. La demande est copiée d'office.
        setCopieRefusee(false);
        setFichierEnregistre(false);
        if (resumer) copierTexte(resumer(demande));
        // Le fichier projet part complet, quelles que soient les tuiles cochées :
        // l'expert peut s'appuyer sur toutes ses données.
        if (!nouveau) void enregistrer();
    };
    const copierDemande = () => {
        if (!envoye || !resumer) return;
        copierTexte(resumer(envoye));
    };

    // Sans projet ouvert : conception d'un nouveau carrefour à partir du seul
    // prompt (coordonnées, fichier CSV, DiagFeux…), sans éléments du dossier.
    const nouveau = !projetOuvert;
    // Molted ne s'ouvre qu'une fois la demande copiée et, avec un projet, le fichier enregistré.
    const fichierRequis = !nouveau && !!enregistrerProjet;
    const pret = (!resumer || copie || copieRefusee) && (!fichierRequis || fichierEnregistre);
    const attente = pret || !tooltipsEnabled ? undefined
        : fichierRequis ? t('Copiez d’abord la demande et enregistrez le fichier projet.') : t('Copiez d’abord la demande.');

    return (
        <Modal isOpen={isOpen} onClose={onClose} nonModale tooltipsEnabled={tooltipsEnabled} className="expert-ia" title={t('Expert IA')}>
            {envoye ? (
                <div className="eia-etape">
                    <h4>{t('Demande prête')}</h4>
                    <ol className="eia-suite">
                        <li>{copie
                            ? t('Votre demande est copiée : elle reprend la nature de l’étude, les données exploitées et votre contexte.')
                            : t('Copiez votre demande : elle reprend la nature de l’étude, les données exploitées et votre contexte.')}</li>
                        <li>{t('Ouvrez Molted : créez votre compte (5 jours d’essai offerts, résiliables en un clic) ou, si vous êtes déjà abonné, retrouvez directement votre agent.')}</li>
                        <li>{nouveau
                            ? t('Dans la discussion avec l’agent, collez la demande et joignez vos fichiers de données s’il y en a.')
                            : fichierProjet
                            ? t('Dans la discussion avec l’agent, collez la demande et joignez le fichier projet enregistré ({fichier}).', { fichier: fichierProjet })
                            : t('Dans la discussion avec l’agent, collez la demande et joignez votre fichier projet.')}</li>
                        <li>{nouveau
                            ? t('Au retour, enregistrez le fichier rendu par l’agent puis cliquez sur « Importer l’étude rendue » : il s’ouvre comme un nouveau projet.')
                            : t('Au retour, enregistrez le fichier rendu par l’agent puis cliquez sur « Importer l’étude rendue » : ses plans de feux s’ajoutent en onglets, à côté des vôtres.')}</li>
                    </ol>
                    {moltedBloque && (
                        <p className="eia-note" role="status">
                            {moltedBloque === 'copiee'
                                ? t('Cette page est affichée dans un cadre qui bloque l’ouverture d’un nouvel onglet. Adresse copiée : collez-la dans un onglet.')
                                : t('Cette page est affichée dans un cadre qui bloque l’ouverture d’un nouvel onglet. Ouvrez {adresse} dans un onglet.', { adresse: adresseMoltedStudio().replace('https://', '') })}
                        </p>
                    )}
                    {copieRefusee && envoye && resumer && (<>
                        <p className="eia-note" role="status">{t('Le navigateur refuse la copie : sélectionnez la demande ci-dessous et copiez-la.')}</p>
                        <textarea className="eia-demande-texte" readOnly rows={5} value={resumer(envoye)}
                            aria-label={t('Texte de la demande')} onFocus={ev => ev.currentTarget.select()} />
                    </>)}
                    <p className="eia-note">{t('TraCflux garde vos projets sur votre poste, mais les fichiers que vous confiez à un agent en sortent. Vérifiez que vous pouvez les partager.')}</p>
                    <div className="modal-actions">
                        <button className="modal-btn modal-btn-secondary" onClick={() => setEnvoye(null)}>{t('Modifier la demande')}</button>
                        {!nouveau && enregistrerProjet && (
                            <button className={`modal-btn ${fichierEnregistre ? 'eia-btn-fait' : 'modal-btn-secondary'}`} onClick={() => void enregistrer()}
                                title={tooltipsEnabled ? t('Enregistre à nouveau le projet complet, à joindre à la demande.') : undefined}>
                                {fichierEnregistre ? t('Fichier projet enregistré') : t('Enregistrer le fichier projet')}
                            </button>
                        )}
                        {resumer && (
                            <button className={`modal-btn ${copie ? 'eia-btn-fait' : 'modal-btn-secondary'}`} onClick={copierDemande}>
                                {copie ? t('Demande copiée') : t('Copier la demande')}
                            </button>
                        )}
                        <button className="modal-btn modal-btn-secondary" disabled={!pret} title={attente}
                            onClick={() => ouvrirMolted(undefined, adresseMolted(PAGE_ESPACE))}>{t('J’ai déjà un compte')}</button>
                        <button className="modal-btn modal-btn-primary" disabled={!pret} title={attente}
                            onClick={() => ouvrirMolted(undefined, adresseMoltedStudio())}>{t('Créer mon compte')}</button>
                    </div>
                </div>
            ) : (
                <div className="eia-etape">
                    <div className={`eia-mode-etude eia-${mode}`}>
                        <span className="eia-choix-icone" aria-hidden="true">{planExistant ? '⚙' : '＋'}</span>
                        {nouveau ? (
                            <span className="eia-choix-texte">
                                <b>{t('Concevoir un nouveau carrefour')}</b>
                                <span>{t('Aucun projet ouvert : décrivez le carrefour ou indiquez d’où viennent ses données.')}</span>
                            </span>
                        ) : (
                            <span className="eia-choix-texte">
                                <b>{planExistant ? t('Optimiser le plan de feux {plan}', { plan: nomPlan }) : t('Concevoir le plan de feux {plan}', { plan: nomPlan })}</b>
                                <span>{nomCarrefour || t('Carrefour sans nom')} — {planExistant
                                    ? t('formulaire, matrice et diagramme sont saisis : l’expert améliore le plan.')
                                    : t('le plan n’est pas encore établi : l’expert le propose.')}</span>
                            </span>
                        )}
                        <a className="eia-molted" href={adresseMoltedStudio()} target="_blank" rel="noopener noreferrer" onClick={ouvrirMolted}
                            title={tooltipsEnabled ? t('Expert IA propulsé par Molted') : undefined}>
                            <span>Molted.cloud</span>
                            <img src={logoMolted} alt={t('Logo Molted')} />
                        </a>
                    </div>
                    {moltedBloque && (
                        <p className="eia-note" role="status">
                            {moltedBloque === 'copiee'
                                ? t('Cette page est affichée dans un cadre qui bloque l’ouverture d’un nouvel onglet. Adresse copiée : collez-la dans un onglet.')
                                : t('Cette page est affichée dans un cadre qui bloque l’ouverture d’un nouvel onglet. Ouvrez {adresse} dans un onglet.', { adresse: adresseMoltedStudio().replace('https://', '') })}
                        </p>
                    )}

                    {!nouveau && (<>
                    <p className="eia-intro">{t('Données d’entrée exploitées par l’expert :')}</p>
                    <div className="eia-elements" role="group" aria-label={t('Données d’entrée exploitées')}>
                        {elements.map(e => {
                            const coche = e.renseigne && !retires.includes(e.id);
                            return (
                                <div key={e.id} className={`eia-element${coche ? ' eia-coche' : ''}${e.renseigne ? '' : ' eia-vide'}`}>
                                    <button type="button" className="eia-element-bouton" aria-pressed={coche} disabled={!e.renseigne}
                                        onClick={() => basculer(e.id)}
                                        title={tooltipsEnabled ? (e.renseigne
                                            ? (coche ? t('Cliquer pour que l’expert ne l’exploite pas (il reste dans le fichier joint)') : t('Cliquer pour que l’expert l’exploite'))
                                            : t('Non renseigné dans le dossier')) : undefined}>
                                        <span className="eia-coche-case" aria-hidden="true">{coche ? '✓' : ''}</span>
                                        <span className="eia-element-texte"><b>{e.label}</b><small>{e.detail}</small></span>
                                    </button>
                                    {!e.renseigne && e.onOuvrir && (
                                        <button type="button" className="eia-completer" onClick={e.onOuvrir}
                                            aria-label={t('Compléter {element}', { element: e.label })}>{t('Compléter')}</button>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    {manquants > 0 && (
                        <p className="eia-note">
                          {manquants === 1
                              ? t('Un élément manque : l’étude sera moins précise. Complétez-le, la liste se met à jour d’elle-même.')
                              : t('{n} éléments manquent : l’étude sera moins précise. Complétez-les, la liste se met à jour d’elle-même.', { n: manquants })}
                        </p>
                    )}
                    <p className="eia-note">{t('Le fichier projet joint est complet : l’expert peut aussi s’appuyer sur une donnée décochée, par exemple sur le plan du carrefour s’il doit le schématiser.')}</p>
                    </>)}

                    <div className="eia-champ">
                        <div className="eia-prompt-entete">
                            <label htmlFor="eia-prompt" className="eia-prompt-invite" title={tooltipsEnabled ? infobulleContexte() : undefined}>
                                Molted <span aria-hidden="true">›</span>
                            </label>
                            <div className="eia-suggestions" ref={liste}>
                                <button type="button" className="eia-suggestions-bouton" aria-expanded={listeOuverte}
                                    onClick={() => setListeOuverte(o => !o)}
                                    title={tooltipsEnabled ? t('Phrases toutes faites à ajouter au prompt') : undefined}>
                                    {t('Suggestions')} <span aria-hidden="true">{listeOuverte ? '▴' : '▾'}</span>
                                </button>
                                {listeOuverte && (
                                    <div className="eia-suggestions-liste" ref={listeDeroulante} role="group" aria-label={t('Suggestions')}>
                                        {suggestionsPrompt().map(sug => (
                                            <label key={sug.id} className="eia-suggestion">
                                                <input type="checkbox" checked={objectif.includes(sug.texte)}
                                                    onChange={() => setObjectif(p => basculerPhrase(p, sug.texte))} />
                                                <span>{sug.texte}</span>
                                            </label>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                        <textarea id="eia-prompt" rows={6} value={objectif} onChange={ev => setObjectif(ev.target.value)}
                            title={tooltipsEnabled ? infobulleContexte() : undefined}
                            placeholder={nouveau
                                ? t('Carrefour à concevoir : localisation, origine des données, contraintes…')
                                : planExistant
                                ? t('Objectifs, contexte, contraintes, difficultés : réduire l’attente, favoriser les bus…')
                                : t('Contexte, contraintes, difficultés observées…')}
                            aria-label={t('Objectif ou autre information')} />
                    </div>

                    <div className="modal-actions">
                        {importerEtude && (
                            <button className="modal-btn modal-btn-secondary eia-importer" onClick={importerEtude}
                                title={tooltipsEnabled ? (nouveau
                                    ? t('Ouvre le projet rendu par l’agent.')
                                    : t('Ajoute les plans de feux rendus par l’agent en nouveaux onglets, sans modifier les vôtres.')) : undefined}>
                                {t('Importer l’étude rendue')}
                            </button>
                        )}
                        <button className="modal-btn modal-btn-secondary" onClick={onClose}>{t('Annuler')}</button>
                        <button className="modal-btn modal-btn-primary" disabled={(nouveau || retenus.length === 0) && objectif.trim() === ''}
                            title={tooltipsEnabled ? t('Prépare la demande et indique comment la poursuivre avec l’agent Molted.') : undefined}
                            onClick={valider}>
                            {t('Valider et continuer')}
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    );
};

export default ExpertIADialog;
