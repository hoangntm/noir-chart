import { lstat, readdir } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { missing } from './shared.js';

// Look up a second spelling of an existing entry so dry runs need no probe files.
export async function caseSensitiveDirectory(
  directory: string,
): Promise<boolean | undefined> {
  try {
    const entries = await readdir(directory);
    for (const entry of entries) {
      const alternate = entry.replace(/[a-z]/i, (char) =>
        char === char.toLowerCase() ? char.toUpperCase() : char.toLowerCase(),
      );
      if (alternate === entry) continue;
      if (entries.includes(alternate)) return true;
      try {
        await lstat(join(directory, alternate));
        return false;
      } catch (error) {
        if (!missing(error)) throw error;
        return true;
      }
    }
  } catch (error) {
    if (!missing(error)) throw error;
  }
}

export class PathKeys {
  readonly #directories = new Map<string, Promise<boolean>>();
  readonly #keys = new Map<string, Promise<string>>();

  constructor(private readonly root: string) {}

  #sensitive(directory: string): Promise<boolean> {
    let known = this.#directories.get(directory);
    if (!known) {
      known = caseSensitiveDirectory(directory).then((sensitive) => {
        if (sensitive !== undefined) return sensitive;
        if (directory === this.root)
          return process.platform !== 'win32' && process.platform !== 'darwin';
        return this.#sensitive(dirname(directory));
      });
      this.#directories.set(directory, known);
    }
    return known;
  }

  key(path: string): Promise<string> {
    if (path === this.root) return Promise.resolve(path);
    let key = this.#keys.get(path);
    if (!key) {
      const parent = dirname(path);
      const name = basename(path);
      key = Promise.all([this.key(parent), this.#sensitive(parent)]).then(
        ([prefix, sensitive]) =>
          join(prefix, sensitive ? name : name.normalize('NFC').toLowerCase()),
      );
      this.#keys.set(path, key);
    }
    return key;
  }
}
