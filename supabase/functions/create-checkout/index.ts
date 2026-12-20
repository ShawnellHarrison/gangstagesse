// Supabase Edge Function: create-checkout (see SETUP.md, "Block Shop / Stripe").
import { createCheckout, readEnv } from '../_shared/shop.ts';

Deno.serve((req) => createCheckout(req, { env: readEnv((k) => Deno.env.get(k)) }));

