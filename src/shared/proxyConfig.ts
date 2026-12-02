import type { DirectProxyConfig, FixedProxyConfig, StoredProxy } from './types';

const LOCAL_BYPASS = ['<local>', 'localhost', '127.0.0.1', '::1'];

export function buildFixedProxyConfig(proxy: Pick<StoredProxy, 'host' | 'port' | 'protocol'>): FixedProxyConfig {
  return {
    mode: 'fixed_servers',
    rules: {
      singleProxy: {
        // Chrome не принимает логин расширения у схемы https и показывает своё окно.
        // Шлюзы вроде phact.srvgdx.com:443 говорят по HTTP, даже если строка начинается с https://.
        scheme: proxy.protocol === 'socks5' ? 'socks5' : 'http',
        host: proxy.host,
        port: proxy.port,
      },
      bypassList: [...LOCAL_BYPASS],
    },
  };
}

export function directProxyConfig(): DirectProxyConfig {
  return { mode: 'direct' };
}

export function canDisableProxy(levelOfControl: string | undefined): boolean {
  return levelOfControl === 'controlled_by_this_extension';
}

export function controlMessage(levelOfControl: string | undefined): 'notControllable' | 'controlledByOther' | null {
  if (levelOfControl === 'not_controllable') {
    return 'notControllable';
  }

  if (levelOfControl === 'controlled_by_other_extensions') {
    return 'controlledByOther';
  }

  return null;
}

export function proxyConfigsMatch(
  actual: { mode?: string; rules?: { singleProxy?: { scheme?: string; host?: string; port?: number } } } | undefined,
  expected: FixedProxyConfig,
): boolean {
  const proxy = actual?.rules?.singleProxy;
  if (actual?.mode !== 'fixed_servers' || proxy === undefined) {
    return false;
  }

  return sameProxyScheme(proxy.scheme, expected.rules.singleProxy.scheme)
    && proxy.host?.toLowerCase() === expected.rules.singleProxy.host.toLowerCase()
    && proxy.port === expected.rules.singleProxy.port;
}

function sameProxyScheme(actual: string | undefined, expected: string): boolean {
  const left = actual ?? 'http';
  const right = expected || 'http';
  if (left === right) {
    return true;
  }

  // Chrome иногда нормализует http/https на одном порту по-своему.
  return (left === 'http' || left === 'https') && (right === 'http' || right === 'https');
}

export function credentialsForChallenge(
  details: { isProxy?: boolean; challenger?: { host?: string; port?: number } },
  proxy: Pick<StoredProxy, 'host' | 'port' | 'login' | 'password'> | null,
): { username: string; password: string } | null {
  // Активный прокси один: на любой proxy-auth отдаём его логин. Сверка хоста раньше
  // роняла ответ, когда Chrome присылал IP или другой порт в challenger.
  if (details.isProxy !== true || proxy === null || (proxy.login === '' && proxy.password === '')) {
    return null;
  }

  return {
    username: proxy.login,
    password: proxy.password,
  };
}
