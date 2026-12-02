import type { ProxyProtocol } from './types';

const HOST_LABEL_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/;
const IPV4_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const NUMERIC_HOST_PATTERN = /^[\d.]+$/;
const SCHEME_PATTERN = /^(https?|socks5):\/\/([\s\S]+)$/i;
const ANY_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;
const PIPE_PROTOCOL_PATTERN = /^(?:https?|socks5)$/i;
const REFRESH_URL_PATTERN = /:https?:\/\/\S+$/i;
const COUNTRY_CODE_PATTERN = /(?:^|[-_])country[-_]?([a-z]{2})(?:$|[-_.])/i;
const COUNTRY_NAMES: Record<string, string> = {
  argentina: 'AR',
  australia: 'AU',
  austria: 'AT',
  belgium: 'BE',
  brazil: 'BR',
  canada: 'CA',
  china: 'CN',
  colombia: 'CO',
  czechia: 'CZ',
  denmark: 'DK',
  finland: 'FI',
  france: 'FR',
  germany: 'DE',
  india: 'IN',
  indonesia: 'ID',
  italy: 'IT',
  japan: 'JP',
  mexico: 'MX',
  netherlands: 'NL',
  poland: 'PL',
  portugal: 'PT',
  romania: 'RO',
  saudiarabia: 'SA',
  singapore: 'SG',
  southkorea: 'KR',
  spain: 'ES',
  sweden: 'SE',
  switzerland: 'CH',
  turkey: 'TR',
  ukraine: 'UA',
  unitedarabemirates: 'AE',
  unitedkingdom: 'GB',
  unitedstates: 'US',
};

export interface ParsedProxy {
  name: string;
  host: string;
  port: number;
  protocol: ProxyProtocol;
  countryCode: string | null;
  login: string;
  password: string;
}

export interface ProxyParseResult {
  proxies: ParsedProxy[];
  duplicates: number;
  errors: string[];
  socksWithAuth: number;
}

interface Endpoint {
  host: string;
  port: number;
  login: string;
  password: string;
}

interface HostPort {
  host: string;
  port: number;
}

export function parseProxyList(
  text: string,
  defaultProtocol: ProxyProtocol,
  existing: Array<Pick<ParsedProxy, 'host' | 'port' | 'protocol' | 'login'>> = [],
): ProxyParseResult {
  const seen = new Set(existing.map(proxyKey));
  const proxies: ParsedProxy[] = [];
  let duplicates = 0;
  let socksWithAuth = 0;
  const errors: string[] = [];

  splitEntries(text).forEach((entry) => {
    const parsed = parseProxyEntry(entry, defaultProtocol);
    if (parsed === null) {
      errors.push(entry);
      return;
    }

    if (parsed.protocol === 'socks5' && (parsed.login !== '' || parsed.password !== '')) {
      socksWithAuth += 1;
      return;
    }

    const key = proxyKey(parsed);
    if (seen.has(key)) {
      duplicates += 1;
      return;
    }

    seen.add(key);
    proxies.push(parsed);
  });

  return { proxies, duplicates, errors, socksWithAuth };
}

export function isProxyHost(value: string): boolean {
  if (value.length === 0 || value.length > 253) {
    return false;
  }

  if (NUMERIC_HOST_PATTERN.test(value)) {
    return IPV4_PATTERN.test(value) && value.split('.').every((octet) => Number(octet) <= 255);
  }

  return value.split('.').every((label) => label.length <= 63 && HOST_LABEL_PATTERN.test(label));
}

export function isProxyPort(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 65535;
}

export function stripRefreshUrl(value: string): string {
  return value.replace(REFRESH_URL_PATTERN, '').trimEnd();
}

export function proxyKey(proxy: Pick<ParsedProxy, 'host' | 'port' | 'protocol' | 'login'>): string {
  return `${proxy.protocol}\n${proxy.host}\n${proxy.port}\n${proxy.login}`;
}

/**
 * Делит вставленный текст на записи по переносам строк, пробелам, запятым и `;`.
 * Содержимое `{...}` и `[...]` не делится: там бывают пробелы (название страны).
 * Блок, состоящий только из `{...}` или `[...]`, относится к предыдущей записи.
 */
