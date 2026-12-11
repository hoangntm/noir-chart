'use client';

import { fixtureLabel } from './fixture-label';

export function FixturePanel({
  caption,
  emphasis,
}: {
  caption: string;
  emphasis?: boolean;
}) {
  return <span data-emphasis={emphasis}>{caption || fixtureLabel}</span>;
}
