// Block Shop server code shared by the three Edge Functions (create-checkout, stripe-webhook,
// customer-portal). It only uses fetch and Web Crypto, so it runs on Supabase (Deno) and in
// Node tests. The Stripe secret key lives only in Supabase function secrets, never in the game.

export type Env = {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET?: string;
  SITE_URL?: string;          // where players land after checkout, e.g. https://gangtageese.com
  ALLOWED_ORIGINS?: string;   // extra allowed origins, comma separated (local dev, previews)
};

type Fetch = typeof fetch;
export type Deps = { env: Env; fetch?: Fetch; now?: () => number };

const STRIPE = 'https://api.stripe.com/v1';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

function allowedOrigins(env: Env): string[] {
  return [env.SITE_URL || '', ...(env.ALLOWED_ORIGINS || '').split(',')]
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = (req.headers.get('origin') || '').replace(/\/+$/, '');
  const list = allowedOrigins(env);
  const allow = list.includes(origin) ? origin : (list[0] || '*');
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

function json(body: unknown, status: number, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

// Stripe takes form-encoded bodies with bracket keys: line_items[0][price_data][currency]=usd
export function formEncode(obj: Record<string, unknown>, prefix = ''): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') {
      const inner = formEncode(v as Record<string, unknown>, key);
      if (inner) out.push(inner);
    } else {
      out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
    }
  }
  return out.join('&');
}

async function stripe(deps: Deps, method: 'GET' | 'POST', path: string, body?: Record<string, unknown>, idem?: string) {
  const f = deps.fetch || fetch;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${deps.env.STRIPE_SECRET_KEY}`,
    'Content-Type': 'application/x-www-form-urlencoded',
  };
  if (idem) headers['Idempotency-Key'] = idem;
  const res = await f(`${STRIPE}${path}`, { method, headers, body: body ? formEncode(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Stripe error ${res.status}`;
    throw new HttpError(502, msg);
  }
  return data;
}

// Supabase database through its REST API, as the service role (server only).
async function db(deps: Deps, method: string, path: string, body?: unknown, prefer?: string) {
  const f = deps.fetch || fetch;
  const key = deps.env.SUPABASE_SERVICE_ROLE_KEY;
  const headers: Record<string, string> = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  const res = await f(`${deps.env.SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new HttpError(500, `Database error: ${data?.message || res.status}`);
  return data;
}
const rpc = (deps: Deps, fn: string, args: Record<string, unknown>) => db(deps, 'POST', `rpc/${fn}`, args);

async function userFromRequest(req: Request, deps: Deps): Promise<{ id: string; email?: string }> {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+/.test(auth)) throw new HttpError(401, 'Sign in to buy');
  const f = deps.fetch || fetch;
  const res = await f(`${deps.env.SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: deps.env.SUPABASE_SERVICE_ROLE_KEY },
  });
  if (!res.ok) throw new HttpError(401, 'Sign in to buy');
  const user = await res.json();
  if (!user?.id) throw new HttpError(401, 'Sign in to buy');
  return { id: user.id, email: user.email };
}

function returnBase(req: Request, env: Env, asked?: string): string {
  const list = allowedOrigins(env);
  const want = (asked || req.headers.get('origin') || '').replace(/\/+$/, '');
  if (want && list.includes(want)) return want;
  if (!list.length) throw new HttpError(500, 'SITE_URL is not set');
  return list[0];
}

async function customerFor(deps: Deps, user: { id: string; email?: string }, create: boolean): Promise<string | null> {
  const rows = await db(deps, 'GET', `stripe_customers?user_id=eq.${encodeURIComponent(user.id)}&select=customer_id`);
  if (rows?.length) return rows[0].customer_id;
  if (!create) return null;
  const c = await stripe(deps, 'POST', '/customers', { email: user.email, metadata: { user_id: user.id } }, `cust-${user.id}`);
  await db(deps, 'POST', 'stripe_customers?on_conflict=user_id', { user_id: user.id, customer_id: c.id }, 'resolution=ignore-duplicates');
  const again = await db(deps, 'GET', `stripe_customers?user_id=eq.${encodeURIComponent(user.id)}&select=customer_id`);
  return again?.[0]?.customer_id || c.id;
}

