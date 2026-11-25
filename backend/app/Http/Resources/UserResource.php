<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    // We choose exactly which fields leave the API.
    // The password hash and remember_token are never included (TDD 5.2, 5.13).
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'is_owner' => $this->is_owner,
            'is_active' => $this->is_active,
        ];
    }
}
