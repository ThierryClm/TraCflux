// Vérifie les traductions : chaque texte passé à t('…') dans src/ doit avoir
// sa traduction anglaise dans src/i18n/en/*.ts.
//   node scripts/i18n-check.mjs            → résumé, code 1 s'il manque des textes
//   node scripts/i18n-check.mjs --missing  → liste les textes manquants (fichier:ligne)
//   node scripts/i18n-check.mjs --unused   → liste aussi les clés inutilisées
//   node scripts/i18n-check.mjs src/App.tsx … → limite la vérification à ces fichiers
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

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
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
    return null;
}

// Dictionnaire anglais
const EN = new Map();
const dossierEn = path.join(racine, 'src/i18n/en');
for (const f of fs.readdirSync(dossierEn)) {
    if (f === 'index.ts' || !f.endsWith('.ts')) continue;
    const src = ts.createSourceFile(f, fs.readFileSync(path.join(dossierEn, f), 'utf8'), ts.ScriptTarget.Latest, true);
    const visiter = n => {
        if (ts.isPropertyAssignment(n)) {
            const cle = ts.isIdentifier(n.name) ? n.name.text : texteLitteral(n.name);
            const val = texteLitteral(n.initializer);
            if (cle !== null) {
                if (EN.has(cle) && EN.get(cle).valeur !== val) console.warn(`Clé en double avec deux traductions (${f} / ${EN.get(cle).fichier}) : ${cle}`);
                EN.set(cle, { valeur: val, fichier: f });
            }
        }
        ts.forEachChild(n, visiter);
    };
    visiter(src);
}

const utilisees = new Set();
const manquantes = [];
let appelsNonLitteraux = 0;
const fichiers = fichiersDemandes.length ? fichiersDemandes : lister(path.join(racine, 'src')).filter(f => !f.includes(`${path.sep}i18n${path.sep}`));
for (const f of fichiers) {
    const code = fs.readFileSync(f, 'utf8');
    const src = ts.createSourceFile(f, code, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visiter = n => {
        if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 't' && n.arguments.length) {
            const cle = texteLitteral(n.arguments[0]);
            if (cle === null) appelsNonLitteraux++;
            else {
                utilisees.add(cle);
                if (!EN.has(cle)) {
                    const { line } = src.getLineAndCharacterOfPosition(n.getStart());
                    manquantes.push(`${path.relative(racine, f)}:${line + 1}  ${JSON.stringify(cle)}`);
                }
            }
        }
        ts.forEachChild(n, visiter);
    };
    visiter(src);
}

if (args.includes('--missing') || args.includes('--unused')) manquantes.forEach(m => console.log('MANQUANT ' + m));
if (args.includes('--unused') && !fichiersDemandes.length) {
    for (const [cle, { fichier }] of EN) if (!utilisees.has(cle)) console.log(`INUTILISÉE ${fichier}  ${JSON.stringify(cle)}`);
}
console.log(`${utilisees.size} textes traduisibles, ${EN.size} traductions, ${manquantes.length} manquantes, ${appelsNonLitteraux} appels t() non littéraux.`);
process.exit(manquantes.length ? 1 : 0);
