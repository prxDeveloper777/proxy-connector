import { isProxyHost, isProxyPort, stripRefreshUrl } from './proxyParser';
import { clearedSession } from './session';

import type { PersistedSession, ProxyProtocol, StoredProxy } from './types';

const BOOK_KEY = 'proxyBook';
const LEGACY_KEY = 'cabinetProxySession';

export async function loadSession(): Promise<PersistedSession> {
  const stored = await chrome.storage.local.get([BOOK_KEY, LEGACY_KEY]);
  const { session, removeKeys } = sessionFromStorageRecord(stored);
  if (removeKeys.length > 0) {
    await chrome.storage.local.remove(removeKeys);
  }

  return session;
}

export async function saveSession(session: PersistedSession): Promise<void> {
  await chrome.storage.local.set({ [BOOK_KEY]: session });
}

export function sessionFromStorageRecord(stored: Record<string, unknown>): {
  session: PersistedSession;
  removeKeys: string[];
} {
  return {
    session: parseStoredSession(stored[BOOK_KEY]),
    removeKeys: stored[LEGACY_KEY] === undefined ? [] : [LEGACY_KEY],
  };
}

export function parseStoredSession(value: unknown): PersistedSession {
  if (!isRecord(value) || !Array.isArray(value.proxies)) {
    return clearedSession();
  }

  const proxies = value.proxies.flatMap((item) => {
    const proxy = parseStoredProxy(item);
    return proxy === null ? [] : [proxy];
  });
  const selectedProxyId = typeof value.selectedProxyId === 'string'
    && proxies.some((proxy) => proxy.id === value.selectedProxyId)
    ? value.selectedProxyId
    : null;
  const connectedProxy = parseStoredProxy(value.connectedProxy);
  const wantsConnection = value.wantsConnection === true
    && connectedProxy !== null
    && proxies.some((proxy) => proxy.id === connectedProxy.id);

  return {
    proxies,
    selectedProxyId,
    wantsConnection,
    connectedProxy: wantsConnection ? connectedProxy : null,
  };
}

function parseStoredProxy(value: unknown): StoredProxy | null {
  if (!isRecord(value)) {
    return null;
  }

  const { id, host, port, login, password, protocol, name, countryCode } = value;
  if (
    typeof id !== 'string'
    || id === ''
    || typeof host !== 'string'
    || !isProxyHost(host)
    || typeof port !== 'number'
    || !isProxyPort(port)
    || typeof login !== 'string'
    || typeof password !== 'string'
    || !isProtocol(protocol)
  ) {
    return null;
  }

  const fallbackName = `${host}:${port}`;

  return {
    id,
    host,
    port,
    login,
    password: stripRefreshUrl(password),
    protocol,
    countryCode: isCountryCode(countryCode) ? countryCode : null,
    name: typeof name === 'string' && name.trim() !== '' ? name.trim() : fallbackName,
  };
}

function isProtocol(value: unknown): value is ProxyProtocol {
  return value === 'http' || value === 'https' || value === 'socks5';
}

function isCountryCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z]{2}$/.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
