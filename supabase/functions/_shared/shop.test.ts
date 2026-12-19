import { createCheckout, stripeWebhook, customerPortal, signPayload, formEncode } from './shop.ts';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

const state: any = { owned: [] as string[], customers: {} as any, subs: [] as any[], calls: [] as any[], banned: false, failRpc: false };
const items: any = {
  xh_gold: { sku: 'xh_gold', name: 'Gold-Plated Crosshair', description: 'gold', usd_cents: 99, mode: 'payment', grants: [], grant_days: null },
  starter_pack: { sku: 'starter_pack', name: 'Starter Flex Pack', description: '', usd_cents: 299, mode: 'payment', grants: ['xh_gold','arena_neon','adfree'], grant_days: null },
  founder_monthly: { sku: 'founder_monthly', name: 'Founder Pass (monthly)', description: '', usd_cents: 499, mode: 'subscription', grants: ['founder'], grant_days: null },
  crumbs_100: { sku: 'crumbs_100', name: '100 Golden Crumbs', description: '', usd_cents: 99, mode: 'payment', grants: [], grant_days: null, kind: 'coins', coins: 100 },
  xh_founder: { sku: 'xh_founder', name: 'Founder Crosshair', usd_cents: null, mode: 'payment', grants: [] },
};
const fake: typeof fetch = async (input: any, init: any = {}) => {
  const url = new URL(String(input)); const body = init.body;
  state.calls.push({ url: String(input), method: init.method || 'GET', body, headers: init.headers });
  const J = (o: any, s = 200) => new Response(JSON.stringify(o), { status: s });
  if (url.pathname === '/auth/v1/user') return init.headers.Authorization === 'Bearer good' ? J({ id: 'u1', email: 'a@x.com' }) : J({ msg: 'bad' }, 401);
  if (url.pathname.startsWith('/rest/v1/')) {
    const t = url.pathname.slice(9);
    if (t === 'profiles') return J([{ banned: state.banned }]);
    if (t === 'store_items') { const sku = url.searchParams.get('sku')!.slice(3); return J(items[sku] ? [items[sku]] : []); }
    if (t === 'subscriptions') return J(state.subs);
    if (t === 'stripe_customers') {
      if ((init.method || 'GET') === 'GET') return J(state.customers.u1 ? [{ customer_id: state.customers.u1 }] : []);
      const b = JSON.parse(body); state.customers[b.user_id] ??= b.customer_id; return new Response('', { status: 201 });
    }
    if (t.startsWith('rpc/')) {
      if (state.failRpc) return J({ message: 'db down' }, 500);
      const fn = t.slice(4); const a = JSON.parse(body);
      if (fn === 'owned_skus') return J(state.owned);
      if (fn === 'grant_purchase') { state.granted = a; return J(3); }
      if (fn === 'revoke_payment') { state.revoked = a; return J(1); }
      if (fn === 'update_subscription_by_id') { state.updatedSub = a; return J(0); }
      if (fn === 'upsert_subscription') { state.upserted = a; return J(null); }
    }
    return J({ message: 'unknown ' + t }, 404);
  }
  if (url.host === 'api.stripe.com') {
    if (init.headers.Authorization !== 'Bearer sk_test_x') return J({ error: { message: 'bad key' } }, 401);
    if (url.pathname === '/v1/customers') return J({ id: 'cus_1' });
    if (url.pathname === '/v1/checkout/sessions') { state.session = new URLSearchParams(body); return J({ id: 'cs_1', url: 'https://checkout.stripe.com/c/cs_1' }); }
    if (url.pathname === '/v1/billing_portal/sessions') return J({ url: 'https://billing.stripe.com/p/1' });
    if (url.pathname === '/v1/subscriptions/sub_9') return J({ id: 'sub_9', status: 'active', cancel_at_period_end: false, items: { data: [{ current_period_end: 1800000000 }] }, metadata: { user_id: 'u1' } });
  }
  return J({ error: { message: 'no route ' + url } }, 404);
};
const env = { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'srk', STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_test', SITE_URL: 'https://gangtageese.com', ALLOWED_ORIGINS: 'http://localhost:5173' };
const deps = { env, fetch: fake };
const post = (b: any, auth = 'Bearer good', origin = 'http://localhost:5173') => new Request('https://f/create-checkout', { method: 'POST', headers: { authorization: auth, origin, 'content-type': 'application/json' }, body: JSON.stringify(b) });

// --- checkout
let r = await createCheckout(new Request('https://f', { method: 'OPTIONS', headers: { origin: 'http://localhost:5173' } }), deps);
ok(r.status === 200 && r.headers.get('access-control-allow-origin') === 'http://localhost:5173', 'CORS preflight allows the dev origin');
r = await createCheckout(new Request('https://f', { method: 'OPTIONS', headers: { origin: 'https://evil.com' } }), deps);
ok(r.headers.get('access-control-allow-origin') === 'https://gangtageese.com', 'CORS does not echo an unknown origin');
r = await createCheckout(post({ sku: 'xh_gold' }, ''), deps); ok(r.status === 401, 'no login -> 401');
r = await createCheckout(post({ sku: 'xh_gold' }, 'Bearer forged'), deps); ok(r.status === 401, 'bad token -> 401');
r = await createCheckout(post({ sku: 'xh_founder' }), deps); ok(r.status === 400, 'Founder-only item cannot be bought');
r = await createCheckout(post({ sku: '../x' }), deps); ok(r.status === 400, 'junk sku rejected');
r = await createCheckout(post({ sku: 'xh_gold', price: 1 }), deps);
let j: any = await r.json();
ok(r.status === 200 && j.url.startsWith('https://checkout.stripe.com'), 'checkout returns Stripe URL');
const s = state.session;
ok(s.get('line_items[0][price_data][unit_amount]') === '99', 'price comes from the catalog (client price ignored)');
ok(s.get('mode') === 'payment' && s.get('customer') === 'cus_1' && s.get('metadata[user_id]') === 'u1' && s.get('metadata[sku]') === 'xh_gold', 'session has customer and metadata');
ok(s.get('payment_intent_data[metadata][sku]') === 'xh_gold', 'payment intent carries sku (for refunds)');
ok(s.get('success_url')!.startsWith('http://localhost:5173/?checkout=success') && s.get('success_url')!.includes('{CHECKOUT_SESSION_ID}'), 'success URL returns to the caller origin');
const evilReq = post({ sku: 'xh_gold', origin: 'https://evil.com' }, 'Bearer good', 'https://evil.com');
await createCheckout(evilReq, deps);
ok(state.session.get('success_url')!.startsWith('https://gangtageese.com/'), 'unknown origin falls back to SITE_URL');
ok(state.calls.filter((c: any) => c.url.endsWith('/v1/customers')).length === 1, 'Stripe customer created once, then reused');
state.owned = ['xh_gold']; r = await createCheckout(post({ sku: 'xh_gold' }), deps); ok(r.status === 409, 'already owned -> 409');
state.owned = ['xh_gold', 'arena_neon']; r = await createCheckout(post({ sku: 'starter_pack' }), deps); ok(r.status === 200, 'pack allowed while part of it is missing');
state.owned = ['xh_gold', 'arena_neon', 'adfree']; r = await createCheckout(post({ sku: 'starter_pack' }), deps); ok(r.status === 409, 'pack blocked when everything is owned');
state.owned = []; r = await createCheckout(post({ sku: 'founder_monthly' }), deps);
ok(r.status === 200 && state.session.get('mode') === 'subscription' && state.session.get('line_items[0][price_data][recurring][interval]') === 'month' && state.session.get('subscription_data[metadata][user_id]') === 'u1', 'Founder monthly is a subscription');
state.subs = [{ status: 'active' }]; r = await createCheckout(post({ sku: 'founder_monthly' }), deps); ok(r.status === 409, 'second Founder subscription blocked'); state.subs = [];
state.banned = true; r = await createCheckout(post({ sku: 'xh_gold' }), deps); ok(r.status === 403, 'banned player blocked'); state.banned = false;
ok(!JSON.stringify(state.calls.filter((c: any) => !c.url.includes('stripe.com')).map((c: any) => c.headers)).includes('sk_test_x'), 'Stripe key never sent to Supabase');

state.owned = ['crumbs_100']; r = await createCheckout(post({ sku: 'crumbs_100' }), deps);
ok(r.status === 200 && state.session.get('line_items[0][price_data][unit_amount]') === '99', 'Golden Crumbs pack can be bought again (price from catalog)');
state.owned = [];

// --- webhook
const now = 1_766_000_000_000;
const hook = async (ev: any, opts: any = {}) => {
  const payload = JSON.stringify(ev); const t = opts.t ?? Math.floor(now / 1000);
  const sig = opts.sig ?? `t=${t},v1=${await signPayload(opts.secret ?? 'whsec_test', t, payload)}`;
  return stripeWebhook(new Request('https://f/stripe-webhook', { method: 'POST', headers: { 'stripe-signature': sig }, body: opts.tamper ? payload.replace('xh_gold', 'bundle_xh') : payload }), { env, fetch: fake, now: () => now });
};
const paid = { type: 'checkout.session.completed', data: { object: { id: 'cs_1', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_1', customer: 'cus_1', client_reference_id: 'u1', metadata: { user_id: 'u1', sku: 'xh_gold' } } } };
r = await hook(paid, { secret: 'wrong' }); ok(r.status === 400 && !state.granted, 'wrong signature rejected, nothing granted');
r = await hook(paid, { tamper: true }); ok(r.status === 400 && !state.granted, 'edited body rejected');
r = await hook(paid, { t: Math.floor(now / 1000) - 3600 }); ok(r.status === 400, 'old (replayed) event rejected');
r = await hook(paid, { sig: 'garbage' }); ok(r.status === 400, 'garbage header rejected');
r = await hook(paid); ok(r.status === 200 && state.granted?.p_sku === 'xh_gold' && state.granted.p_session === 'cs_1' && state.granted.p_payment_intent === 'pi_1', 'paid checkout grants the item');
state.granted = null;
r = await hook({ ...paid, data: { object: { ...paid.data.object, payment_status: 'unpaid' } } }); ok(r.status === 200 && !state.granted, 'unpaid (delayed) payment not granted yet');
r = await hook({ type: 'checkout.session.completed', data: { object: { id: 'cs_9', mode: 'subscription', payment_status: 'paid', subscription: 'sub_9', customer: 'cus_1', metadata: { user_id: 'u1', sku: 'founder_monthly' } } } });
ok(r.status === 200 && state.upserted?.p_user === 'u1' && state.upserted.p_status === 'active' && state.upserted.p_period_end === new Date(1800000000e3).toISOString(), 'subscription checkout saves the Founder subscription');
r = await hook({ type: 'customer.subscription.deleted', data: { object: { id: 'sub_9', status: 'canceled', cancel_at_period_end: false, current_period_end: 1800000000, metadata: { user_id: 'u1' } } } });
ok(r.status === 200 && state.updatedSub?.p_status === 'canceled', 'cancellation updates the subscription');
r = await hook({ type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_1' } } }); ok(state.revoked?.p_payment_intent === 'pi_1', 'full refund takes the item back');
state.revoked = null; await hook({ type: 'charge.refunded', data: { object: { refunded: false, payment_intent: 'pi_2' } } }); ok(!state.revoked, 'partial refund keeps the item');
r = await hook({ type: 'invoice.paid', data: { object: {} } }); ok(r.status === 200, 'other events are acknowledged');
state.failRpc = true; r = await hook(paid); ok(r.status === 500, 'database failure returns 500 so Stripe retries'); state.failRpc = false;

// --- portal
r = await customerPortal(post({}), deps); j = await r.json(); ok(r.status === 200 && j.url.includes('billing.stripe.com'), 'portal opens for a buyer');
state.customers = {}; r = await customerPortal(post({}), deps); ok(r.status === 404, 'portal: no purchases -> 404');
ok(formEncode({ a: { b: [1, 2] }, c: 'x y' }) === 'a%5Bb%5D%5B0%5D=1&a%5Bb%5D%5B1%5D=2&c=x%20y', 'form encoding of nested values');
console.log(`\n${pass} passed, ${fail} failed`); if (fail) process.exit(1);
