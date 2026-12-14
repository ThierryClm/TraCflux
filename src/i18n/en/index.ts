/**
 * Dictionnaire anglais : clé = texte français exact passé à `t()`.
 * Un fichier par zone de l'application, fusionnés ici.
 */
const modules = import.meta.glob<{ default: Record<string, string> }>('./*.ts', { eager: true });

export const EN: Record<string, string> = Object.assign(
    {},
    ...Object.entries(modules)
        .filter(([chemin]) => !chemin.endsWith('/index.ts'))
        .map(([, m]) => m.default),
);
