import { ChangeDetectionStrategy, Component } from '@angular/core';
import { fixtureLabel } from './fixture-label';

@Component({
  selector: 'app-fixture-panel',
  template: '<span>{{ label }}</span>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FixturePanel {
  readonly label = fixtureLabel;
}
