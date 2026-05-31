const STORAGE_KEY = 'habitGameV2State';
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

let state = buildDemoState();
let selectedHabitId = state.habits[0]?.id || null;

const $ = (selector) => document.querySelector(selector);

function buildDemoState() {
  const year = 2026;
  const month = 2;
  const habitNames = [
    ['Wake up at 05:00', '⏰'],
    ['Gym', '💪'],
    ['Reading / Learning', '📖'],
    ['Day Planning', '📋'],
    ['No Gooning', '💦'],
    ['Project Work', '🔥'],
    ['No Alcohol', '🍾'],
    ['Social Media Detox', '🌿'],
    ['Goal Journaling', '✍️'],
    ['Cold Shower', '🚿'],
    ['10k Steps', '👟'],
    ['Plan Tomorrow', '🗓️']
  ];
  const days = daysInMonth(year, month);
  const habits = habitNames.map(([name, icon], habitIndex) => {
    const completions = {};
    for (let day = 1; day <= days; day += 1) {
      const earlyPush = day <= 14 && habitIndex < 8;
      const pattern = (day + habitIndex) % (habitIndex < 3 ? 5 : 7) !== 0;
      completions[day] = earlyPush || (day < 23 && pattern);
    }
    return { id: cryptoId(), name, icon, completions };
  });

  return {
    version: 3,
    year,
    month,
    habits,
    wellness: {}
  };
}

