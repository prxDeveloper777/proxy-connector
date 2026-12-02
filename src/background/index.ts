import { createAuthGuard } from '../shared/authGuard';
import { getBrandConfig } from '../shared/brand';
import { loadLocale, saveLocale, translate } from '../shared/i18n';
import { parseProxyList } from '../shared/proxyParser';
import {
  buildFixedProxyConfig,
  canDisableProxy,
  controlMessage,
  credentialsForChallenge,
  directProxyConfig,
  proxyConfigsMatch,
} from '../shared/proxyConfig';
import { clearedSession, disconnectedSession, publicState } from '../shared/session';
import { loadSession, saveSession } from '../shared/storage';
import { MAX_PROXIES } from '../shared/types';

import type { Locale, MessageKey } from '../shared/i18n';
import type {
  ConnectionStatus,
  DirectProxyConfig,
  ExtensionRequest,
  ExtensionResponse,
  ExtensionState,
  FixedProxyConfig,
  PersistedSession,
  StoredProxy,
} from '../shared/types';

const brand = getBrandConfig();

let session: PersistedSession = clearedSession();
let connection: ConnectionStatus = 'disconnected';
let levelOfControl: string | null = null;
let message: Notice | null = null;
let locale: Locale = 'en';
let activeProxy: StoredProxy | null = null;
let desiredConfig: FixedProxyConfig | DirectProxyConfig | null = null;

const authGuard = createAuthGuard();
let restored = false;
const ready = restore().finally(() => {
  restored = true;
});
let commandQueue: Promise<void> = Promise.resolve();

chrome.webRequest.onAuthRequired.addListener((details, callback) => {
  if (!callback) {
    return;
  }

  if (details.isProxy !== true) {
    callback({});
    return;
  }

  if (restored) {
    answerProxyAuth(details, callback);
    return;
  }

  void ready.then(() => answerProxyAuth(details, callback));
}, { urls: ['<all_urls>'] }, ['asyncBlocking']);

chrome.proxy.settings.onChange.addListener((details) => {
  if (desiredConfig === null) {
    return;
  }

  levelOfControl = details.levelOfControl;

  if (desiredConfig.mode === 'direct' && details.value.mode === 'direct') {
    return;
  }

  if (desiredConfig.mode === 'fixed_servers' && proxyConfigsMatch(details.value, desiredConfig)) {
    activeProxy = session.connectedProxy;
    connection = 'connected';
    return;
  }

  // Пока Chrome ещё за нами и есть сохранённый прокси, логин продолжаем отдавать.
  // Иначе onChange с другим scheme обнулял activeProxy, и браузер показывал своё окно.
  if (session.wantsConnection && details.levelOfControl === 'controlled_by_this_extension' && session.connectedProxy !== null) {
    activeProxy = session.connectedProxy;
    connection = 'connected';
    return;
  }

  if (!session.wantsConnection) {
    return;
  }

  activeProxy = null;
  connection = details.levelOfControl === 'not_controllable' ? 'config_error' : 'external_change';
  message = details.levelOfControl === 'not_controllable'
    ? { key: 'notControllable' }
    : { key: 'externalChange' };
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  commandQueue = commandQueue
    .then(() => respond(request, sendResponse))
    .then(() => undefined, () => undefined);
  return true;
});

async function respond(request: unknown, sendResponse: (response: ExtensionResponse) => void): Promise<void> {
  try {
    const result = await handle(request);
    const response: ExtensionResponse = { ok: true, state: result.state };
    if (result.addedCount !== undefined) {
      response.addedCount = result.addedCount;
    }
    if (result.notice !== undefined) {
      response.notice = result.notice;
    }
    sendResponse(response);
  } catch (error: unknown) {
    sendResponse({
      ok: false,
      message: errorText(error),
      state: snapshot(),
    });
  }
}

async function handle(
  request: unknown,
): Promise<{ state: ExtensionState; addedCount?: number; notice?: string }> {
  await ready;
  const command = parseRequest(request);

  switch (command.type) {
    case 'getState':
      return { state: snapshot() };
    case 'addProxy': {
      const imported = await addProxies(command.text);
      return { state: snapshot(), addedCount: imported.addedCount, notice: imported.notice };
    }
    case 'deleteProxies':
      await deleteProxies(command.proxyIds);
      return { state: snapshot() };
    case 'selectProxy':
      await selectProxy(command.proxyId);
      return { state: snapshot() };
    case 'connect':
      await connect();
      return { state: snapshot() };
    case 'disconnect':
      await disconnect();
      return { state: snapshot() };
    case 'setLocale':
      locale = command.locale;
      await saveLocale(locale);
      return { state: snapshot() };
    default:
      return { state: snapshot() };
  }
}

