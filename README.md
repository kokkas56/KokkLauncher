## 0.4.23 · Мины

За врага, погибшего от мины, фраг получает установщик. В FENIX выплата зависит от cash_player_killed_enemy_default, до $300 за противника с учётом mp_maxmoney. За гибель союзников и самого установщика награды нет. В ленте используется значок HE.

## 0.4.22 · Турель, миномёт и лестницы

- В меню C появились две автоматические установки из стандартных деталей CS2. Направление и сектор огня видны до покупки. В тренировке FENIX турель стоит $2000 (450 HP), миномёт $2400 (380 HP). В бесплатной стройке доступны обе. Союзники и призраки не становятся целями.
- Турель держит сектор 90°, стреляет по четыре раза с паузой. Миномёт работает в секторе 120° и проверяет свободную дугу до видимой цели. Первую часть полёта показывает оранжевый след. Выстрел идёт в точку, где враг был при запуске. Урон по игрокам без начисления фрага владельцу.
- На лестнице удерживай W для подъёма или S для спуска лицом к лестнице. Сверху можно смотреть вниз и идти вперёд за край. Пробел отталкивает. Боты выбирают менее загруженный обход, а в FENIX пытаются уйти от обстрела.
- Хосту и гостям нужно обновить лаунчер для новых карточек. Сетевой режим и настройка FENIX остаются прежними.

## 0.4.21 · Шаблоны FENIX

Исправлен запуск при включённой галочке «Использовать шаблон ниже вместо исходного CFG». Добавлена проверка шаблонов в одиночной игре, на отдельном сервере LAN и в экспериментальном режиме. Для запуска с собственным fenix_kokk.cfg оставь галочку пустой.

## 0.4.20 · FENIX на отдельном сервере и модели Kokk в LAN

- Хост и гости обновляют лаунчер. Для Radmin VPN выбери «С друзьями · локальная сеть», свой адаптер и «FENIX + стройка» под картами. Сверху кнопка «FENIX + стройка» открывает Dust II. Обычная «Стройка» остаётся бесплатной практикой. Одиночная тренировка и экспериментальный интернет сохраняют прежний запуск.
- Для LAN открывается отдельный процесс сервера на UDP 27016. Хост входит через Steam. После входа сервер обрабатывает правила из fenix_kokk.cfg хоста или встроенного FENIX. Настройки шаблона применяются только с галочкой. Файлы игроков не заменяются. Гостям запускать FENIX и G&F не нужно.
- Меню F6 доступно хосту. В консоли введи номер пункта и нажми Enter. Сервер обрабатывает игровые команды FENIX ONE из разрешённого списка. Привязки, произвольные внешние exec, изменение сетевых параметров и клиентские звуки из CFG на сервере не выполняются. «Скопировать перезапуск FENIX» копирует команду для консоли хоста. В отчёте fenix_dedicated означает отдельный сервер, server_rules указывает на обработку настроек, server_menu на наличие меню, menu_used на получение команды F6.
- Выбери «Модели Kokk» у хоста. Приглашение для друзей начнётся с echo KOKK_0413. Скопируй его целиком через «Вход для друга». Гость при закрытой CS2 вставляет всё приглашение в «Войти на сервер» и нажимает «Подключиться». Отправляй приглашение только друзьям, в нём временный пароль.
- В этом режиме лаунчер на каждом ПК собирает модели из комплекта локальным resourcecompiler.exe или использует кэш. Оставь лаунчер открытым до завершения игры. Если у кого-то не хватает инструментов CS2, хост может запустить матч с кнопкой «Стандартные модели» и выдать новое приглашение. Меню по C и запасная команда !buildtext доступны в обоих вариантах. Для каталога по сети используется UDP 27026.

## 0.4.19 · Сеть и отчёт гостя