function cryptoId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function getActiveDays() {
  return daysInMonth(state.year, state.month);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function loadState() {
  const local = localStorage.getItem(STORAGE_KEY);
  if (local) {
    try {
      state = normalizeState(JSON.parse(local));
      selectedHabitId = state.habits[0]?.id || null;
      return;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  try {
    const response = await fetch('state.json', { cache: 'no-store' });
    if (response.ok) {
      state = normalizeState(await response.json());
      selectedHabitId = state.habits[0]?.id || null;
      saveState();
    }
  } catch {
    saveState();
  }
}

function normalizeState(input) {
  const now = new Date();
  const base = buildDemoState();
  const year = Number(input?.year) || base.year || now.getFullYear();
  const month = Number.isInteger(Number(input?.month)) ? clamp(Number(input.month), 0, 11) : base.month;
  const sourceHabits = Array.isArray(input?.habits) ? input.habits : base.habits;
  const days = daysInMonth(year, month);

  const habits = sourceHabits.map((habit, index) => {
    const completions = {};
    if (habit?.completions && typeof habit.completions === 'object') {
      for (let day = 1; day <= days; day += 1) {
        completions[day] = Boolean(habit.completions[day]);
      }
    } else if (habit?.checked && typeof habit.checked === 'object') {
      const keys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
      for (let day = 1; day <= days; day += 1) {
        const key = keys[new Date(year, month, day).getDay()];
        completions[day] = Boolean(habit.checked[key]);
      }
    } else {
      for (let day = 1; day <= days; day += 1) completions[day] = false;
    }

    return {
      id: String(habit?.id || cryptoId()),
      name: String(habit?.name || `Habit ${index + 1}`),
      icon: String(habit?.icon || habit?.emoji || '□').slice(0, 4),
      completions
    };
  });

  return {
    version: 3,
    year,
    month,
    habits,
    wellness: normalizeWellness(Number(input?.version) >= 3 ? input?.wellness : {}, year, month)
  };
}

function normalizeWellness(wellness, year, month) {
  const days = daysInMonth(year, month);
  const result = {};
  for (let day = 1; day <= days; day += 1) {
    const mood = Number(wellness?.[day]?.mood);
    const sleep = Number(wellness?.[day]?.sleep);
    if (Number.isFinite(mood) && Number.isFinite(sleep)) {
      result[day] = {
        mood: clamp(mood, 1, 5),
        sleep: clamp(sleep, 0, 14)
      };
    }
  }
  return result;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function render() {
  renderSelectors();
  renderHabitList();
  renderCharts();
  renderCalendar();
  renderWellness();
}

function renderSelectors() {
  const yearSelect = $('#year-select');
  const monthSelect = $('#month-select');

  if (!yearSelect.children.length) {
    for (let year = 2024; year <= 2032; year += 1) {
      yearSelect.append(new Option(year, year));
    }
    MONTHS.forEach((month, index) => monthSelect.append(new Option(month, index)));
  }

  yearSelect.value = state.year;
  monthSelect.value = state.month;
  $('#sidebar-month').textContent = `- ${MONTHS[state.month]} -`;
  $('#active-tab-label').textContent = MONTHS[state.month];
  renderWellnessDayOptions();
}

function renderWellnessDayOptions() {
  const select = $('#wellness-day-select');
  const previous = select.value;
  const currentDay = Math.min(new Date().getDate(), getActiveDays());
  select.innerHTML = '';
  for (let day = 1; day <= getActiveDays(); day += 1) {
    select.append(new Option(String(day), String(day)));
  }
  select.value = previous && Number(previous) <= getActiveDays() ? previous : String(currentDay);
}

function renderHabitList() {
  const list = $('#habit-list');
  list.innerHTML = '';
  state.habits.forEach((habit) => {
    const item = document.createElement('div');
    item.className = `habit-item${habit.id === selectedHabitId ? ' active' : ''}`;
    item.innerHTML = `<span>${escapeHtml(habit.name)} ${escapeHtml(habit.icon || '')}</span>`;
    item.addEventListener('click', () => {
      selectedHabitId = habit.id;
      renderHabitList();
    });

    const deleteButton = document.createElement('button');
    deleteButton.className = 'delete-habit';
    deleteButton.type = 'button';
    deleteButton.title = 'Delete habit';
    deleteButton.textContent = '×';
    deleteButton.addEventListener('click', (event) => {
      event.stopPropagation();
      state.habits = state.habits.filter((candidate) => candidate.id !== habit.id);
      selectedHabitId = state.habits[0]?.id || null;
      saveState();
      render();
    });

    item.append(deleteButton);
    list.append(item);
  });
}

function renderCharts() {
  const days = getActiveDays();
  const daily = [];
  for (let day = 1; day <= days; day += 1) {
    const done = completedForDay(day);
    daily.push({ label: String(day).padStart(2, '0'), value: percent(done, state.habits.length) });
  }
  renderBars($('#daily-bars'), daily);

  const weeks = [];
  const slots = getCalendarSlots(state.year, state.month);
  for (let start = 0; start < slots.length; start += 7) {
    let done = 0;
    let goal = 0;
    slots.slice(start, start + 7).forEach((slot) => {
      if (!slot.day) return;
      done += completedForDay(slot.day);
      goal += state.habits.length;
    });
    weeks.push({ label: `week ${weeks.length + 1}`, value: percent(done, goal) });
  }
  renderBars($('#weekly-bars'), weeks);

  const stats = getStats();
  $('#goal-count').textContent = stats.goal;
  $('#completed-count').textContent = stats.completed;
  $('#left-count').textContent = stats.left;
  $('#overall-percent').textContent = `${stats.rate}%`;
  $('#overall-donut').style.setProperty('--p', `${stats.rate}%`);
}

function renderBars(container, points) {
  container.innerHTML = '';
  const axis = document.createElement('div');
  axis.className = 'y-axis';
  ['100%', '80%', '60%', '40%', '20%', '0%'].forEach((label) => {
    const tick = document.createElement('span');
    tick.textContent = label;
    axis.append(tick);
  });
  const barArea = document.createElement('div');
  barArea.className = 'bar-area';
  points.forEach((point) => {
    const bar = document.createElement('div');
    bar.className = 'bar-col';
    bar.dataset.label = point.label;
    bar.style.setProperty('--h', `${Math.max(4, point.value)}%`);
    barArea.append(bar);
  });
  container.append(axis, barArea);
}

function renderCalendar() {
  const table = $('#calendar-table');
  const days = getActiveDays();
  const slots = getCalendarSlots(state.year, state.month);
  const template = `180px repeat(${slots.length}, 16px) 36px 44px 32px 102px 36px`;
  table.style.gridTemplateColumns = template;
  table.innerHTML = '';

  const habitHeader = cell('My Habits', 'grid-cell header big-habit');
  habitHeader.style.gridRow = 'span 3';
  table.append(habitHeader);

  for (let week = 0; week < slots.length / 7; week += 1) {
    const weekCell = cell(`Week ${week + 1}`, 'grid-cell week');
    weekCell.style.gridColumn = 'span 7';
    table.append(weekCell);
  }

  const analysisTitle = cell('Analysis', 'grid-cell analysis-title');
  analysisTitle.style.gridColumn = 'span 5';
  table.append(analysisTitle);

  slots.forEach((slot) => {
    table.append(cell(DAY_NAMES[slot.dayOfWeek], 'grid-cell day'));
  });

  ['Goal', 'Actual', 'Left', 'Progress', '%'].forEach((label) => {
    const header = cell(label, 'grid-cell analysis-header');
    header.style.gridRow = 'span 2';
    table.append(header);
  });

  slots.forEach((slot) => {
    table.append(cell(slot.day || '', 'grid-cell day'));
  });

  state.habits.forEach((habit) => {
    table.append(cell(`${habit.name} ${habit.icon || ''}`, 'grid-cell habit-name'));
    slots.forEach((slot) => {
      if (!slot.day) {
        table.append(cell('', 'grid-cell checkbox-cell empty-slot'));
        return;
      }

      const checked = Boolean(habit.completions[slot.day]);
      const wrapper = cell('', `grid-cell checkbox-cell${checked ? ' checked' : ''}${isToday(slot.day) ? ' today' : ''}`);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '✓';
      button.title = `${habit.name}, ${MONTHS[state.month]} ${slot.day}`;
      button.addEventListener('click', () => {
        habit.completions[slot.day] = !habit.completions[slot.day];
        saveState();
        render();
      });
      wrapper.append(button);
      table.append(wrapper);
    });

    const actual = Object.values(habit.completions).filter(Boolean).length;
    const rate = percent(actual, days);
    table.append(cell(days, 'grid-cell analysis-value'));
    table.append(cell(actual, 'grid-cell analysis-value'));
    table.append(cell(days - actual, 'grid-cell analysis-value'));

    const progressCell = cell('', 'grid-cell analysis-progress');
    progressCell.innerHTML = `<span class="progress-track"><i class="progress-fill" style="--w:${rate}%"></i></span>`;
    table.append(progressCell);
    table.append(cell(`${rate}%`, 'grid-cell analysis-percent'));
  });
}

function getCalendarSlots(year, month) {
  const days = daysInMonth(year, month);
  const firstDayOffset = new Date(year, month, 1).getDay();
  const totalSlots = Math.ceil((firstDayOffset + days) / 7) * 7;
  const slots = [];

  for (let index = 0; index < totalSlots; index += 1) {
    const day = index - firstDayOffset + 1;
    slots.push({
      day: day >= 1 && day <= days ? day : null,
      dayOfWeek: index % 7
    });
  }

  return slots;
}

function cell(text, className) {
  const element = document.createElement('div');
  element.className = className;
  element.textContent = text;
  return element;
}

function isToday(day) {
  const today = new Date();
  return today.getFullYear() === state.year && today.getMonth() === state.month && today.getDate() === day;
}

function renderWellness() {
  const selectedDay = Number($('#wellness-day-select').value) || Math.min(new Date().getDate(), getActiveDays());
  $('#mood-input').value = state.wellness[selectedDay]?.mood ?? 3;
  $('#sleep-input').value = state.wellness[selectedDay]?.sleep ?? '';

  const svg = $('#wellness-svg');
  const empty = $('#wellness-empty');
  const days = getActiveDays();
  const moodPoints = [];
  const sleepPoints = [];
  for (let current = 1; current <= days; current += 1) {
    if (!state.wellness[current]) continue;
    const x = ((current - 1) / Math.max(1, days - 1)) * 1000;
    const moodY = 140 - (state.wellness[current].mood / 5) * 120;
    const sleepY = 140 - (state.wellness[current].sleep / 12) * 120;
    moodPoints.push([x, clamp(moodY, 8, 142)]);
    sleepPoints.push([x, clamp(sleepY, 8, 142)]);
  }

  empty.hidden = moodPoints.length > 0;
  const moodDots = moodPoints.map(([x, y]) => `<circle class="trend-dot mood" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="5"></circle>`).join('');
  const sleepDots = sleepPoints.map(([x, y]) => `<circle class="trend-dot sleep" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="5"></circle>`).join('');
  svg.innerHTML = `
    <path class="trend-line sleep" d="${linePath(sleepPoints)}"></path>
    <path class="trend-line mood" d="${linePath(moodPoints)}"></path>
    ${sleepDots}
    ${moodDots}
  `;
}

function linePath(points) {
  return points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
}

function getStats() {
  const goal = state.habits.length * getActiveDays();
  const completed = state.habits.reduce((sum, habit) => {
    return sum + Object.values(habit.completions).filter(Boolean).length;
  }, 0);
  return {
    goal,
    completed,
    left: Math.max(0, goal - completed),
    rate: percent(completed, goal)
  };
}

function completedForDay(day) {
  return state.habits.reduce((sum, habit) => sum + (habit.completions[day] ? 1 : 0), 0);
}

function percent(value, total) {
  return total ? Math.round((value / total) * 100) : 0;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function downloadState() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'state.json';
  link.click();
  URL.revokeObjectURL(url);
}

function setSettingsNote(text) {
  $('#settings-note').textContent = text;
}

function bindEvents() {
  $('#year-select').addEventListener('change', (event) => {
    state.year = Number(event.target.value);
    state.wellness = normalizeWellness(state.wellness, state.year, state.month);
    state = normalizeState(state);
    saveState();
    render();
  });

  $('#month-select').addEventListener('change', (event) => {
    state.month = Number(event.target.value);
    state.wellness = normalizeWellness(state.wellness, state.year, state.month);
    state = normalizeState(state);
    saveState();
    render();
  });

  $('#settings-btn').addEventListener('click', () => {
    $('#settings-modal').hidden = false;
  });

  $('[data-close-settings]').addEventListener('click', () => {
    $('#settings-modal').hidden = true;
  });

  $('#add-habit-btn').addEventListener('click', () => {
    openHabitModal();
  });

  document.querySelectorAll('[data-close-habit]').forEach((button) => {
    button.addEventListener('click', () => {
      $('#habit-modal').hidden = true;
    });
  });

  $('#wellness-day-select').addEventListener('change', renderWellness);

  $('#save-wellness-btn').addEventListener('click', () => {
    saveSelectedWellness();
  });

  $('#mood-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') saveSelectedWellness();
  });

  $('#sleep-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') saveSelectedWellness();
  });

  $('#habit-name-input').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') $('#habit-modal').hidden = true;
  });

  $('#habit-icon-input').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') $('#habit-modal').hidden = true;
  });
}

