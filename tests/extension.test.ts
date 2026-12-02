import { describe, expect, it } from 'vitest';

import { createAuthGuard } from '../src/shared/authGuard';
import { translate } from '../src/shared/i18n';
import { createManifest } from '../src/shared/manifest';
import { parseProxyList } from '../src/shared/proxyParser';
import {
  buildFixedProxyConfig,
  canDisableProxy,
  credentialsForChallenge,
  proxyConfigsMatch,
} from '../src/shared/proxyConfig';
import { containsSecret, publicState } from '../src/shared/session';
import { parseStoredSession, sessionFromStorageRecord } from '../src/shared/storage';

const cabinetLine = 'https://1.2.3.4:1234:login-corp.mobile.res-country-SA[https://api.sx.org/user/port/refresh/ip/uuid]{Saudi Arabia - Riyadh}';

describe('локализация', () => {
  it('переводит тег выбранного прокси и подставляет числа', () => {
    expect(translate('ru', 'selected')).toBe('Выбрано');
    expect(translate('en', 'selected')).toBe('Selected');
    expect(translate('en', 'deleteCount', { count: 3 })).toBe('Delete (3)');
    expect(translate('ru', 'added', { count: 2 })).toBe('Добавлено: 2');
  });
});

describe('разбор списка прокси', () => {
  it('разбирает адрес, авторизацию, схему и хвост кабинета', () => {
    expect(parseProxyList('1.2.3.4:1234', 'http').proxies[0]).toMatchObject({
      host: '1.2.3.4',
      port: 1234,
      protocol: 'http',
      login: '',
      password: '',
      name: '1.2.3.4:1234',
    });

    expect(parseProxyList('1.2.3.4:1234:user:pass:with:colon', 'https').proxies[0]).toMatchObject({
      protocol: 'https',
      login: 'user',
      password: 'pass:with:colon',
    });

    expect(parseProxyList('user:pass@host.example:8080', 'http').proxies[0]).toMatchObject({
      host: 'host.example',
      port: 8080,
      login: 'user',
      password: 'pass',
    });

    expect(parseProxyList('https://host.example:443', 'http').proxies[0]).toMatchObject({
      protocol: 'https',
      login: '',
      password: '',
    });

    expect(parseProxyList('http://host.example:8080:user:pass', 'https').proxies[0]).toMatchObject({
      protocol: 'http',
      login: 'user',
      password: 'pass',
    });

    expect(parseProxyList('https://user:p:ass@host.example:443', 'http').proxies[0]).toMatchObject({
      protocol: 'https',
      login: 'user',
      password: 'p:ass',
    });

    expect(parseProxyList(
      'https://phact.example:443:login-country-DE:secret:https://api.sx.org/proxy/id/refresh-ip',
      'http',
    ).proxies[0]).toMatchObject({
      protocol: 'https',
      host: 'phact.example',
      port: 443,
      login: 'login-country-DE',
      password: 'secret',
      countryCode: 'DE',
    });

    expect(parseProxyList(cabinetLine, 'http').proxies[0]).toEqual({
      name: 'Saudi Arabia - Riyadh',
      host: '1.2.3.4',
      port: 1234,
      protocol: 'https',
      countryCode: 'SA',
      login: 'login-corp.mobile.res-country-SA',
      password: '',
    });
  });

  it('сохраняет годные строки, считает дубли и не затирает список из-за мусора', () => {
    const parsed = parseProxyList([
      '',
      '1.2.3.4:1080',
      'bad line',
      'host:0',
      'socks5://10.0.0.8:1080:user:pass',
      '1.2.3.4:1080',
      '10.0.0.9:8080',
    ].join('\n'), 'http', [{
      host: '10.0.0.9',
      port: 8080,
      protocol: 'http',
      login: '',
    }]);

    expect(parsed.proxies.map((proxy) => proxy.host)).toEqual(['1.2.3.4']);
    expect(parsed.duplicates).toBe(2);
    expect(parsed.errors).toEqual(['bad', 'line', 'host:0']);
    expect(parsed.socksWithAuth).toBe(1);
  });

  it.each([
    ['1.2.3.4:8080', 'http', '1.2.3.4', 8080, '', ''],
    ['proxy.example.com:8080', 'http', 'proxy.example.com', 8080, '', ''],
    ['socks5://1.2.3.4:1080', 'socks5', '1.2.3.4', 1080, '', ''],
    ['HTTPS://proxy.example.com:443', 'https', 'proxy.example.com', 443, '', ''],
    ['socks5|1.2.3.4|1080', 'socks5', '1.2.3.4', 1080, '', ''],
    ['https|proxy.example.com|443', 'https', 'proxy.example.com', 443, '', ''],
    ['1.2.3.4:8080:user:pass', 'http', '1.2.3.4', 8080, 'user', 'pass'],
    ['proxy.example.com:8080:user:pass', 'http', 'proxy.example.com', 8080, 'user', 'pass'],
    ['user:pass:1.2.3.4:8080', 'http', '1.2.3.4', 8080, 'user', 'pass'],
    ['user:pass:proxy.example.com:8080', 'http', 'proxy.example.com', 8080, 'user', 'pass'],
    ['user:pass@1.2.3.4:8080', 'http', '1.2.3.4', 8080, 'user', 'pass'],
    ['user:pass@proxy.example.com:8080', 'http', 'proxy.example.com', 8080, 'user', 'pass'],
    ['http://user:pass@1.2.3.4:8080', 'http', '1.2.3.4', 8080, 'user', 'pass'],
    ['https://user:pass@proxy.example.com:443', 'https', 'proxy.example.com', 443, 'user', 'pass'],
    ['http|1.2.3.4|8080|user|pass', 'http', '1.2.3.4', 8080, 'user', 'pass'],
    ['https|proxy.example.com|443|user|pass', 'https', 'proxy.example.com', 443, 'user', 'pass'],
    ['proxy.example.com:8080:user:12345', 'http', 'proxy.example.com', 8080, 'user', '12345'],
  ])('поддерживает формат %s', (line, protocol, host, port, login, password) => {
    const parsed = parseProxyList(line, 'http');

    expect(parsed.errors).toEqual([]);
    expect(parsed.proxies).toHaveLength(1);
    expect(parsed.proxies[0]).toMatchObject({ protocol, host, port, login, password });
  });

  it.each([
    'host',
    'host:',
    ':8080',
    'host:0',
    'host:65536',
    'host:80a',
    '999.1.1.1:8080',
    '1234:5678',
    'ftp://host:21',
    'socks4://1.2.3.4:1080',
    'http|1.2.3.4',
    'http|1.2.3.4|8080|user',
    'gopher|1.2.3.4|8080',
    'host:8080:user',
    'user::host.example:8080',
    'a:80:b:90',
    '-host.example:8080',
    'host..example:8080',
  ])('отклоняет неоднозначную или неверную строку %s', (line) => {
    const parsed = parseProxyList(line, 'http');

    expect(parsed.proxies).toEqual([]);
    expect(parsed.errors.length + parsed.socksWithAuth).toBeGreaterThan(0);
  });

  it('SOCKS5 с логином и паролем не добавляет и считает отдельно', () => {
    const parsed = parseProxyList('socks5://user:pass@1.2.3.4:1080\nsocks5|1.2.3.4|1080|user|pass', 'http');

    expect(parsed.proxies).toEqual([]);
    expect(parsed.errors).toEqual([]);
    expect(parsed.socksWithAuth).toBe(2);
  });

  it('разделяет список, вставленный в одну строку, и держит имя с пробелами', () => {
    const inline = [
      'http://a-1:pw@niki.srvgdx.com:443',
      'http://a-2:pw@phact.srvgdx.com:443',
      'http://a-3:pw@sirius.srvgdx.com:443',
      'http://a-4:pw@sika.srvgdx.com:443',
    ].join(' ');

    expect(parseProxyList(inline, 'http').proxies.map((proxy) => proxy.host)).toEqual([
      'niki.srvgdx.com',
      'phact.srvgdx.com',
      'sirius.srvgdx.com',
      'sika.srvgdx.com',
    ]);

    const named = parseProxyList(`${cabinetLine}, 5.6.7.8:80; 9.9.9.9:81`, 'http');
    expect(named.proxies.map((proxy) => proxy.host)).toEqual(['1.2.3.4', '5.6.7.8', '9.9.9.9']);
    expect(named.proxies[0].name).toBe('Saudi Arabia - Riyadh');

    const detached = parseProxyList('1.2.3.4:80 {Germany}', 'http');
    expect(detached.proxies).toHaveLength(1);
    expect(detached.proxies[0].countryCode).toBe('DE');
  });
});

