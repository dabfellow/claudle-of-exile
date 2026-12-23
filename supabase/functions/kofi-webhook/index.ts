// Ko-fi webhook: Ko-fi posts every payment here (form field `data`, a JSON string).
// It checks Ko-fi's verification token, then hands the payment to supporter_apply_payment (docs/ops/supporters.sql),
// which logs it, matches the player's TORCH code (or email) and turns on their perks.
// Deployed with JWT checks off, because Ko-fi can't sign in; the token is the check.
// Secret: KOFI_VERIFICATION_TOKEN (Supabase → Edge Functions → Secrets), copied from Ko-fi → Settings → API.
import { createClient } from 'npm:@supabase/supabase-js@2';

const enc = new TextEncoder();

function sameText(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const token = Deno.env.get('KOFI_VERIFICATION_TOKEN');
  if (!token) return new Response('Not set up yet', { status: 503 });

  let payment: Record<string, unknown>;
  try {
    const form = await req.formData();
    payment = JSON.parse(String(form.get('data') ?? ''));
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  if (typeof payment.verification_token !== 'string' || !sameText(payment.verification_token, token)) {
    return new Response('Unauthorized', { status: 401 });
  }
  delete payment.verification_token;
  delete payment.shipping;

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data, error } = await db.rpc('supporter_apply_payment', { p: payment });
  if (error) {
    console.error('supporter_apply_payment failed', error.message);
    // Ko-fi retries with the same message_id, which the database ignores once it has it
    return new Response('Try again', { status: 500 });
  }
  console.log('kofi payment', payment.message_id, data);
  return new Response('OK', { status: 200 });
});