async function restore(): Promise<void> {
  locale = await loadLocale();
  session = await loadSession();
  const connected = session.connectedProxy;

  if (!session.wantsConnection || connected === null) {
    activeProxy = null;
    connection = 'disconnected';
    return;
  }

  const current = await readControl();
  levelOfControl = current.levelOfControl;
  const expected = buildFixedProxyConfig(connected);

  if (current.levelOfControl === 'controlled_by_this_extension' && proxyConfigsMatch(current.value, expected)) {
    activeProxy = connected;
    desiredConfig = expected;
    connection = 'connected';
    return;
  }

  activeProxy = null;
  connection = current.levelOfControl === 'not_controllable' ? 'config_error' : 'external_change';
  message = current.levelOfControl === 'not_controllable'
    ? { key: 'notControllable' }
    : { key: 'savedLost' };
}

async function addProxies(text: string): Promise<{ addedCount: number; notice: string }> {
  if (text.trim() === '') {
    throw new Error(textOf('pasteProxy'));
  }

  const room = MAX_PROXIES - session.proxies.length;
  const parsed = parseProxyList(text, 'http', session.proxies);
  if (parsed.proxies.length > 0 && room <= 0) {
    throw new Error(textOf('proxyLimit', { limit: MAX_PROXIES }));
  }

  const added: StoredProxy[] = parsed.proxies.slice(0, Math.max(room, 0)).map((proxy) => ({
    ...proxy,
    id: crypto.randomUUID(),
  }));
  const overLimit = parsed.proxies.length - added.length;

  if (added.length > 0) {
    session = {
      ...session,
      proxies: [...session.proxies, ...added],
      selectedProxyId: session.selectedProxyId ?? added[0].id,
    };
    await saveSession(session);
  }

  return { addedCount: added.length, notice: importMessage(parsed, overLimit, added.length) };
}

async function deleteProxies(proxyIds: string[]): Promise<void> {
  const ids = new Set(proxyIds);
  if (!session.proxies.some((proxy) => ids.has(proxy.id))) {
    return;
  }

  if (session.wantsConnection && session.connectedProxy !== null && ids.has(session.connectedProxy.id)) {
    await disconnect();
  }

  const proxies = session.proxies.filter((proxy) => !ids.has(proxy.id));
  const selectedRemoved = session.selectedProxyId !== null && ids.has(session.selectedProxyId);
  session = {
    ...session,
    proxies,
    selectedProxyId: selectedRemoved ? (proxies[0]?.id ?? null) : session.selectedProxyId,
  };
  await saveSession(session);
}

async function selectProxy(proxyId: string): Promise<void> {
  if (!session.proxies.some((proxy) => proxy.id === proxyId)) {
    return;
  }

  const shouldReconnect = session.wantsConnection && session.selectedProxyId !== proxyId;
  if (shouldReconnect) {
    await disconnect();
  }

  session = { ...session, selectedProxyId: proxyId };
  await saveSession(session);

  if (shouldReconnect) {
    await connect();
  }
}

async function connect(): Promise<void> {
  const proxy = selectedProxy();
  if (proxy === null) {
    throw new Error(textOf('chooseProxy'));
  }

  const current = await readControl();
  levelOfControl = current.levelOfControl;

  if (current.levelOfControl === 'not_controllable') {
    connection = 'config_error';
    message = { key: 'notControllable' };
    return;
  }

  connection = 'connecting';
  const previousSession = session;
  const previousActive = activeProxy;
  const previousDesired = desiredConfig;
  session = {
    ...session,
    selectedProxyId: proxy.id,
    wantsConnection: true,
    connectedProxy: proxy,
  };
  activeProxy = proxy;
  authGuard.reset();

  try {
    await clearProxyAuthentication([previousActive, proxy]);
    await applyProxy(buildFixedProxyConfig(proxy));
  } catch (error) {
    session = previousSession;
    activeProxy = previousActive;
    desiredConfig = previousDesired;
    connection = 'config_error';
    throw error;
  }

  connection = 'connected';
  message = noticeFromControl(current.levelOfControl);
  await saveSession(session);
}

async function disconnect(): Promise<void> {
  session = disconnectedSession(session);
  activeProxy = null;
  authGuard.reset();
  connection = 'disconnected';
  const released = await releaseOwnedProxy();
  message = released ? null : { key: 'disconnectKept' };
  await saveSession(session);
}

async function releaseOwnedProxy(): Promise<boolean> {
  const current = await readControl();
  levelOfControl = current.levelOfControl;

  if (!canDisableProxy(current.levelOfControl)) {
    return false;
  }

  await applyProxy(directProxyConfig());
  return true;
}

async function clearProxyAuthentication(proxies: Array<StoredProxy | null>): Promise<void> {
  const origins = [...new Set(
    proxies
      .filter((proxy): proxy is StoredProxy => proxy !== null)
      .flatMap((proxy) => [
        `http://${proxy.host}:${proxy.port}`,
        `https://${proxy.host}:${proxy.port}`,
      ]),
  )];

  if (origins.length === 0) {
    return;
  }

  const [firstOrigin, ...otherOrigins] = origins;
  await chrome.browsingData.remove(
    { origins: [firstOrigin, ...otherOrigins] },
    { cookies: true },
  );
}