function splitEntries(text: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let depth = 0;

  for (const char of text) {
    if (char === '{' || char === '[') {
      depth += 1;
    } else if ((char === '}' || char === ']') && depth > 0) {
      depth -= 1;
    }

    if (depth === 0 && /[\s,;]/.test(char)) {
      if (current !== '') {
        tokens.push(current);
        current = '';
      }
      continue;
    }

    current += char;
  }

  if (current !== '') {
    tokens.push(current);
  }

  return tokens.reduce<string[]>((entries, token) => {
    const isDecorationOnly = stripDecorations(token).body === '';
    if (isDecorationOnly && entries.length > 0) {
      entries[entries.length - 1] += token;
    } else {
      entries.push(token);
    }

    return entries;
  }, []);
}

function parseProxyEntry(entry: string, defaultProtocol: ProxyProtocol): ParsedProxy | null {
  const { body, name } = stripDecorations(entry);
  if (body === '') {
    return null;
  }

  const parsed = parseBody(body, defaultProtocol);
  if (parsed === null) {
    return null;
  }

  const { protocol, endpoint } = parsed;

  return {
    name: name || `${endpoint.host}:${endpoint.port}`,
    host: endpoint.host,
    port: endpoint.port,
    protocol,
    countryCode: countryCodeFrom(name, endpoint.login),
    login: endpoint.login,
    password: endpoint.password,
  };
}

function parseBody(
  body: string,
  defaultProtocol: ProxyProtocol,
): { protocol: ProxyProtocol; endpoint: Endpoint } | null {
  const scheme = body.match(SCHEME_PATTERN);
  if (scheme !== null) {
    const endpoint = parseEndpoint(scheme[2], true);
    return endpoint === null ? null : { protocol: normalizeProtocol(scheme[1]), endpoint };
  }

  if (ANY_SCHEME_PATTERN.test(body)) {
    return null;
  }

  if (body.includes('|')) {
    return parsePipeFormat(body);
  }

  const endpoint = parseEndpoint(body);
  return endpoint === null ? null : { protocol: defaultProtocol, endpoint };
}

function parsePipeFormat(value: string): { protocol: ProxyProtocol; endpoint: Endpoint } | null {
  const parts = value.split('|');
  if (parts.length !== 3 && parts.length < 5) {
    return null;
  }

  if (!PIPE_PROTOCOL_PATTERN.test(parts[0])) {
    return null;
  }

  const hostPort = toHostPort(parts[1], parts[2]);
  if (hostPort === null) {
    return null;
  }

  if (parts.length === 3) {
    return { protocol: normalizeProtocol(parts[0]), endpoint: { ...hostPort, login: '', password: '' } };
  }

  if (parts[3] === '') {
    return null;
  }

  return {
    protocol: normalizeProtocol(parts[0]),
    endpoint: { ...hostPort, login: parts[3], password: parts.slice(4).join('|') },
  };
}

function stripDecorations(input: string): { body: string; name: string } {
  let body = input.trim();
  let name = '';
  let changed = true;

  while (changed) {
    changed = false;
    const nameMatch = body.match(/\{([^{}]*)\}\s*$/);
    if (nameMatch?.index !== undefined) {
      const extracted = nameMatch[1].trim();
      if (extracted !== '') {
        name = extracted;
      }
      body = body.slice(0, nameMatch.index).trimEnd();
      changed = true;
      continue;
    }

    const refreshMatch = body.match(/\[[^[\]]*]\s*$/);
    if (refreshMatch?.index !== undefined) {
      body = body.slice(0, refreshMatch.index).trimEnd();
      changed = true;
      continue;
    }

    const withoutRefreshUrl = stripRefreshUrl(body);
    if (withoutRefreshUrl !== body) {
      body = withoutRefreshUrl;
      changed = true;
    }
  }

  return { body, name };
}