- В «FENIX + стройка» можно выбрать конкретный адрес LAN. Сверь IPv4 с адресом своего адаптера в общей сети. Для обычной LAN лаунчер использует частный адрес, пароль и sv_lan 1. При выборе Radmin сохраняются отдельные настройки Radmin и sv_lan 0. Адрес выбранной сети используется и при запуске, и для приглашения. Если сеть пропала, создай сеанс заново. Лаунчер не создаёт виртуальную сеть и не меняет маршруты или брандмауэр.
- Если CS2 отклоняет адрес Radmin по правилу LAN даже при sv_lan 0, можно проверить общую частную сеть /24, например ZeroTier. Выберите разные адреса из одной подсети без пересечений с домашней сетью. Хост выбирает свой адрес LAN, запускает карту и отправляет новое приглашение. Подключение зависит от сетевых правил CS2.
- У гостя в «Войти на сервер» перед запуском можно включить запись консоли. После отказа нажми «Скопировать отчёт входа». Проверяется выбор маршрута на момент запуска. Причина отказа читается только после отметки этого запуска в последних 4 МБ console.log. Если отметки нет, причина неизвестна. Отчёт не включает пароли, IP и текст консоли. Сам console.log может содержать личные данные, его не пересылай.
- Отчёт хоста показывает последнее значение sv_lan из журнала плагина и известную причину отказа гостю, если игра передала её плагину.

## 0.4.18 · Общий каталог FENIX

- Стоимость всех 15 построек удвоена. Деревянная стена стоит $500, стальная $1200, бойница $900, мина $600. Свободная практика остаётся бесплатной. Деньги списываются при установке. Боту нужно иметь $1800, чтобы купить мину с резервом $1200.
- При управлении ботом стройка, лестницы, призрак и проверка столкновений используют активное тело. При подтверждённой связи с исходным ботом для покупок в FENIX используется его кошелёк.
- Гостю достаточно Steam с CS2 и той же версии KokkLauncher. Подключитесь к одной сети. Хост запускает «FENIX + стройка» в режиме «С друзьями · локальная сеть» и копирует приглашение через «Вход для друга». В Radmin VPN проверьте выбранный адаптер. При закрытой CS2 гость вставляет всё приглашение в «Войти на сервер» и нажимает «Подключиться». Отдельно устанавливать моды и CFG не нужно. Оставьте лаунчер открытым.
- По умолчанию C открывает карточки, ЛКМ ставит, ПКМ отменяет. R поворачивает на 90°, Shift+R и Ctrl+R поворачивают на 5° в разные стороны. Колесо доступно у хоста. J включает призрака. В сети обе стороны используют стандартные модели.
- Для пригласительного адреса LAN или Radmin на порту 27016 используется дополнительный канал каталога UDP 27026. Ключ меню создаётся на один запуск. Хост сопоставляет игрока, адрес и текущий запрос, проверяет баланс при покупке. Если канал недоступен, появляется встроенное меню. Его можно вызвать через !buildtext. Клиенту с чистой CS2 без лаунчера доступно только встроенное меню. Лаунчер не меняет правила брандмауэра.

## 0.4.17 · Проходы и урон постройкам

- В FENIX бот проверяет направление движения, ближайшую точку маршрута и место для корпуса. Через окно бойницы можно стрелять, пройти сквозь него нельзя. Бот пробует открыть союзную дверь и обойти преграду с обеих сторон. Если локальный поиск исчерпан, а проход остаётся заблокирован, бот вблизи разрушает препятствие. Для своего укрепления пауза дольше. Поиск ограничен окрестностью стены. В отчёте fort_detour означает попытку обхода, fort_breach означает начало разрушения.
- Пули снимают HP с учётом данных оружия и расстояния до постройки. У дробовиков учитывается направление каждой зарегистрированной дробины. При попаданиях по одной постройке рядом с HP выводятся число попавших дробин и сумма урона. Без событий попадания остаётся один запасной расчёт по прицелу.

## 0.4.16 · Полёт, лестницы и карты Мастерской

