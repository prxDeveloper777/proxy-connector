import './popup.css';

import { getBrandConfig } from '../shared/brand';
import { loadLocale, translate } from '../shared/i18n';
import { MAX_PROXIES } from '../shared/types';

import type { Locale, MessageKey } from '../shared/i18n';
import type { ExtensionRequest, ExtensionResponse, ExtensionState, PublicProxy } from '../shared/types';

const configuredBrand = getBrandConfig();
const brand = element('brand');
const status = element('status');
const message = element('message');
const toast = element('toast');
const NOTICE_MS = 2000;
const ERROR_MS = 4000;
let toastTimer: number | undefined;
const loading = element('loading');
const content = element('content');
const proxyList = element('proxy-list');
const listTools = element('list-tools');
const emptyText = element('empty');
const count = element('count');
const checkAll = input('check-all');
const proxyInputElement = document.querySelector('#proxy-input');
const connectButton = button('connect');
const deleteButton = button('delete');
const addButton = button('add');
const powerLabel = element('power-label');
const proxyLabel = element('proxy-label');
const selectAllLabel = element('select-all-label');
const addLabel = element('add-label');
const privacyLink = element('privacy');
const languageSwitch = element('language');
const langRu = button('lang-ru');
const langEn = button('lang-en');

let view: ExtensionState | null = null;
let locale: Locale = 'en';
const checkedIds = new Set<string>();

brand.textContent = configuredBrand.name;

if (!(proxyInputElement instanceof HTMLTextAreaElement)) {
  throw new Error('Форма расширения собрана неполно');
}

const proxyInput = proxyInputElement;

proxyList.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) {
    return;
  }

  const row = target.closest<HTMLElement>('.proxy-item');
  if (row === null || row.dataset.id === undefined) {
    return;
  }

  if (target.closest('.check') !== null) {
    return;
  }

  if (row.dataset.id !== view?.selectedProxyId) {
    void send({ type: 'selectProxy', proxyId: row.dataset.id });
  }
});

proxyList.addEventListener('change', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) {
    return;
  }

  const id = target.closest<HTMLElement>('.proxy-item')?.dataset.id;
  if (id === undefined) {
    return;
  }

  if (target.checked) {
    checkedIds.add(id);
  } else {
    checkedIds.delete(id);
  }

  syncSelection();
});

checkAll.addEventListener('change', () => {
  checkedIds.clear();
  if (checkAll.checked) {
    view?.proxies.forEach((proxy) => checkedIds.add(proxy.id));
  }

  proxyList.querySelectorAll<HTMLInputElement>('.proxy-item input').forEach((box) => {
    box.checked = checkAll.checked;
  });
  syncSelection();
});

deleteButton.addEventListener('click', () => {
  if (checkedIds.size === 0) {
    return;
  }

  const proxyIds = [...checkedIds];
  checkedIds.clear();
  void send({ type: 'deleteProxies', proxyIds });
});

proxyInput.addEventListener('input', () => {
  addButton.disabled = proxyInput.value.trim() === '';
});

addButton.addEventListener('click', () => {
  if (proxyInput.value.trim() === '') {
    return;
  }

  void send({ type: 'addProxy', text: proxyInput.value });
});

connectButton.addEventListener('click', () => {
  void send({ type: connectButton.dataset.connected === 'true' ? 'disconnect' : 'connect' });
});

langRu.addEventListener('click', () => chooseLocale('ru'));
langEn.addEventListener('click', () => chooseLocale('en'));

void start();

async function send(request: ExtensionRequest): Promise<void> {
  setBusy(true);

  try {
    const response = await chrome.runtime.sendMessage(request) as ExtensionResponse;
    view = response.state;
    render(view);
    if (!response.ok && response.message) {
      showToast(response.message, 'error');
    } else if (response.notice) {
      showToast(response.notice, 'notice');
    }
    if (request.type === 'addProxy' && (response.addedCount ?? 0) > 0) {
      proxyInput.value = '';
    }
  } catch {
    loading.hidden = true;
    content.hidden = false;
    showToast(text('noResponse'), 'error');
  } finally {
    applyDisabled(view);
  }
}