function parseEndpoint(value: string, allowLoginOnly = false): Endpoint | null {
  const at = value.lastIndexOf('@');
  if (at > 0) {
    const hostPort = parseHostPort(value.slice(at + 1));
    if (hostPort !== null) {
      const userinfo = value.slice(0, at);
      const colon = userinfo.indexOf(':');
      const login = colon === -1 ? userinfo : userinfo.slice(0, colon);
      const password = colon === -1 ? '' : userinfo.slice(colon + 1);
      if (login === '') {
        return null;
      }

      return { ...hostPort, login, password };
    }
  }

  return parseColonFormat(value.split(':'), allowLoginOnly);
}

/**
 * HOST:PORT, HOST:PORT:LOGIN:PASS и LOGIN:PASS:HOST:PORT. Для четырёх частей оба порядка
 * могут оказаться допустимыми. Тогда побеждает тот, где хост похож на хост (есть точка или
 * localhost); если различить нельзя, строка отклоняется как неоднозначная.
 * Формат `PROTOCOL://HOST:PORT:LOGIN` (логин без пароля) берётся только со схемой: так
 * выглядят строки из кабинета.
 */
function parseColonFormat(parts: string[], allowLoginOnly: boolean): Endpoint | null {
  if (parts.length === 2) {
    const hostPort = toHostPort(parts[0], parts[1]);
    return hostPort === null ? null : { ...hostPort, login: '', password: '' };
  }

  if (parts.length === 3 && allowLoginOnly) {
    const hostPort = toHostPort(parts[0], parts[1]);
    return hostPort === null || parts[2] === '' ? null : { ...hostPort, login: parts[2], password: '' };
  }

  if (parts.length < 4) {
    return null;
  }

  const hostFirstPort = toHostPort(parts[0], parts[1]);
  const hostFirst: Endpoint | null = hostFirstPort !== null && parts[2] !== ''
    ? { ...hostFirstPort, login: parts[2], password: parts.slice(3).join(':') }
    : null;

  if (parts.length > 4) {
    return hostFirst;
  }

  const hostLastPort = toHostPort(parts[2], parts[3]);
  const hostLast: Endpoint | null = hostLastPort !== null && parts[0] !== '' && parts[1] !== ''
    ? { ...hostLastPort, login: parts[0], password: parts[1] }
    : null;

  if (hostFirst !== null && hostLast !== null) {
    const firstLooksLikeHost = looksLikeHost(hostFirst.host);
    const lastLooksLikeHost = looksLikeHost(hostLast.host);
    if (firstLooksLikeHost === lastLooksLikeHost) {
      return null;
    }

    return firstLooksLikeHost ? hostFirst : hostLast;
  }

  return hostFirst ?? hostLast;
}

function looksLikeHost(host: string): boolean {
  return host.includes('.') || host.toLowerCase() === 'localhost';
}

function parseHostPort(value: string): HostPort | null {
  const parts = value.split(':');
  return parts.length === 2 ? toHostPort(parts[0], parts[1]) : null;
}

function toHostPort(host: string, rawPort: string): HostPort | null {
  const port = /^\d+$/.test(rawPort) ? Number(rawPort) : Number.NaN;
  if (!isProxyHost(host) || !isProxyPort(port)) {
    return null;
  }

  return { host, port };
}

function normalizeProtocol(value: string): ProxyProtocol {
  const protocol = value.toLowerCase();
  if (protocol === 'https' || protocol === 'socks5') {
    return protocol;
  }

  return 'http';
}

function countryCodeFrom(name: string, login: string): string | null {
  const loginMatch = login.match(COUNTRY_CODE_PATTERN);
  if (loginMatch) {
    return loginMatch[1].toUpperCase();
  }

  const normalizedName = name.toLowerCase().replaceAll(/[^a-z]/g, '');
  const matchedCountry = Object.entries(COUNTRY_NAMES).find(([country]) => normalizedName.includes(country));
  if (matchedCountry) {
    return matchedCountry[1];
  }

  const nameCode = name.match(/(?:^|\s)([a-z]{2})(?:\s|$)/i);
  return nameCode ? nameCode[1].toUpperCase() : null;
}
