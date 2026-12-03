import { Component, OnInit, ViewChild } from '@angular/core';
import { AdminPanelService } from './admin-panel.service';
import { CategoriesService } from '../categories/categories.service';
import { ToastrService } from 'ngx-toastr';
import { LocalStorageService } from 'angular-2-local-storage';


@Component({
  selector: 'admin-panel',
  templateUrl: './admin-panel.component.html',
  styleUrls: ['./admin-panel.component.scss']
})
export class AdminPanleComponent implements OnInit {

  @ViewChild('download', {read: HTMLElement})
  download: HTMLElement;

  competitionData;
  onlineCompetitions: any[] = [];
  selectedCompetitionId = '';
  isLoadingCompetitions = false;
  isSyncing = false;
  demoActive: boolean | null = null;
  demoBusy = false;
  demoError = '';
  medals = {gold: 0, silver: 0, bronze: 0, total: 0, categories: 0};
  medalLoading = false;
  medalError = '';

  constructor(public adminPanelService: AdminPanelService,
    public toastrService: ToastrService, 
    public categoriesService: CategoriesService,
    private localStorageService: LocalStorageService) { }

  ngOnInit() {
    this.loadLocalCompetition();
    this.loadDemoMode();
    this.loadMedalTotals();
  }

  loadDemoMode() {
    this.demoBusy = true;
    this.demoError = '';
    this.adminPanelService.getDemoMode().subscribe({
      next: (response: any) => {
        this.demoBusy = false;
        const active = response.result?.data?.active;
        if (!response.result?.success || typeof active !== 'boolean') {
          this.demoActive = null;
          this.demoError = 'Impossibile verificare la modalità demo.';
          return;
        }
        this.demoActive = active;
        if (!active) {
          this.loadOnlineCompetitions();
        }
      },
      error: () => {
        this.demoBusy = false;
        this.demoActive = null;
        this.demoError = 'Impossibile verificare la modalità demo.';
      }
    });
  }

  toggleDemoMode() {
    if (this.demoActive === null || this.demoBusy || this.isSyncing) { return; }
    const active = !this.demoActive;
    if (!active && !window.confirm('Disattivare la demo? Gli invii riprenderanno. I dati di prova restano nel database locale: per una gara reale usa dati puliti.')) { return; }

    const demoToken = this.localStorageService.get('demoToken');
    if (typeof demoToken !== 'string' || !demoToken) {
      this.toastrService.error('Esci e accedi di nuovo come amministratore.');
      return;
    }
    this.demoBusy = true;
    this.adminPanelService.setDemoMode(active, demoToken).subscribe({
      next: (response: any) => {
        this.demoBusy = false;
        if (!response.result?.success || response.result?.data?.active !== active) {
          this.toastrService.error(response.result?.message || 'Impossibile cambiare la modalità demo.');
          this.loadDemoMode();
          return;
        }
        this.demoActive = active;
        if (active) {
          this.onlineCompetitions = [];
          this.toastrService.success('Modalità demo attiva. Le modifiche resteranno su questo server.');
        } else {
          this.toastrService.success('Modalità demo disattivata. Gli invii riprendono.');
          this.loadOnlineCompetitions();
        }
      },
      error: (error) => {
        this.demoBusy = false;
        this.toastrService.error(error.status === 401 || error.status === 403
          ? 'Esci e accedi di nuovo come amministratore.'
          : 'Impossibile cambiare la modalità demo.');
        this.loadDemoMode();
      }
    });
  }

  loadMedalTotals(){
    this.medalLoading = true;
    this.medalError = '';
    this.categoriesService.getCategories().subscribe({
      next: (response: any) => {
        this.medalLoading = false;
        if (!response.result?.success || !Array.isArray(response.result.data)) {
          this.medalError = 'Impossibile calcolare le medaglie.';
          return;
        }
        const totals = {gold: 0, silver: 0, bronze: 0, total: 0, categories: 0};
        response.result.data.forEach(category => {
          const count = Number(category.n_athletes);
          if (!Number.isFinite(count) || count < 1) { return; }
          totals.categories++;
          totals.gold++;
          if (count >= 2) { totals.silver++; }
          const singleBronze = ['PAL', 'KAG', 'PER'].some(code => String(category.id).includes(code));
          totals.bronze += Math.min(singleBronze ? 1 : 2, Math.max(0, count - 2));
        });
        totals.total = totals.gold + totals.silver + totals.bronze;
        this.medals = totals;
      },
      error: () => {
        this.medalLoading = false;
        this.medalError = 'Impossibile recuperare gli iscritti per categoria.';
      }
    });
  }

  loadLocalCompetition(){
    this.adminPanelService.getCompetitionData().subscribe((response:any) => {
      this.competitionData = response.result.data;
      if (this.competitionData && !this.selectedCompetitionId) {
        this.selectedCompetitionId = this.competitionData.id;
      }
    });
  }

