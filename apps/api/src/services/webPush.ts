import webpush from 'web-push';
import { pool } from '../db/pool.js';

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

let cachedKeys: VapidKeys | null = null;
let configured = false;

async function ensureVapidKeys(): Promise<VapidKeys> {
  if (cachedKeys) return cachedKeys;

  const envPub = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (envPub && envPriv) {
    cachedKeys = { publicKey: envPub, privateKey: envPriv };
  } else {
    const existing = await pool.query<{ value: VapidKeys }>(
      `SELECT value FROM public.system_settings WHERE key = 'vapid_keys' LIMIT 1`
    );
    if (existing.rows[0]?.value?.publicKey && existing.rows[0]?.value?.privateKey) {
      cachedKeys = existing.rows[0].value;
    } else {
      const generated = webpush.generateVAPIDKeys();
      cachedKeys = { publicKey: generated.publicKey, privateKey: generated.privateKey };
      await pool.query(
        `INSERT INTO public.system_settings (key, value)
         VALUES ('vapid_keys', $1::jsonb)
         ON CONFLICT (key) DO NOTHING`,
        [JSON.stringify(cachedKeys)]
      );
      const reread = await pool.query<{ value: VapidKeys }>(
        `SELECT value FROM public.system_settings WHERE key = 'vapid_keys' LIMIT 1`
      );
      if (reread.rows[0]?.value?.publicKey) {
        cachedKeys = reread.rows[0].value;
      }
    }
  }

  if (!configured) {
    const contact = process.env.VAPID_SUBJECT || 'mailto:campusxofficial@gmail.com';
    webpush.setVapidDetails(contact, cachedKeys.publicKey, cachedKeys.privateKey);
    configured = true;
  }

  return cachedKeys;
}

export async function getVapidPublicKey(): Promise<string> {
  const keys = await ensureVapidKeys();
  return keys.publicKey;
}

export async function sendAdminWithdrawalPush(params: {
  amountNgn: number;
  username: string;
  reference: string;
  bankName: string;
}): Promise<void> {
  try {
    await ensureVapidKeys();
    const subs = await pool.query<{ id: string; endpoint: string; p256dh: string; auth: string }>(
      `SELECT DISTINCT ps.id, ps.endpoint, ps.p256dh, ps.auth
       FROM public.push_subscriptions ps
       JOIN public.admin_roles ar ON ar.user_id = ps.user_id AND ar.status = 'ACTIVE'`
    );
    if (!subs.rowCount) return;

    const payload = JSON.stringify({
      title: `Withdrawal Request · ₦${Number(params.amountNgn || 0).toLocaleString('en-NG')}`,
      body: `${params.username} requested a payout to ${params.bankName} (${params.reference}). Tap to review.`,
      tag: `wd-${params.reference}`,
      url: '/?page=admin#cxAdminWithdrawalsSec',
    });

    await Promise.allSettled(
      subs.rows.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          );
        } catch (err: any) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await pool.query(`DELETE FROM public.push_subscriptions WHERE id = $1`, [sub.id]).catch(() => {});
          }
        }
      })
    );
  } catch (err) {
    console.warn('[webPush] Failed to send admin withdrawal push:', (err as Error).message);
  }
}

export async function sendUserPushNotification(
  userIds: string[],
  payloadObj: { title: string; body: string; tag?: string; url?: string }
): Promise<number> {
  if (!userIds.length) return 0;
  try {
    await ensureVapidKeys();
    const subs = await pool.query<{ id: string; endpoint: string; p256dh: string; auth: string }>(
      `SELECT id, endpoint, p256dh, auth
       FROM public.push_subscriptions
       WHERE user_id = ANY($1::uuid[])`,
      [userIds]
    );
    if (!subs.rowCount) return 0;
    const payload = JSON.stringify({
      title: payloadObj.title,
      body: payloadObj.body,
      tag: payloadObj.tag || 'campusx-user-push',
      url: payloadObj.url || '/?page=transactions',
    });
    let sent = 0;
    await Promise.allSettled(
      subs.rows.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload
          );
          sent += 1;
        } catch (err: any) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            await pool.query(`DELETE FROM public.push_subscriptions WHERE id = $1`, [sub.id]).catch(() => {});
          }
        }
      })
    );
    return sent;
  } catch (err) {
    console.warn('[webPush] Failed to send user push:', (err as Error).message);
    return 0;
  }
}

export async function sendTestPushToUser(userId: string): Promise<number> {
  return sendUserPushNotification([userId], {
    title: 'CampusX Device Alerts Active',
    body: 'Test notification delivered! You will receive real-time withdrawal alerts here.',
    tag: 'campusx-test-push',
    url: '/?page=admin#cxAdminWithdrawalsSec',
  });
}
