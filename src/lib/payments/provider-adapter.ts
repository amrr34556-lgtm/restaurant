import crypto from 'node:crypto';

/**
 * Payment Provider Adapter Interface for Customer Online Orders.
 *
 * Security rules:
 * - Never trust a frontend success redirect.
 * - Always verify provider webhook signatures on the server using timing-safe comparison.
 * - Always verify transaction status server-to-server before marking an order gateway_verified.
 * - No live external gateway is claimed without real credentials and verified sandbox/live tests.
 */

export interface PaymentVerificationResult {
  verified: boolean;
  providerTransactionId?: string;
  verificationMode: 'manual' | 'gateway_verified';
  reason?: string;
}

export interface OnlinePaymentProviderAdapter {
  readonly providerCode: string;
  readonly isLiveConfigured: boolean;
  verifyWebhookSignature(rawBody: string, signatureHeader: string, secret: string): boolean;
  verifyTransaction(referenceId: string): Promise<PaymentVerificationResult>;
}

export function verifyHmacSha256Signature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
): boolean {
  if (!rawBody || !signatureHeader || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody, 'utf8')
    .digest('hex');

  const cleanProvided = signatureHeader.replace(/^sha256=/i, '').trim();
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(cleanProvided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export class ManualPaymentFallbackAdapter implements OnlinePaymentProviderAdapter {
  readonly providerCode = 'manual_fallback';
  readonly isLiveConfigured = true;

  verifyWebhookSignature(rawBody: string, signatureHeader: string, secret: string): boolean {
    return verifyHmacSha256Signature(rawBody, signatureHeader, secret);
  }

  async verifyTransaction(referenceId: string): Promise<PaymentVerificationResult> {
    return {
      verified: false,
      providerTransactionId: referenceId,
      verificationMode: 'manual',
      reason:
        'Manual payment choice (Cash on Delivery / Pay at Counter / Manual Transfer). Must be confirmed by cashier.',
    };
  }
}
