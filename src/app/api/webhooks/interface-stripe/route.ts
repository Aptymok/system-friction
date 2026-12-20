import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createServiceSupabaseClient } from '@/integrations/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type StripeObjectReference = string | { id: string } | null | undefined;
type SubscriptionWithPeriod = Stripe.Subscription & { current_period_end?: number };

function objectId(value: StripeObjectReference) {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id;
}

function entitlementStatus(status: Stripe.Subscription.Status) {
  if (status === 'trialing') return 'trialing';
  if (status === 'active') return 'active';
  if (status === 'past_due' || status === 'unpaid') return 'past_due';
  if (status === 'canceled') return 'canceled';
  return 'inactive';
}

async function activateCheckoutSession(session: Stripe.Checkout.Session) {
  const service = createServiceSupabaseClient();
  let userId = session.metadata?.user_id || session.client_reference_id;
  let resolvedVia = userId ? 'checkout_reference' : null;

  // Payment Links do not always carry user_id/client_reference_id. Fall back
  // to the email Stripe collected, matched against profiles.email (the same
  // column account activation writes), instead of silently dropping a paid
  // checkout. Pattern: src/studio/audio/acoustic/productionInstrumentResolver.ts
  // resolves owners via profiles.select('user_id,email').in('email', emails).
  if (!userId) {
    const email = (session.customer_details?.email || session.customer_email || '')
      .trim().toLowerCase();
    if (email) {
      const profile = await service
        .from('profiles')
        .select('user_id')
        .eq('email', email)
        .maybeSingle();
      if (profile.error) return profile.error;
      if (profile.data?.user_id) {
        userId = String(profile.data.user_id);
        resolvedVia = 'checkout_email_profile_match';
      }
    }
  }

  if (!userId) {
    // A paid checkout we cannot attribute must fail loudly: returning an
    // error makes POST answer 500, so Stripe retries and the failure is
    // visible in the Stripe dashboard instead of payment-without-access.
    console.error('SFI_STRIPE_CHECKOUT_USER_UNRESOLVED', {
      checkout_session_id: session.id,
      payment_status: session.payment_status,
      has_customer_email: Boolean(session.customer_details?.email || session.customer_email),
    });
    return { message: `stripe_checkout_user_unresolved:${session.id}` };
  }

  const paid = session.payment_status === 'paid' || session.payment_status === 'no_payment_required';
  const { error } = await service.from('sfi_user_entitlements').upsert({
    user_id: userId,
    tier: session.metadata?.entitlement || 'field_observer',
    status: paid ? 'active' : 'inactive',
    stripe_customer_id: objectId(session.customer),
    stripe_subscription_id: objectId(session.subscription),
    source: session.payment_link ? 'stripe_payment_link' : 'stripe_checkout',
    metadata: {
      checkout_session_id: session.id,
      payment_status: session.payment_status,
      payment_link_id: objectId(session.payment_link),
      mode: session.mode,
      user_resolved_via: resolvedVia,
    },
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });

  return error;
}

export async function POST(request: Request) {
  const secretKey = process.env.STRIPE_API_KEY || process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || process.env.STRIPE_INTERFACE_WEBHOOK_SECRET;
  const signature = request.headers.get('stripe-signature');
  if (!secretKey || !webhookSecret || !signature) {
    return NextResponse.json({ ok: false, error: 'stripe_webhook_not_configured' }, { status: 503 });
  }

  const stripe = new Stripe(secretKey);
  const body = await request.text();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    return NextResponse.json({
      ok: false,
      error: error instanceof Error ? error.message : 'invalid_stripe_signature',
    }, { status: 400 });
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const error = await activateCheckoutSession(event.data.object as Stripe.Checkout.Session);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
    const subscription = event.data.object as SubscriptionWithPeriod;
    const userId = subscription.metadata?.user_id;
    const periodEnd = Number(subscription.current_period_end || 0);
    const patch = {
      tier: subscription.metadata?.entitlement || 'field_observer',
      status: event.type === 'customer.subscription.deleted' ? 'canceled' : entitlementStatus(subscription.status),
      stripe_customer_id: objectId(subscription.customer),
      stripe_subscription_id: subscription.id,
      valid_until: periodEnd > 0 ? new Date(periodEnd * 1000).toISOString() : null,
      source: 'stripe_subscription',
      metadata: { stripe_status: subscription.status },
      updated_at: new Date().toISOString(),
    };

    const service = createServiceSupabaseClient();
    const query = userId
      ? service.from('sfi_user_entitlements').upsert({ user_id: userId, ...patch }, { onConflict: 'user_id' })
      : service.from('sfi_user_entitlements').update(patch).eq('stripe_subscription_id', subscription.id);
    const { error } = await query;
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }

  if (event.type === 'invoice.payment_failed') {
    const invoice = event.data.object as Stripe.Invoice;
    const subscriptionId = objectId(invoice.parent?.subscription_details?.subscription);
    if (subscriptionId) {
      const service = createServiceSupabaseClient();
      const { error } = await service.from('sfi_user_entitlements').update({
        status: 'past_due',
        metadata: { invoice_id: invoice.id, invoice_status: invoice.status },
        updated_at: new Date().toISOString(),
      }).eq('stripe_subscription_id', subscriptionId);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true, received: event.type });
}