  loadOnlineCompetitions(){
    this.isLoadingCompetitions = true;

    this.adminPanelService.getOnlineCompetitions().subscribe({
      next: (response:any) => {
        this.onlineCompetitions = response.result.data || [];
        this.isLoadingCompetitions = false;
      },
      error: () => {
        this.onlineCompetitions = [];
        this.isLoadingCompetitions = false;
        this.toastrService.error(
          'Impossibile recuperare l\'elenco delle gare dal portale online.',
          'Errore di connessione'
        );
      }
    });
  }

  //------------------------------------------------------- SCAMBIO DATI ----------------------------------------------------------------------------------

  
  syncCompetitionData(){
    if (this.demoActive !== false || this.demoBusy || this.isSyncing) { return; }

    if (!this.selectedCompetitionId) {
      this.toastrService.warning('Seleziona prima la gara da sincronizzare.', 'Gara non selezionata');
      return;
    }

    const selectedCompetition = this.onlineCompetitions.find(
      competition => competition.id === this.selectedCompetitionId
    );
    const competitionName = selectedCompetition
      ? selectedCompetition.nome_gara
      : this.selectedCompetitionId;

    if (!window.confirm(
      `Sincronizzare "${competitionName}"? I dati della gara attualmente presenti sul PC verranno sostituiti.`
    )) {
      return;
    }

    this.isSyncing = true;

    this.adminPanelService.syncCompetitionData(this.selectedCompetitionId).subscribe({
      next: (response:any) => {
        if (!response.result.success) {
          this.isSyncing = false;
          this.toastrService.error('Il portale non ha restituito i dati della gara.', 'Sincronizzazione non riuscita');
          return;
        }

        this.adminPanelService.importCompetitionData(response.result.data).subscribe({
          next: (importResponse:any) => {
            this.isSyncing = false;

            if(importResponse.result.success){
              this.loadLocalCompetition();
              this.loadMedalTotals();
              this.toastrService.success('Caricamento completato', 'Sincronizzazione completata');
            } else {
              this.toastrService.error(
                importResponse.result.message || 'Non è stato possibile importare i dati.',
                'Importazione non riuscita'
              );
            }
          },
          error: () => {
            this.isSyncing = false;
            this.toastrService.error('Errore durante l’importazione locale dei dati.', 'Importazione non riuscita');
          }
        });
      },
      error: () => {
        this.isSyncing = false;
        this.toastrService.error('Errore durante il download dei dati dal portale.', 'Sincronizzazione non riuscita');
      }
    });
  }

  // ======================================================================== FRONTESPIZI =========================================================================

  generaFrontespizi(){

    this.adminPanelService.generaFrontespizi({competitionId: this.competitionData.id}).subscribe(blob => {
      // Crea link per il download
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Frontespizi.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      
      // Nascondi loader...
  }, error => {
      console.error('Errore stampa frontespizi', error);
  });

  }

  // ======================================================================== SINTETICO CATEGORIA ==============================================================

  generaSinteticoCategoria(){

    this.adminPanelService.generaSinteticoCategoria({nomeGara: this.competitionData.nome_gara}).subscribe(blob => {
      // Crea un link temporaneo per scaricare il file
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Sintetico_Categorie.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      
      // Nascondi loader...
    }, error => {
        console.error('Errore stampa', error);
    });


    
  }

  //------------------------------------------------------------------ KUMITE -----------------------------------------------------------------------------------
  
 
  generaTabKumite(){

    let payload = {
      categoryId: null
    }
    this.adminPanelService.printBracketPdf(payload).subscribe((response:any) => {
      // 1. Crea un oggetto Blob con i dati ricevuti
            // response.body contiene i dati binari puri
            const blob = new Blob([response.body], { type: 'application/pdf' });

            // 2. Crea un URL temporaneo per il browser
            const url = window.URL.createObjectURL(blob);

            // 3. Crea un link <a> invisibile nel DOM
            const link = document.createElement('a');
            link.href = url;
            
            // 4. Imposta il nome del file (puoi prenderlo dagli header o metterne uno fisso)
            link.download = payload.categoryId ? 'Tabellone_Singolo.pdf' : 'Tutti_Tabelloni.pdf';
            
            // 5. Simula il click e rimuovi il link
            link.click();
            window.URL.revokeObjectURL(url); // Libera memoria
    });
  }


  // ========================================================================
  // STAMPA CARTELLINI
  // ========================================================================
  downloadAllPassesZip(){
    this.adminPanelService.downloadPassesZip().subscribe({
      next: (blob: Blob) => {
        // 1. Creiamo un oggetto URL per il file ricevuto
        const url = window.URL.createObjectURL(blob);

        // 2. Creiamo un link <a> invisibile
        const link = document.createElement('a');
        link.href = url;

        // 3. Impostiamo il nome del file che verrà salvato sul PC
        link.download = 'Tutti_Pass_Atleti.zip';

        // 4. Simuliamo il click e poi rimuoviamo il link
        link.click();
        
        // 5. Pulizia memoria (importante per non intasare il browser)
        window.URL.revokeObjectURL(url);
      },
      error: (err) => {
        console.error('Errore durante il download dello ZIP', err);
        alert('Impossibile scaricare i pass. Verifica che ci siano iscritti.');
      }
    });
  }

}