- У призрака полёт до 300 ед/с, с Shift до 125. Вид от первого лица получает полупрозрачный голубой оттенок. Во время полёта нельзя строить. Боты удерживают в поле зрения вражеского призрака и прекращают огонь по нему. Выход из полёта сохраняет обычный урон от падения. Проверка стены требует двух попаданий внутри твёрдой геометрии и исключает небо и невидимые ограничения движения.
- Лестница с коллизией. W поднимает, S спускает, отпусти кнопки для остановки. Пробел отталкивает от лестницы. Сверху отступай спиной к краю или иди вперёд, глядя вниз.
- Датчик мины по-прежнему срабатывает на врагов. При подрыве выстрелом опасность распространяется на обе команды, в том числе на стрелка.
- Для DUST II NIGHT лаунчер ищет внутреннее имя в индексе установленного пакета. Если имя неизвестно, запуск идёт по ID Мастерской. В одиночной игре кнопка «Команда для консоли» копирует запасной вариант запуска карты до входа.

## 0.4.15 · Ящик патронов

Включена коллизия ящика в соло и сетевой игре. Границы попаданий и макета учитывают размеры корпуса 48 × 27 × 32. Штатные низкие ящики складываются по высоте. Подойди с оружием и нажми E, чтобы пополнить боезапас. Мина остаётся проходимой, даже когда в сети для неё используется уменьшенная модель ящика.

## 0.4.14 · Radmin VPN, двери и мины

1. Подключитесь к одной сети Radmin VPN. На компьютере хоста выбери «С друзьями · локальная сеть» и проверь строку «Сеть для игры» в блоке «FENIX + стройка». Если найден адаптер Radmin VPN с адресом 26.x.x.x, он выбирается автоматически. Для игры в домашней сети выбери обычную локальную сеть.
2. Запусти «FENIX + стройка». После входа на карту вернись в лаунчер через Alt+Tab. Под описанием режима нажми «Вход для друга». В локальном режиме эта кнопка копирует приглашение. В нём есть временный пароль матча. Отправляй его только участникам.
3. Другу с той же версией лаунчера нужно закрыть CS2, раскрыть «Войти на сервер» и вставить приглашение целиком в первое поле. После заполнения адреса и пароля нажать «Подключиться». Steam запускает клиент с -insecure. C открывает стройку, J включает призрака. В FENIX в LAN и Radmin у хоста и гостей есть каталог с карточками. В резервном меню выбор движением мыши вверх и вниз, ЛКМ для подтверждения и ПКМ для отмены.

При выборе Radmin VPN на сервере используется адрес виртуального адаптера и порт UDP 27016. Движок получает sv_lan 0 для подключения через разные подсети. Сессия защищена случайным паролем, KokkBridge проверяет адреса участников и срок сессии. Лаунчер не меняет правила сети и роутера. Эти настройки относятся к блоку «FENIX + стройка» и быстрому запуску «Осады».

Дверь по E поворачивается на петле со звуком и останавливается при помехе. Взрыв мины создаёт частицы и звук в точке установки. Урон рассчитывается один раз с учётом расстояния, препятствия и брони. Смертельный урон в тренировке может отображаться как самоубийство. Боты прицеливаются перед одиночным выстрелом. После двух попыток либо при отсутствии BotController сервер рассчитывает точный выстрел с расходом патрона и проверкой линии огня.

## 0.4.13 · Ловушки и Призрак

В «FENIX + стройка» покупки оплачивает каждый игрок со своего баланса CS2. Клавиша C или команда !build открывает выбор. Деньги списываются при установке. ПКМ отменяет макет бесплатно. Разбор не возвращает деньги. Постройки исчезают при начале раунда. В песочнице «Стройка» всё бесплатно.

- Мина стоит $600, мигает красным и взводится за 1,5 с. Враг в радиусе 100 игровых единиц запускает ускоренное мигание и подрыв через треть секунды. Любое попадание пулей подрывает её сразу. Союзники и призраки не запускают датчик.
- Боты FENIX могут оставить ловушку в узком проходе или на недавно замеченном маршруте противника и отойти. Спецназ на картах с бомбой резервирует одну мину для выпавшей C4. Бот должен сначала увидеть бомбу. На команду до двух таких покупок за раунд, по одной на бота. Бот оставляет себе минимум $1200. Увидев чужую мину, он пытается отойти и выстрелить, когда рядом нет союзников.
- J или !ghost в тренировке и песочнице включает полёт на 10 с. Повторное нажатие завершает полёт. Призрак полупрозрачен и неуязвим, не может строить и стрелять. Выход внутри стены смертелен. Перезарядка с момента выхода длится 50 с, включая досрочную отмену.
- В разделе «Управление» можно изменить J. Если в прежней раскладке эта клавиша уже занята, назначь другую. Для гостя с чистым клиентом доступны команды чата или привязки через консоль `bind c css_kokk_construct` и `bind j css_kokk_ghost`. Они заменяют прежние действия на выбранных клавишах.

