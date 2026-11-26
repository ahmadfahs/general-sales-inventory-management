<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
        public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // TDD 4.1: marks the initial Store Owner account.
            // Defaults to false so only the setup process can create an owner.
            $table->boolean('is_owner')->default(false)->after('password');

            // TDD 4.1: false means the account is disabled and cannot log in.
            // Defaults to true so new employee accounts start enabled.
            $table->boolean('is_active')->default(true)->after('is_owner');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Undo the change: remove both columns if we roll back.
            $table->dropColumn(['is_owner', 'is_active']);
        });
    }
};
