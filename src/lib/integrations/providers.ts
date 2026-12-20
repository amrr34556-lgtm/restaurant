import crypto from 'node:crypto';
import { z } from 'zod';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  idempotencyKey: string;
}

export interface ProviderDeliveryResult {
  ok: boolean;
  provider: string;
  status: 'sent' | 'failed' | 'unconfigured';
  externalId?: string;
  error?: string;
}

export interface EmailProviderAdapter {
  readonly providerName: string;
  isConfigured(): boolean;
  sendEmail(msg: EmailMessage): Promise<ProviderDeliveryResult>;
}

export interface SmsProviderAdapter {
  readonly providerName: string;
  isConfigured(): boolean;
  sendSms(to: string, body: string, idempotencyKey: string): Promise<ProviderDeliveryResult>;
}

export interface WhatsAppProviderAdapter {
  readonly providerName: string;
  isConfigured(): boolean;
  sendTemplateMessage(
    to: string,
    templateName: string,
    params: string[],
    idempotencyKey: string,
  ): Promise<ProviderDeliveryResult>;
}

/**
 * Strictly separated payment provider interfaces:
 * Customer order payments vs SaaS subscription billing payments.
 */
export interface OrderPaymentProviderAdapter {
  readonly domain: 'customer_order_payment';
  readonly providerName: string;
  readonly isLiveConfigured: boolean;
  verifyServerTransaction(reference: string): Promise<{ verified: boolean; reason: string }>;
}

export interface BillingPaymentProviderAdapter {
  readonly domain: 'saas_billing_payment';
  readonly providerName: string;
  readonly isLiveConfigured: boolean;
  verifyServerSubscriptionPayment(invoiceNumber: string): Promise<{ verified: boolean; reason: string }>;
}

export function signWebhookPayload(rawPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawPayload, 'utf8').digest('hex');
}

export function verifyWebhookSignature(
  rawPayload: string,
  providedHexSignature: string,
  secret: string,
): boolean {
  if (!secret || !providedHexSignature) return false;
  const expected = signWebhookPayload(rawPayload, secret);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(providedHexSignature.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export interface IntegrationStatusItem {
  providerType: string;
  label: string;
  status: 'configured' | 'unconfigured' | 'browser_native';
  details: string;
}

export function getServerIntegrationStatuses(): IntegrationStatusItem[] {
  const hasEmail = Boolean(process.env.SMTP_HOST || process.env.RESEND_API_KEY);
  const hasSms = Boolean(process.env.SMS_PROVIDER_API_KEY);
  const hasWhatsApp = Boolean(process.env.WHATSAPP_CLOUD_ACCESS_TOKEN);
  const hasOrderGateway = Boolean(process.env.ORDER_PAYMENT_WEBHOOK_SECRET);
  const hasBillingGateway = Boolean(process.env.BILLING_GATEWAY_API_KEY);

  return [
    {
      providerType: 'email',
      label: 'Email Delivery (SMTP / Resend)',
      status: hasEmail ? 'configured' : 'unconfigured',
      details: hasEmail
        ? 'Server email credentials detected.'
        : 'Set SMTP_HOST or RESEND_API_KEY on the server to enable outbound emails.',
    },
    {
      providerType: 'sms',
      label: 'SMS Adapter',
      status: hasSms ? 'configured' : 'unconfigured',
      details: hasSms
        ? 'SMS provider credentials detected.'
        : 'Interface ready. Configure official SMS_PROVIDER_API_KEY on the server.',
    },
    {
      providerType: 'whatsapp',
      label: 'WhatsApp Official Cloud API',
      status: hasWhatsApp ? 'configured' : 'unconfigured',
      details: hasWhatsApp
        ? 'Official WhatsApp Cloud API token detected.'
        : 'Interface ready. Configure official WHATSAPP_CLOUD_ACCESS_TOKEN on the server.',
    },
    {
      providerType: 'order_payment',
      label: 'Customer Order Payment Gateway',
      status: hasOrderGateway ? 'configured' : 'unconfigured',
      details: hasOrderGateway
        ? 'HMAC webhook secret configured for server-side verification.'
        : 'Operating in manual payment verification mode (Cash / Manual JazzCash / Easypaisa).',
    },
    {
      providerType: 'billing_payment',
      label: 'SaaS Subscription Billing Gateway',
      status: hasBillingGateway ? 'configured' : 'unconfigured',
      details: hasBillingGateway
        ? 'Billing gateway configured.'
        : 'Operating in manual invoice verification mode.',
    },
    {
      providerType: 'printer',
      label: 'Thermal Receipt Printing (58mm / 80mm)',
      status: 'browser_native',
      details: 'Browser print layout active. Direct ESC/POS hardware SDK not enabled.',
    },
    {
      providerType: 'accounting_export',
      label: 'Accounting & Sales CSV Export',
      status: 'configured',
      details: 'Authenticated CSV export available at /api/reports/export.',
    },
  ];
}

export const webhookEndpointSchema = z.object({
  url: z
    .string()
    .trim()
    .url('Enter a valid URL')
    .refine((u) => u.startsWith('https://'), 'Webhook endpoints must use HTTPS'),
  event: z.enum(['order.completed', 'payment.recorded', 'inventory.low_stock', 'sync.conflict']),
});
