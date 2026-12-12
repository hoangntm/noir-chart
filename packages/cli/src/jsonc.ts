import { dict } from './shared.js';

const quoted = '"(?:\\\\.|[^"\\\\])*"';
const comment = '\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\r\\n]*';

export function jsonc(source: string) {
  const withoutComments = source.replace(
    new RegExp(`${quoted}|${comment}`, 'g'),
    (token) => (token.startsWith('"') ? token : ' '),
  );
  return dict(
    JSON.parse(
      withoutComments.replace(
        new RegExp(`${quoted}|,(?=\\s*[}\\]])`, 'g'),
        (token) => (token === ',' ? '' : token),
      ),
    ),
  );
}

// The source has already been validated. Keep token offsets so an insertion can preserve comments.
function containerIndex(source: string, path: string[]) {
  const pattern = new RegExp(
    `${quoted}|${comment}|[^\\s{}\\[\\]:,/"]+|[{}\\[\\]:,]`,
    'g',
  );
  const tokens = [...source.matchAll(pattern)].filter(
    ([token]) => !token.startsWith('/'),
  );
  const value = (index: number) => tokens[index]?.[0];
  function skip(index: number) {
    if (value(index) !== '{' && value(index) !== '[') return index + 1;
    let depth = 1;
    while (depth) {
      const token = value(++index);
      if (token === '{' || token === '[') depth++;
      if (token === '}' || token === ']') depth--;
    }
    return index + 1;
  }
  function property(index: number, name: string) {
    if (value(index) !== '{') return;
    let found;
    for (let next = index + 1; value(next) !== '}';) {
      if (JSON.parse(value(next)) === name) found = next + 2;
      next = skip(next + 2);
      if (value(next) === ',') next++;
    }
    return found;
  }
  let index = 0;
  for (const key of path) {
    const next = property(index, key);
    if (next === undefined) throw new Error(`Missing JSONC property ${key}.`);
    index = next;
  }
  return { tokens, index, property };
}

export function prependJsoncArrayString(
  source: string,
  objectPath: string[],
  key: string,
  item: string,
): string {
  const { tokens, index, property } = containerIndex(source, objectPath);
  const array = property(index, key);
  const container = array ?? index;
  if (array !== undefined && tokens[array][0] !== '[')
    throw new Error(`${key} must be an array.`);
  const opening = tokens[container].index + 1;
  const next = tokens[container + 1];
  const whitespace = /^\s*/.exec(source.slice(opening, next.index))?.[0] ?? '';
  const following = next[0] !== ']' && next[0] !== '}';
  const literal = JSON.stringify(item);
  const entry =
    array === undefined ? `${JSON.stringify(key)}: [${literal}]` : literal;
  const padding =
    !following && whitespace.includes('\n') ? `${whitespace}  ` : whitespace;
  return `${source.slice(0, opening)}${padding}${entry}${following ? ',' : ''}${source.slice(opening)}`;
}
