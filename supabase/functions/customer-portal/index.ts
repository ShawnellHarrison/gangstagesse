// Supabase Edge Function: customer-portal (see SETUP.md, "Block Shop / Stripe").
import { customerPortal, readEnv } from '../_shared/shop.ts';

Deno.serve((req) => customerPortal(req, { env: readEnv((k) => Deno.env.get(k)) }));

