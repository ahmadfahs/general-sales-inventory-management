<?php

namespace Database\Factories;

use App\Models\Sale;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Sale>
 */
class SaleFactory extends Factory
{
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'sale_number' => 'SALE-' . fake()->unique()->numerify('######'),
            'total_amount' => 20.00,
            'payment_method' => 'CASH',
            'status' => 'COMPLETED',
        ];
    }
}