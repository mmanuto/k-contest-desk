import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Subject, timer } from 'rxjs';
import { exhaustMap, takeUntil, catchError } from 'rxjs/operators';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';

@Component({selector: 'app-awards', templateUrl: './awards.component.html', styleUrls: ['./awards.component.scss']})
export class AwardsComponent implements OnInit, OnDestroy {
  categories: any[] = [];
  competitionId = '';
  competitionName = '';
  search = '';
  error = '';
  loading = true;
  saving = false;
  selected: any = null;
  updatedAt: Date;
  private destroyed = new Subject<void>();
  private completed = new Set<string>();
  constructor(private http: HttpClient) {}
  get filtered(): any[] {
    const term = this.search.trim().toLocaleLowerCase('it');
    return this.categories.filter(category => [category.id, category.label, ...category.podium.map(row => row.name + ' ' + row.club)].join(' ').toLocaleLowerCase('it').includes(term));
  }
  ngOnInit(): void {
    timer(0, 15000).pipe(exhaustMap(() => this.http.post(environment.BASEAPPURL + 'awards/pending', {}).pipe(catchError(() => of(null)))), takeUntil(this.destroyed)).subscribe((response: any) => {
      this.loading = false;
      if (!response?.result?.success) { this.error = response?.result?.message || 'Connessione non disponibile. I dati visualizzati potrebbero non essere aggiornati.'; return; }
      const data = response.result.data;
      if (this.competitionId && this.competitionId !== data.competition_id) { this.completed.clear(); if (!this.saving) this.selected = null; }
      this.competitionId = data.competition_id;
      this.competitionName = data.competition_name;
      this.categories = data.categories.filter(category => !this.completed.has(category.id));
      if (this.selected && !this.saving && !this.categories.some(category => category.id === this.selected.id)) this.selected = null;
      this.error = '';
      this.updatedAt = new Date();
    });
  }
  complete(): void {
    if (!this.selected || this.saving) return;
    const id = this.selected.id;
    this.saving = true;
    this.http.post(environment.BASEAPPURL + 'awards/complete', {competition_id: this.competitionId, categorycode_id: id}).pipe(takeUntil(this.destroyed)).subscribe({
      next: (response: any) => {
        this.saving = false;
        if (!response.result?.success) { this.error = response.result?.message || 'Premiazione non salvata.'; return; }
        this.completed.add(id);
        this.categories = this.categories.filter(category => category.id !== id);
        this.selected = null;
      },
      error: () => { this.saving = false; this.error = 'Esito non verificato. Attendi l’aggiornamento o riprova: la conferma non viene duplicata.'; }
    });
  }
  trackCategory(index: number, category: any): string { return category.id; }
  ngOnDestroy(): void { this.destroyed.next(); this.destroyed.complete(); }
}
