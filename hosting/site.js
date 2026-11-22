import { parseHotfix } from './release-hotfix.mjs';

const translations = {
  ru: {
    helpInstallLink: "Шаги установки",
    helpRunCommand: "Выполните",
    helpSpicetifyFaq: "FAQ Spicetify",
    helpOffsetLegacy: "Для одного трека выберите отдельную настройку «Синхронизация этой песни» в том же разделе.",
    helpOffsetNew: "Выберите «Все песни» для общего сдвига или «Эта песня» для текущего трека.",
    faqsettingsTitle: "Где настройки Spicy Lyrics?",
    faqsettingsAnswer: "Откройте страницу текста, подведите курсор к быстрым кнопкам и выберите «… → Настройки». Если шестерёнка закреплена среди быстрых кнопок, нажмите её напрямую.",
    faqoffsetTitle: "Текст опережает музыку или отстаёт",
    faqoffsetAnswer: "Откройте «Настройки → Воспроизведение → Сдвиг синхронизации». Отрицательное значение показывает текст раньше, положительное — позже.",
    faqsubtitlesToggleTitle: "Как включить или убрать плавающие субтитры?",
    faqsubtitlesToggleAnswer: "Чтобы скрыть панель, нажмите крестик. Чтобы вернуть её, выберите «… → Субтитры» или включите «Настройки → Интерфейс → Нижняя панель субтитров».",
    faqexportQuoteTitle: "Как сохранить цитату картинкой?",
    faqexportQuoteAnswer: "Откройте «… → Карточка с цитатой», выберите строки и установите «Формат цитаты → Изображение». Нажмите «Сохранить PNG» или «Копировать картинку». Если копирование недоступно, нажмите «Сохранить PNG».",
    faqbugDetailsTitle: "Что приложить к сообщению о баге?",
    faqbugDetailsAnswer: "Укажите версии Spotify, Spicetify и Spicy Lyrics, шаги для повторения, ожидаемый и фактический результат. Если сбой происходит на одной песне, приложите ссылку на трек. Если настройки открываются, перейдите в «Дополнительно → Диагностический отчёт», просмотрите содержимое отчёта и приложите его к сообщению.",
    "pitch": "Пословные тексты, плавающие субтитры и видеоцитаты для настольного Spotify.",
    "platform": ". Требуется Spicetify.",
    "download": "Скачать загрузчик",
    "findFolder": "Выполните",
    "folderLocation": ", чтобы узнать путь к файлу настроек. Папка Extensions находится рядом с ним.",
    "copyLoader": "Скопируйте загрузчик в папку Extensions и отключите другие версии Spicy Lyrics.",
    "apply": "Выполните команды в терминале.",
    "findButton": "Откройте настольный Spotify и включите песню. Кнопка Spicy Lyrics появится справа в нижней панели плеера, рядом с другими кнопками воспроизведения.",
    "releaseScenes": "Конструктор сцен",
    "releaseCanvas": "Свой Canvas для треков",
    "releaseStoryboard": "Раскадровка видеоцитат и экспорт в 60 FPS",
    "help": "Помощь",
    reportBug: "Сообщить об ошибке",
    missingButton: "Кнопка Spicy Lyrics не появилась",
    missingButtonHelp: "Включите музыкальный трек в настольном Spotify и проверьте правую часть нижней панели плеера. Если кнопки Spicy Lyrics нет, убедитесь, что файл spicy-lyrics-sl.mjs лежит в папке Extensions и указан в списке extensions конфигурации Spicetify. Выполните",
    missingLyrics: "У песни нет синхронизированного текста",
    missingLyricsHelp: "Откройте «Настройки → Источники → Управление источниками» и попробуйте другой источник. Построчная синхронизация подсвечивает целую строку, пословная — отдельные слова. Для обычного текста в «Эксперименты» можно включить «Экспериментальная синхронизация слов», которая оценивает тайминги слов. Если ни один источник не дал нужный текст, откройте «… → Менеджер текстов» и добавьте свой TTML или LRC для текущей песни.",
    spotifyUpdate: "Расширение перестало работать после обновления Spotify",
    spotifyUpdateHelp: "Если команда завершилась ошибкой, проверьте, поддерживает ли ваша версия Spicetify установленную версию Spotify. При необходимости обновите Spicetify тем же способом, которым вы его установили, и повторите команду.",
    "video-storyboard": "Раскадровка видеоцитаты с точкой смены композиции",
    navigation: 'Навигация',
    features: 'Возможности',
    install: 'Установка',
    fork: 'Неофициальный форк',
    original: 'Spicy Lyrics от Spikerko',
    basedOn: 'С наработками форков',
    and: 'и',
    how: 'Как установить',
    cinema: 'Кинорежим · пословная лирика',
    lyricsTitle: 'Пословная лирика',
    lyricsText: 'Следите за словами и слогами в такт музыке. Откройте текст на весь экран в кинорежиме.',
    themeText: 'Выберите серую или лавандовую палитру Material You или создайте свою из одного HEX-цвета. Настройте шрифты и быстрые кнопки.',
    videoTitle: 'Видеоцитаты',
    videoText: 'Создавайте фотоцитаты с текстом и обложкой в PNG или сохраняйте ролики с анимацией текста в MP4 и WebM в зависимости от доступного кодека.',
    subtitlesTitle: 'Субтитры',
    subtitlesText: 'Оставьте плавающие субтитры поверх Spotify, пока выбираете музыку. Подсветка слов продолжается в такт песне.',
    installSpicetify: 'Установите',
    desktop: ' для настольного Spotify.',
    downloadLoader: 'Скачайте загрузчик',
    copy: 'Скопировать команды',
    copied: 'Команды скопированы',
    copyFailed: 'Выделите и скопируйте команды вручную.',
    changelog: 'Что нового',
    attribution: 'Авторство',
    spotifyNotice: 'Spicy Lyrics — vvertax Edition выпускается независимо от команды оригинального Spicy Lyrics. Проект не связан со Spotify AB, не одобрен и не спонсируется этой компанией. Spotify — товарный знак Spotify AB.',
    version: 'Актуальная версия',
    hotfix: 'Исправление №',
    light: 'Светлая тема',
    dark: 'Тёмная тема',
    subtitles: 'Плавающие субтитры с обложкой и пословной подсветкой',
    'hero-lyrics': 'Пословная подсветка текста и обложка в кинорежиме',
    'vvertax-you': 'Настройки vvertax You с лавандовой палитрой',
    compareTitle: "Сравнение TTML",
    compareText: "Откройте две версии текста рядом и сопоставляйте строки и тайминги на одной позиции воспроизведения.",
    reviewTitle: "Проверка строк",
    reviewText: "Оставляйте замечания к отдельным строкам и экспортируйте отчёт о проверке.",
    motionTitle: "Анимация текста",
    motionText: "Выбирайте между Spring и Bloom и настройте движение текста под себя.",
    controlsTitle: "Быстрые действия",
    controlsText: "Вынесите любимые команды из меню и поменяйте порядок кнопок перетаскиванием.",
  },
  en: {
    helpInstallLink: "Installation steps",
    helpRunCommand: "Run",
    helpSpicetifyFaq: "Spicetify FAQ",
    helpOffsetLegacy: "For one track, use the separate Timing for This Song setting in the same section.",
    helpOffsetNew: "Choose All songs for a global offset or This song for the current track.",
    faqsettingsTitle: "Where are the Spicy Lyrics settings?",
    faqsettingsAnswer: "Open the lyrics page, move the pointer over the quick controls, and choose … → Settings. If the gear is pinned to the quick controls, click it directly.",
    faqoffsetTitle: "Lyrics are ahead of or behind the music",
    faqoffsetAnswer: "Open Settings → Playback → Playback Offset. Negative values show lyrics earlier, and positive values show them later.",
    faqsubtitlesToggleTitle: "How do I show or hide floating subtitles?",
    faqsubtitlesToggleAnswer: "Click the close button to hide the bar. To bring it back, choose … → Subtitles or turn on Settings → Interface → Bottom Lyrics Subtitles.",
    faqexportQuoteTitle: "How do I save a quote as an image?",
    faqexportQuoteAnswer: "Open … → Create Quote Card, select the lines, and set Quote format → Image. Click Save PNG or Copy image. If copying is unavailable, use Save PNG.",
    faqbugDetailsTitle: "What should I include in a bug report?",
    faqbugDetailsAnswer: "Include the Spotify, Spicetify, and Spicy Lyrics versions, steps to reproduce, what you expected, and what actually happened. If it only affects one song, include a track link. If Settings opens, go to Advanced → Diagnostic report, review the report, and attach it.",
    "pitch": "Word-synced lyrics, floating subtitles, and video quotes for desktop Spotify.",
    "platform": ". Requires Spicetify.",
    "download": "Download loader",
    "findFolder": "Run",
    "folderLocation": " to locate the configuration file. The Extensions folder is next to it.",
    "copyLoader": "Copy the loader into Extensions and disable other versions of Spicy Lyrics.",
    "apply": "Run the commands in a terminal.",
    "findButton": "Open desktop Spotify and play a song. Look for the Spicy Lyrics button on the right side of the bottom player bar, next to the other playback buttons.",
    "releaseScenes": "Scene Designer",
    "releaseCanvas": "Custom Canvas for individual tracks",
    "releaseStoryboard": "Video quote storyboards and 60 FPS export",
    "help": "Help",
    reportBug: "Report a Bug",
    missingButton: "The Spicy Lyrics button is missing",
    missingButtonHelp: "Play a music track in desktop Spotify and check the right side of the bottom player bar. If the Spicy Lyrics button is missing, make sure spicy-lyrics-sl.mjs is in the Extensions folder and listed under extensions in your Spicetify configuration. Run",
    missingLyrics: "A song has no synced lyrics",
    missingLyricsHelp: "Open Settings → Sources → Manage Sources and try another provider. Line sync highlights an entire line, while word sync highlights individual words. For plain lyrics, turn on Experimental Word Sync in Experiments to estimate word timings. If none of the sources has the lyrics you need, open … → Lyrics Manager and add your own TTML or LRC file for the current song.",
    spotifyUpdate: "The extension stopped working after a Spotify update",
    spotifyUpdateHelp: "If the command fails, check whether your version of Spicetify supports the installed Spotify version. If needed, update Spicetify using the same method you used to install it, then retry the command.",
    "video-storyboard": "Video quote storyboard with a timed composition change",
    navigation: 'Navigation',
    features: 'Features',
    install: 'Installation',
    fork: 'An unofficial fork of',
    original: 'Spicy Lyrics by Spikerko',
    basedOn: 'With work from the forks by',
    and: 'and',
    how: 'How to install',
    cinema: 'Cinema View · word-synced lyrics',
    lyricsTitle: 'Word-synced lyrics',
    lyricsText: 'Follow words and syllables in time with the music. Open full-screen lyrics in Cinema View.',
    themeText: 'Pick a gray or lavender Material You palette, or create your own from a single HEX color. Customize fonts and quick actions.',
    videoTitle: 'Video quotes',
    videoText: 'Create PNG quote cards with lyrics and cover art, or export clips with animated lyrics in MP4 or WebM, depending on the available encoder.',
    subtitlesTitle: 'Subtitles',
    subtitlesText: 'Keep floating subtitles over Spotify while you browse. The words stay in sync with the song.',
    installSpicetify: 'Install',
    desktop: ' for desktop Spotify.',
    downloadLoader: 'Download the loader',
    copy: 'Copy commands',
    copied: 'Commands copied',
    copyFailed: 'Select and copy the commands manually.',
    changelog: 'Changelog',
    attribution: 'Attribution',
    spotifyNotice: 'Spicy Lyrics — vvertax Edition is developed independently of the original Spicy Lyrics team. Spotify AB has no affiliation with the project and does not endorse or sponsor it. Spotify is a trademark of Spotify AB.',
    version: 'Latest version',
    hotfix: 'Hotfix #',
    light: 'Light theme',
    dark: 'Dark theme',
    subtitles: 'Floating subtitles with cover art and word-by-word highlighting',
    'hero-lyrics': 'Word-synced lyrics and album art in Cinema View',
    'vvertax-you': 'vvertax You settings with the Lavender palette',
    compareTitle: "TTML comparison",
    compareText: "Open two versions side by side and compare lyrics and timings at the same playback position.",
    reviewTitle: "Lyric review",
    reviewText: "Leave notes on individual lines and export a review report.",
    motionTitle: "Lyric animations",
    motionText: "Choose between Spring and Bloom and tune how the lyrics move.",
    controlsTitle: "Quick actions",
    controlsText: "Move your favorite commands out of the menu and drag the buttons into the order you want.",
  },
};

