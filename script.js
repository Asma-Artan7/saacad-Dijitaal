/* Saacad Dijitaal ah: all application logic in plain JavaScript */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------- LocalStorage ---------- */
  const store = {
    get(key, fallback) {
      try { return JSON.parse(localStorage.getItem(`saacad:${key}`)) ?? fallback; }
      catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(`saacad:${key}`, JSON.stringify(value)); }
      catch { /* storage is blocked: the app still works */ }
    }
  };

  const CITIES = {
    'Mogadishu': 'Africa/Mogadishu', 'Nairobi': 'Africa/Nairobi', 'Cairo': 'Africa/Cairo',
    'Mecca': 'Asia/Riyadh', 'Dubai': 'Asia/Dubai', 'Istanbul': 'Europe/Istanbul',
    'London': 'Europe/London', 'Stockholm': 'Europe/Stockholm', 'New York': 'America/New_York',
    'Minneapolis': 'America/Chicago', 'Toronto': 'America/Toronto', 'Beijing': 'Asia/Shanghai',
    'Tokyo': 'Asia/Tokyo', 'Sydney': 'Australia/Sydney'
  };

  let theme = store.get('theme', 'dark');
  let hour12 = store.get('hour12', false) === true;
  let cities = [].concat(store.get('cities', ['Mogadishu', 'London', 'New York'])).filter((c) => CITIES[c]);
  let alarms = [].concat(store.get('alarms', [])).filter((a) => a && /^\d\d:\d\d$/.test(a.time));

  /* ---------- Helpers ---------- */
  const formatTime = (date, options = {}) =>
    new Intl.DateTimeFormat('en-US', {
      hour: '2-digit', minute: '2-digit', hourCycle: hour12 ? 'h12' : 'h23', ...options
    }).format(date);

  const duration = (ms) => {
    const s = Math.floor(ms / 1000);
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  };

  // Build a list row. textContent keeps user text safe
  function row(title, detail, value, ...buttons) {
    const li = document.createElement('li');
    const info = document.createElement('div');
    const small = document.createElement('small');
    const strong = document.createElement('strong');
    info.textContent = title;
    small.textContent = detail;
    strong.textContent = value;
    info.append(small);
    li.append(info, strong, ...buttons);
    return li;
  }

  function iconButton(icon, label, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'icon';
    button.setAttribute('aria-label', label);
    button.innerHTML = `<i class="fa-solid ${icon}"></i>`;
    button.addEventListener('click', onClick);
    return button;
  }

  /* ---------- Theme, format and tabs ---------- */
  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    $('themeBtn').innerHTML = `<i class="fa-solid ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}"></i>`;
  }

  $('themeBtn').addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    store.set('theme', theme);
    applyTheme();
  });

  $('formatBtn').addEventListener('click', () => {
    hour12 = !hour12;
    store.set('hour12', hour12);
    renderClock();
    renderCities();
    renderAlarms();
  });

  document.querySelector('nav').addEventListener('click', (event) => {
    const tab = event.target.closest('button');
    if (!tab) return;
    document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('active', b === tab));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === tab.dataset.tab));
  });

  /* ---------- Live clock and date ---------- */
  function renderClock() {
    const now = new Date();
    const [time, period = ''] = formatTime(now, { second: '2-digit' }).split(/\s/);
    $('time').textContent = time;
    $('period').textContent = period;
    $('formatBtn').textContent = hour12 ? '12h' : '24h';
    $('date').textContent = now.toLocaleDateString('en-GB', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
    $('seconds').style.transform = `scaleX(${now.getSeconds() / 59})`;
  }

  /* ---------- World clock ---------- */
  function renderCities() {
    const now = new Date();
    $('cities').replaceChildren(...cities.map((city) => {
      const timeZone = CITIES[city];
      const day = now.toLocaleDateString('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' });
      return row(city, day, formatTime(now, { timeZone }),
        iconButton('fa-xmark', `Remove ${city}`, () => {
          cities = cities.filter((c) => c !== city);
          store.set('cities', cities);
          renderCities();
        }));
    }));
  }

  $('citySelect').append(...Object.keys(CITIES).map((city) => new Option(city)));
  $('cityForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const city = $('citySelect').value;
    if (cities.includes(city)) return;
    cities.push(city);
    store.set('cities', cities);
    renderCities();
  });

  /* ---------- Sound and ringing ---------- */
  let audio;
  let ringLoop;

  // Browsers only allow sound after the user has interacted with the page
  function unlockAudio() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    audio ??= new Context();
    audio.resume();
  }
  document.addEventListener('pointerdown', unlockAudio);
  document.addEventListener('keydown', unlockAudio);

  function beep() {
    if (!audio) return;
    [0, 0.25, 0.5].forEach((delay) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + delay;
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.2);
    });
  }

  function ring(message) {
    $('ringText').textContent = message;
    if (!$('ringer').open) $('ringer').showModal();
    clearInterval(ringLoop);
    beep();
    ringLoop = setInterval(beep, 1200);
  }

  $('stopRing').addEventListener('click', () => $('ringer').close());
  $('ringer').addEventListener('close', () => clearInterval(ringLoop));

  /* ---------- Stopwatch ---------- */
  const sw = { start: 0, saved: 0, running: false, laps: 0 };
  const swElapsed = () => sw.saved + (sw.running ? Date.now() - sw.start : 0);
  const swFormat = (ms) => `${duration(ms)}.${pad(Math.floor(ms / 10) % 100)}`;

  function drawStopwatch() {
    $('swTime').textContent = swFormat(swElapsed());
    if (sw.running) requestAnimationFrame(drawStopwatch);
  }

  function swButtons() {
    $('swStart').textContent = sw.running ? 'Pause' : sw.saved ? 'Resume' : 'Start';
    $('swLap').disabled = !sw.running;
  }

  $('swStart').addEventListener('click', () => {
    if (sw.running) sw.saved = swElapsed();
    else sw.start = Date.now();
    sw.running = !sw.running;
    swButtons();
    drawStopwatch();
  });

  $('swLap').addEventListener('click', () => {
    $('laps').prepend(row(`Lap ${++sw.laps}`, '', swFormat(swElapsed())));
  });

  $('swReset').addEventListener('click', () => {
    Object.assign(sw, { start: 0, saved: 0, running: false, laps: 0 });
    $('laps').replaceChildren();
    swButtons();
    drawStopwatch();
  });

  /* ---------- Countdown timer ---------- */
  const tm = { total: 0, left: 0, end: 0, running: false };
  const inputs = [$('tmH'), $('tmM'), $('tmS')];

  function inputTime() {
    const [h, m, s] = inputs.map((el) => Math.min(Number(el.max), Math.max(0, Math.floor(Number(el.value) || 0))));
    return (h * 3600 + m * 60 + s) * 1000;
  }

  function drawTimer() {
    const idle = !tm.running && !tm.left;
    const left = idle ? inputTime() : tm.left;
    $('tmTime').textContent = duration(Math.ceil(left / 1000) * 1000);
    $('tmBar').style.transform = `scaleX(${idle ? 1 : left / tm.total})`;
    $('tmStart').textContent = tm.running ? 'Pause' : tm.left ? 'Resume' : 'Start';
    inputs.forEach((el) => { el.disabled = !idle; });
  }

  function resetTimer() {
    Object.assign(tm, { total: 0, left: 0, running: false });
    drawTimer();
  }

  function tickTimer() {
    if (!tm.running) return;
    tm.left = Math.max(0, tm.end - Date.now());
    if (tm.left) return drawTimer();
    resetTimer();
    ring('Time is up!');
  }

  $('tmStart').addEventListener('click', () => {
    if (tm.running) {
      tm.left = Math.max(0, tm.end - Date.now());
      tm.running = false;
    } else {
      if (!tm.left) tm.total = tm.left = inputTime();
      if (!tm.left) return;
      tm.end = Date.now() + tm.left;
      tm.running = true;
    }
    drawTimer();
  });
  $('tmReset').addEventListener('click', resetTimer);
  inputs.forEach((el) => el.addEventListener('input', drawTimer));

  /* ---------- Alarms ---------- */
  // Timestamp of the next time the clock shows "HH:MM"
  function nextOccurrence(time) {
    const [hours, minutes] = time.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    if (date <= Date.now()) date.setDate(date.getDate() + 1);
    return date.getTime();
  }

  const saveAlarms = () => store.set('alarms', alarms);

  function renderAlarms() {
    $('alarms').replaceChildren(...alarms.map((alarm) => {
      const [hours, minutes] = alarm.time.split(':').map(Number);
      const toggle = iconButton(alarm.on ? 'fa-toggle-on' : 'fa-toggle-off', alarm.on ? 'Turn off' : 'Turn on', () => {
        alarm.on = !alarm.on;
        alarm.next = nextOccurrence(alarm.time);
        saveAlarms();
        renderAlarms();
      });
      const remove = iconButton('fa-trash', 'Delete alarm', () => {
        alarms = alarms.filter((a) => a !== alarm);
        saveAlarms();
        renderAlarms();
      });
      const li = row(alarm.label || 'Alarm', alarm.on ? 'Every day' : 'Off',
        formatTime(new Date(2000, 0, 1, hours, minutes)), toggle, remove);
      li.classList.toggle('off', !alarm.on);
      return li;
    }));
  }

  function checkAlarms() {
    const now = Date.now();
    alarms.filter((a) => a.on && now >= a.next).forEach((alarm) => {
      // Skip alarms missed by more than a minute (page was closed or asleep)
      if (now - alarm.next < 60000) ring(`${alarm.label || 'Alarm'} (${alarm.time})`);
      alarm.next = nextOccurrence(alarm.time);
      saveAlarms();
    });
  }

  $('alarmForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const time = $('alarmTime').value;
    if (!time) return;
    alarms.push({ time, label: $('alarmLabel').value.trim(), on: true, next: nextOccurrence(time) });
    alarms.sort((a, b) => a.time.localeCompare(b.time));
    saveAlarms();
    renderAlarms();
    event.target.reset();
  });

  /* ---------- Start ---------- */
  alarms.forEach((a) => { a.next ||= nextOccurrence(a.time); });
  applyTheme();
  renderClock();
  renderCities();
  renderAlarms();
  drawTimer();

  let lastSecond = 0;
  let lastMinute = new Date().getMinutes();
  setInterval(() => {
    const now = new Date();
    tickTimer();
    checkAlarms();
    if (now.getSeconds() !== lastSecond) {
      lastSecond = now.getSeconds();
      renderClock();
    }
    if (now.getMinutes() !== lastMinute) {
      lastMinute = now.getMinutes();
      renderCities();
    }
  }, 200);
})();