async function start(): Promise<void> {
  locale = await loadLocale();
  applyCopy();
  await send({ type: 'getState' });
}

function chooseLocale(next: Locale): void {
  if (next === locale) {
    return;
  }

  locale = next;
  applyCopy();
  if (view !== null) {
    render(view);
  }
  void send({ type: 'setLocale', locale: next });
}

function applyCopy(): void {
  document.documentElement.lang = locale;
  languageSwitch.setAttribute('aria-label', text('language'));
  langRu.classList.toggle('lang__button--active', locale === 'ru');
  langEn.classList.toggle('lang__button--active', locale === 'en');
  loading.setAttribute('aria-label', text('loading'));
  proxyLabel.textContent = text('proxyLabel');
  selectAllLabel.textContent = text('selectAll');
  emptyText.textContent = text('emptyProxies');
  addLabel.textContent = text('addLabel');
  proxyInput.placeholder = text('placeholder');
  proxyInput.setAttribute('aria-label', text('addLabel'));
  addButton.textContent = text('add');
  privacyLink.textContent = text('privacy');
  syncSelection();
}

function text(key: MessageKey, vars?: Record<string, string | number>): string {
  return translate(locale, key, vars);
}

function render(state: ExtensionState): void {
  applyCopy();
  brand.textContent = state.brandName || configuredBrand.name;
  loading.hidden = true;
  content.hidden = false;
  status.textContent = statusText(state);
  status.dataset.state = state.connection;
  renderProxies(state.proxies, state.selectedProxyId);
  const isConnected = state.connection === 'connected';
  connectButton.dataset.connected = String(isConnected);
  connectButton.classList.toggle('power-button--active', isConnected);
  powerLabel.textContent = isConnected ? text('powerOff') : text('powerOn');
  enablePowerAnimation();

  if (state.message) {
    showMessage(state.message);
  } else {
    message.hidden = true;
  }
}

function enablePowerAnimation(): void {
  if (connectButton.hasAttribute('data-animate')) {
    return;
  }

  // Первый рендер ставит итоговый цвет без анимации, дальше переходы плавные.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      connectButton.setAttribute('data-animate', '');
    });
  });
}

function renderProxies(proxies: PublicProxy[], selectedId: string | null): void {
  const knownIds = new Set(proxies.map((proxy) => proxy.id));
  checkedIds.forEach((id) => {
    if (!knownIds.has(id)) {
      checkedIds.delete(id);
    }
  });

  proxyList.replaceChildren(...proxies.map((proxy) => proxyRow(proxy, proxy.id === selectedId)));
  proxyList.hidden = proxies.length === 0;
  listTools.hidden = proxies.length === 0;
  emptyText.hidden = proxies.length > 0;
  count.textContent = proxies.length > 0 ? `${proxies.length} / ${MAX_PROXIES}` : '';
  syncSelection();
}

function proxyRow(proxy: PublicProxy, isSelected: boolean): HTMLElement {
  const row = document.createElement('li');
  row.className = 'proxy-item';
  row.dataset.id = proxy.id;
  row.classList.toggle('proxy-item--selected', isSelected);

  const label = document.createElement('label');
  label.className = 'check';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = checkedIds.has(proxy.id);
  box.setAttribute('aria-label', text('selectForDelete'));
  label.append(box);

  const flag = document.createElement('span');
  flag.className = 'proxy-item__flag';
  flag.textContent = countryFlag(proxy.countryCode);

  const body = document.createElement('span');
  body.className = 'proxy-item__text';
  const title = document.createElement('span');
  title.className = 'proxy-item__title';
  title.textContent = proxyTitle(proxy);
  const meta = document.createElement('span');
  meta.className = 'proxy-item__meta';
  meta.textContent = proxyMeta(proxy);
  body.append(title, meta);
  row.append(label, flag, body);

  if (isSelected) {
    const tag = document.createElement('span');
    tag.className = 'proxy-item__tag';
    tag.textContent = text('selected');
    row.append(tag);
  }

  return row;
}

