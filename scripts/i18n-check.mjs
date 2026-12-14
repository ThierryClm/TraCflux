// Vérifie les traductions : chaque texte passé à t('…') dans src/ doit avoir
// sa traduction anglaise dans src/i18n/en/*.ts.
//   node scripts/i18n-check.mjs            → résumé, code 1 s'il manque des textes
//   node scripts/i18n-check.mjs --missing  → liste les textes manquants (fichier:ligne)
//   node scripts/i18n-check.mjs --unused   → liste aussi les clés inutilisées
//   node scripts/i18n-check.mjs src/App.tsx … → limite la vérification à ces fichiers
import fs from 'node:fs';
import path from 'node:path';
import { parse } from '@babel/parser';

const racine = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const args = process.argv.slice(2);
const fichiersDemandes = args.filter(a => !a.startsWith('--')).map(f => path.resolve(f));

function lister(dossier) {
    return fs.readdirSync(dossier, { withFileTypes: true }).flatMap(e => {
        const p = path.join(dossier, e.name);
        if (e.isDirectory()) return lister(p);
        return /\.(tsx?|jsx?)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
    });
}

function texteLitteral(n) {
    if (!n) return null;
    if (n.type === 'StringLiteral') return n.value;
    if (n.type === 'TemplateLiteral' && n.expressions.length === 0) return n.quasis[0].value.cooked;
    return null;
}

function analyser(fichier) {
    return parse(fs.readFileSync(fichier, 'utf8'), {
        sourceType: 'module',
        plugins: ['typescript', ...(/x$/.test(fichier) ? ['jsx'] : [])],
        errorRecovery: true,
    });
}

function parcourir(n, visite) {
    if (!n || typeof n.type !== 'string') return;
    visite(n);
    for (const cle of Object.keys(n)) {
        if (cle === 'loc' || cle === 'leadingComments' || cle === 'trailingComments') continue;
        const v = n[cle];
        if (Array.isArray(v)) v.forEach(e => e && typeof e.type === 'string' && parcourir(e, visite));
        else if (v && typeof v.type === 'string') parcourir(v, visite);
    }
}

// Dictionnaire anglais
const EN = new Map();
const dossierEn = path.join(racine, 'src/i18n/en');
for (const f of fs.readdirSync(dossierEn)) {
    if (f === 'index.ts' || !f.endsWith('.ts')) continue;
    parcourir(analyser(path.join(dossierEn, f)).program, n => {
        if (n.type !== 'ObjectProperty') return;
        const cle = n.key.type === 'Identifier' ? n.key.name : texteLitteral(n.key);
        const val = texteLitteral(n.value);
        if (cle === null) return;
        if (EN.has(cle) && EN.get(cle).valeur !== val) console.warn(`Clé en double avec deux traductions (${f} / ${EN.get(cle).fichier}) : ${cle}`);
        EN.set(cle, { valeur: val, fichier: f });
    });
}

const utilisees = new Set();
const manquantes = [];
let appelsNonLitteraux = 0;
const fichiers = fichiersDemandes.length ? fichiersDemandes : lister(path.join(racine, 'src')).filter(f => !f.includes(`${path.sep}i18n${path.sep}`));
for (const f of fichiers) {
    parcourir(analyser(f).program, n => {
        if (n.type === 'CallExpression' && n.callee.type === 'Identifier' && n.callee.name === 't' && n.arguments.length) {
            const cle = texteLitteral(n.arguments[0]);
            if (cle === null) appelsNonLitteraux++;
            else {
                utilisees.add(cle);
                if (!EN.has(cle)) manquantes.push(`${path.relative(racine, f)}:${n.loc.start.line}  ${JSON.stringify(cle)}`);
            }
        }
    });
}

if (args.includes('--missing') || args.includes('--unused')) manquantes.forEach(m => console.log('MANQUANT ' + m));
if (args.includes('--unused') && !fichiersDemandes.length) {
    for (const [cle, { fichier }] of EN) if (!utilisees.has(cle)) console.log(`INUTILISÉE ${fichier}  ${JSON.stringify(cle)}`);
}
console.log(`${utilisees.size} textes traduisibles, ${EN.size} traductions, ${manquantes.length} manquantes, ${appelsNonLitteraux} appels t() non littéraux.`);
process.exit(manquantes.length ? 1 : 0);
