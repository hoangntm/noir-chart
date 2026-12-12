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

function containsAny(checker, type, seen = new Set()) {
  if (type.flags & ts.TypeFlags.Any) return true;
  if (seen.has(type)) return false;
  seen.add(type);
  const child = (type) => containsAny(checker, type, seen);
  if (type.isUnionOrIntersection()) return type.types.some(child);
  if (!(type.flags & ts.TypeFlags.Object)) return false;
  // Date is an opaque chart value. Its native toJSON method accepts any.
  const symbol = type.getSymbol();
  if (symbol?.name === 'Date' && symbol.declarations?.some((node) =>
    /[\\/]typescript[\\/]lib[\\/]lib\..*\.d\.ts$/.test(node.getSourceFile().fileName),
  )) return false;
  if (type.objectFlags & ts.ObjectFlags.Reference) {
    if (checker.getTypeArguments(type).some(child)) return true;
    if (checker.isTupleType(type)) return false;
    // Type arguments cover standard generic containers without traversing their library methods.
    if (
      type.target.symbol?.declarations?.some((node) =>
        /[\\/]typescript[\\/]lib[\\/]lib\..*\.d\.ts$/.test(
          node.getSourceFile().fileName,
        ),
      )
    )
      return false;
  }
  if (
    type
      .getProperties()
      .some((property) => child(checker.getTypeOfSymbol(property)))
  )
    return true;
  if (checker.getIndexInfosOfType(type).some(({ type }) => child(type)))
    return true;
  return [...type.getCallSignatures(), ...type.getConstructSignatures()].some(
    (signature) =>
      signature
        .getParameters()
        .some((parameter) => child(checker.getTypeOfSymbol(parameter))) ||
      child(signature.getReturnType()),
  );
}

function sameAcceptedTypes(checker, expected, actual, optional) {
  const members = (types) =>
    types
      .flatMap((type) => (type.isUnion() ? type.types : [type]))
      .filter(
        (member) => !optional || !(member.flags & ts.TypeFlags.Undefined),
      );
  const wanted = members([expected]);
  const found = members(actual);
  const assignable = (left, right) =>
    left.every((type) =>
      right.some((target) => checker.isTypeAssignableTo(type, target)),
    );
  return assignable(wanted, found) && assignable(found, wanted);
}

// Outputs and template/host bindings have framework-specific syntax (API §3.1).
const reactBindings = new Set([
  'className', 'onActiveChange', 'onPointClick', 'onHiddenSeriesChange',
  'centerLabel', 'renderTableToggle', 'content', 'item',
]);

const componentName = (item) =>
  item.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join('');

function checkContract({ framework, name, program, angular, entry, inputTypes }) {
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

  const component = exported(entry, componentName(name));
  const contractType = exported(inputTypes, 'SharedInputs');
  const contractInputs = checker.getDeclaredTypeOfSymbol(contractType);
  const expected = properties(
    checker,
    contractInputs,
    contractType.declarations[0],
  );
  let branches;
  let reactProps;
  if (framework === 'angular') {
    branches = [angularInputs(checker, angular.compiler, component)];
  } else {
    const declaration = component.valueDeclaration;
    const signature = checker
      .getTypeOfSymbolAtLocation(component, declaration)
      .getCallSignatures()[0];
    if (!signature)
      throw new Error('The React export must be a component function.');
    const props = exported(inputTypes, 'ReactInputs');
    reactProps = checker.getDeclaredTypeOfSymbol(props);
    if (reactProps.flags & ts.TypeFlags.Any)
      throw new Error('React props must have a public input type.');
    branches = (reactProps.isUnion() ? reactProps.types : [reactProps]).map((branch) =>
      new Map([...properties(checker, branch, declaration)].filter(([key]) => expected.has(key) || !reactBindings.has(key))),
    );
  }
  checkInputs(checker, expected, branches);
  if (
    reactProps?.isUnion() &&
    (!checker.isTypeAssignableTo(contractInputs, reactProps) ||
      !checker.isTypeAssignableTo(reactProps, contractInputs))
  ) {
    throw new Error(
      'React props accept different input combinations than the shared contract.',
    );
  }
}

function checkInputs(checker, expected, branches) {
  const describe = (input) =>
    input
      ? `${input.required ? 'required' : 'optional'} ${checker.typeToString(input.type)}`
      : 'absent';
  for (const branch of branches) {
    for (const key of new Set([...expected.keys(), ...branch.keys()])) {
      const wanted = expected.get(key);
      const found = branch.get(key);
      if (
        !wanted ||
        !found ||
        wanted.required !== found.required ||
        containsAny(checker, wanted.type) ||
        containsAny(checker, found.type)
      ) {
        throw new Error(
          `Public input ${key} expected ${describe(wanted)}, got ${describe(found)}.`,
        );
      }
    }
  }
  for (const [key, wanted] of expected) {
    const inputs = branches.map((branch) => branch.get(key));
    if (
      !sameAcceptedTypes(
        checker,
        wanted.type,
        inputs.map(({ type }) => type),
        !wanted.required,
      )
    ) {
      const found = [...new Set(inputs.map(describe))].join(' or ');
      throw new Error(
        `Public input ${key} expected ${describe(wanted)}, got ${found}.`,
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
    const inputTypes = join(staged, 'inputs.ts');
    const expected = `export type SharedInputs = import(${JSON.stringify(contract)}).Inputs;\n`;
    const actual = framework === 'react'
      ? `type First<A extends unknown[]> = A extends [] ? object : A[0];
export type ReactInputs = First<Parameters<typeof import('./components/charts/${name}').${componentName(name)}>>;
`
      : '';
    await writeFile(inputTypes, expected + actual);
    sources.push(inputTypes);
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
    checkContract({ framework, name, program, angular, entry, inputTypes });
  } catch (cause) {
    throw new Error(`${framework}/${name}: ${cause.message}`, { cause });
  } finally {
    await rm(staged, { force: true, recursive: true });
  }
}