## 0.4.12 · Модульная стройка

На Dust II выбери «FENIX + стройка» в верхнем блоке. Для обоих вариантов соло кнопка запускает тренировку внутри клиента CS2. Для другой карты используй одноимённый блок ниже. В тренировке F6 вызывает меню FENIX. В LAN и Radmin участники с лаунчером открывают каталог клавишей C. Запасной вариант в чате — !buildtext. Кнопка «Стройка» запускает песочницу без FENIX. Закрой CS2 перед сменой режима.

В соло с моделями Blender доступно до 40 секций. С запасными моделями лимит 24. В сетевой тренировке используются стандартные детали для совместимости с гостями. В кампании сохраняются общий лимит 12 и личный лимит 4. Строительство сбрасывается между раундами FENIX.

- Наведи на край для продолжения стены, на верхнюю часть для второго ряда. Для угла поверни секцию на 90° клавишей R. На свободном месте колесо поворачивает её на 5°.
- Наведи перекрытие на стену со стороны будущей площадки, затем на край пола для продолжения настила. При разрушении последней опоры верхние секции обрушатся.
- Стена с дверью открывается и закрывается по E. Оставь место для створки. Подойди к лестнице лицом и нажми W. По ступеням можно идти обычным шагом.
- Возьми огнестрельное оружие рядом с ящиком и нажми E. В ящике 120 патронов, за нажатие выдаётся до 30 с учётом ёмкости оружия. В свободной песочнице можно пополнить и магазин. Стрелка маяка показывает направление света.
- В FENIX застрявший бот пробует обойти препятствие, а затем может его ломать. Союзники открывают двери своей команды. Проверка обзора учитывает проёмы. Линия видимости и пробитие пулями рассчитываются отдельно.
- Если в матче не открывается F6, в блоке тренировки можно скопировать команду перезапуска FENIX. Она повторно применяет конфиг, возможен перезапуск раунда. Отметка f6_bind в отчёте означает выполнение строки после привязки клавиши.

## 0.4.11 · Вход хоста в FENIX

Лаунчер задаёт клиенту хоста и серверу одинаковый временный пароль до загрузки сетевой карты. Если игра вернула тебя в меню, оставь её открытой, в блоке «FENIX + стройка» нажми «Команда для консоли» и вставь строку в консоль CS2. Эта команда действует только на компьютере хоста во время текущего запуска. Приглашение для друзей доступно отдельно после подтверждения входа хоста.

Кнопка «Скопировать отчёт» в том же блоке даёт сведения о загрузке карты и подключении клиента. Для сетевой тренировки учитываются новые строки консоли и события подключения KokkBridge. В отчёт попадают только известные признаки и коды сбоев. Признак `no_new_console` означает, что свежих записей консоли не обнаружено.

## 0.4.10 · FENIX + стройка

В разделе тренировки выбери карту и сеть, затем нажми «Запустить» в блоке «FENIX + стройка». Матч идёт внутри CS2 хоста с KokkBridge и параметром `-insecure`. Включать «Осаду» не нужно. Если в папке `game/csgo/cfg` уже есть `fenix_kokk.cfg`, лаунчер вызывает его через `exec_async`. При отсутствии файла используется встроенный FENIX. Применение шаблона включается отдельно. Меню FENIX открывается на F6 в стандартном конфиге.

Строить можно за CT и T. По умолчанию C открывает каталог хоста, B остаётся для покупки оружия. Гостям доступно меню по `!build`. В 0.4.10 лимит составлял 12 построек, постройки сбрасываются в начале раунда. Игроки и боты получают 18 урона при контакте с остриями, затем раз в секунду. В одиночной игре лаунчер собирает модели с помощью Resource Compiler CS2, при его отсутствии и в сетевых матчах используются штатные модели. Для приглашения после входа скопируй команду в лаунчере. Нужен доступ к порту UDP 27016. Закрой CS2 перед сменой режима.