const root = document.documentElement;
const languageButton = document.querySelector('#language');
const themeButton = document.querySelector('#theme');
const release = document.querySelector('#release');
const releaseHighlights = document.querySelector('#release-highlights');
const helpOffsetLegacy = document.querySelector('#help-offset-legacy');
const helpOffsetNew = document.querySelector('#help-offset-new');
const copyStatus = document.querySelector('#copy-status');
const colorScheme = matchMedia('(prefers-color-scheme: dark)');
let language = navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'en';
let theme;
let version = '';
let hotfix = 0;

try {
  const preference = localStorage.getItem('ve-site-language');
  if (preference === 'ru' || preference === 'en') language = preference;
  const savedTheme = localStorage.getItem('ve-material-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') theme = savedTheme;
} catch {
  // Preferences still work for the current page when storage is blocked.
}

function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable in private or embedded contexts.
  }
}

function renderRelease() {
  const text = translations[language];
  const correction = hotfix > 0 ? ' · ' + text.hotfix + hotfix : '';
  release.textContent = version ? text.version + ' v' + version + correction : '';
  const stable = /^(\d+)\.(\d+)\.\d+$/.exec(version.split('+')[0]);
  releaseHighlights.hidden = !stable || (Number(stable[1]) < 2 && (Number(stable[1]) !== 1 || Number(stable[2]) < 13));
  helpOffsetLegacy.hidden = !releaseHighlights.hidden;
  helpOffsetNew.hidden = releaseHighlights.hidden;
}

