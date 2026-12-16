<?php

use App\Models\Product;
use Illuminate\Contracts\Console\Kernel as ConsoleKernel;
use Illuminate\Contracts\Http\Kernel as HttpKernel;
use Illuminate\Http\Request;

require __DIR__ . '/../../vendor/autoload.php';

$app = require __DIR__ . '/../../bootstrap/app.php';
$app->make(ConsoleKernel::class)->bootstrap();

$readyFile = getenv('CONCURRENCY_READY_FILE');
$goFile = getenv('CONCURRENCY_GO_FILE');
$requestData = json_decode((string) getenv('CONCURRENCY_REQUEST'), true, flags: JSON_THROW_ON_ERROR);

file_put_contents($readyFile, 'ready');
$deadline = microtime(true) + 15;
while (! file_exists($goFile) && microtime(true) < $deadline) {
    usleep(10000);
}

if (! file_exists($goFile)) {
    fwrite(STDERR, "Timed out waiting for the concurrency start signal.\n");
    exit(2);
}

Product::retrieved(function (Product $product) use ($requestData): void {
    if ((int) $product->getKey() === (int) $requestData['product_id']) {
        // Keep the product row locked long enough for the competing request to
        // reach the same SELECT ... FOR UPDATE while this transaction is open.
        usleep(500000);
    }
});

$httpRequest = Request::create(
    'http://localhost' . $requestData['path'],
    $requestData['method'],
    [],
    [],
    [],
    [
        'HTTP_ACCEPT' => 'application/json',
        'CONTENT_TYPE' => 'application/json',
        'HTTP_AUTHORIZATION' => 'Bearer ' . $requestData['token'],
    ],
    json_encode($requestData['payload'], JSON_THROW_ON_ERROR),
);

$kernel = $app->make(HttpKernel::class);
$response = $kernel->handle($httpRequest);

echo json_encode([
    'status' => $response->getStatusCode(),
    'body' => json_decode($response->getContent(), true),
], JSON_THROW_ON_ERROR);

$kernel->terminate($httpRequest, $response);
