# Текст для карточки Chrome Web Store

Вставлять в форму на английском. Ниже тот же смысл по-русски. Политика для поля Privacy policy URL — файл `public/privacy.html`: его нужно открыть по постоянному адресу сайта и вставить этот адрес.

## Single purpose

Proxy Connector turns on one proxy the user has added, for normal Chrome windows, and turns it off. The user pastes the proxy list. The extension does not browse the web for them and does not read page contents.

## Permission justification

**proxy**
Sets or clears a fixed proxy only when the user presses Turn on or Turn off.

**storage**
Stores the proxy list the user added: name, host, port, protocol, login, and password, so the same proxy can be turned on again. The password is not shown in the popup.

**browsingData**
When the active proxy changes, deletes cookies only for the previous and next proxy gateway. Chrome uses that deletion to drop the cached proxy login. History, downloads, the site cache, and cookies of other sites are not removed.

**webRequest** and **webRequestAuthProvider**
Supplies the saved login and password only when the active proxy asks for authentication. The listener returns immediately for ordinary site logins (`isProxy` is not true). `webRequestAuthProvider` is required in Manifest V3 to answer a proxy login without handling the page itself.

**Host permission `<all_urls>`**
Chrome delivers proxy authentication to `webRequest` only for URLs the extension may see. The listener does not read the URL, history, or page body. It checks that the challenge is from the proxy and sends the saved credentials. The `<all_urls>` filter is required by Chrome; it is not used to visit or modify sites.

The extension does not request `cookies`, `tabs`, `history`, or `scripting`. It does not run remote code.

## Privacy practices

- Authentication info (proxy login and password) is stored locally because the user asked the extension to sign in to that proxy.
- Data is not sold, not used for advertising, credit scoring, or data brokers, and not sent to the extension developer.
- Remote code is not used.

## Описание для витрины

Proxy Connector включает один прокси, который пользователь добавил сам, для обычных окон Chrome и выключает его. Список вставляется в окно расширения. Логин прокси подставляется автоматически. Содержимое страниц расширение не читает.

## Обоснование прав

**proxy.** Ставит и снимает прокси только по кнопке «Включить» или «Выключить».

**storage.** Хранит список, который ввёл пользователь: имя, адрес, порт, протокол, логин и пароль, чтобы ту же запись можно было включить снова. Пароль в окне не показывается.

**browsingData.** При смене прокси удаляет cookies только адреса прежнего и нового шлюза. Так Chrome забывает старый вход на прокси. История, загрузки, кэш сайтов и cookies других сайтов не удаляются.

**webRequest и webRequestAuthProvider.** Отдают сохранённый логин и пароль только когда об этом просит активный прокси. На обычный вход сайта обработчик не отвечает. `webRequestAuthProvider` нужен в Manifest V3, чтобы ответить на вход прокси, не вмешиваясь в страницу.

**Доступ к сайтам `<all_urls>`.** Chrome передаёт запрос входа на прокси только если у расширения есть доступ к адресам. Обработчик не читает адрес, историю и содержимое страницы. Фильтр `<all_urls>` требует сам Chrome. Расширение не запрашивает `cookies`, `tabs`, `history` и `scripting` и не загружает чужой код.

**Данные.** Логин и пароль прокси хранятся только в браузере. Они не продаются, не уходят разработчику и не используются для рекламы.
