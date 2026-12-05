
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();

            $table->foreignId('product_id')
                ->constrained('products')
                ->restrictOnDelete();

            $table->foreignId('user_id')
                ->constrained('users')
                ->restrictOnDelete();

            $table->string('type');

            $table->unsignedInteger('quantity');
            $table->unsignedInteger('before_quantity');
            $table->unsignedInteger('after_quantity');

            // Stock In idempotency
            $table->uuid('receipt_id')->nullable()->unique();
            $table->json('receipt_response')->nullable();

            // Stock Out idempotency
            $table->uuid('submission_id')->nullable()->unique();
            $table->json('submission_response')->nullable();

            // Movement details
            $table->string('reason')->nullable();

            // Sale reference
            $table->string('reference_type')->nullable();
            $table->unsignedBigInteger('reference_id')->nullable();

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
    }
};