function applyProxy(value: FixedProxyConfig | DirectProxyConfig): Promise<void> {
  desiredConfig = value;

  return chrome.proxy.settings.set({
    value: value as chrome.proxy.ProxyConfig,
    scope: 'regular',
  });
}

function answerProxyAuth(
  details: { requestId: string; challenger?: { host?: string; port?: number } },
  callback: (response: { authCredentials?: { username: string; password: string } }) => void,
): void {
  const proxy = activeProxy ?? session.connectedProxy;
  const credentials = credentialsForChallenge(details, proxy);
  if (credentials === null) {
    message = skippedAuthReason(proxy, details.challenger);
    callback({});
    return;
  }

  if (activeProxy === null) {
    activeProxy = proxy;
  }

  callback({ authCredentials: credentials });
}

function skippedAuthReason(
  proxy: StoredProxy | null,
  challenger?: { host?: string; port?: number },
): Notice {
  if (proxy === null) {
    return { key: 'authNoActive' };
  }

  if (proxy.login === '' && proxy.password === '') {
    return { key: 'authNoCredentials' };
  }

  return {
    key: 'authHostMismatch',
    vars: {
      challenger: `${challenger?.host ?? '?'}:${challenger?.port ?? '?'}`,
      expected: `${proxy.host}:${proxy.port}`,
    },
  };
}

function noticeFromControl(levelOfControl: string | undefined): Notice | null {
  const key = controlMessage(levelOfControl);
  return key === null ? null : { key };
}

function snapshot(): ExtensionState {
  return publicState({
    session,
    connection,
    brandName: brand.name,
    levelOfControl,
    message: message === null ? null : textOf(message.key, message.vars),
  });
}

function selectedProxy(): StoredProxy | null {
  return session.proxies.find((proxy) => proxy.id === session.selectedProxyId) ?? null;
}

function importMessage(
  result: { duplicates: number; errors: string[]; socksWithAuth: number },
  overLimit: number,
  added: number,
): string {
  const parts = [textOf('added', { count: added })];
  if (result.duplicates > 0) {
    parts.push(textOf('duplicates', { count: result.duplicates }));
  }

  if (overLimit > 0) {
    parts.push(textOf('overLimit', { limit: MAX_PROXIES, count: overLimit }));
  }

  if (result.socksWithAuth > 0) {
    parts.push(textOf('socksAuth', { count: result.socksWithAuth }));
  }

  if (result.errors.length > 0) {
    parts.push(textOf('unparsed', { count: result.errors.length, example: shortExample(result.errors[0]) }));
  }

  return parts.join('. ');
}

function shortExample(value: string): string {
  const limit = 28;
  return value.length > limit ? `${value.slice(0, limit)}…` : value;
}

function errorText(error: unknown): string {
  if (error instanceof Error && error.message !== '') {
    return error.message;
  }

  return textOf('requestFailed');
}

function readControl(): Promise<chrome.types.ChromeSettingGetResult<chrome.proxy.ProxyConfig>> {
  return chrome.proxy.settings.get({ incognito: false });
}

function parseRequest(value: unknown): ExtensionRequest {
  if (value === null || typeof value !== 'object' || !('type' in value)) {
    throw new Error(textOf('unknownCommand'));
  }

  const record = value as { type?: unknown; proxyId?: unknown; proxyIds?: unknown; text?: unknown; locale?: unknown };

  switch (record.type) {
    case 'getState':
    case 'connect':
    case 'disconnect':
      return { type: record.type };
    case 'setLocale':
      if (record.locale !== 'ru' && record.locale !== 'en') {
        throw new Error(textOf('unknownCommand'));
      }
      return { type: 'setLocale', locale: record.locale };
    case 'addProxy':
      if (typeof record.text !== 'string') {
        throw new Error(textOf('pasteProxy'));
      }
      return { type: 'addProxy', text: record.text };
    case 'deleteProxies':
      if (!Array.isArray(record.proxyIds) || !record.proxyIds.every((id) => typeof id === 'string')) {
        throw new Error(textOf('chooseProxy'));
      }
      return { type: 'deleteProxies', proxyIds: record.proxyIds as string[] };
    case 'selectProxy':
      if (typeof record.proxyId !== 'string' || record.proxyId === '') {
        throw new Error(textOf('chooseProxy'));
      }
      return { type: 'selectProxy', proxyId: record.proxyId };
    default:
      throw new Error(textOf('unknownCommand'));
  }
}

interface Notice {
  key: MessageKey;
  vars?: Record<string, string | number>;
}

function textOf(key: MessageKey, vars?: Record<string, string | number>): string {
  return translate(locale, key, vars);
}
