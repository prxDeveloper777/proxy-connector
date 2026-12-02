export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'config_error'
  | 'external_change';

export type ProxyProtocol = 'http' | 'https' | 'socks5';

export const MAX_PROXIES = 30;

export interface StoredProxy {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: ProxyProtocol;
  countryCode: string | null;
  login: string;
  password: string;
}

export interface PublicProxy {
  id: string;
  name: string;
  host: string;
  port: number;
  protocol: ProxyProtocol;
  countryCode: string | null;
  hasCredentials: boolean;
}

export interface ExtensionState {
  connection: ConnectionStatus;
  brandName: string;
  proxies: PublicProxy[];
  selectedProxyId: string | null;
  levelOfControl: string | null;
  message: string | null;
}

export interface PersistedSession {
  proxies: StoredProxy[];
  selectedProxyId: string | null;
  wantsConnection: boolean;
  connectedProxy: StoredProxy | null;
}

export interface FixedProxyConfig {
  mode: 'fixed_servers';
  rules: {
    singleProxy: {
      scheme: ProxyProtocol;
      host: string;
      port: number;
    };
    bypassList: string[];
  };
}

export interface DirectProxyConfig {
  mode: 'direct';
}

export type ExtensionRequest =
  | { type: 'getState' }
  | { type: 'addProxy'; text: string }
  | { type: 'deleteProxies'; proxyIds: string[] }
  | { type: 'selectProxy'; proxyId: string }
  | { type: 'setLocale'; locale: 'ru' | 'en' }
  | { type: 'connect' }
  | { type: 'disconnect' };

export interface ExtensionResponse {
  ok: boolean;
  message?: string;
  state: ExtensionState;
  addedCount?: number;
  notice?: string;
}