function renderTheme() {
  const dark = (theme ?? (colorScheme.matches ? 'dark' : 'light')) === 'dark';
  root.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-label', translations[language][dark ? 'light' : 'dark']);
  document.querySelector('meta[name="theme-color"]').content = dark ? '#17151b' : '#f5f3f7';
}

function renderLanguage() {
  const text = translations[language];
  root.lang = language;
  for (const element of document.querySelectorAll('[data-text]')) {
    element.textContent = text[element.dataset.text];
  }
  for (const element of document.querySelectorAll('[data-label]')) {
    element.setAttribute('aria-label', text[element.dataset.label]);
  }
  for (const image of document.querySelectorAll('[data-image]')) {
    const name = image.dataset.image;
    image.src = './assets/' + name + (language === 'ru' ? '-ru' : '') + '.webp';
    image.alt = text[name];
  }
  const russian = language === 'ru';
  languageButton.textContent = russian ? 'EN' : 'RU';
  languageButton.lang = russian ? 'en' : 'ru';
  languageButton.setAttribute('aria-label', russian ? 'Switch to English' : 'Переключить на русский');
  copyStatus.textContent = '';
  renderTheme();
  renderRelease();
}

languageButton.addEventListener('click', () => {
  language = language === 'ru' ? 'en' : 'ru';
  savePreference('ve-site-language', language);
  renderLanguage();
  document.dispatchEvent(new Event('site-language-change'));
});

