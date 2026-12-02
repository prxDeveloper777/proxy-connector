import type { ExtensionState, PersistedSession, PublicProxy } from './types';

const SECRET_KEYS = ['password', 'login', 'token', 'authorization', 'authcredentials'];

export function clearedSession(): PersistedSession {
  return {
    proxies: [],
    selectedProxyId: null,
    wantsConnection: false,
    connectedProxy: null,
  };
}

export function disconnectedSession(session: PersistedSession): PersistedSession {
  return {
    ...session,
    wantsConnection: false,
    connectedProxy: null,
  };
}

export function publicState(input: {
  session: PersistedSession;
  connection: ExtensionState['connection'];
  brandName: string;
  levelOfControl: string | null;
  message: string | null;
}): ExtensionState {
  return {
    connection: input.connection,
    brandName: input.brandName,
    proxies: input.session.proxies.map(toPublicProxy),
    selectedProxyId: input.session.selectedProxyId,
    levelOfControl: input.levelOfControl,
    message: input.message,
  };
}

export function containsSecret(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => containsSecret(item));
  }

  if (value === null || typeof value !== 'object') {
    return false;
  }

  return Object.entries(value).some(([key, nested]) => {
    return SECRET_KEYS.includes(key.toLowerCase()) || containsSecret(nested);
  });
}

function toPublicProxy(proxy: PersistedSession['proxies'][number]): PublicProxy {
  return {
    id: proxy.id,
    name: proxy.name,
    host: proxy.host,
    port: proxy.port,
    protocol: proxy.protocol,
    countryCode: proxy.countryCode,
    hasCredentials: proxy.login !== '' || proxy.password !== '',
  };
}
