import { readFile } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { CliError, defaultRegistry, isFramework, object } from './shared.js';
import type { Context, Framework, JsonObject } from './shared.js';

export interface RegistryFile {
  path: string;
  type: string;
  target: string;
  content: string;
}

export type CssRules = { [key: string]: string | CssRules };
export interface Item {
  name: string;
  framework: Framework;
  files: RegistryFile[];
  registryDependencies: string[];
  dependencies: string[];
  devDependencies: string[];
  cssVars?: {
    light?: Record<string, string>;
    dark?: Record<string, string>;
    theme?: Record<string, string>;
  };
  css?: CssRules;
}

export interface CatalogItem extends JsonObject {
  name: string;
  title?: string;
  supported: Framework[];
}

export interface ResolvedItem {
  item: Item;
  dependency: boolean;
}

const namePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const types = new Set(
  [
    'lib',
    'block',
    'component',
    'ui',
    'hook',
    'theme',
    'page',
    'file',
    'style',
    'base',
    'font',
    'item',
  ].map((type) => `registry:${type}`),
);
const urlPattern = /^[a-z][a-z0-9+.-]*:/i;
const backoff = [500, 1500];
declare const CLI_VERSION: string;

function invalid(location: string, reason: string): never {
  throw new CliError(4, `Invalid registry data at ${location}: ${reason}.`);
}

function strings(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((entry: unknown) => typeof entry === 'string')
  );
}

function variableMap(value: unknown): value is Record<string, string> {
  return (
    object(value) &&
    Object.entries(value).every(
      ([key, entry]) => /^[\w-]+$/.test(key) && typeof entry === 'string',
    )
  );
}

function cssRules(value: unknown): value is CssRules {
  return (
    object(value) &&
    Object.values(value).every(
      (entry) => typeof entry === 'string' || cssRules(entry),
    )
  );
}

export function validateItem(value: unknown, url: string): Item {
  if (
    !object(value) ||
    typeof value.name !== 'string' ||
    !namePattern.test(value.name) ||
    typeof value.type !== 'string' ||
    !types.has(value.type) ||
    !object(value.meta) ||
    !isFramework(value.meta.framework)
  )
    invalid(url, 'expected an item name, type and meta.framework');

  const files = value.files === undefined ? [] : value.files;
  if (
    !Array.isArray(files) ||
    !files.every(
      (file: unknown) =>
        object(file) &&
        typeof file.path === 'string' &&
        typeof file.type === 'string' &&
        types.has(file.type) &&
        file.type !== 'registry:font' &&
        typeof file.target === 'string' &&
        typeof file.content === 'string',
    )
  ) {
    invalid(url, 'invalid files');
  }
  const registryDependencies =
    value.registryDependencies === undefined ? [] : value.registryDependencies;
  const dependencies =
    value.dependencies === undefined ? [] : value.dependencies;
  const devDependencies =
    value.devDependencies === undefined ? [] : value.devDependencies;
  if (
    !strings(registryDependencies) ||
    !strings(dependencies) ||
    !strings(devDependencies)
  ) {
    invalid(url, 'invalid dependencies');
  }
  const { cssVars, css } = value;
  if (
    cssVars !== undefined &&
    (!object(cssVars) || !Object.values(cssVars).every(variableMap))
  ) {
    invalid(url, 'invalid CSS variables');
  }
  if (css !== undefined && !cssRules(css)) invalid(url, 'invalid CSS rules');
  return {
    name: value.name,
    framework: value.meta.framework,
    files,
    registryDependencies,
    dependencies,
    devDependencies,
    cssVars: cssVars as Item['cssVars'],
    css,
  };
}

export class Registry {
  readonly base: string;
  readonly #allowRemoteHttp: boolean;
  readonly #cache = new Map<string, Promise<unknown>>();

