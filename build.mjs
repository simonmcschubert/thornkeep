import { readFileSync, writeFileSync } from 'node:fs';
import Bundle from './src/bundle.js';

const read = (file, encoding = 'utf8') => readFileSync(new URL(file, import.meta.url), encoding);
const html = Bundle.assemble(read('index.html'), read);
writeFileSync(new URL('Thornkeep.html', import.meta.url), html);
console.log('Created Thornkeep.html · ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB');
