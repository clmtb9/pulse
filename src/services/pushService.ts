import {
  backendEnabled,
  fetchVapidPublicKey,
  registerPushOnBackend,
  sendTestPushOnBackend,
  unregisterPushOnBackend
} from './backendService';
import { requestNotificationPermission } from './alertService';

export type WebPushState = 'unsupported' | 'no-backend' | 'unsubscribed' | 'subscribed';

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const cleaned = base64String.trim();
  const padding = '='.repeat((4 - (cleaned.length % 4)) % 4);
  const base64 = (cleaned + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function detectWebPushState(): Promise<{
  state: WebPushState;
  endpoint?: string;
}> {
  if (!isWebPushSupported()) return { state: 'unsupported' };
  if (!backendEnabled) return { state: 'no-backend' };
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return { state: 'unsubscribed' };
    const sub = await reg.pushManager.getSubscription();
    return sub
      ? { state: 'subscribed', endpoint: sub.endpoint }
      : { state: 'unsubscribed' };
  } catch {
    return { state: 'unsubscribed' };
  }
}

export async function subscribeDeviceToWebPush(
  apiKey?: string
): Promise<{ ok: boolean; endpoint?: string; message: string }> {
  if (!isWebPushSupported()) {
    return { ok: false, message: 'Web Push non supporté sur ce navigateur' };
  }
  if (!backendEnabled) {
    return { ok: false, message: 'Backend non configuré (VITE_API_URL)' };
  }

  const perm = await requestNotificationPermission();
  if (perm !== 'granted') {
    return { ok: false, message: 'Autorisation de notifications refusée' };
  }

  const vapidKey = await fetchVapidPublicKey();
  if (!vapidKey) {
    return { ok: false, message: 'Clé VAPID indisponible sur le backend' };
  }

  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey)
      });
    }

    const saved = await registerPushOnBackend(sub.toJSON(), apiKey);
    if (!saved.ok) {
      if (saved.status === 401) {
        return { ok: false, message: 'Clé API backend invalide ou manquante (réglages)' };
      }
      return { ok: false, message: "Échec d'enregistrement Web Push sur le backend" };
    }

    return {
      ok: true,
      endpoint: sub.endpoint,
      message: 'Web Push activé sur cet appareil'
    };
  } catch {
    return { ok: false, message: "Erreur lors de l'abonnement Web Push" };
  }
}

export async function unsubscribeDeviceFromWebPush(
  apiKey?: string
): Promise<{ ok: boolean; message: string }> {
  if (!isWebPushSupported()) {
    return { ok: false, message: 'Web Push non supporté' };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) {
      return { ok: true, message: 'Appareil déjà désabonné' };
    }
    await unregisterPushOnBackend(sub.endpoint, apiKey);
    await sub.unsubscribe();
    return { ok: true, message: 'Web Push désactivé sur cet appareil' };
  } catch {
    return { ok: false, message: 'Erreur lors de la désinscription Web Push' };
  }
}

export async function triggerDeviceTestPush(
  endpoint?: string,
  apiKey?: string
): Promise<boolean> {
  return sendTestPushOnBackend(endpoint, apiKey);
}
