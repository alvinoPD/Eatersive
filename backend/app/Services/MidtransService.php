<?php

namespace App\Services;

use App\Exceptions\MidtransException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

class MidtransService
{
    public function isConfigured(): bool
    {
        return filled($this->serverKey());
    }

    public function serverKey(): ?string
    {
        $key = config('midtrans.server_key');

        return filled($key) ? (string) $key : null;
    }

    public function clientKey(): ?string
    {
        $key = config('midtrans.client_key');

        return filled($key) ? (string) $key : null;
    }

    public function assertSnapConfigured(): void
    {
        $this->assertKeyConfigured($this->serverKey(), 'MIDTRANS_SERVER_KEY', 'server');
        $this->assertKeyConfigured($this->clientKey(), 'MIDTRANS_CLIENT_KEY', 'client');
    }

    public function isProduction(): bool
    {
        return (bool) config('midtrans.is_production', false);
    }

    public function snapJsUrl(): string
    {
        return $this->isProduction()
            ? 'https://app.midtrans.com/snap/snap.js'
            : 'https://app.sandbox.midtrans.com/snap/snap.js';
    }

    /**
     * Membuat transaksi Snap dan mengembalikan token popup pembayaran.
     *
     * @return array{token: string, redirect_url: string}
     */
    public function createTransaction(
        string $orderId,
        int $grossAmount,
        array $customer = [],
        ?string $finishUrl = null,
    ): array {
        $payload = [
            'transaction_details' => [
                'order_id' => $orderId,
                'gross_amount' => $grossAmount,
            ],
        ];

        if ($customer !== []) {
            $payload['customer_details'] = $customer;
        }

        if ($finishUrl !== null) {
            $payload['callbacks'] = ['finish' => $finishUrl];
        }

        $response = $this->request()
            ->post($this->snapBaseUrl().'/snap/v1/transactions', $payload);

        if ($response->failed()) {
            throw new MidtransException($this->errorMessage($response));
        }

        $data = $response->json();
        $token = is_array($data) ? ($data['token'] ?? null) : null;

        if (! is_string($token) || $token === '') {
            throw new MidtransException('Respons Midtrans tidak berisi token pembayaran.');
        }

        return [
            'token' => $token,
            'redirect_url' => is_string($data['redirect_url'] ?? null) ? $data['redirect_url'] : '',
        ];
    }

    /**
     * Mengecek status transaksi langsung ke Midtrans.
     *
     * @return array<string, mixed>
     */
    public function transactionStatus(string $orderId): array
    {
        $response = $this->request()
            ->get($this->apiBaseUrl().'/v2/'.rawurlencode($orderId).'/status');

        if ($response->failed()) {
            throw new MidtransException($this->errorMessage($response));
        }

        $data = $response->json();

        return is_array($data) ? $data : [];
    }

    /**
     * Memverifikasi signature notifikasi Midtrans:
     * SHA512(order_id + status_code + gross_amount + server_key).
     */
    public function hasValidSignature(array $payload): bool
    {
        $serverKey = $this->serverKey();
        $orderId = $payload['order_id'] ?? null;
        $statusCode = $payload['status_code'] ?? null;
        $grossAmount = $payload['gross_amount'] ?? null;
        $signature = $payload['signature_key'] ?? null;

        if (! $serverKey || ! is_string($orderId) || ! is_string($statusCode)
            || ! is_string($grossAmount) || ! is_string($signature)) {
            return false;
        }

        if ($orderId === '' || $statusCode === '' || $grossAmount === '' || $signature === '') {
            return false;
        }

        $expected = hash('sha512', $orderId.$statusCode.$grossAmount.$serverKey);

        return hash_equals($expected, $signature);
    }

    private function request(): PendingRequest
    {
        $serverKey = $this->serverKey();
        $this->assertKeyConfigured($serverKey, 'MIDTRANS_SERVER_KEY', 'server');

        return Http::withBasicAuth($serverKey, '')
            ->acceptJson()
            ->asJson()
            ->timeout((int) config('midtrans.timeout', 15))
            ->withoutVerifying();
    }

    private function assertKeyConfigured(?string $key, string $environmentName, string $keyType): void
    {
        if ($key === null) {
            throw new MidtransException(
                "{$environmentName} belum diatur di backend/.env. Masukkan key Midtrans {$keyType} dari dashboard.",
                503,
            );
        }

        $expectedPrefix = $this->isProduction()
            ? "Mid-{$keyType}-"
            : "SB-Mid-{$keyType}-";

        if (! str_starts_with($key, $expectedPrefix)) {
            $mode = $this->isProduction() ? 'production' : 'sandbox';
            throw new MidtransException(
                "{$environmentName} tidak sesuai dengan mode Midtrans {$mode}. Gunakan key {$mode} yang benar.",
                503,
            );
        }
    }

    private function snapBaseUrl(): string
    {
        return $this->isProduction()
            ? 'https://app.midtrans.com'
            : 'https://app.sandbox.midtrans.com';
    }

    private function apiBaseUrl(): string
    {
        return $this->isProduction()
            ? 'https://api.midtrans.com'
            : 'https://api.sandbox.midtrans.com';
    }

    private function errorMessage(Response $response): string
    {
        $body = $response->json();
        $messages = is_array($body) ? ($body['error_messages'] ?? null) : null;

        if (is_array($messages) && $messages !== []) {
            return 'Midtrans menolak permintaan: '.implode(' ', array_map('strval', $messages));
        }

        if (is_array($body) && is_string($body['status_message'] ?? null)) {
            return 'Midtrans menolak permintaan: '.$body['status_message'];
        }

        return "Midtrans merespons dengan status HTTP {$response->status()}.";
    }
}