# KokkLauncher 0.4.6 · Осада 3.1.2 Preview

Закрой CS2. В установленном KokkLauncher нажми «Обновить лаунчер», затем «Перезапустить». На странице «Играть» выбери «Стройка», «Защитники» или «Орда». Для этого блока не нужен импорт ZIP, установка старого пакета или запуск отдельной панели. Ночная карта и прежний сценарий Fenix остались ниже.

- Стройка на Dust II без волн. C или !build в чате. Двигай прицел вверх и вниз, нажми и отпусти ЛКМ для выбора. R поворачивает призрак. Следующая ЛКМ ставит зелёный объект, ПКМ отменяет. Урон в практике проверяется стрельбой, ножом или !hit рядом. Визуализация линиями, без полноценной физики моделей.
- В разделе «Управление» выбери действие, нажми клавишу и сохрани параметры. По умолчанию B открывает закупку в зоне покупки в первые 30 секунд миссии за защиту. C открывает стройку, V — команды, N — улучшения, U — реанимацию. Занятые клавиши внутри списка меняются местами. Backspace убирает назначение из конфига входа, Esc отменяет выбор. «Не назначать» оставляет управление игры как есть. Привязки могут сохраниться в профиле CS2 после выхода. Лаунчер не перезаписывает пользовательские файлы Steam для их отката.
- Сначала проверь соло. Для друзей выбери LAN или интернет до старта. Пароль создаётся автоматически. Окно приглашения использует порт UDP 27016. Доступ извне зависит от сети хоста. Сервер работает с -insecure и sv_cheats 1, допускай только доверенных друзей. Для обычной игры закрой CS2 и запусти её заново через Steam.
- Если при запуске сервера для друзей вход не начался, используй «Копировать вход» и вставь строку в консоль CS2. «Журнал» открывает папку плагина с kokk_runtime.log. Не публикуй данные для входа.

Если после нажатия «Стройка» ты остаёшься в меню, нажми «Команда для консоли» и вставь строку в консоль CS2. Второй способ — закрыть игру, выбрать «Соло · отдельный сервер» и нажать «Стройка». В этом режиме лаунчер запрашивает адрес 127.0.0.1, создаёт пароль, ждёт готовности плагина и только после этого запускает клиент. Приглашения для друзей отключены.

Кнопка «Скопировать отчёт» копирует версию, время, режим, итог и отметки о запуске. Последняя сводка доступна после перезапуска лаунчера. В обоих вариантах соло включён -condebug. Полный console.log остаётся на компьютере, может содержать личные данные и не входит в отчёт. Для диагностики достаточно прислать текст с кнопки. Если журнал плагина не появился, отчёт всё равно будет доступен.

С версии 0.4.6 лаунчер перед запуском проверяет настройки CounterStrikeSharp в KokkSiegeRuntime и создаёт недостающие core.json и core.example.json. Это работает и при обновлении с предыдущей версии. Для новой конфигурации включена автозагрузка плагинов. Используются игровые данные из проверенного пакета без отдельной загрузки при запуске. Метка core_checked подтверждает проверку файлов лаунчером, core_loaded означает, что модуль сообщил о загрузке настроек.

При старте отдельного сервера этап и прошедшее время отображаются под кнопками. До подтверждения готовности лаунчер проверяет только запущенный им процесс сервера по PID, отмечает загрузку модулей и распознаёт типовые ошибки в выводе сервера. Через 90 секунд без подтверждения он останавливает свой сервер. Клиент запускается после сигнала от KokkBridge. Если запуск прервался, нажми «Скопировать отчёт». Параметры подключения и строки журналов в сводку не попадают.

Если Steam закрыт, лаунчер запустит его и подождёт входа. Соло открывает Dust II в самой игре, сервер для друзей использует тот же установленный движок отдельным процессом. Лаунчер больше не копирует VPK, не создаёт ссылки и не удаляет файлы прежних установок.

