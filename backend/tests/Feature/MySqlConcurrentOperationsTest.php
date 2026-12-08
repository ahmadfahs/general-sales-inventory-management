<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\Process\Process;
use Tests\TestCase;

class MySqlConcurrentOperationsTest extends TestCase
{
    use RefreshDatabase;

    /** The worker processes must see committed fixtures outside a test transaction. */
    protected $connectionsToTransact = [];

    public function test_two_concurrent_sales_cannot_oversell_a_product(): void
    {
        $this->requireMySql();
        [$product, $tokens, $userIds] = $this->makeConcurrentFixture();
        $this->cleanupConcurrentFixtureAfterTest($product, $userIds);

        $responses = $this->runTogether([
            $this->checkoutRequest($product, $tokens[0], 4),
            $this->checkoutRequest($product, $tokens[1], 4),
        ]);

        self::assertSame([201, 422], $this->sortedStatuses($responses));
        self::assertSame(1, $product->fresh()->quantity);
        $sales = Sale::whereIn('user_id', $userIds)->get();
        self::assertCount(1, $sales);
        self::assertSame(1, SaleItem::where('sale_id', $sales->first()->id)->count());
        self::assertSame(1, StockMovement::where('product_id', $product->id)->count());
        self::assertDatabaseHas('stock_movements', [
            'product_id' => $product->id,
            'type' => 'SALE',
            'quantity' => 4,
            'before_quantity' => 5,
            'after_quantity' => 1,
        ]);
    }

    public function test_concurrent_checkout_and_stock_in_preserve_both_updates(): void
    {
        $this->requireMySql();
        [$product, $tokens, $userIds] = $this->makeConcurrentFixture();
        $this->cleanupConcurrentFixtureAfterTest($product, $userIds);

        $responses = $this->runTogether([
            $this->checkoutRequest($product, $tokens[0], 2),
            [
                'path' => '/api/stock-in',
                'method' => 'POST',
                'product_id' => $product->id,
                'token' => $tokens[1],
                'payload' => [
                    'receipt_id' => (string) Str::uuid(),
                    'product_id' => $product->id,
                    'quantity' => 4,
                ],
            ],
        ]);

        self::assertSame([201, 201], $this->sortedStatuses($responses));
        self::assertSame(7, $product->fresh()->quantity);
        $sales = Sale::whereIn('user_id', $userIds)->get();
        self::assertCount(1, $sales);
        self::assertSame(1, SaleItem::where('sale_id', $sales->first()->id)->count());
        self::assertSame(2, StockMovement::where('product_id', $product->id)->count());

        $movements = StockMovement::where('product_id', $product->id)->orderBy('id')->get();
        self::assertSame(5, $movements[0]->before_quantity);
        self::assertContains($movements[0]->after_quantity, [3, 9]);
        self::assertSame($movements[0]->after_quantity, $movements[1]->before_quantity);
        self::assertSame(7, $movements[1]->after_quantity);
        self::assertEqualsCanonicalizing(['SALE', 'stock_in'], $movements->pluck('type')->all());
    }

    private function requireMySql(): void
    {
        if (config('database.default') !== 'mysql') {
            $this->markTestSkipped('Concurrent inventory checks require MySQL row locks.');
        }
    }

    /** @return array{Product, array{string, string}, array{int, int}} */
    private function makeConcurrentFixture(): array
    {
        $userA = User::factory()->create();
        $userB = User::factory()->create();
        $category = Category::factory()->create();
        $product = Product::factory()->create([
            'category_id' => $category->id,
            'selling_price' => 10,
            'quantity' => 5,
        ]);

        return [
            $product,
            [
                $userA->createToken('mysql-concurrency-a')->plainTextToken,
                $userB->createToken('mysql-concurrency-b')->plainTextToken,
            ],
            [$userA->id, $userB->id],
        ];
    }

    /** @param array{int, int} $userIds */
    private function cleanupConcurrentFixtureAfterTest(Product $product, array $userIds): void
    {
        $this->beforeApplicationDestroyed(function () use ($product, $userIds): void {
            DB::table('stock_movements')->where('product_id', $product->id)->delete();
            $saleIds = DB::table('sales')->whereIn('user_id', $userIds)->pluck('id');
            DB::table('sale_items')->whereIn('sale_id', $saleIds)->delete();
            DB::table('sales')->whereIn('user_id', $userIds)->delete();
            DB::table('personal_access_tokens')
                ->where('tokenable_type', User::class)
                ->whereIn('tokenable_id', $userIds)
                ->delete();
            $product->forceDelete();
            User::whereKey($userIds)->delete();
            DB::table('categories')->where('id', $product->category_id)->delete();
        });
    }

