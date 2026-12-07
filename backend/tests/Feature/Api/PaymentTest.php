<?php

namespace Tests\Feature\Api;

use App\Models\daftar_layanan;
use App\Models\Pesanan;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PaymentTest extends TestCase
{
    use RefreshDatabase;

    private function order(
        User $customer,
        string $orderCode = 'ETS-261125-0001',
        string $groupCode = 'GRP-261125-CASH',
        int $total = 50000,
    ): Pesanan {
        $layanan = daftar_layanan::create([
            'nama' => 'Deep Cleaning',
            'harga' => $total,
            'aktif' => true,
        ]);

        return Pesanan::create([
            'kode_pesanan' => $orderCode,
            'kode_grup' => $groupCode,
            'nama' => $customer->name,
            'nomor_telp' => '081234567890',
            'alamat' => 'Jl. Melati No. 5',
            'status' => 'pending',
            'jumlah' => 1,
            'subtotal' => $total,
            'diskon_persen' => 0,
            'diskon' => 0,
            'total_harga' => $total,
            'user_id' => $customer->id,
            'layanan_id' => $layanan->id,
        ]);
    }

    public function test_admin_can_mark_cash_payment_as_paid(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $customer = User::factory()->create(['role' => 'user']);
        $order = $this->order($customer);

        $order->pembayaran()->create([
            'metode_pembayaran' => 'cash',
            'status_pembayaran' => 'pending',
            'jumlah' => 50000,
        ]);

        $response = $this->withToken($admin->createToken('auth_token')->plainTextToken)
            ->patchJson("/api/v1/orders/{$order->id}/payment", [
                'status_pembayaran' => 'paid',
                'catatan' => 'Dibayar tunai saat pengambilan',
            ]);

        $response->assertOk();
        $response->assertJsonPath('data.pembayaran.status_pembayaran', 'paid');

        $this->assertNotNull($order->pembayaran->fresh()->tanggal_bayar);

        $this->withToken($admin->createToken('auth_token')->plainTextToken)
            ->getJson('/api/v1/owner/dashboard')
            ->assertOk()
            ->assertJsonPath('data.total_revenue', 50000);
    }

    public function test_customer_cannot_mark_payment_as_paid(): void
    {
        $customer = User::factory()->create(['role' => 'user']);
        $order = $this->order($customer);

        $this->withToken($customer->createToken('auth_token')->plainTextToken)
            ->patchJson("/api/v1/orders/{$order->id}/payment", ['status_pembayaran' => 'paid'])
            ->assertStatus(403);
    }

    public function test_midtrans_charge_uses_total_of_all_orders_in_group(): void
    {
        config([
            'midtrans.server_key' => 'SB-Mid-server-test-key',
            'midtrans.client_key' => 'SB-Mid-client-test-key',
            'midtrans.is_production' => false,
        ]);

        Http::fake([
            '*' => Http::response([
                'token' => 'snap-token',
                'redirect_url' => 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token',
            ], 201),
        ]);

        $customer = User::factory()->create(['role' => 'user']);
        $groupCode = 'GRP-261201-COMBO';
        $orders = [
            $this->order($customer, 'ETS-261201-0001', $groupCode, 35000),
            $this->order($customer, 'ETS-261201-0002', $groupCode, 175000),
        ];

        foreach ($orders as $order) {
            $order->pembayaran()->create([
                'metode_pembayaran' => 'qris',
                'status_pembayaran' => 'pending',
                'jumlah' => $order->total_harga,
            ]);
        }

        $this->withToken($customer->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/charge', ['kode_grup' => $groupCode])
            ->assertOk()
            ->assertJsonPath('data.gross_amount', 210000);

        Http::assertSent(fn (Request $request) =>
            data_get($request->data(), 'transaction_details.gross_amount') === 210000
            && data_get($request->data(), 'callbacks.finish')
                === 'http://localhost:5173/konfirmasi-pesanan?order='.$orders[0]->id
        );

        foreach ($orders as $order) {
            $this->assertDatabaseHas('pembayarans', [
                'pesanan_id' => $order->id,
                'midtrans_order_id' => $groupCode,
                'snap_token' => 'snap-token',
            ]);
        }
    }

    public function test_midtrans_charge_returns_configuration_error_when_keys_are_missing(): void
    {
        config([
            'midtrans.server_key' => '',
            'midtrans.client_key' => '',
        ]);

        Http::fake();

        $customer = User::factory()->create(['role' => 'user']);
        $order = $this->order($customer, 'ETS-261204-0001', 'GRP-261204-NOKEY');
        $order->pembayaran()->create([
            'metode_pembayaran' => 'qris',
            'status_pembayaran' => 'pending',
            'jumlah' => $order->total_harga,
        ]);

        $this->withToken($customer->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/charge', ['kode_grup' => 'GRP-261204-NOKEY'])
            ->assertStatus(503)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'MIDTRANS_SERVER_KEY belum diatur di backend/.env. Masukkan key Midtrans server dari dashboard.');

        Http::assertNothingSent();
    }

    public function test_payment_verification_marks_all_group_orders_paid(): void
    {
        config(['midtrans.server_key' => 'SB-Mid-server-test-key']);

        Http::fake([
            '*' => Http::response([
                'order_id' => 'GRP-261201-PAID',
                'transaction_id' => 'midtrans-transaction',
                'transaction_status' => 'settlement',
                'payment_type' => 'qris',
                'gross_amount' => '210000.00',
            ], 200),
        ]);

        $customer = User::factory()->create(['role' => 'user']);
        $groupCode = 'GRP-261201-PAID';
        $orders = [
            $this->order($customer, 'ETS-261201-0003', $groupCode, 35000),
            $this->order($customer, 'ETS-261201-0004', $groupCode, 175000),
        ];

        foreach ($orders as $order) {
            $order->pembayaran()->create([
                'metode_pembayaran' => 'qris',
                'status_pembayaran' => 'pending',
                'jumlah' => $order->total_harga,
                'midtrans_order_id' => $groupCode,
            ]);
        }

        $this->withToken($customer->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/verify', ['order_id' => $orders[0]->id])
            ->assertOk()
            ->assertJsonPath('data.status_pembayaran', 'paid');

        foreach ($orders as $order) {
            $this->assertDatabaseHas('pembayarans', [
                'pesanan_id' => $order->id,
                'status_pembayaran' => 'paid',
                'transaction_id' => 'midtrans-transaction',
                'payment_type' => 'qris',
            ]);
        }
    }

    public function test_payment_verification_rejects_a_settled_transaction_with_wrong_amount(): void
    {
        config(['midtrans.server_key' => 'SB-Mid-server-test-key']);

        Http::fake([
            '*' => Http::response([
                'order_id' => 'GRP-261201-UNDERPAID',
                'transaction_id' => 'midtrans-underpaid',
                'transaction_status' => 'settlement',
                'payment_type' => 'qris',
                'gross_amount' => '35000.00',
            ], 200),
        ]);

        $customer = User::factory()->create(['role' => 'user']);
        $groupCode = 'GRP-261201-UNDERPAID';
        $order = $this->order($customer, 'ETS-261201-0006', $groupCode, 210000);
        $order->pembayaran()->create([
            'metode_pembayaran' => 'qris',
            'status_pembayaran' => 'pending',
            'jumlah' => $order->total_harga,
            'midtrans_order_id' => $groupCode,
        ]);

        $this->withToken($customer->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/verify', ['order_id' => $order->id])
            ->assertStatus(409)
            ->assertJsonPath('data', null);

        $this->assertDatabaseHas('pembayarans', [
            'pesanan_id' => $order->id,
            'status_pembayaran' => 'pending',
        ]);
    }

    public function test_payment_verification_keeps_unpaid_order_pending(): void
    {
        Http::fake();

        $customer = User::factory()->create(['role' => 'user']);
        $order = $this->order($customer, 'ETS-261201-0005', 'GRP-261201-PENDING');
        $order->pembayaran()->create([
            'metode_pembayaran' => 'qris',
            'status_pembayaran' => 'pending',
            'jumlah' => $order->total_harga,
        ]);

        $this->withToken($customer->createToken('auth_token')->plainTextToken)
            ->postJson('/api/v1/orders/payment/verify', ['order_id' => $order->id])
            ->assertOk()
            ->assertJsonPath('data.status_pembayaran', 'pending');

        Http::assertNothingSent();
    }
}
