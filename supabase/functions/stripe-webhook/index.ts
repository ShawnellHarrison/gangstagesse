// Supabase Edge Function: stripe-webhook (see SETUP.md, "Block Shop / Stripe").
import { stripeWebhook, readEnv } from '../_shared/shop.ts';

Deno.serve((req) => stripeWebhook(req, { env: readEnv((k) => Deno.env.get(k)) }));

