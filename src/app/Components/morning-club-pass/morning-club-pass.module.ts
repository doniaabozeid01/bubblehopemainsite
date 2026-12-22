import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MorningClubPassComponent } from './morning-club-pass.component';
import { MorningClubTiltDirective } from './morning-club-tilt.directive';

@NgModule({
  declarations: [MorningClubPassComponent, MorningClubTiltDirective],
  imports: [
    CommonModule,
    FormsModule,
    RouterModule.forChild([{ path: '', component: MorningClubPassComponent }]),
  ],
})
export class MorningClubPassModule {}
