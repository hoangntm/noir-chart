import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const bytes = gzipSync(readFileSync(new URL('./dist/styles.css', import.meta.url)), { level: 9 }).length;
console.log(`React styles.css: ${bytes} B gzip (limit: 5999 B)`);
if (bytes > 5999) process.exitCode = 1;