describe('настройка Chrome proxy', () => {
  it('для Chrome ставит http даже у https-строки и обходит только локальные адреса', () => {
    const config = buildFixedProxyConfig({ host: 'proxy.example.com', port: 443, protocol: 'https' });

    expect(config.rules.singleProxy).toEqual({
      scheme: 'http',
      host: 'proxy.example.com',
      port: 443,
    });
    expect(config.rules.bypassList).toEqual(['<local>', 'localhost', '127.0.0.1', '::1']);
  });

  it('отдаёт пароль на любой proxy-auth активного прокси и молчит без реквизитов', () => {
    const proxy = { host: 'proxy.example.com', port: 443, login: 'user', password: 'secret' };
    const openProxy = { host: 'proxy.example.com', port: 443, login: '', password: '' };

    expect(credentialsForChallenge({ isProxy: false, challenger: { host: 'proxy.example.com', port: 443 } }, proxy)).toBeNull();
    expect(credentialsForChallenge({ isProxy: true, challenger: { host: '87.199.206.75', port: 444 } }, proxy)).toEqual({
      username: 'user',
      password: 'secret',
    });
    expect(credentialsForChallenge({ isProxy: true, challenger: { host: 'PROXY.EXAMPLE.COM', port: 443 } }, proxy)).toEqual({
      username: 'user',
      password: 'secret',
    });
    expect(credentialsForChallenge({ isProxy: true, challenger: { port: 443 } }, openProxy)).toBeNull();
  });

  it('сравнивает proxy-настройку без чувствительности к http/https', () => {
    const config = buildFixedProxyConfig({ host: 'proxy.example.com', port: 443, protocol: 'https' });

    expect(proxyConfigsMatch({
      mode: 'fixed_servers',
      rules: { singleProxy: { scheme: 'https', host: 'proxy.example.com', port: 443 } },
    }, config)).toBe(true);
  });

  it('сбрасывает authGuard без ошибок', () => {
    expect(() => createAuthGuard().reset()).not.toThrow();
  });

  it('снимает direct mode только со своей настройки', () => {
    const config = buildFixedProxyConfig({ host: 'proxy.example.com', port: 443, protocol: 'http' });

    expect(canDisableProxy('controlled_by_this_extension')).toBe(true);
    expect(canDisableProxy('controlled_by_other_extensions')).toBe(false);
    expect(canDisableProxy('not_controllable')).toBe(false);
    expect(proxyConfigsMatch({
      mode: 'fixed_servers',
      rules: { singleProxy: { scheme: 'http', host: 'proxy.example.com', port: 443 } },
    }, config)).toBe(true);
  });
});

