import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { basename } from 'node:path';

const root = new URL('../../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('registry/react/registry.json', root), 'utf8'));
const destination = new URL('./dist/presets/', import.meta.url);

// Registry dependencies are placed together in the installer's layout.
await mkdir(destination, { recursive: true });
await Promise.all(manifest.items.flatMap((item) => (item.files ?? []).map(({ path }) =>
  copyFile(new URL(path, root), new URL(basename(path), destination)),
)));
