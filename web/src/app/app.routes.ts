import { Routes } from '@angular/router';
import { UploadComponent } from './upload.component';
import { RunComponent } from './run.component';
import { ResultsComponent } from './results.component';

export const routes: Routes = [
  { path: '', component: UploadComponent },
  { path: 'run/:id', component: RunComponent },
  { path: 'results/:id', component: ResultsComponent },
  { path: '**', redirectTo: '' },
];
