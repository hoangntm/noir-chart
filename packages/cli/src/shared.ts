import { readFile } from 'node:fs/promises';
import { relative, isAbsolute, resolve, sep } from 'node:path';

export const defaultRegistry = 'https://chart.noir.io.vn/r';
export const configName = 'noir-chart.json';
export const configSchema = 'https://chart.noir.io.vn/schema/noir-chart.json';
export const frameworks = ['react', 'angular'] as const;
export const managers = ['npm', 'pnpm', 'yarn', 'bun'] as const;
export type Framework = (typeof frameworks)[number];
export type Manager = (typeof managers)[number];
export type JsonObject = Record<string, unknown>;

export interface Config {
  $schema?: string;
  framework: Framework;
  registry?: string;
  packageManager?: Manager;
  style: { tailwind: boolean; css: string };
  paths: { components: string; lib?: string; hooks?: string };
}

export interface Context {
  cwd: string;
  yes: boolean;
  dryRun: boolean;
  signal: AbortSignal;
  ask(message: string): Promise<string>;
  log(message: string): void;
  warn(message: string): void;
}

export class CliError extends Error {
  constructor(
    readonly code: number,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

export function object(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function dict(value: unknown): JsonObject {
  return object(value) ? value : {};
}

export function isFramework(value: unknown): value is Framework {
  return value === 'react' || value === 'angular';
}

export function isManager(value: unknown): value is Manager {
  return managers.some((manager) => value === manager);
}

export function missing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

export async function readOptional(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if (!missing(error)) throw error;
  }
}

export function within(root: string, path: string): boolean {
  const suffix = relative(root, path);
  return (
    suffix !== '..' && !suffix.startsWith(`..${sep}`) && !isAbsolute(suffix)
  );
}

export function projectPath(root: string, path: string, code: number): string {
  if (
    !path.trim() ||
    /[\\\0]/.test(path) ||
    isAbsolute(path) ||
    /^[a-z]:/i.test(path)
  ) {
    throw new CliError(code, `Unsafe project path ${JSON.stringify(path)}.`);
  }
  const absolute = resolve(root, path);
  if (!within(root, absolute))
    throw new CliError(code, `Path escapes the project: ${path}.`);
  return absolute;
}

export function lf(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

export function formatJson(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}
