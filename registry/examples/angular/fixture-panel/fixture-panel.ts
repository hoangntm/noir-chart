import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { fixtureLabel } from './fixture-label';

@Component({
  selector: 'app-fixture-panel',
  template:
    '<span [attr.data-emphasis]="emphasized()">{{ title() || label }}</span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FixturePanel {
  readonly title = input.required<string>({ alias: 'caption' });
  readonly emphasized = input(false, { alias: 'emphasis' });
  readonly label = fixtureLabel;
}