// ---------------------------------------------------------------------------
// create-checkout: { sku } -> { url } for Stripe Checkout. Price always comes from store_items.
// ---------------------------------------------------------------------------
export async function createCheckout(req: Request, deps: Deps): Promise<Response> {
  const cors = corsHeaders(req, deps.env);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only');
    const user = await userFromRequest(req, deps);
    const body = await req.json().catch(() => ({}));
    const sku = String(body?.sku || '');
    if (!/^[a-z0-9_]{2,40}$/.test(sku)) throw new HttpError(400, 'Unknown item');

    const prof = await db(deps, 'GET', `profiles?id=eq.${user.id}&select=banned`);
    if (prof?.[0]?.banned) throw new HttpError(403, 'This account is banned');

    const items = await db(deps, 'GET', `store_items?sku=eq.${sku}&active=is.true&select=*`);
    const item = items?.[0];
    if (!item || item.usd_cents == null) throw new HttpError(400, 'That item is not for sale');

    const owned: string[] = (await rpc(deps, 'owned_skus', { p_user: user.id })) || [];
    if (item.mode === 'subscription') {
      const subs = await db(deps, 'GET', `subscriptions?user_id=eq.${user.id}&select=status`);
      if (subs?.[0] && ['active', 'trialing', 'past_due'].includes(subs[0].status)) throw new HttpError(409, 'You already have the Founder Pass');
    } else if (!item.grant_days && item.kind !== 'coins') { // coin packs can be bought again and again
      const unlocks: string[] = item.grants?.length ? item.grants : [item.sku];
      if (unlocks.every((s) => owned.includes(s))) throw new HttpError(409, 'You already own that');
    }

    const base = returnBase(req, deps.env, body?.origin);
    const customer = await customerFor(deps, user, true);
    const meta = { user_id: user.id, sku };
    const session = await stripe(deps, 'POST', '/checkout/sessions', {
      mode: item.mode,
      customer,
      client_reference_id: user.id,
      line_items: { 0: {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: item.usd_cents,
          product_data: { name: `Gangta Geese: ${item.name}`, description: item.description || undefined },
          recurring: item.mode === 'subscription' ? { interval: 'month' } : undefined,
        },
      } },
      metadata: meta,
      payment_intent_data: item.mode === 'payment' ? { metadata: meta } : undefined,
      subscription_data: item.mode === 'subscription' ? { metadata: meta } : undefined,
      allow_promotion_codes: 'true',
      success_url: `${base}/?checkout=success&sku=${sku}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/?checkout=cancel`,
    });
    return json({ url: session.url, id: session.id }, 200, cors);
  } catch (err) {
    const e = err as HttpError;
    return json({ error: e.message || 'Checkout failed' }, e.status || 500, cors);
  }
}

// ---------------------------------------------------------------------------
// customer-portal: lets Founder Pass subscribers cancel or change their card.
// ---------------------------------------------------------------------------
export async function customerPortal(req: Request, deps: Deps): Promise<Response> {
  const cors = corsHeaders(req, deps.env);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'POST only');
    const user = await userFromRequest(req, deps);
    const body = await req.json().catch(() => ({}));
    const customer = await customerFor(deps, user, false);
    if (!customer) throw new HttpError(404, 'No purchases on this account yet');
    const s = await stripe(deps, 'POST', '/billing_portal/sessions', { customer, return_url: `${returnBase(req, deps.env, body?.origin)}/` });
    return json({ url: s.url }, 200, cors);
  } catch (err) {
    const e = err as HttpError;
    return json({ error: e.message || 'Could not open billing' }, e.status || 500, cors);
  }
}

