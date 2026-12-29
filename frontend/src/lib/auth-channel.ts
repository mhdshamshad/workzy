export const AUTH_CHANNEL = 'workzy_auth_sync';

export function broadcastLogout(): void {
  if (typeof BroadcastChannel === 'undefined') {
    return;
  }
  const channel = new BroadcastChannel(AUTH_CHANNEL);
  channel.postMessage('LOGOUT');
  channel.close();
}
