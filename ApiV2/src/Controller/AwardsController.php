<?php
declare(strict_types=1);
namespace App\Controller;

use RestApi\Controller\ApiController;

class AwardsController extends ApiController
{
    private function localCompetition()
    {
        $this->loadModel('Competitions');
        $rows = $this->Competitions->find()->limit(2)->toArray();
        if (count($rows) !== 1) throw new \RuntimeException('Deve essere presente una sola gara locale.');
        return $rows[0];
    }

    public function pending()
    {
        $this->request->allowMethod(['post']);
        try {
            $competition = $this->localCompetition();
            $this->loadModel('TatamiAssignments');
            $this->loadModel('AthleteInscriptions');
            $assignments = $this->TatamiAssignments->find()->contain(['Categorycodes'])
                ->where(['TatamiAssignments.status' => 'CAT_AWARD'])
                ->order(['Categorycodes.order_number' => 'ASC', 'TatamiAssignments.categorycode_id' => 'ASC'])->toArray();
            $data = [];
            foreach ($assignments as $assignment) {
                $id = $assignment->categorycode_id;
                $direct = strpos($id, 'PER') !== false || strpos($id, 'PAL') !== false || strpos($id, 'KAG') !== false;
                $query = $this->AthleteInscriptions->find()->contain(['Athletes' => ['Clubs']])->where([
                    'AthleteInscriptions.categorycode_id' => $id,
                    'AthleteInscriptions.deleted' => 0,
                    'AthleteInscriptions.final_ranking >' => 0,
                    'AthleteInscriptions.final_ranking <=' => $direct ? 3 : 4,
                ])->order(['AthleteInscriptions.final_ranking' => 'ASC', 'AthleteInscriptions.id' => 'ASC']);
                if ($direct) $query->limit(3);
                $podium = [];
                foreach ($query as $entry) {
                    $podium[] = [
                        'id' => $entry->id,
                        'position' => !$direct && (int)$entry->final_ranking === 4 ? 3 : (int)$entry->final_ranking,
                        'name' => $entry->athlete->cognome . ' ' . $entry->athlete->nome,
                        'club' => $entry->athlete->club->club_name ?? '',
                    ];
                }
                $category = $assignment->categorycode;
                $data[] = ['id' => $id, 'tatami' => $assignment->tatami,
                    'label' => implode(' · ', array_filter([$category->specialita, $category->categoria, $category->sesso, $category->grado, $category->cat_peso])),
                    'podium' => $podium];
            }
            $this->apiResponse['success'] = true;
            $this->apiResponse['data'] = ['competition_id' => $competition->id, 'competition_name' => $competition->nome_gara, 'categories' => $data];
        } catch (\Throwable $exception) {
            $this->apiResponse['success'] = false;
            $this->apiResponse['message'] = $exception->getMessage();
        }
    }

    public function complete()
    {
        $this->request->allowMethod(['post']);
        try {
            $competition = $this->localCompetition();
            $id = $this->request->getData('categorycode_id');
            if (!$id || $this->request->getData('competition_id') !== $competition->id) throw new \RuntimeException('Gara o categoria non valida. Ricarica la pagina.');
            $this->loadModel('TatamiAssignments');
            // Deliberatamente solo SQL locale: nessuna chiamata a SyncOutbox o updateStateCategory.
            $this->TatamiAssignments->getConnection()->transactional(function ($connection) use ($id, $competition) {
                $rows = $connection->execute('SELECT id, status FROM tatami_assignments WHERE categorycode_id = :category FOR UPDATE', ['category' => $id])->fetchAll('assoc');
                if (count($rows) !== 1) throw new \RuntimeException('Assegnazione categoria non univoca.');
                if ($rows[0]['status'] === 'CAT_AWARDED') return;
                if ($rows[0]['status'] !== 'CAT_AWARD') throw new \RuntimeException('La categoria non è in attesa di premiazione.');
                $connection->execute('UPDATE tatami_assignments SET status = :status WHERE id = :id', ['status' => 'CAT_AWARDED', 'id' => $rows[0]['id']]);
            });
            $this->apiResponse['success'] = true;
        } catch (\Throwable $exception) {
            $this->apiResponse['success'] = false;
            $this->apiResponse['message'] = $exception->getMessage();
        }
    }
}