    /** @return array<string, mixed> */
    private function checkoutRequest(Product $product, string $token, int $quantity): array
    {
        return [
            'path' => '/api/sales',
            'method' => 'POST',
            'product_id' => $product->id,
            'token' => $token,
            'payload' => [
                'items' => [['product_id' => $product->id, 'quantity' => $quantity]],
                'payment_method' => 'CASH',
                'idempotency_key' => (string) Str::uuid(),
            ],
        ];
    }

    /** @param array<int, array<string, mixed>> $requests
     *  @return array<int, array{status: int, body: array<string, mixed>|null}>
     */
    private function runTogether(array $requests): array
    {
        $barrier = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'scrum31-' . Str::uuid();
        if (! mkdir($barrier)) {
            self::fail('Could not create the concurrency-test barrier directory.');
        }

        $config = config('database.connections.mysql');
        $processes = [];

        try {
            foreach ($requests as $index => $request) {
                $readyFile = $barrier . DIRECTORY_SEPARATOR . "ready-{$index}";
                $goFile = $barrier . DIRECTORY_SEPARATOR . 'go';

                $process = new Process(
                    [PHP_BINARY, base_path('tests/Support/concurrent-api-request.php')],
                    base_path(),
                    [
                        'APP_ENV' => 'testing',
                        'APP_DEBUG' => 'true',
                        'DB_CONNECTION' => 'mysql',
                        'DB_HOST' => (string) ($config['host'] ?? '127.0.0.1'),
                        'DB_PORT' => (string) ($config['port'] ?? 3306),
                        'DB_DATABASE' => (string) $config['database'],
                        'DB_USERNAME' => (string) $config['username'],
                        'DB_PASSWORD' => (string) ($config['password'] ?? ''),
                        'CONCURRENCY_READY_FILE' => $readyFile,
                        'CONCURRENCY_GO_FILE' => $goFile,
                        'CONCURRENCY_REQUEST' => json_encode($request, JSON_THROW_ON_ERROR),
                    ],
                    null,
                    null,
                    30,
                );
                $process->start();
                $processes[] = ['process' => $process, 'ready' => $readyFile];
            }

            $deadline = microtime(true) + 15;
            do {
                $readyCount = count(array_filter($processes, static fn (array $entry): bool => file_exists($entry['ready'])));
                if ($readyCount === count($processes)) {
                    break;
                }

                foreach ($processes as $entry) {
                    if (! $entry['process']->isRunning() && ! file_exists($entry['ready'])) {
                        self::fail("Concurrent API worker failed before the start barrier:\n" . $entry['process']->getErrorOutput() . $entry['process']->getOutput());
                    }
                }
                usleep(10000);
            } while (microtime(true) < $deadline);

            self::assertSame(count($processes), $readyCount, 'Concurrent API workers did not reach the start barrier.');
            file_put_contents($barrier . DIRECTORY_SEPARATOR . 'go', 'go');

            $responses = [];
            foreach ($processes as $entry) {
                $process = $entry['process'];
                $process->wait();
                self::assertTrue($process->isSuccessful(), "Concurrent API worker failed:\n" . $process->getErrorOutput());
                $responses[] = json_decode($process->getOutput(), true, flags: JSON_THROW_ON_ERROR);
            }

            return $responses;
        } finally {
            foreach ($processes as $entry) {
                if ($entry['process']->isRunning()) {
                    $entry['process']->stop(1);
                }
            }
            foreach (glob($barrier . DIRECTORY_SEPARATOR . '*') ?: [] as $path) {
                unlink($path);
            }
            rmdir($barrier);
        }
    }

    /** @param array<int, array{status: int}> $responses
     *  @return array<int, int>
     */
    private function sortedStatuses(array $responses): array
    {
        $statuses = array_column($responses, 'status');
        sort($statuses);

        return $statuses;
    }
}
