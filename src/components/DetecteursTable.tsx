import { useState } from 'react';
import LocalInput from './LocalInput';
import { useConfirm } from './ConfirmProvider';
import { MentionVerrou, ZoneVerrouSaisie } from '../utils/verrouSaisie';
import {
    CATEGORIES_DETECTEUR,
    changerCategorie,
    creerDetecteur,
    descriptionDimension,
    dimensionDepuisSaisie,
    dimensionSaisissable,
    dupliquerDetecteur,
    trierDetecteurs,
    type ColonneTriDetecteur,
    type SensTri
} from '../utils/detecteurs';
import type { CategorieDetecteur, Detecteur, Groupe } from '../types/projet';
import './DetecteursTable.css';
import { t } from '../i18n';

interface DetecteursTableProps {
    detecteurs: Detecteur[];
    groups: Groupe[];
    onChange: (detecteurs: Detecteur[]) => void;
    onDetach?: () => void;
    /** En fenêtre détachée, le bandeau porte déjà le titre. */
    titreEnBandeau?: boolean;
}

/** Tableau de saisie des détecteurs de terrain (onglet Détecteurs). */
const DetecteursTable = ({
    detecteurs,
    groups,
    onChange,
    onDetach,
    titreEnBandeau = false
}: DetecteursTableProps) => {
    const askConfirm = useConfirm();
    // Tri d'affichage seulement : l'ordre enregistré des détecteurs ne change pas.
    // Un clic trie en croissant, le deuxième en décroissant, le troisième revient
    // à l'ordre de saisie.
    const [tri, setTri] = useState<{ colonne: ColonneTriDetecteur; sens: SensTri } | null>(null);
    const lignes = tri ? trierDetecteurs(detecteurs, tri.colonne, tri.sens) : detecteurs;

    const changerTri = (colonne: ColonneTriDetecteur) => {
        setTri(actuel => {
            if (actuel?.colonne !== colonne) return { colonne, sens: 'croissant' };
            return actuel.sens === 'croissant' ? { colonne, sens: 'decroissant' } : null;
        });
    };

    const enTeteTriable = (colonne: ColonneTriDetecteur, libelle: string, aide: string) => {
        const sens = tri?.colonne === colonne ? tri.sens : null;
        const prochain = sens === null ? t('croissant') : sens === 'croissant' ? t('décroissant') : t('ordre de saisie');
        return (
            <th aria-sort={sens === 'croissant' ? 'ascending' : sens === 'decroissant' ? 'descending' : 'none'}>
                <button
                    type="button"
                    className={`detecteurs-tri ${sens ? 'actif' : ''}`}
                    data-verrou-autorise
                    onClick={() => changerTri(colonne)}
                    title={t('{aide} — cliquer pour trier : {ordre}', { aide, ordre: prochain })}
                >
                    {libelle}
                    <span className="detecteurs-tri-sens" aria-hidden="true">
                        {sens === 'croissant' ? ' ▲' : sens === 'decroissant' ? ' ▼' : ' ⇅'}
                    </span>
                </button>
            </th>
        );
    };

    const remplacer = (id: number, updates: Partial<Detecteur>) => {
        onChange(detecteurs.map(d => (d.id === id ? { ...d, ...updates } : d)));
    };

    const ajouter = () => {
        onChange([...detecteurs, creerDetecteur(detecteurs)]);
    };

    const dupliquer = (id: number) => {
        onChange(dupliquerDetecteur(detecteurs, id));
    };

    const supprimer = async (detecteur: Detecteur) => {
        const ok = await askConfirm({
            title: t('Supprimer le détecteur'),
            message: detecteur.nom.trim()
                ? t('Supprimer « {nom} » ?', { nom: detecteur.nom.trim() })
                : t('Supprimer « ce détecteur » ?'),
            confirmLabel: t('Supprimer'),
            danger: true
        });
        if (ok) onChange(detecteurs.filter(d => d.id !== detecteur.id));
    };

    const libelleGroupe = (id: number): string => {
        const groupe = groups.find(g => g.id === id);
        if (!groupe) return `G${id}`;
        return groupe.name.trim() ? `G${id} — ${groupe.name}` : `G${id}`;
    };

    return (
        <ZoneVerrouSaisie section="detecteurs">
            <div className="detecteurs-container">
                {!titreEnBandeau && (
                    <h3 className="detecteurs-titre">
                        {t('Détecteurs')} <MentionVerrou section="detecteurs" />
                        {onDetach && (
                            <button
                                className="detach-btn"
                                data-verrou-autorise
                                onClick={onDetach}
                                title={t('Détacher dans une fenêtre séparée')}
                            >
                                {t('Détacher')}
                            </button>
                        )}
                    </h3>
                )}

                <table className="detecteurs-table">
                    <thead>
                        <tr>
                            {enTeteTriable('nom', t('Nom'), t('Nom du détecteur'))}
                            {enTeteTriable('categorie', t('Type'), t('Type de détecteur'))}
                            {enTeteTriable('gf', 'GF', t('Groupe de feu concerné'))}
                            <th title={t('Longueur d’une boucle, en mètres')}>{t('Dim. (m)')}</th>
                            <th aria-label={t('Actions')} />
                        </tr>
                    </thead>
                    <tbody>
                        {lignes.map(d => {
                            const sansDimension = !dimensionSaisissable(d.categorie);
                            return (
                                <tr key={d.id}>
                                    <td>
                                        <LocalInput
                                            className="input-nom-detecteur"
                                            aria-label={t('Nom du détecteur')}
                                            value={d.nom}
                                            onCommit={(valeur) => remplacer(d.id, { nom: valeur })}
                                            selectOnFocus={/^Détecteur \d+$/.test(d.nom)}
                                        />
                                    </td>
                                    <td>
                                        <select
                                            className="input-categorie-detecteur"
                                            aria-label={t('Type du détecteur')}
                                            value={d.categorie}
                                            onChange={(e) => {
                                                const categorie = e.target.value as CategorieDetecteur;
                                                onChange(detecteurs.map(x => (x.id === d.id ? changerCategorie(x, categorie) : x)));
                                            }}
                                        >
                                            {CATEGORIES_DETECTEUR.map(c => (
                                                <option key={c.valeur} value={c.valeur}>{c.libelle}</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td>
                                        <select
                                            className="input-gf-detecteur"
                                            aria-label={t('Groupe de feu du détecteur')}
                                            value={d.gf === null ? '' : String(d.gf)}
                                            onChange={(e) => remplacer(d.id, {
                                                gf: e.target.value === '' ? null : Number(e.target.value)
                                            })}
                                        >
                                            <option value="">{t('— Aucun —')}</option>
                                            {groups.map(g => (
                                                <option key={g.id} value={g.id}>{libelleGroupe(g.id)}</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td>
                                        <LocalInput
                                            className="input-dimension-detecteur"
                                            aria-label={t('Dimension du détecteur')}
                                            value={dimensionSaisissable(d.categorie) ? (d.dimension ?? '') : ''}
                                            onCommit={(valeur) => remplacer(d.id, {
                                                dimension: dimensionDepuisSaisie(valeur, d.categorie)
                                            })}
                                            disabled={!dimensionSaisissable(d.categorie)}
                                            placeholder={sansDimension ? '—' : ''}
                                            title={descriptionDimension(d.categorie)}
                                        />
                                    </td>
                                    <td className="col-actions">
                                        <button
                                            className="btn-dupliquer-detecteur"
                                            onClick={() => dupliquer(d.id)}
                                            title={t('Dupliquer ce détecteur')}
                                        >
                                            ⧉
                                        </button>
                                        <button
                                            className="btn-supprimer-detecteur"
                                            onClick={() => { void supprimer(d); }}
                                            title={t('Supprimer ce détecteur')}
                                        >
                                            ×
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>

                {detecteurs.length === 0 && (
                    <p className="detecteurs-vide">
                        {t('Aucun détecteur. Ajoutez-en un avec le bouton ci-dessous.')}
                    </p>
                )}

                <button className="btn-ajouter-detecteur" onClick={ajouter}>
                    {t('+ Ajouter un détecteur')}
                </button>

                <p className="detecteurs-note">
                    {t('Les boucles font 1 m de large : seule leur longueur se saisit. La boucle de comptage est proposée à 2 m, posée après le carrefour.')}
                </p>
            </div>
        </ZoneVerrouSaisie>
    );
};

export default DetecteursTable;
