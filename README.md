# Proxy Connector

Chrome extension that turns on one proxy for ordinary browser windows and turns it off again. You paste a proxy, or a list of them. The extension keeps the list on this computer and signs in to the selected proxy for you.

The popup is in English and Russian.

## What it does

- Add proxies by pasting one line or a list. Blank lines are skipped. A line that cannot be read is reported and does not replace the list.
- Keep up to 30 proxies. Pick one, delete one, or delete several.
- Turn the selected proxy on or off. Only one proxy is active.
- Fill in the proxy login automatically when the proxy asks for it. The login and password are not shown in the popup.
- Leave local addresses (`localhost`, `127.0.0.1`, `::1`) on a direct connection.
- Leave incognito windows unchanged.
- Refuse to change a proxy that is locked by browser policy. Another extension’s proxy is replaced only when you press Turn on. Turn off restores a direct connection only when this extension owns the setting.

## Proxy formats

Lines can be separated by a new line, a space, a comma, or a semicolon. The host is an IPv4 address or a domain name. The port is from 1 to 65535.

Without a scheme, the proxy is stored as HTTP. These schemes are accepted: `http`, `https`, `socks5`.

```
HOST:PORT
PROTOCOL://HOST:PORT
PROTOCOL|HOST|PORT
HOST:PORT:LOGIN:PASSWORD
LOGIN:PASSWORD:HOST:PORT
LOGIN:PASSWORD@HOST:PORT
PROTOCOL://LOGIN:PASSWORD@HOST:PORT
PROTOCOL|HOST|PORT|LOGIN|PASSWORD
```

A password may contain colons. A line is rejected when both `HOST:PORT:LOGIN:PASSWORD` and `LOGIN:PASSWORD:HOST:PORT` would be valid and cannot be told apart.

These tails are removed and are not part of the password:

- `[https://example/refresh]`
- `{Country name}`
- `:https://…/refresh-ip`

A country flag is shown when the login contains `country-XX` or the name contains a country. SOCKS5 is accepted only without a login and password. Chrome cannot sign in to a SOCKS5 proxy, so those lines are skipped with an explanation.

An `https://` proxy is still connected in Chrome as HTTP. Chrome does not let an extension answer the login dialog of an HTTPS proxy. Gateways that publish an `https://host:443` line speak HTTP on that port.

## Privacy

Proxy Connector has no account and no server. The list, including logins and passwords, stays in `chrome.storage.local` until you delete an entry or remove the extension. See the [privacy policy](https://prxdeveloper777.github.io/proxy-connector/public/privacy.html).

## Permissions

| Permission | Why it is used |
| --- | --- |
| `proxy` | Set or clear the proxy when you press Turn on or Turn off. |
| `storage` | Keep the proxy list on this computer. |
| `browsingData` | When the active proxy changes, delete cookies only for the previous and next proxy address. Chrome drops the cached proxy login with them. History, downloads, the site cache, and other sites’ cookies are not touched. |
| `webRequest`, `webRequestAuthProvider` | Send the saved login and password only when the active proxy asks for them. A normal website login is ignored. |
| `<all_urls>` | Chrome delivers a proxy login challenge only for addresses the extension is allowed to see. The handler does not read the address, history, or page. |

The extension does not request access to tabs, history, or site cookies, and it does not download remote code.

## Develop

Requires Node.js.

```bash
npm install
npm run verify
```

`npm run verify` runs lint, the type check, unit tests, and a production build. The build checks that the manifest does not ask for extra permissions.

Load the unpacked extension from `dist` at `chrome://extensions` with Developer mode on.

`npm run build:sx`, `npm run build:asocks`, and `npm run build:akenet` build the same extension. The window title stays Proxy Connector.