function syncSelection(): void {
  const total = view?.proxies.length ?? 0;
  const checked = checkedIds.size;
  checkAll.checked = total > 0 && checked === total;
  checkAll.indeterminate = checked > 0 && checked < total;
  deleteButton.textContent = checked > 0 ? text('deleteCount', { count: checked }) : text('delete');
  deleteButton.disabled = checked === 0;
}

function proxyTitle(proxy: PublicProxy): string {
  const endpoint = `${proxy.host}:${proxy.port}`;
  return proxy.name === endpoint ? endpoint : proxy.name;
}

function proxyMeta(proxy: PublicProxy): string {
  const endpoint = `${proxy.host}:${proxy.port}`;
  const auth = proxy.hasCredentials ? text('withAuth') : '';
  const where = proxy.name === endpoint ? '' : ` · ${endpoint}`;
  return `${proxy.protocol}${where}${auth}`;
}

function countryFlag(countryCode: string | null): string {
  if (countryCode === null) {
    return '🌐';
  }

  return String.fromCodePoint(
    ...[...countryCode].map((letter) => 0x1F1A5 + letter.charCodeAt(0)),
  );
}

function statusText(state: ExtensionState): string {
  const labels: Record<ExtensionState['connection'], MessageKey> = {
    disconnected: 'statusDisconnected',
    connecting: 'statusConnecting',
    connected: 'statusConnected',
    config_error: 'statusError',
    external_change: 'statusExternal',
  };

  return text(labels[state.connection]);
}

function showMessage(text: string): void {
  message.hidden = false;
  message.textContent = text;
}

function showToast(text: string, kind: 'notice' | 'error'): void {
  window.clearTimeout(toastTimer);
  toast.textContent = text;
  toast.dataset.kind = kind;
  toast.hidden = false;
  toastTimer = window.setTimeout(() => {
    toast.hidden = true;
  }, kind === 'error' ? ERROR_MS : NOTICE_MS);
}

function setBusy(busy: boolean): void {
  if (!busy) {
    return;
  }

  connectButton.disabled = true;
  deleteButton.disabled = true;
  addButton.disabled = true;
  checkAll.disabled = true;
  proxyList.classList.add('proxy-list--busy');
  proxyInput.disabled = true;
  langRu.disabled = true;
  langEn.disabled = true;
}

function applyDisabled(state: ExtensionState | null): void {
  const selectedId = state?.selectedProxyId ?? null;
  const connecting = state?.connection === 'connecting';
  connectButton.disabled = state === null || connecting || (state.connection !== 'connected' && selectedId === null);
  deleteButton.disabled = checkedIds.size === 0;
  addButton.disabled = proxyInput.value.trim() === '';
  checkAll.disabled = (state?.proxies.length ?? 0) === 0;
  proxyList.classList.remove('proxy-list--busy');
  proxyInput.disabled = false;
  langRu.disabled = false;
  langEn.disabled = false;
}

function element(id: string): HTMLElement {
  const node = document.getElementById(id);

  if (node === null) {
    throw new Error(`Не найден элемент ${id}`);
  }

  return node;
}

function input(id: string): HTMLInputElement {
  const node = element(id);

  if (!(node instanceof HTMLInputElement)) {
    throw new Error(`Элемент ${id} не поле ввода`);
  }

  return node;
}

function button(id: string): HTMLButtonElement {
  const node = element(id);

  if (!(node instanceof HTMLButtonElement)) {
    throw new Error(`Элемент ${id} не кнопка`);
  }

  return node;
}