  constructor(
    private readonly ctx: Context,
    configured?: string,
    override = process.env.NOIR_CHART_REGISTRY_URL,
  ) {
    let base: URL;
    try {
      base = new URL(override ?? configured ?? defaultRegistry);
    } catch (cause) {
      throw new CliError(4, 'Invalid registry base URL.', { cause });
    }
    this.#allowRemoteHttp = override !== undefined && base.protocol === 'http:';
    this.#checkUrl(base);
    if (base.search || base.hash)
      throw new CliError(
        4,
        'Registry base URL cannot contain a query or fragment.',
      );
    this.base = base.href.replace(/\/+$/, '');
    if (this.base === 'file:') this.base = 'file://';
  }

  #checkUrl(url: URL, remote = false): void {
    const allowed =
      url.protocol === 'https:' ||
      (!remote && url.protocol === 'file:') ||
      (url.protocol === 'http:' &&
        (this.#allowRemoteHttp ||
          ['localhost', '127.0.0.1'].includes(url.hostname)));
    if (!allowed || url.username || url.password)
      throw new CliError(
        4,
        `Unsupported registry URL: ${url.origin === 'null' ? url.protocol : url.origin}.`,
      );
  }

  #url(source: string): string {
    try {
      const url = new URL(source);
      this.#checkUrl(url);
      url.hash = '';
      return url.href;
    } catch (cause) {
      if (cause instanceof CliError) throw cause;
      throw new CliError(4, `Invalid registry URL: ${source}.`, { cause });
    }
  }

  #argument(argument: string, framework: Framework): string {
    if (isAbsolute(argument) || /^\.\.?[/\\]/.test(argument)) {
      return pathToFileURL(resolve(this.ctx.cwd, argument)).href;
    }
    if (urlPattern.test(argument)) return this.#url(argument);
    if (!namePattern.test(argument))
      throw new CliError(2, `Invalid item argument: ${argument}.`);
    return this.#url(`${this.base}/${framework}/${argument}.json`);
  }

  async #dependency(source: string): Promise<string | undefined> {
    if (source.startsWith(`${defaultRegistry}/`)) {
      return this.#url(`${this.base}${source.slice(defaultRegistry.length)}`);
    }
    if (urlPattern.test(source)) {
      const location = this.#url(source);
      if (location.startsWith('file:'))
        throw new CliError(
          4,
          'External registry dependencies must use HTTP or HTTPS.',
        );
      this.ctx.warn(`Third-party registry item: ${location}.`);
      if (
        this.ctx.yes ||
        this.ctx.dryRun ||
        /^y(es)?$/i.test((await this.ctx.ask('Fetch it? (y/N) ')).trim())
      )
        return location;
      return;
    }
    if (!namePattern.test(source)) {
      throw new CliError(4, 'Invalid shadcn registry dependency name.');
    }
    this.ctx.warn(
      `To install the shadcn dependency yourself, run: npx shadcn add ${source}`,
    );
  }

  async #response(location: string): Promise<string> {
    let address = new URL(location);
    if (address.protocol === 'file:')
      return readFile(address, { encoding: 'utf8', signal: this.ctx.signal });

    let cause: unknown;
    for (let attempt = 0; attempt <= backoff.length; attempt++) {
      address = new URL(location);
      const timeout = AbortSignal.timeout(15_000);
      // AbortSignal.any was added in Node 20.3.0.
      const request = new AbortController();
      const abort = () => request.abort(this.ctx.signal.reason);
      const expire = () => request.abort(timeout.reason);
      this.ctx.signal.throwIfAborted();
      this.ctx.signal.addEventListener('abort', abort, { once: true });
      timeout.addEventListener('abort', expire, { once: true });
      try {
        for (let redirects = 0; redirects <= 10; redirects++) {
          const response = await fetch(address, {
            redirect: 'manual',
            signal: request.signal,
            headers: {
              'User-Agent': `noir-chart-cli/${typeof CLI_VERSION === 'string' ? CLI_VERSION : '0.0.0'}`,
            },
          });
          if (response.ok) return await response.text();
          await response.body?.cancel();
          const redirect = response.headers.get('location');
          if (
            [301, 302, 303, 307, 308].includes(response.status) &&
            redirect !== null
          ) {
            address = new URL(redirect, address);
            this.#checkUrl(address, true);
            continue;
          }
          if (response.status < 500)
            throw new CliError(
              4,
              `Registry request failed: HTTP ${response.status} at ${address.href}.`,
            );
          throw new Error(`HTTP ${response.status} at ${address.href}`);
        }
        throw new CliError(4, `Too many registry redirects from ${location}.`);
      } catch (error) {
        this.ctx.signal.throwIfAborted();
        if (error instanceof CliError) throw error;
        cause = error;
      } finally {
        this.ctx.signal.removeEventListener('abort', abort);
        timeout.removeEventListener('abort', expire);
      }
      if (attempt < backoff.length)
        await setTimeout(backoff[attempt], undefined, {
          signal: this.ctx.signal,
        });
    }
    throw new CliError(
      4,
      `Registry request failed after 3 attempts at ${location}: ${String(cause)}.`,
      { cause },
    );
  }

  async #load(location: string): Promise<unknown> {
    const started = Date.now();
    try {
      return JSON.parse(await this.#response(location));
    } catch (cause) {
      this.ctx.signal.throwIfAborted();
      if (cause instanceof CliError) throw cause;
      throw new CliError(
        4,
        `Could not read registry JSON at ${location}: ${String(cause)}.`,
        { cause },
      );
    } finally {
      if (process.env.DEBUG === 'noir-chart')
        this.ctx.warn(`Registry ${location} (${Date.now() - started} ms).`);
    }
  }

  #json(location: string): Promise<unknown> {
    let request = this.#cache.get(location);
    if (!request) {
      request = this.#load(location);
      this.#cache.set(location, request);
    }
    return request;
  }

  async catalog(): Promise<{ raw: JsonObject[]; items: CatalogItem[] }> {
    const location = this.#url(`${this.base}/index.json`);
    const data = await this.#json(location);
    if (!object(data) || !Array.isArray(data.items))
      invalid(location, 'expected a catalog items array');
    const items: CatalogItem[] = [];
    const raw: JsonObject[] = [];
    for (const value of data.items as unknown[]) {
      if (
        !object(value) ||
        typeof value.name !== 'string' ||
        !namePattern.test(value.name) ||
        (value.title !== undefined && typeof value.title !== 'string') ||
        !object(value.meta) ||
        !Array.isArray(value.meta.frameworks) ||
        !value.meta.frameworks.every(isFramework)
      ) {
        invalid(location, 'invalid catalog item');
      }
      raw.push(value);
      items.push({
        ...value,
        name: value.name,
        title: value.title,
        supported: value.meta.frameworks,
      });
    }
    return { raw, items };
  }

  async #item(location: string, framework: Framework): Promise<Item> {
    const item = validateItem(await this.#json(location), location);
    if (item.framework !== framework) {
      throw new CliError(
        2,
        `${item.name} requires ${item.framework}. This project uses ${framework}.`,
      );
    }
    return item;
  }

  item(argument: string, framework: Framework): Promise<Item> {
    return this.#item(this.#argument(argument, framework), framework);
  }

  async resolve(args: string[], framework: Framework): Promise<ResolvedItem[]> {
    const order = new Map<string, ResolvedItem>();
    const roots = new Set(
      args.map((argument) => this.#argument(argument, framework)),
    );
    const active = new Set<string>();
    const followed = new Map<string, string | undefined>();
    const visit = async (location: string) => {
      if (active.has(location)) {
        throw new CliError(
          4,
          `Registry dependency cycle: ${[...active, location].join(' -> ')}.`,
        );
      }
      if (order.has(location)) return;
      active.add(location);
      const item = await this.#item(location, framework);
      for (const dependency of item.registryDependencies) {
        if (!followed.has(dependency))
          followed.set(dependency, await this.#dependency(dependency));
        const next = followed.get(dependency);
        if (next) await visit(next);
      }
      active.delete(location);
      order.set(location, { item, dependency: !roots.has(location) });
    };
    for (const location of roots) await visit(location);
    return [...order.values()];
  }
}
