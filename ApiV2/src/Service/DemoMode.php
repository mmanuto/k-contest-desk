<?php
declare(strict_types=1);

namespace App\Service;

use RuntimeException;

final class DemoMode
{
    public static function isActive(): bool
    {
        $marker = CONFIG . 'demo-mode.active';
        clearstatcache(true, $marker);
        return is_file($marker);
    }

    public static function enable(): void
    {
        if (self::isActive()) {
            return;
        }
        $marker = fopen(CONFIG . 'demo-mode.active', 'xb');
        if ($marker === false) {
            throw new RuntimeException('Impossibile attivare la modalità demo.');
        }
        fclose($marker);
    }

    public static function disable(): void
    {
        if (self::isActive() && !unlink(CONFIG . 'demo-mode.active')) {
            throw new RuntimeException('Impossibile disattivare la modalità demo.');
        }
    }
}
