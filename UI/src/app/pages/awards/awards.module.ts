import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClientModule } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AwardsComponent } from './awards.component';

@NgModule({
  imports: [CommonModule, FormsModule, HttpClientModule, RouterModule.forChild([{path: '', component: AwardsComponent}])],
  declarations: [AwardsComponent]
})
export class AwardsModule {}