describe('сессия и публичное состояние', () => {
  it('хранит прокси без пароля и не показывает секреты popup', () => {
    const session = parseStoredSession({
      proxies: [{
        id: 'local-1',
        name: 'Berlin',
        host: 'proxy.example.com',
        port: 443,
        protocol: 'https',
        countryCode: 'DE',
        login: '',
        password: '',
      }, {
        id: 'local-2',
        name: 'Auth',
        host: 'auth.example.com',
        port: 8080,
        protocol: 'http',
        countryCode: null,
        login: 'user',
        password: 'secret:https://api.sx.org/proxy/id/refresh-ip',
      }],
      selectedProxyId: 'local-2',
      wantsConnection: false,
    });
    const state = publicState({
      session,
      connection: 'disconnected',
      brandName: 'SX',
      levelOfControl: null,
      message: null,
    });

    expect(session.proxies[0]).toMatchObject({ login: '', password: '' });
    expect(session.proxies[1].password).toBe('secret');
    expect(state.proxies[1]).toMatchObject({ hasCredentials: true });
    expect(containsSecret(state)).toBe(false);
    expect(JSON.stringify(state)).not.toContain('secret');
  });

  it('сбрасывает старую сессию кабинета и не включает её прокси', () => {
    const legacy = {
      selectedProxyId: 7,
      selectedProtocol: 'http',
      wantsConnection: true,
      connectedProxy: {
        id: 7,
        host: 'proxy.example.com',
        port: 443,
        login: 'user',
        password: 'secret',
        protocol: 'http',
      },
    };

    expect(parseStoredSession(legacy)).toMatchObject({
      proxies: [],
      wantsConnection: false,
      connectedProxy: null,
    });

    const stored = sessionFromStorageRecord({
      cabinetProxySession: legacy,
      proxyBook: {
        proxies: [{
          id: 'local-1',
          name: '1.2.3.4:8080',
          host: '1.2.3.4',
          port: 8080,
          protocol: 'http',
          countryCode: null,
          login: '',
          password: '',
        }],
        selectedProxyId: 'local-1',
        wantsConnection: false,
        connectedProxy: null,
      },
    });

    expect(stored.removeKeys).toEqual(['cabinetProxySession']);
    expect(stored.session.proxies).toHaveLength(1);
    expect(stored.session.wantsConnection).toBe(false);
    expect(JSON.stringify(stored.session)).not.toContain('secret');
  });
});

describe('manifest', () => {
  it('просит права прокси без кабинета и cookies', () => {
    const manifest = createManifest();

    expect(manifest.name).toBe('Proxy Connector');
    expect(manifest.permissions).toEqual(['proxy', 'storage', 'browsingData', 'webRequest', 'webRequestAuthProvider']);
    expect(manifest.host_permissions).toEqual(['<all_urls>']);
    expect(manifest.permissions).not.toContain('cookies');
    expect(manifest.permissions).not.toContain('alarms');
    expect(manifest).not.toHaveProperty('content_scripts');
    expect(JSON.stringify(manifest)).not.toContain('tabs');
  });
});
