import { getSupabase } from './supabase';

/**
 * Torchbearers: players who support the game on Ko-fi (docs/ops/supporters.sql, supabase/functions/kofi-webhook).
 * Perks are cosmetic only. A player copies their TORCH code into their Ko-fi message, and the webhook matches it.
 */

/** The Ko-fi page. Leave it empty until the page is live: the Support card stays hidden until then. */
export const KOFI_URL: string = 'https://ko-fi.com/thedabfellows';

export const supportOpen = () => KOFI_URL !== '';

export interface SupporterStatus {
  /** gold name and ember frame: a monthly membership paid up to this time */
  monthlyUntil: number | null;
  /** permanent bronze torch from any payment of $3 or more */
  bronze: boolean;
  showOnList: boolean;
  listName: string | null;
}

export type SupporterTier = 'gold' | 'bronze' | null;

export function supporterTier(st: SupporterStatus | null, now = Date.now()): SupporterTier {
  if (!st) return null;
  if (st.monthlyUntil !== null && st.monthlyUntil > now) return 'gold';
  return st.bronze ? 'bronze' : null;
}

function db() {
  const client = getSupabase();
  if (!client) throw new Error('Online features are not configured');
  return client;
}

/** The signed-in player's status, or null if they haven't supported (or aren't signed in). */
export async function mySupporterStatus(userId: string): Promise<SupporterStatus | null> {
  const client = getSupabase();
  if (!client) return null;
  const { data, error } = await client.from('supporters').select('monthly_until, bronze, show_on_list, list_name').eq('user_id', userId).maybeSingle();
  if (error || !data) return null;
  return {
    monthlyUntil: data.monthly_until ? Date.parse(data.monthly_until) : null,
    bronze: !!data.bronze,
    showOnList: !!data.show_on_list,
    listName: data.list_name ?? null,
  };
}

export async function mySupporterCode(): Promise<string> {
  const { data, error } = await db().rpc('my_supporter_code');
  if (error) throw error;
  return data as string;
}

export async function setSupporterListing(show: boolean, name: string): Promise<void> {
  const { error } = await db().rpc('set_supporter_listing', { p_show: show, p_name: name });
  if (error) throw error;
}

export interface TorchbearerEntry {
  name: string;
  monthly: boolean;
}

export async function torchbearerList(): Promise<TorchbearerEntry[]> {
  const client = getSupabase();
  if (!client) return [];
  const { data, error } = await client.rpc('supporter_list');
  return error ? [] : ((data as TorchbearerEntry[]) ?? []);
}

// ---------- admin ----------

export interface SupporterPaymentRow {
  message_id: string;
  kind: string;
  is_subscription: boolean;
  amount: number;
  currency: string;
  from_name: string | null;
  email: string | null;
  message: string | null;
  paid_at: string;
  received_at: string;
  matched_by: 'code' | 'email' | 'admin' | 'none';
  user_id: string | null;
  account_email: string | null;
}

export async function adminSupporterPayments(): Promise<SupporterPaymentRow[]> {
  const { data, error } = await db().rpc('admin_supporter_payments');
  if (error) throw error;
  return (data as SupporterPaymentRow[]) ?? [];
}

export async function adminSupporterGrant(messageId: string, userId: string): Promise<void> {
  const { error } = await db().rpc('admin_supporter_grant', { p_message_id: messageId, p_user: userId });
  if (error) throw error;
}
