// Lægger optagelsesmail.html ind i optagelsesmail.gs (mellem BEGIN HTML og END HTML), så Apps Script kun skal have én fil.
// Kør fra platform/mentorgruppen:  node mail/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('.', import.meta.url);
const html = readFileSync(new URL('optagelsesmail.html', dir), 'utf8').replace(/<!--[\s\S]*?-->\n?/g, '');
const gs = readFileSync(new URL('optagelsesmail.gs', dir), 'utf8');
const blok = `// BEGIN HTML\nconst HTML_TEMPLATE = ${JSON.stringify(html)};\n// END HTML`;
writeFileSync(new URL('optagelsesmail.gs', dir), gs.replace(/\/\/ BEGIN HTML[\s\S]*?\/\/ END HTML/, blok));
console.log('optagelsesmail.gs opdateret');
