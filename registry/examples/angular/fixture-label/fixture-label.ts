import { ChangeDetectionStrategy, Component } from '@angular/core';

export const fixtureLabel = 'Synthetic registry fixture';

@Component({
  selector: 'app-fixture-label',
  template: '<span>{{ label }}</span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FixtureLabel {
  readonly label = fixtureLabel;
}
