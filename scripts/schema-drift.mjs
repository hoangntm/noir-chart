import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const sha = (data) => createHash('sha256').update(data).digest('hex');
for (const schema of ['registry.json', 'registry-item.json']) {
  try {
    const url = `https://ui.shadcn.com/schema/${schema}`;
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const current = sha(Buffer.from(await response.arrayBuffer()));
    const vendored = sha(
      await readFile(new URL(`../registry/schema/${schema}`, import.meta.url)),
    );
    if (current !== vendored) {
      throw new Error(
        `vendor ${vendored}, upstream ${current}. Review REGISTRY.md §1 and update the verification record.`,
      );
    }
    console.log(`${schema} matches (${current}).`);
  } catch (error) {
    console.error(`${schema}: ${error.message}`);
    process.exitCode = 1;
  }
}