themeButton.addEventListener('click', () => {
  theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  savePreference('ve-material-theme', theme);
  renderTheme();
});

colorScheme.addEventListener('change', renderTheme);

document.querySelector('#copy').addEventListener('click', async () => {
  let status = 'copied';
  try {
    await navigator.clipboard.writeText(document.querySelector('#commands').textContent);
  } catch {
    status = 'copyFailed';
  }
  copyStatus.textContent = translations[language][status];
});

async function fetchText(path) {
  const response = await fetch(path, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return (await response.text()).trim();
}

renderLanguage();

fetchText('/version').then(value => {
  if (/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(value)) {
    version = value;
    renderRelease();
  }
}).catch(() => {});

fetchText('/hotfix').then(value => {
  hotfix = parseHotfix(value);
  renderRelease();
}).catch(() => {});

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let wheelFrame = 0;
let wheelTarget = 0;
let lastWheelFrame = 0;

function stopWheelScroll() {
  cancelAnimationFrame(wheelFrame);
  wheelFrame = 0;
}

function advanceWheelScroll(now) {
  const position = window.scrollY;
  const distance = wheelTarget - position;
  if (Math.abs(distance) <= 1) {
    window.scrollTo({ top: wheelTarget, behavior: 'instant' });
    wheelFrame = 0;
    return;
  }

  const elapsed = Math.min(50, now - lastWheelFrame);
  lastWheelFrame = now;
  const step = 1 - Math.exp(-elapsed / 110);
  const movement = Math.max(1, Math.abs(distance * step));
  window.scrollTo({ top: position + Math.sign(distance) * movement, behavior: 'instant' });
  wheelFrame = requestAnimationFrame(advanceWheelScroll);
}

window.addEventListener('wheel', event => {
  if (reducedMotion.matches || !event.cancelable || event.defaultPrevented ||
      event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;

  const mode = event.deltaMode;
  const delta = event.deltaY;
  if (!delta || Math.abs(event.deltaX) > Math.abs(delta)) return;
  // Small or fractional pixel deltas usually come from a trackpad with its own inertia.
  if (mode === 0 && (Math.abs(delta) < 60 || !Number.isInteger(delta))) {
    stopWheelScroll();
    return;
  }

  const position = window.scrollY;
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? window.innerHeight : 1);
  const base = wheelFrame && Math.sign(wheelTarget - position) === Math.sign(pixels) ? wheelTarget : position;
  const limit = Math.max(0, document.scrollingElement.scrollHeight - window.innerHeight);
  wheelTarget = Math.round(Math.min(limit, Math.max(0, base + pixels * 1.25)));
  event.preventDefault();

  if (!wheelFrame) {
    lastWheelFrame = performance.now();
    wheelFrame = requestAnimationFrame(advanceWheelScroll);
  }
}, { passive: false });

window.addEventListener('pointerdown', stopWheelScroll, { passive: true });
window.addEventListener('keydown', stopWheelScroll);
reducedMotion.addEventListener('change', stopWheelScroll);
