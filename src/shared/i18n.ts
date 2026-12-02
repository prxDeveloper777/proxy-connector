export type Locale = 'ru' | 'en';

const LOCALE_KEY = 'uiLocale';

const ru = {
  powerOn: 'Включить',
  powerOff: 'Выключить',
  statusDisconnected: 'Выключен',
  statusConnecting: 'Подключение',
  statusConnected: 'Включён',
  statusError: 'Ошибка',
  statusExternal: 'Изменён извне',
  proxyLabel: 'Прокси',
  selectAll: 'Выбрать все',
  delete: 'Удалить',
  deleteCount: 'Удалить ({count})',
  emptyProxies: 'Прокси не добавлены',
  addLabel: 'Добавить прокси',
  placeholder: 'Добавьте прокси или вставьте список',
  add: 'Добавить',
  privacy: 'Конфиденциальность',
  loading: 'Загрузка',
  selectForDelete: 'Выбрать для удаления',
  withAuth: ' · с авторизацией',
  selected: 'Выбрано',
  language: 'Язык',
  noResponse: 'Расширение не ответило. Откройте окно ещё раз.',
  externalChange: 'Настройка прокси изменена вне расширения. Учётные данные больше не подставляются, пока вы снова не включите прокси.',
  savedLost: 'Сохранённое подключение больше не управляет прокси браузера.',
  notControllable: 'Браузер или политика организации запрещают менять прокси. Настройки не изменены.',
  controlledByOther: 'Прокси сейчас задаёт другое расширение. Включение заменит его настройку для обычных окон.',
  pasteProxy: 'Вставьте прокси',
  proxyLimit: 'Лимит {limit} прокси. Удалите лишние и добавьте снова.',
  chooseProxy: 'Выберите прокси',
  disconnectKept: 'Подключение сброшено. Защищённую или чужую настройку прокси расширение не меняет.',
  authNoActive: 'Расширение не подставило логин: активный прокси не определён. Выключите и включите прокси.',
  authNoCredentials: 'У выбранной записи нет логина и пароля. Удалите её и добавьте заново вместе с данными.',
  authHostMismatch: 'Прокси запросил вход как {challenger}, а в записи {expected}. Логин не подставлен.',
  added: 'Добавлено: {count}',
  duplicates: 'Дубли: {count}',
  overLimit: 'Не поместилось (лимит {limit}): {count}',
  socksAuth: 'SOCKS5 с логином и паролем Chrome не поддерживает: {count}',
  unparsed: 'Не разобрано: {count} ({example})',
  requestFailed: 'Не удалось выполнить запрос',
  unknownCommand: 'Неизвестная команда',
} as const;

const en: { [Key in keyof typeof ru]: string } = {
  powerOn: 'Turn on',
  powerOff: 'Turn off',
  statusDisconnected: 'Off',
  statusConnecting: 'Connecting',
  statusConnected: 'On',
  statusError: 'Error',
  statusExternal: 'Changed outside',
  proxyLabel: 'Proxies',
  selectAll: 'Select all',
  delete: 'Delete',
  deleteCount: 'Delete ({count})',
  emptyProxies: 'No proxies added',
  addLabel: 'Add proxy',
  placeholder: 'Add a proxy or paste a list',
  add: 'Add',
  privacy: 'Privacy',
  loading: 'Loading',
  selectForDelete: 'Select for deletion',
  withAuth: ' · with auth',
  selected: 'Selected',
  language: 'Language',
  noResponse: 'The extension did not respond. Open the popup again.',
  externalChange: 'Proxy settings were changed outside the extension. Credentials are not filled in until you turn the proxy on again.',
  savedLost: 'The saved connection no longer controls the browser proxy.',
  notControllable: 'The browser or an organization policy blocks proxy changes. Settings were not changed.',
  controlledByOther: 'Another extension currently sets the proxy. Turning it on replaces that setting for normal windows.',
  pasteProxy: 'Paste a proxy',
  proxyLimit: 'Limit is {limit} proxies. Delete some and add again.',
  chooseProxy: 'Choose a proxy',
  disconnectKept: 'Connection was reset. The extension does not change a protected or foreign proxy setting.',
  authNoActive: 'Login was not filled in: there is no active proxy. Turn the proxy off and on.',
  authNoCredentials: 'The selected entry has no login or password. Delete it and add it again with credentials.',
  authHostMismatch: 'The proxy asked for login as {challenger}, but the entry is {expected}. Login was not filled in.',
  added: 'Added: {count}',
  duplicates: 'Duplicates: {count}',
  overLimit: 'Did not fit (limit {limit}): {count}',
  socksAuth: 'Chrome does not support SOCKS5 with login and password: {count}',
  unparsed: 'Not parsed: {count} ({example})',
  requestFailed: 'The request failed',
  unknownCommand: 'Unknown command',
};

export type MessageKey = keyof typeof ru;

const catalogs: Record<Locale, { [Key in MessageKey]: string }> = { ru, en };

export function translate(
  locale: Locale,
  key: MessageKey,
  vars: Record<string, string | number> = {},
): string {
  return catalogs[locale][key].replace(/\{(\w+)\}/g, (_match, name: string) => String(vars[name] ?? ''));
}

export function detectLocale(language: string | undefined): Locale {
  return language?.toLowerCase().startsWith('ru') ? 'ru' : 'en';
}

export function normalizeLocale(value: unknown): Locale | null {
  return value === 'ru' || value === 'en' ? value : null;
}

export async function loadLocale(): Promise<Locale> {
  const stored = await chrome.storage.local.get(LOCALE_KEY);
  return normalizeLocale(stored[LOCALE_KEY]) ?? detectLocale(chrome.i18n?.getUILanguage());
}

export async function saveLocale(locale: Locale): Promise<void> {
  await chrome.storage.local.set({ [LOCALE_KEY]: locale });
}