// ---------------------------------------------------------------------------
// stripe-webhook: Stripe tells us what was paid, renewed, cancelled or refunded.
// ---------------------------------------------------------------------------
function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
export async function signPayload(secret: string, timestamp: number, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${payload}`)));
}
export async function verifyStripeSignature(payload: string, header: string, secret: string, nowSec: number, tolerance = 300): Promise<boolean> {
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(nowSec - t) > tolerance) return false;
  const expected = await signPayload(secret, t, payload);
  return sigs.some((s) => safeEqual(s, expected));
}

function periodEnd(sub: any): string | null {
  const end = sub?.current_period_end ?? sub?.items?.data?.[0]?.current_period_end;
  return end ? new Date(end * 1000).toISOString() : null;
}

async function saveSubscription(deps: Deps, sub: any, fallbackUser?: string) {
  const user = sub?.metadata?.user_id || fallbackUser;
  const n = await rpc(deps, 'update_subscription_by_id', {
    p_sub: sub.id, p_status: sub.status, p_period_end: periodEnd(sub), p_cancel: !!sub.cancel_at_period_end,
  });
  if (!n && user) {
    await rpc(deps, 'upsert_subscription', {
      p_user: user, p_sub: sub.id, p_status: sub.status, p_period_end: periodEnd(sub), p_cancel: !!sub.cancel_at_period_end,
    });
  }
}

export async function stripeWebhook(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const secret = deps.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return json({ error: 'STRIPE_WEBHOOK_SECRET is not set' }, 500);
  const payload = await req.text();
  const nowSec = Math.floor((deps.now ? deps.now() : Date.now()) / 1000);
  const ok = await verifyStripeSignature(payload, req.headers.get('stripe-signature') || '', secret, nowSec);
  if (!ok) return json({ error: 'Bad signature' }, 400);

  let event: any;
  try { event = JSON.parse(payload); } catch { return json({ error: 'Bad JSON' }, 400); }
  const obj = event?.data?.object || {};

  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const user = obj.metadata?.user_id || obj.client_reference_id;
        const sku = obj.metadata?.sku;
        if (!user || !sku) break; // not one of ours
        if (obj.customer) {
          await db(deps, 'POST', 'stripe_customers?on_conflict=user_id', { user_id: user, customer_id: obj.customer }, 'resolution=ignore-duplicates');
        }
        if (obj.mode === 'subscription') {
          if (obj.subscription) {
            const subId = typeof obj.subscription === 'string' ? obj.subscription : obj.subscription.id;
            const sub = await stripe(deps, 'GET', `/subscriptions/${encodeURIComponent(subId)}`);
            await saveSubscription(deps, sub, user);
          }
        } else if (obj.payment_status === 'paid' || obj.payment_status === 'no_payment_required') {
          const pi = typeof obj.payment_intent === 'string' ? obj.payment_intent : obj.payment_intent?.id || null;
          await rpc(deps, 'grant_purchase', { p_user: user, p_sku: sku, p_session: obj.id, p_payment_intent: pi });
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await saveSubscription(deps, obj);
        break;
      case 'charge.refunded':
        if (obj.refunded && obj.payment_intent) {
          const pi = typeof obj.payment_intent === 'string' ? obj.payment_intent : obj.payment_intent.id;
          await rpc(deps, 'revoke_payment', { p_payment_intent: pi });
        }
        break;
      default:
        break; // other events are ignored
    }
  } catch (err) {
    // A 500 makes Stripe retry later, so a database hiccup doesn't lose a purchase.
    return json({ error: (err as Error).message || 'webhook failed' }, 500);
  }
  return json({ received: true }, 200);
}

export function readEnv(get: (k: string) => string | undefined): Env {
  return {
    SUPABASE_URL: get('SUPABASE_URL') || '',
    SUPABASE_SERVICE_ROLE_KEY: get('SUPABASE_SERVICE_ROLE_KEY') || '',
    STRIPE_SECRET_KEY: get('STRIPE_SECRET_KEY') || '',
    STRIPE_WEBHOOK_SECRET: get('STRIPE_WEBHOOK_SECRET'),
    SITE_URL: get('SITE_URL'),
    ALLOWED_ORIGINS: get('ALLOWED_ORIGINS'),
  };
}