function openHabitModal() {
  $('#habit-modal').hidden = false;
  $('#habit-name-input').value = '';
  $('#habit-icon-input').value = '';
  $('#habit-note').textContent = 'New habits start unchecked for every day in the selected month.';
  setTimeout(() => {
    $('#habit-name-input').focus();
  }, 0);
}

function saveSelectedWellness() {
  const day = Number($('#wellness-day-select').value);
  const mood = Number($('#mood-input').value);
  const sleep = Number($('#sleep-input').value);
  if (!Number.isFinite(day) || !Number.isFinite(mood) || !Number.isFinite(sleep)) {
    return;
  }
  state.wellness[day] = {
    mood: clamp(mood, 1, 5),
    sleep: clamp(sleep, 0, 14)
  };
  saveState();
  renderWellness();
  $('#settings-note').textContent = `Metrics saved for ${MONTHS[state.month]} ${day}.`;
}

function bindSettingsEvents() {

  $('#download-state-btn').addEventListener('click', downloadState);

  $('#seed-demo-btn').addEventListener('click', () => {
    state = buildDemoState();
    selectedHabitId = state.habits[0]?.id || null;
    saveState();
    render();
    setSettingsNote('Demo month loaded.');
  });

  $('#reset-state-btn').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    state = { version: 3, year: new Date().getFullYear(), month: new Date().getMonth(), habits: [], wellness: {} };
    state = normalizeState(state);
    selectedHabitId = null;
    saveState();
    render();
    setSettingsNote('Local data reset.');
  });

  $('#state-upload').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    try {
      state = normalizeState(JSON.parse(await file.text()));
      selectedHabitId = state.habits[0]?.id || null;
      saveState();
      render();
      setSettingsNote(`${file.name} imported successfully.`);
    } catch {
      setSettingsNote('Could not import that JSON file.');
    } finally {
      event.target.value = '';
    }
  });

  $('#habit-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const nameInput = $('#habit-name-input');
    const iconInput = $('#habit-icon-input');
    const name = nameInput.value.trim();
    if (!name) return;

    const completions = {};
    for (let day = 1; day <= getActiveDays(); day += 1) completions[day] = false;
    const habit = {
      id: cryptoId(),
      name,
      icon: iconInput.value.trim() || '□',
      completions
    };
    state.habits.push(habit);
    selectedHabitId = habit.id;
    nameInput.value = '';
    iconInput.value = '';
    saveState();
    render();
    $('#habit-note').textContent = `${name} added.`;
    $('#habit-modal').hidden = true;
  });
}

loadState().then(() => {
  bindEvents();
  bindSettingsEvents();
  render();
});
