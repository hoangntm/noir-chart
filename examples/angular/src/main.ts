import {
  ChangeDetectionStrategy,
  Component,
  provideZonelessChangeDetection,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { NOIR_CHART } from '@noir-ui/chart-angular';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [NOIR_CHART],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<main><h1>noir-chart for Angular</h1></main>',
})
class App {}

bootstrapApplication(App, {
  providers: [provideZonelessChangeDetection()],
}).catch(console.error);
