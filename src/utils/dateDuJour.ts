/**
 * Date du jour au format AAAA-MM-JJ, à l'heure locale de l'utilisateur.
 *
 * `toISOString()` donne la date UTC : en France, entre minuit et 1 h (2 h en
 * été), c'est encore celle de la veille.
 */
export const dateDuJour = (d = new Date()): string => {
    const deuxChiffres = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${deuxChiffres(d.getMonth() + 1)}-${deuxChiffres(d.getDate())}`;
};
