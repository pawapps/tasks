import webpush from 'web-push';
import dotenv from 'dotenv';

dotenv.config();

let vapidKeys: { publicKey: string; privateKey: string };

if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  vapidKeys = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
} else {
  vapidKeys = webpush.generateVAPIDKeys();
  console.warn('Generated VAPID keys; set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in production.');
}

webpush.setVapidDetails(
  'mailto:' + process.env.SMTP_FROM || 'mailto:no-reply@tasktracker.local',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

export function getVapidPublicKey() {
  return vapidKeys.publicKey;
}

export async function sendPushNotification(subscription: any, payload: any) {
  return webpush.sendNotification(subscription, JSON.stringify(payload));
}
