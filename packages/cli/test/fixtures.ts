import { mkdir, mkdtemp, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Config, Context, JsonObject } from '../src/shared.js';

export async function temp(prefix: string) {
  return realpath(await mkdtemp(join(tmpdir(), prefix)));
}

export async function put(root: string, file: string, value: unknown) {
  const path = join(root, file);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(
    path,
    typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`,
  );
  return path;
}

export function context(
  cwd: string,
  overrides: Partial<Context> = {},
): Context {
  return {
    cwd,
    yes: true,
    dryRun: false,
    signal: new AbortController().signal,
    ask: () => Promise.reject(new Error('Unexpected prompt')),
    log: () => {},
    warn: () => {},
    ...overrides,
  };
}

export const reactPackage = {
  dependencies: { react: '^19.0.0', next: '^16.0.0' },
};
export const angularPackage = { dependencies: { '@angular/core': '^20.0.0' } };
export const angularConfig = {
  projects: {
    demo: {
      projectType: 'application',
      architect: { build: { options: { styles: ['src/styles.scss'] } } },
    },
  },
};
export const reactConfig: Config = {
  framework: 'react',
  style: { tailwind: false, css: 'src/index.css' },
  paths: { components: 'src/components', lib: 'src/lib', hooks: 'src/hooks' },
};

export async function project(
  root: string,
  kind: 'next-tailwind' | 'next' | 'vite' | 'angular' | 'angular-tailwind',
  pkg?: JsonObject,
) {
  const angular = kind.startsWith('angular');
  const tailwind = kind.endsWith('tailwind');
  const path = angular
    ? 'src/styles.scss'
    : kind === 'vite'
      ? 'src/index.css'
      : 'src/app/globals.css';
  await put(root, 'package.json', {
    ...(angular
      ? angularPackage
      : kind === 'vite'
        ? {
            dependencies: { react: '^19.0.0' },
            devDependencies: { vite: '^6.0.0' },
          }
        : reactPackage),
    ...(tailwind ? { devDependencies: { tailwindcss: '^4.0.0' } } : {}),
    ...pkg,
  });
  if (angular) await put(root, 'angular.json', angularConfig);
  await put(
    root,
    path,
    tailwind ? '@import "tailwindcss";\n' : 'body { margin: 0; }\n',
  );
  return path;
}
