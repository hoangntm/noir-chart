import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const workspacePaths = {
  '@noir-ui/chart-core': ['packages/core/src/index.ts'],
  '@noir-ui/chart-react': ['packages/react/src/index.ts'],
  '@noir-ui/chart-angular': ['packages/angular/src/public-api.ts'],
  react: ['packages/react/node_modules/@types/react'],
  'react/*': ['packages/react/node_modules/@types/react/*.d.ts'],
  'react-dom': ['packages/react/node_modules/@types/react-dom'],
  'react-dom/*': ['packages/react/node_modules/@types/react-dom/*.d.ts'],
  '@angular/*': ['packages/angular/node_modules/@angular/*'],
  rxjs: ['packages/angular/node_modules/rxjs'],
  'rxjs/*': ['packages/angular/node_modules/rxjs/*'],
};

async function compiler(framework) {
  if (framework === 'react')
    return fileURLToPath(import.meta.resolve('typescript/bin/tsc'));
  const dir = join(root, 'packages/angular/node_modules/@angular/compiler-cli');
  const angular = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
  return join(dir, angular.bin.ngc);
}

export async function typecheckItems(framework, files) {
  if (!files.length) return;
  const staged = await mkdtemp(join(tmpdir(), `noir-registry-${framework}-`));
  try {
    const sources = [];
    for (const { target, content } of files) {
      // Compile the installed layout so relative imports resolve across items.
      const path = join(staged, target.replace('@components/', 'components/'));
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, content);
      sources.push(path);
    }
    const config = join(staged, 'tsconfig.json');
    await writeFile(
      config,
      JSON.stringify({
        extends: join(root, 'tsconfig.base.json'),
        compilerOptions: {
          baseUrl: root,
          paths: workspacePaths,
          moduleResolution: 'Bundler',
          module: 'ESNext',
          noEmit: true,
          jsx: 'react-jsx',
          experimentalDecorators: true,
          types: [],
        },
        angularCompilerOptions: {
          strictTemplates: true,
          strictInjectionParameters: true,
        },
        files: sources,
      }),
    );
    execFileSync(process.execPath, [await compiler(framework), '-p', config], {
      cwd: root,
      stdio: 'inherit',
    });
  } finally {
    await rm(staged, { force: true, recursive: true });
  }
}
