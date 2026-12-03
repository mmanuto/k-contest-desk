<?php
declare(strict_types=1);

namespace App\Controller;

use App\Service\DemoMode;
use Cake\Http\Exception\ForbiddenException;
use Cake\Http\Exception\UnauthorizedException;
use RestApi\Controller\ApiController;

final class SyncModeController extends ApiController
{
    public function status()
    {
        $this->request->allowMethod(['get']);
        $this->apiResponse['success'] = true;
        $this->apiResponse['data'] = ['active' => DemoMode::isActive()];
    }

    public function enable()
    {
        $this->changeMode(true);
    }

    public function disable()
    {
        $this->changeMode(false);
    }

    private function changeMode(bool $active): void
    {
        $this->request->allowMethod(['post']);
        $this->loadModel('Users');
        $session = $this->request->getSession();
        $userId = $session->read('DemoAuth.user_id');
        $expected = $session->read('DemoAuth.token');
        if ($userId === null || !is_string($expected)) {
            throw new UnauthorizedException('Accedi come amministratore per gestire la modalità demo.');
        }
        $token = $this->request->getData('demo_token');
        if (!is_string($token) || !hash_equals($expected, $token)
            || !$this->Users->exists(['id' => $userId, 'is_admin' => 1])
        ) {
            throw new ForbiddenException('Sessione amministratore non valida.');
        }
        if ($active) {
            DemoMode::enable();
        } else {
            DemoMode::disable();
        }

        $this->apiResponse['success'] = true;
        $this->apiResponse['data'] = ['active' => $active];
    }
}
