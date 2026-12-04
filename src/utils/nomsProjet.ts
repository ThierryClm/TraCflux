/** Le nom de fichier identifie la sauvegarde ; le titre décrit le carrefour. */
export const nomSansExtension = (nom: string): string => nom.replace(/\.json$/i, '');

export const nomsALOuverture = (nomFichier: string, titre?: string | null, nomDossier?: string | null) => ({
    // Le nom du dossier vient du fichier ; à défaut seulement, du nom du fichier.
    projectName: nomDossier?.trim() ? nomDossier : nomSansExtension(nomFichier),
    // Le titre du carrefour vient du fichier, et de lui seul : il n'emprunte
    // jamais le nom du fichier. Les deux noms restent indépendants.
    intersectionName: titre ?? ''
});

/** Le dossier suit le fichier ; le titre du carrefour, lui, ne change pas. */
export const nomsALaSauvegarde = (etat: { projectName?: string | null; intersectionName?: string }, nomFichier: string) => ({
    // Un dossier déjà nommé le reste : enregistrer sous un autre fichier ne le renomme pas.
    projectName: etat.projectName?.trim() || nomSansExtension(nomFichier),
    // Un carrefour encore sans titre ne prend plus le nom du fichier : le
    // dossier et le carrefour se nomment séparément.
    intersectionName: etat.intersectionName ?? ''
});

export const nomFichierSuggere = (nomFichier: string | null, titre: string): string => `${nomFichier || titre.trim() || 'projet'}.json`;
