import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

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

const angularRequire = createRequire(
  join(root, 'packages/angular/package.json'),
);

function angularInputs(checker, compiler, component) {
  const inputs = new Map();
  const declaration = component.valueDeclaration;
  const metadata = compiler.getMeta(declaration);
  if (!metadata?.isComponent)
    throw new Error('The Angular export must be a component.');
  const instance = checker.getDeclaredTypeOfSymbol(component);
  const inheritance = [];
  for (
    let meta = metadata;
    meta;
    meta = meta.baseClass?.node && compiler.getMeta(meta.baseClass.node)
  ) {
    inheritance.unshift(meta);
  }
  for (const meta of inheritance) {
    for (const input of meta.inputs) {
      const field = instance.getProperty(input.classPropertyName);
      const fieldType = checker.getTypeOfSymbolAtLocation(field, declaration);
      let type = fieldType;
      if (input.isSignal) {
        const brand = fieldType
          .getProperties()
          .find((property) =>
            property.getName().startsWith('__@ɵINPUT_SIGNAL_BRAND_WRITE_TYPE@'),
          );
        if (!brand)
          throw new Error(
            `Cannot read the Angular signal input type for ${input.bindingPropertyName}.`,
          );
        type = checker.getTypeOfSymbolAtLocation(brand, declaration);
      } else if (input.transform) {
        type = checker.getTypeFromTypeNode(input.transform.type.node);
      }
      inputs.set(input.bindingPropertyName, { type, required: input.required });
    }
  }
  return inputs;
}

function properties(checker, type, location) {
  return new Map(
    type?.getProperties().map((property) => [
      property.getName(),
      {
        required: !(property.flags & ts.SymbolFlags.Optional),
        type: checker.getTypeOfSymbolAtLocation(property, location),
      },
    ]),
  );
}

function sameType(checker, a, b, optional) {
  const members = (type) =>
    (type.isUnion() ? type.types : [type]).filter(
      (member) => !optional || !(member.flags & ts.TypeFlags.Undefined),
    );
  const assignable = (left, right) =>
    members(left).every(
      (type) =>
        !(type.flags & ts.TypeFlags.Any) &&
        members(right).some((target) =>
          checker.isTypeAssignableTo(type, target),
        ),
    );
  return assignable(a, b) && assignable(b, a);
}

function checkContract({ framework, name, program, angular, entry, contract }) {
  const checker = program.getTypeChecker();
  function exported(path, name) {
    const file = program.getSourceFile(path);
    const symbol = file && checker.getSymbolAtLocation(file);
    const item =
      symbol &&
      checker
        .getExportsOfModule(symbol)
        .find((item) => item.getName() === name);
    if (!item) throw new Error(`${path} must export ${name}.`);
    return item.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(item)
      : item;
  }

  const component = exported(
    entry,
    name
      .split('-')
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join(''),
  );
  const contractType = exported(contract, 'Inputs');
  const expected = properties(
    checker,
    checker.getDeclaredTypeOfSymbol(contractType),
    contractType.declarations[0],
  );
  let actual;
  if (framework === 'angular') {
    actual = angularInputs(checker, angular.compiler, component);
  } else {
    const declaration = component.valueDeclaration;
    const signature = checker
      .getTypeOfSymbolAtLocation(component, declaration)
      .getCallSignatures()[0];
    if (!signature)
      throw new Error('The React export must be a component function.');
    const props = signature.getParameters()[0];
    actual = properties(
      checker,
      props && checker.getTypeOfSymbolAtLocation(props, declaration),
      declaration,
    );
  }
  for (const key of new Set([...expected.keys(), ...actual.keys()])) {
    const wanted = expected.get(key);
    const found = actual.get(key);
    if (
      !wanted ||
      !found ||
      wanted.required !== found.required ||
      !sameType(checker, wanted.type, found.type, !wanted.required)
    ) {
      const describe = (input) =>
        input
          ? `${input.required ? 'required' : 'optional'} ${checker.typeToString(input.type)}`
          : 'absent';
      throw new Error(
        `Public input ${key} expected ${describe(wanted)}, got ${describe(found)}.`,
      );
    }
  }
}

export async function typecheckItems(framework, name, files, contract) {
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
    const entry = join(
      staged,
      'components/charts',
      `${name}.${framework === 'react' ? 'tsx' : 'ts'}`,
    );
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
        files: [...sources, contract],
      }),
    );
    let angular;
    let program;
    let diagnostics;
    if (framework === 'angular') {
      const ng = await import(
        pathToFileURL(angularRequire.resolve('@angular/compiler-cli')).href
      );
      const { rootNames, options, errors } = ng.readConfiguration(config);
      angular = new ng.NgtscProgram(
        rootNames,
        options,
        ng.createCompilerHost({ options }),
      );
      program = angular.getTsProgram();
      diagnostics = [
        ...errors,
        ...angular.getNgOptionDiagnostics(),
        ...angular.getNgStructuralDiagnostics(),
        ...angular.getNgSemanticDiagnostics(),
      ];
    } else {
      const { config: json, error } = ts.readConfigFile(
        config,
        ts.sys.readFile,
      );
      const parsed = ts.parseJsonConfigFileContent(json, ts.sys, staged);
      program = ts.createProgram(parsed.fileNames, parsed.options);
      diagnostics = error ? [error, ...parsed.errors] : parsed.errors;
    }
    diagnostics.push(...ts.getPreEmitDiagnostics(program));
    if (diagnostics.length)
      throw new Error(
        ts
          .formatDiagnostics(diagnostics, {
            getCurrentDirectory: () => staged,
            getCanonicalFileName: (file) => file,
            getNewLine: () => '\n',
          })
          .trim(),
      );
    checkContract({ framework, name, program, angular, entry, contract });
  } catch (cause) {
    throw new Error(`${framework}/${name}: ${cause.message}`, { cause });
  } finally {
    await rm(staged, { force: true, recursive: true });
  }
}
