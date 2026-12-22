<?php

namespace Leaf\Shop\Controllers;

use Leaf\Shop\Models\DeliveryZone;

/**
 * Delivery areas and what each one costs. Checkout reads the fee from here,
 * so the customer can never set their own delivery price.
 */
class DeliveryZonesController extends Controller
{
    public function index()
    {
        if ($denied = $this->authorize('orders.read', 'orders.write', 'settings')) {
            return $denied;
        }

        return response()->json(DeliveryZone::orderBy('name')->get());
    }

    public function store()
    {
        if ($denied = $this->authorize('settings')) {
            return $denied;
        }

        $data = $this->fields();

        if ($errors = $this->check($data)) {
            return $this->invalid($errors);
        }

        return response()->json(DeliveryZone::create($data), 201);
    }

    public function update($id)
    {
        if ($denied = $this->authorize('settings')) {
            return $denied;
        }

        $zone = DeliveryZone::find($id);

        if (!$zone) {
            return $this->notFound('Delivery area');
        }

        $data = $this->fields();

        if ($errors = $this->check($data)) {
            return $this->invalid($errors);
        }

        $zone->update($data);

        return response()->json($zone);
    }

    /**
     * Orders keep the area's name and fee, so removing an area changes nothing on them
     */
    public function destroy($id)
    {
        if ($denied = $this->authorize('settings')) {
            return $denied;
        }

        $zone = DeliveryZone::find($id);

        if (!$zone) {
            return $this->notFound('Delivery area');
        }

        $zone->delete();

        return response()->json(['deleted' => true]);
    }

    protected function fields(): array
    {
        $input = request()->get(['name', 'fee', 'note', 'active'], false);

        return [
            'name' => trim((string) ($input['name'] ?? '')),
            'fee' => $input['fee'] ?? 0,
            'note' => trim((string) ($input['note'] ?? '')) ?: null,
            'active' => $this->flag($input['active'] ?? null, true),
        ];
    }

    protected function check(array $data): array
    {
        $errors = [];

        if ($data['name'] === '') {
            $errors['name'] = 'Give the delivery area a name';
        }

        if (!is_numeric($data['fee']) || $data['fee'] < 0) {
            $errors['fee'] = 'Enter a fee of zero or more';
        }

        return $errors;
    }
}