При создании игры лаунчер временно перемещает прежнюю папку addons в KokkSiegeRuntime/saved-addons и подключает свой комплект плагинов. После подтверждения запуска модуля возвращает исходный gameinfo.gi. Для завершения соло закрой CS2. После остановки хоста восстанавливается папка addons. При прерывании снова открой лаунчер с закрытой игрой, чтобы завершить восстановление. Не изменяй файлы игры во время сессии.

«Войти на сервер» открывает уже работающий сервер по IPv4 с портом (по умолчанию 27015) и паролем сервера. Для механик «Осады» сервер должен запускать совместимый модуль. Введённый пароль передаётся во временном конфиге kokk_visit_*.cfg, который лаунчер удаляет через две минуты или при штатном выходе. После аварийного завершения проверь наличие этого файла. Используй только доверенные серверы, клиент запускается с -insecure.

## Для разработки

`npm install`, `npm run check`, `npm run maps`, `npm start`. Для сборки установщика Windows используй `npm run dist`. Подготовка ресурсов извлекает карты и прежний пакет из установщика v0.4.0 после проверки SHA-256. Файл не запускается. Приватный сервер получает отдельный скомпилированный KokkBridge из server/ с проверкой SHA-256. Чтобы выпустить следующую сборку, обнови плагин и его контрольные суммы в siege-server.cjs, подними версию приложения и проверь тесты перед отправкой в release. Существующий процесс GitHub Actions собирает установщик и публикует обновление.

Проверки автоматизации не заменяют запуск в Windows и матч с двумя клиентами.

## История версии 0.3.2


Windows x64, private CS2 training. This update is distributed through the existing launcher update channel; Windows integration and CS2 multiplayer still require runtime testing. No matchmaking use.

## RC.2 reliability changes

- Integrity audit now checks that MetaMod is enabled in gameinfo.gi without requiring an exact hash for the Steam-managed file. If Steam resets the entry, practice launch is blocked with a repair instruction; the existing repair action reinstates it.
- New backups record pre-install SHA-256. Rollback checks all backups before modifying game files, uses disk snapshots and attempts to undo a partial rollback on write errors. Old backups without recorded hashes remain compatible but cannot provide the same corruption check. This is not power-loss recovery; do not start CS2 during an update or rollback.
- Regression tests cover Steam reset/repair and corrupted backup rejection. The server plugin remains 2.0.0-rc1; Windows and CS2 runtime validation are still required.

## Included

- 30 bundled map previews with verified upstream blob hashes, search, mode/player-count/night/installed filters. Debris, El Dorado and Poseidon use Wingman recommendations (2v2), not guaranteed map spawn limits. Dynamic unknown maps are shown without invented capacities.
- Pack installation from verified manifest ZIP, SHA-256 audit, same-version repair, rollback, safe retirement of obsolete unchanged files, preservation of unrelated files. Old installations may need a fresh import to capture the full manifest.
- Developer draft creation, inspection and separate explicit publication after testing and license review. Pack update checks at startup and every five minutes while running.
- Three launch profiles (chat, pace, banter, Russian names, retaliation, ping behavior, support, sectors, adaptation and intensity), saved locally. Versioned request acknowledgement from KokkBridge. Older plugins can use the previous full preset by disabling custom profiles.
- Local ordinary-round statistics and measured KokkBridge tick duration (not FPS), bounded to last 2 MiB of runtime log. No network upload.
- Solo, private LAN and experimental private internet mode. Plugins are host-side; guests require CS2 and may need its native -insecure launch option. Server commands stay in the game.

## Internet mode

Requires KokkBridge 2.0.0-rc1, explicit host confirmation, random password, an expiring local password-bound opt-in and -insecure. The launcher waits for plugin confirmation of the matching mode and preset. Enter the external IPv4 manually to copy the invitation. Direct UDP 27015 must be reachable; the host may need to configure firewall/port forwarding. CGNAT or the engine's listen-server restrictions may prevent direct connections. No automatic router configuration, matchmaking, RCON management, public server, relay service or guaranteed connectivity. The host can use the in-game console; Kokk administrative commands stay local. Use only with trusted friends (sv_cheats 1). Test with a second unmodified client before publication.

## Preview build and pack

- Development preview checks run on Windows via GitHub Actions. Preview installer workflow builds with publishing disabled. Artifacts are not public releases.
- `npm install`, `npm run check`, `npm start`, `npm run dist` for local development.
- The separately supplied KokkBridge source archive has a BUILD_PACKAGE.cmd script: on a host with .NET 10 SDK and BotNav / BotControllerApi installed, build the DLL and pure-policy tests, verify the previous pack ZIP and create a candidate ZIP without overwriting it. Import it locally and test; review redistribution licenses and private data before creating/publishing a draft.
- Pack releases: repo kokkas56/KokkFenix-pack, stable tag pack-X.Y.Z, asset Kokk_Fenix_Windows.zip containing manifest.json and payload/. The launcher verifies release SHA-256 and per-file hashes. No game binaries, secret credentials or unlicensed components should be published.
- Installer is unsigned. The in-app update channel distributes this build at the owner's request; CS2 runtime and multiplayer remain experimental. The existing game pack is not upgraded automatically by this launcher release.

## Map artwork

Original 25 images: GhostCap Gaming cs2-map-images pinned commit 2b24f0bef2977698a168a1b52c8e2f50fcbf32e3.
Five missing previews: MurkyYT/cs2-map-icons pinned commit f187cf861fe87e08e4292349904ddebac905fa9a. Valve/game artwork belongs to its respective owners. Downloaded and integrity-checked at build time, not requested at runtime. Confirm distribution rights before publication.

## Training presets (0.3.1)

Six built-in presets, up to 30 local custom presets, separate CT/T bot counts, Expert 5 set before re-adding bots, respawn per side, selected FENIX economy/vampire/grenade/hostage settings, round timing, friendly fire and takeover. Players choose their own teams. Native respawn flags affect the entire side, not just bots. Both-side respawn ignores win conditions, so no round-end medals. The launcher creates a separate startup config from a supported FENIX tail; does not edit the managed FENIX config. F6 remains available, and launch avoids opening its menu automatically. Uncheck the template to use the original startup path. Actual bot capacity, startup timing, difficulty and respawn behavior need testing in CS2.

### Workshop and capacity

Map scan includes the game's maps directory, maps/workshop and Steam library workshop/content/730, ignoring ambiguous unknown versions. Missing maps open their verified author Workshop page if known, otherwise a name search; Steam handles subscription and download. No silent downloads or copying of Workshop content. Installed Workshop maps use host_workshop_map with a numeric item ID; experimental listen-server support. The launcher's 32 slots and 28-bot cap are distinct from map spawns. Capacity estimates appear from KokkBridge 2.0.7 local reports, not from guessed 5v5 values; older plugin reports none. The count is an estimate, mode may limit spawning, and workshop updates can change it. Local map reports expire after 30 days or game VPK replacement.

Expected human counts are advisory and only validate the 32-slot planning total. Up to 28 bots. FENIX weapon restrictions include ordinary loadout, no pistol variants, bot purchase embargo (zombie) and full embargo. Side swap swaps the asymmetric weapon modes. These change only startup settings, not in-game controls.

## Roster confirmation (0.3.2)

After initial AI activation, send a bounded, correlated roster-v1 request to Smart Bots 2.0.10. It waits for a human team selection, rebuilds the bot roster at the requested difficulty, verifies the actual CT/T counts after restart and acknowledges. It does not permanently enforce the template, so F6 remains usable. On an older plugin or mismatch the launcher reports unconfirmed, not success. Engine limits, real joins and timing require CS2 runtime testing.

Training controls are compact: preset selection and live bot/slot summary stay visible, with advanced settings collapsed by default. Existing saved presets and launch settings are unchanged.

## Automatic context wheels (0.3.3)

KOKK native wheels run automatically on launch if the installed CFG exists. Select unchanged or standard layout explicitly if desired. Standard restore is not a personal backup. Settings persist in CS2. Requires Smart Bots 2.0.14 for anchor capture. No client mod required for guests; they can optionally apply the CFG. Actual delivery of key-down commands, radial tab switch, and in-game pickup remain untested.
