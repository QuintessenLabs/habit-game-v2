const STORAGE_KEY = 'habitGameV2State';
const STATE_VERSION = 5;
const LUCID_DREAM_HABIT = ['Lucid Dream', '🌙', true];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const DAY_NAMES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const DAYS_PER_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const EMOJI_CHOICES = ['⏰', '💪', '📖', '📋', '🔥', '🍾', '🌿', '✍️', '🚿', '👟', '🗓️', '🧠', '💧', '🥗', '🧘', '🎯', '💻', '🛏️', '☀️', '🌙', '🎨', '🎵', '📚', '✅'];

let state = buildDefaultState();
let selectedHabitId = state.habits[0]?.id || null;
let syncingTrackerScroll = false;
let customWellnessHeight = null;
let isUnlocked = false;
let editingHabitId = null;

const $ = (selector) => document.querySelector(selector);

function getDateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function isFutureMonth(year, month) {
  const today = new Date();
  if (year > today.getFullYear()) return true;
  if (year === today.getFullYear() && month > today.getMonth()) return true;
  return false;
}

function buildDefaultState() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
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
    ['Plan Tomorrow', '🗓️'],
    LUCID_DREAM_HABIT
  ];
  const days = daysInMonth(year, month);
  const habits = habitNames.map(([name, icon, editableNextDay]) => {
    const completions = {};
    for (let day = 1; day <= days; day += 1) {
      const key = getDateKey(year, month, day);
      completions[key] = false;
    }
    return { id: cryptoId(), name, icon, editableNextDay: Boolean(editableNextDay), completions };
  });

  return {
    version: STATE_VERSION,
    year,
    month,
    habits,
    wellness: {}
  };
}

function buildDemoState() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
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
    ['Plan Tomorrow', '🗓️'],
    LUCID_DREAM_HABIT
  ];
  const days = daysInMonth(year, month);
  const habits = habitNames.map(([name, icon], habitIndex) => {
    const completions = {};
    for (let day = 1; day <= days; day += 1) {
      const earlyPush = day <= 14 && habitIndex < 8;
      const pattern = (day + habitIndex) % (habitIndex < 3 ? 5 : 7) !== 0;
      const key = getDateKey(year, month, day);
      completions[key] = earlyPush || (day < 23 && pattern);
    }
    return { id: cryptoId(), name, icon, editableNextDay: Boolean(habitNames[habitIndex]?.[2]), completions };
  });

  const wellness = {};
  for (let day = 1; day <= days; day += 1) {
    if (day < 23) {
      const key = getDateKey(year, month, day);
      wellness[key] = {
        mood: Math.floor(Math.random() * 3) + 3,
        sleep: Math.floor(Math.random() * 5) + 6
      };
    }
  }

  return {
    version: STATE_VERSION,
    year,
    month,
    habits,
    wellness
  };
}

function cryptoId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function daysInMonth(year, month) {
  return month === 1 && isLeapYear(year) ? 29 : DAYS_PER_MONTH[month];
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function getActiveDays() {
  return daysInMonth(state.year, state.month);
}

function isPastOrToday(year, month, day) {
  const today = new Date();
  const target = new Date(year, month, day);
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return target <= today;
}

function canEditHabitDay(habit, day) {
  if (isUnlocked) return true;
  const today = new Date();
  const isCurrentMonth = state.year === today.getFullYear() && state.month === today.getMonth();
  if (isCurrentMonth && day === today.getDate()) return true;
  return Boolean(habit.editableNextDay) && isPastOrToday(state.year, state.month, day);
}

function canEditWellnessDay(day) {
  return isUnlocked || isPastOrToday(state.year, state.month, day);
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function loadState() {
  const local = localStorage.getItem(STORAGE_KEY);
  if (local) {
    try {
      state = normalizeState(JSON.parse(local));
      
      // Auto-migrate old March 2026 hardcoded demo state to the current real-time month
      if (state.year === 2026 && state.month === 2 && !localStorage.getItem('habitGameV2_realtimeMigrated')) {
        localStorage.setItem('habitGameV2_realtimeMigrated', 'true');
        state = buildDefaultState();
        selectedHabitId = state.habits[0]?.id || null;
        saveState();
        return;
      }
      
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
  const base = buildDefaultState();
  const year = Number(input?.year) || base.year || now.getFullYear();
  const month = Number.isInteger(Number(input?.month)) ? clamp(Number(input.month), 0, 11) : base.month;
  const sourceHabits = Array.isArray(input?.habits) ? input.habits : base.habits;
  const days = daysInMonth(year, month);

  const habits = sourceHabits.map((habit, index) => {
    const completions = {};
    if (habit?.completions && typeof habit.completions === 'object') {
      Object.keys(habit.completions).forEach((key) => {
        const val = Boolean(habit.completions[key]);
        if (key.match(/^\d+$/)) {
          const dayNum = Number(key);
          const dateKey = getDateKey(year, month, dayNum);
          completions[dateKey] = val;
        } else {
          completions[key] = val;
        }
      });
    } else if (habit?.checked && typeof habit.checked === 'object') {
      const keys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
      for (let day = 1; day <= days; day += 1) {
        const key = keys[new Date(year, month, day).getDay()];
        const dateKey = getDateKey(year, month, day);
        completions[dateKey] = Boolean(habit.checked[key]);
      }
    } else {
      for (let day = 1; day <= days; day += 1) {
        const dateKey = getDateKey(year, month, day);
        completions[dateKey] = false;
      }
    }

    return {
      id: String(habit?.id || cryptoId()),
      name: String(habit?.name || `Habit ${index + 1}`),
      icon: String(habit?.icon || habit?.emoji || '□').slice(0, 4),
      editableNextDay: Boolean(habit?.editableNextDay),
      completions
    };
  });

  const migratedHabits = Number(input?.version || 0) < STATE_VERSION
    ? migrateDefaultHabitSettings(habits, year, month)
    : habits;

  return {
    version: STATE_VERSION,
    year,
    month,
    habits: migratedHabits,
    wellness: normalizeWellness(Number(input?.version) >= 3 ? input?.wellness : {}, year, month)
  };
}

function migrateDefaultHabitSettings(habits, year, month) {
  const lucidDream = habits.find((habit) => habit.name.trim().toLowerCase() === LUCID_DREAM_HABIT[0].toLowerCase());
  if (lucidDream) {
    lucidDream.editableNextDay = true;
    return habits;
  }

  const completions = {};
  const days = daysInMonth(year, month);
  for (let day = 1; day <= days; day += 1) {
    completions[getDateKey(year, month, day)] = false;
  }

  return [
    ...habits,
    {
      id: cryptoId(),
      name: LUCID_DREAM_HABIT[0],
      icon: LUCID_DREAM_HABIT[1],
      editableNextDay: true,
      completions
    }
  ];
}

function normalizeWellness(wellness, year, month) {
  const result = {};
  if (wellness && typeof wellness === 'object') {
    Object.keys(wellness).forEach((key) => {
      const mood = Number(wellness[key]?.mood);
      const sleep = Number(wellness[key]?.sleep);
      if (Number.isFinite(mood) && Number.isFinite(sleep)) {
        if (key.match(/^\d+$/)) {
          const dayNum = Number(key);
          const dateKey = getDateKey(year, month, dayNum);
          result[dateKey] = {
            mood: clamp(mood, 1, 5),
            sleep: clamp(sleep, 0, 14)
          };
        } else {
          result[key] = {
            mood: clamp(mood, 1, 5),
            sleep: clamp(sleep, 0, 14)
          };
        }
      }
    });
  }
  return result;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function render() {
  renderSelectors();
  renderCharts();
  renderCalendar();
  renderWellnessInput();
  renderWellness();
  updateLayoutHeights();
  initInvisibleResize();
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
}

function renderCharts() {
  const isFuture = isFutureMonth(state.year, state.month);
  const hideStats = isFuture && !isUnlocked;
  const days = getActiveDays();
  const daily = [];
  for (let day = 1; day <= days; day += 1) {
    const done = hideStats ? 0 : completedForDay(day);
    daily.push({ label: String(day).padStart(2, '0'), value: percent(done, state.habits.length) });
  }
  renderBars($('#daily-bars'), daily);

  const weeks = [];
  const { slots } = getMonthCalendar(state.year, state.month);
  for (let start = 0; start < slots.length; start += 7) {
    let done = 0;
    let goal = 0;
    slots.slice(start, start + 7).forEach((slot) => {
      if (!slot.day) return;
      done += hideStats ? 0 : completedForDay(slot.day);
      goal += state.habits.length;
    });
    weeks.push({ label: `week ${weeks.length + 1}`, value: percent(done, goal) });
  }
  renderBars($('#weekly-bars'), weeks);

  const stats = hideStats ? { goal: 0, completed: 0, left: 0, rate: 0 } : getStats();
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
  const ticks = ['100%', '80%', '60%', '40%', '20%', '0%'];
  ticks.forEach((label, index) => {
    const tick = document.createElement('span');
    tick.textContent = label;
    tick.style.top = `${index * 20}%`;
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
  const habitTable = $('#habit-table');
  const calendarTable = $('#calendar-table');
  const analysisTable = $('#analysis-table');
  const days = getActiveDays();
  const { slots, weekCount } = getMonthCalendar(state.year, state.month);
  const calendarTemplate = `repeat(${slots.length}, minmax(var(--tracker-row), 1fr))`;

  habitTable.style.gridTemplateColumns = '1fr';
  calendarTable.style.gridTemplateColumns = calendarTemplate;
  analysisTable.style.gridTemplateColumns = '42px 48px 36px minmax(96px, 1fr) 42px';

  habitTable.innerHTML = '';
  calendarTable.innerHTML = '';
  analysisTable.innerHTML = '';

  const habitHeader = cell('', 'grid-cell header big-habit');
  habitHeader.style.gridRow = '1 / span 3';
  const habitHeaderLabel = document.createElement('span');
  habitHeaderLabel.textContent = 'My Habits';
  const addHabitButton = document.createElement('button');
  addHabitButton.className = 'icon-button habit-add-button';
  addHabitButton.id = 'add-habit-btn';
  addHabitButton.type = 'button';
  addHabitButton.title = 'Add habit';
  addHabitButton.setAttribute('aria-label', 'Add habit');
  addHabitButton.textContent = '+';
  addHabitButton.addEventListener('click', () => openHabitModal());
  habitHeader.append(habitHeaderLabel, addHabitButton);
  habitTable.append(habitHeader);

  for (let week = 0; week < weekCount; week += 1) {
    const weekCell = cell(`Week ${week + 1}`, 'grid-cell week');
    weekCell.style.gridColumn = `${1 + (week * 7)} / span 7`;
    weekCell.style.gridRow = '1';
    calendarTable.append(weekCell);
  }

  const analysisTitle = cell('Analysis', 'grid-cell analysis-title');
  analysisTitle.style.gridColumn = '1 / span 5';
  analysisTitle.style.gridRow = '1 / span 2';
  analysisTable.append(analysisTitle);

  slots.forEach((slot, index) => {
    const isDayToday = slot.day && isToday(slot.day);
    const weekday = cell(DAY_NAMES[slot.dayOfWeek], `grid-cell day weekday${isDayToday ? ' today' : ''}`);
    weekday.style.gridColumn = String(index + 1);
    weekday.style.gridRow = '2';
    calendarTable.append(weekday);
  });

  ['Goal', 'Actual', 'Left', 'Progress', '%'].forEach((label, index) => {
    const header = cell(label, 'grid-cell analysis-header');
    header.style.gridColumn = String(index + 1);
    header.style.gridRow = '3';
    analysisTable.append(header);
  });

  slots.forEach((slot, index) => {
    const isDayToday = slot.day && isToday(slot.day);
    const date = cell(slot.day || '', `grid-cell day date${isDayToday ? ' today' : ''}`);
    date.style.gridColumn = String(index + 1);
    date.style.gridRow = '3';
    calendarTable.append(date);
  });

  state.habits.forEach((habit, habitIndex) => {
    const row = habitIndex + 4;
    const habitName = cell('', 'grid-cell habit-name');
    habitName.style.gridRow = String(row);
    habitName.draggable = true;
    habitName.dataset.habitId = habit.id;
    habitName.title = 'Drag to reorder';
    habitName.addEventListener('dragstart', (event) => {
      event.dataTransfer.setData('text/plain', habit.id);
      event.dataTransfer.effectAllowed = 'move';
      habitName.classList.add('dragging');
    });
    habitName.addEventListener('dragend', () => {
      habitName.classList.remove('dragging');
    });
    habitName.addEventListener('dragover', (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      habitName.classList.add('drag-over');
    });
    habitName.addEventListener('dragleave', () => {
      habitName.classList.remove('drag-over');
    });
    habitName.addEventListener('drop', (event) => {
      event.preventDefault();
      habitName.classList.remove('drag-over');
      reorderHabit(event.dataTransfer.getData('text/plain'), habit.id);
    });
    habitName.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      openHabitModal(habit.id);
    });
    const label = document.createElement('button');
    label.className = 'habit-label';
    label.type = 'button';
    label.title = `Edit ${habit.name}`;
    label.setAttribute('aria-label', `Edit ${habit.name}`);
    label.textContent = `${habit.name} ${habit.icon || ''}`;
    label.addEventListener('click', () => {
      openHabitModal(habit.id);
    });
    const controls = document.createElement('span');
    controls.className = 'habit-row-controls';
    const deleteButton = document.createElement('button');
    deleteButton.className = 'habit-delete-button';
    deleteButton.type = 'button';
    deleteButton.title = `Remove ${habit.name}`;
    deleteButton.setAttribute('aria-label', `Remove ${habit.name}`);
    deleteButton.textContent = '×';
    deleteButton.addEventListener('click', () => {
      removeHabit(habit.id);
    });
    controls.append(deleteButton);
    habitName.append(label, controls);
    habitTable.append(habitName);

    slots.forEach((slot, slotIndex) => {
      if (!slot.day) {
        const empty = cell('', 'grid-cell checkbox-cell empty-slot');
        empty.style.gridColumn = String(slotIndex + 1);
        empty.style.gridRow = String(row);
        calendarTable.append(empty);
        return;
      }

      const key = getDateKey(state.year, state.month, slot.day);
      const checked = Boolean(habit.completions[key]);
      const isDayToday = slot.day && isToday(slot.day);
      const wrapper = cell('', `grid-cell checkbox-cell${checked ? ' checked' : ''}${isDayToday ? ' today' : ''}`);
      wrapper.style.gridColumn = String(slotIndex + 1);
      wrapper.style.gridRow = String(row);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '✓';
      button.title = `${habit.name}, ${MONTHS[state.month]} ${slot.day}`;

      const canInteract = canEditHabitDay(habit, slot.day);
      if (!canInteract) {
        button.disabled = true;
      } else {
        button.addEventListener('click', () => {
          habit.completions[key] = !habit.completions[key];
          saveState();
          render();
        });
      }
      wrapper.append(button);
      calendarTable.append(wrapper);
    });

    const prefix = `${state.year}-${String(state.month + 1).padStart(2, '0')}-`;
    const actual = Object.keys(habit.completions).filter((k) => {
      return k.startsWith(prefix) && habit.completions[k];
    }).length;

    const rate = percent(actual, days);
    const goalCell = cell(days, 'grid-cell analysis-value');
    goalCell.style.gridColumn = '1';
    goalCell.style.gridRow = String(row);
    analysisTable.append(goalCell);

    const actualCell = cell(actual, 'grid-cell analysis-value');
    actualCell.style.gridColumn = '2';
    actualCell.style.gridRow = String(row);
    analysisTable.append(actualCell);

    const leftCell = cell(days - actual, 'grid-cell analysis-value');
    leftCell.style.gridColumn = '3';
    leftCell.style.gridRow = String(row);
    analysisTable.append(leftCell);

    const progressCell = cell('', 'grid-cell analysis-progress');
    progressCell.style.gridColumn = '4';
    progressCell.style.gridRow = String(row);
    progressCell.innerHTML = `<span class="progress-track"><i class="progress-fill" style="--w:${rate}%"></i></span>`;
    analysisTable.append(progressCell);

    const percentCell = cell(`${rate}%`, 'grid-cell analysis-percent');
    percentCell.style.gridColumn = '5';
    percentCell.style.gridRow = String(row);
    analysisTable.append(percentCell);
  });

  syncTrackerScroll(habitTable, calendarTable, analysisTable);
}

function updateLayoutHeights() {
  const dashboard = document.querySelector('.dashboard-grid');
  if (!dashboard) return;
  const row = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tracker-row')) || 27;
  const shellHeight = dashboard.clientHeight;
  const chartHeight = 164;
  const gaps = 16;
  const wellnessMin = customWellnessHeight || 150;
  const availableForTracker = Math.max(132, shellHeight - chartHeight - gaps - wellnessMin);
  const contentHeight = ((state.habits.length + 3) * row) + 2;
  const trackerHeight = Math.max(row * 5, Math.min(contentHeight, availableForTracker));
  const wellnessHeight = Math.max(wellnessMin, shellHeight - chartHeight - gaps - trackerHeight);

  document.documentElement.style.setProperty('--tracker-area', `${Math.round(trackerHeight)}px`);
  document.documentElement.style.setProperty('--wellness-area', `${Math.round(wellnessHeight)}px`);
}

function syncTrackerScroll(...tables) {
  tables.forEach((table) => {
    table.onscroll = () => {
      if (syncingTrackerScroll) return;
      syncingTrackerScroll = true;
      tables.forEach((otherTable) => {
        if (otherTable !== table) otherTable.scrollTop = table.scrollTop;
      });
      requestAnimationFrame(() => {
        syncingTrackerScroll = false;
      });
    };
  });
}

function removeHabit(habitId) {
  state.habits = state.habits.filter((habit) => habit.id !== habitId);
  if (selectedHabitId === habitId) selectedHabitId = state.habits[0]?.id || null;
  saveState();
  render();
}

function reorderHabit(sourceHabitId, targetHabitId) {
  if (!sourceHabitId || !targetHabitId || sourceHabitId === targetHabitId) return;
  const sourceIndex = state.habits.findIndex((habit) => habit.id === sourceHabitId);
  const targetIndex = state.habits.findIndex((habit) => habit.id === targetHabitId);
  if (sourceIndex < 0 || targetIndex < 0) return;
  const [habit] = state.habits.splice(sourceIndex, 1);
  state.habits.splice(targetIndex, 0, habit);
  selectedHabitId = habit.id;
  saveState();
  render();
}

function getMonthCalendar(year, month) {
  const days = daysInMonth(year, month);
  const firstDayOffset = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const weekCount = Math.ceil((firstDayOffset + days) / 7);
  const totalSlots = weekCount * 7;
  const slots = [];

  for (let index = 0; index < totalSlots; index += 1) {
    const day = index - firstDayOffset + 1;
    slots.push({
      day: day >= 1 && day <= days ? day : null,
      dayOfWeek: index % 7
    });
  }

  return { days, firstDayOffset, weekCount, slots };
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
  const svg = $('#wellness-svg');
  const empty = $('#wellness-empty');
  const isFuture = isFutureMonth(state.year, state.month);
  const showWellness = !isFuture || isUnlocked;
  const moodPoints = [];
  const sleepPoints = [];
  const { slots } = getMonthCalendar(state.year, state.month);

  if (showWellness) {
    slots.forEach((slot, index) => {
      if (!slot.day) return;
      const key = getDateKey(state.year, state.month, slot.day);
      if (!state.wellness[key]) return;
      const x = ((index + 0.5) / slots.length) * 1000;
      const moodY = 140 - (state.wellness[key].mood / 5) * 120;
      const sleepY = 140 - (state.wellness[key].sleep / 12) * 120;
      moodPoints.push([x, clamp(moodY, 8, 142)]);
      sleepPoints.push([x, clamp(sleepY, 8, 142)]);
    });
  }

  empty.hidden = moodPoints.length > 0;
  if (isFuture && !showWellness) {
    empty.textContent = 'Wellness logging is locked for future months.';
    empty.hidden = false;
  } else {
    empty.textContent = 'Log mood and sleep to build this chart.';
  }

  if (moodPoints.length === 0) {
    svg.innerHTML = '';
    return;
  }

  // Generate smooth bezier curves and area paths
  const sleepLine = bezierLinePath(sleepPoints);
  const moodLine = bezierLinePath(moodPoints);
  const sleepArea = bezierAreaPath(sleepPoints);
  const moodArea = bezierAreaPath(moodPoints);

  svg.innerHTML = `
    <defs>
      <linearGradient id="mood-gradient" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--green)" stop-opacity="var(--trend-mood-opacity)"></stop>
        <stop offset="100%" stop-color="var(--green)" stop-opacity="0.00"></stop>
      </linearGradient>
      <linearGradient id="sleep-gradient" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--trend-sleep)" stop-opacity="var(--trend-sleep-opacity)"></stop>
        <stop offset="100%" stop-color="var(--trend-sleep)" stop-opacity="0.00"></stop>
      </linearGradient>
    </defs>
    
    <!-- Shaded Areas -->
    ${sleepArea ? `<path class="trend-area sleep" d="${sleepArea}" fill="url(#sleep-gradient)" style="pointer-events: none;"></path>` : ''}
    ${moodArea ? `<path class="trend-area mood" d="${moodArea}" fill="url(#mood-gradient)" style="pointer-events: none;"></path>` : ''}
    
    <!-- Lines -->
    <path class="trend-line sleep" d="${sleepLine}" fill="none" stroke-linejoin="round" stroke-linecap="round"></path>
    <path class="trend-line mood" d="${moodLine}" fill="none" stroke-linejoin="round" stroke-linecap="round"></path>
  `;
}

function bezierLinePath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`;
  
  let d = `M ${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const cp1x = x0 + (x1 - x0) / 3;
    const cp1y = y0;
    const cp2x = x1 - (x1 - x0) / 3;
    const cp2y = y1;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  return d;
}

function bezierAreaPath(points) {
  if (points.length < 2) return '';
  const line = bezierLinePath(points);
  const firstX = points[0][0];
  const lastX = points[points.length - 1][0];
  return `${line} L ${lastX.toFixed(2)} 150 L ${firstX.toFixed(2)} 150 Z`;
}

function renderWellnessInput() {
  const widget = $('#wellness-input-widget');
  if (!widget) return;
  const { slots } = getMonthCalendar(state.year, state.month);
  widget.style.gridTemplateColumns = `repeat(${slots.length}, minmax(var(--tracker-row), 1fr))`;
  widget.innerHTML = '';

  // ROW 1: Sleep
  slots.forEach((slot, index) => {
    if (!slot.day) {
      const cellElement = cell('', 'grid-cell wellness-cell empty-slot');
      cellElement.style.gridColumn = String(index + 1);
      cellElement.style.gridRow = '1';
      widget.append(cellElement);
      return;
    }

    const key = getDateKey(state.year, state.month, slot.day);
    const value = state.wellness[key]?.sleep ?? '';
    const isDayToday = slot.day && isToday(slot.day);

    const cellElement = cell('', `grid-cell wellness-cell${isDayToday ? ' today' : ''}`);
    cellElement.style.gridColumn = String(index + 1);
    cellElement.style.gridRow = '1';

    const select = document.createElement('select');
    select.className = 'wellness-select';
    select.title = `Sleep, ${MONTHS[state.month]} ${slot.day}`;

    const emptyOpt = new Option('—', '');
    select.append(emptyOpt);
    for (let h = 1; h <= 14; h += 1) {
      select.append(new Option(String(h), String(h)));
    }
    select.value = String(value);

    const canInteract = canEditWellnessDay(slot.day);
    if (!canInteract) {
      select.disabled = true;
    } else {
      select.addEventListener('change', (e) => {
        const val = e.target.value;
        if (val === '') {
          if (state.wellness[key]) {
            delete state.wellness[key].sleep;
            if (typeof state.wellness[key].mood === 'undefined' || state.wellness[key].mood === '') {
              delete state.wellness[key];
            }
          }
        } else {
          if (!state.wellness[key]) {
            state.wellness[key] = { mood: 3, sleep: Number(val) };
          } else {
            state.wellness[key].sleep = Number(val);
          }
        }
        saveState();
        render();
      });
    }

    cellElement.append(select);
    widget.append(cellElement);
  });

  // ROW 2: Mood
  slots.forEach((slot, index) => {
    if (!slot.day) {
      const cellElement = cell('', 'grid-cell wellness-cell empty-slot');
      cellElement.style.gridColumn = String(index + 1);
      cellElement.style.gridRow = '2';
      widget.append(cellElement);
      return;
    }

    const key = getDateKey(state.year, state.month, slot.day);
    const value = state.wellness[key]?.mood ?? '';
    const isDayToday = slot.day && isToday(slot.day);

    const cellElement = cell('', `grid-cell wellness-cell${isDayToday ? ' today' : ''}`);
    cellElement.style.gridColumn = String(index + 1);
    cellElement.style.gridRow = '2';

    const select = document.createElement('select');
    select.className = 'wellness-select';
    select.title = `Mood, ${MONTHS[state.month]} ${slot.day}`;

    const emptyOpt = new Option('—', '');
    select.append(emptyOpt);
    for (let m = 1; m <= 5; m += 1) {
      select.append(new Option(String(m), String(m)));
    }
    select.value = String(value);

    const canInteract = canEditWellnessDay(slot.day);
    if (!canInteract) {
      select.disabled = true;
    } else {
      select.addEventListener('change', (e) => {
        const val = e.target.value;
        if (val === '') {
          if (state.wellness[key]) {
            delete state.wellness[key].mood;
            if (typeof state.wellness[key].sleep === 'undefined' || state.wellness[key].sleep === '') {
              delete state.wellness[key];
            }
          }
        } else {
          if (!state.wellness[key]) {
            state.wellness[key] = { mood: Number(val), sleep: 8 };
          } else {
            state.wellness[key].mood = Number(val);
          }
        }
        saveState();
        render();
      });
    }

    cellElement.append(select);
    widget.append(cellElement);
  });
}

function linePath(points) {
  return points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
}

function getStats() {
  const days = getActiveDays();
  const goal = state.habits.length * days;
  const prefix = `${state.year}-${String(state.month + 1).padStart(2, '0')}-`;
  const completed = state.habits.reduce((sum, habit) => {
    const monthCompleted = Object.keys(habit.completions).filter((k) => {
      return k.startsWith(prefix) && habit.completions[k];
    }).length;
    return sum + monthCompleted;
  }, 0);
  return {
    goal,
    completed,
    left: Math.max(0, goal - completed),
    rate: percent(completed, goal)
  };
}

function completedForDay(day) {
  const key = getDateKey(state.year, state.month, day);
  return state.habits.reduce((sum, habit) => sum + (habit.completions[key] ? 1 : 0), 0);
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
  renderEmojiPicker();
  initInvisibleResize();
  window.addEventListener('resize', updateLayoutHeights);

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

  document.querySelectorAll('[data-close-habit]').forEach((button) => {
    button.addEventListener('click', () => {
      editingHabitId = null;
      $('#habit-modal').hidden = true;
    });
  });

  $('#habit-name-input').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      editingHabitId = null;
      $('#habit-modal').hidden = true;
    }
  });

  $('#habit-icon-input').addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      editingHabitId = null;
      $('#habit-modal').hidden = true;
    }
  });

  $('#theme-toggle-btn').addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    localStorage.setItem('habitGameV2Theme', isDark ? 'dark' : 'light');
  });
}

function initInvisibleResize() {
  const widgets = document.querySelectorAll('.chart-card, .kpi-stack, .donut-card, .calendar-table, .analysis-table, .tracker-section, .wellness-section, .calendar-settings, .tracker-logo');
  widgets.forEach((widget) => {
    if (widget.dataset.resizableReady && widget.querySelector('.resize-grip')) return;
    widget.dataset.resizableReady = 'true';
    widget.querySelectorAll('.resize-grip').forEach((grip) => grip.remove());
    ['e', 's'].forEach((direction) => {
      const grip = document.createElement('span');
      grip.className = `resize-grip ${direction}`;
      grip.addEventListener('pointerdown', (event) => beginResize(event, widget, direction));
      widget.append(grip);
    });
  });
}

function beginResize(event, widget, direction) {
  event.preventDefault();
  const startX = event.clientX;
  const startY = event.clientY;
  const startWidth = widget.offsetWidth;
  const startHeight = widget.offsetHeight;
  const gridResize = direction === 'e' ? getGridResizeContext(widget) : null;

  function move(moveEvent) {
    if (direction === 'e') {
      if (gridResize) {
        resizeGridColumns(gridResize, moveEvent.clientX - startX);
      } else {
        widget.style.width = `${Math.max(110, startWidth + moveEvent.clientX - startX)}px`;
      }
    }
    if (direction === 's') {
      const nextHeight = Math.max(80, startHeight + moveEvent.clientY - startY);
      if (widget.classList.contains('tracker-section')) {
        document.documentElement.style.setProperty('--tracker-area', `${nextHeight}px`);
      } else if (widget.classList.contains('wellness-section')) {
        customWellnessHeight = nextHeight;
        document.documentElement.style.setProperty('--wellness-area', `${nextHeight}px`);
        updateLayoutHeights();
      } else {
        widget.style.height = `${nextHeight}px`;
      }
    }
  }

  function end() {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
  }

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
}

function getGridResizeContext(widget) {
  const parent = widget.parentElement;
  if (!parent || !parent.matches('.chart-row, .tracker-section')) return null;
  const children = [...parent.children].filter((child) => !child.classList.contains('resize-grip'));
  const index = children.indexOf(widget);
  if (index < 0 || index >= children.length - 1) return null;
  const styles = getComputedStyle(parent);
  const columns = styles.gridTemplateColumns.split(' ').map((value) => parseFloat(value));
  if (!Number.isFinite(columns[index]) || !Number.isFinite(columns[index + 1])) return null;
  return {
    parent,
    index,
    startCurrent: columns[index],
    startNext: columns[index + 1],
    minCurrent: parent.classList.contains('chart-row') ? [300, 220, 92, 150][index] || 90 : 360,
    minNext: parent.classList.contains('chart-row') ? [300, 220, 92, 150][index + 1] || 90 : 240
  };
}

function resizeGridColumns(context, deltaX) {
  const total = context.startCurrent + context.startNext;
  const current = clamp(context.startCurrent + deltaX, context.minCurrent, total - context.minNext);
  const next = total - current;
  const columns = getComputedStyle(context.parent).gridTemplateColumns.split(' ');
  columns[context.index] = `${Math.round(current)}px`;
  columns[context.index + 1] = `${Math.round(next)}px`;
  context.parent.style.gridTemplateColumns = columns.join(' ');

  if (context.parent.classList.contains('tracker-section')) {
    const sideStats = Math.round(next);
    document.documentElement.style.setProperty('--side-stats', `${sideStats}px`);
  }
}

function renderEmojiPicker() {
  const picker = $('#emoji-picker');
  picker.innerHTML = '';
  EMOJI_CHOICES.forEach((emoji) => {
    const button = document.createElement('button');
    button.className = 'emoji-choice';
    button.type = 'button';
    button.textContent = emoji;
    button.title = emoji;
    button.addEventListener('click', () => {
      $('#habit-icon-input').value = emoji;
    });
    picker.append(button);
  });
}

function openHabitModal(habitId = null) {
  if (typeof habitId !== 'string') habitId = null;
  editingHabitId = habitId;
  const habit = habitId ? state.habits.find((item) => item.id === habitId) : null;
  $('#habit-modal').hidden = false;
  $('#habit-title').textContent = habit ? 'Edit Habit' : 'New Habit';
  $('#habit-name-input').value = habit?.name || '';
  $('#habit-icon-input').value = habit?.icon || EMOJI_CHOICES[0];
  $('#habit-next-day-input').checked = Boolean(habit?.editableNextDay);
  $('#habit-form button[type="submit"]').textContent = habit ? 'Save Habit' : 'Create Habit';
  $('#habit-note').textContent = habit
    ? 'Right-click opens this settings view. Next-day habits can be edited after the day is complete.'
    : 'New habits start unchecked for every day in the selected month.';
  setTimeout(() => {
    $('#habit-name-input').focus();
  }, 0);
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
    state = buildDefaultState();
    selectedHabitId = state.habits[0]?.id || null;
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
    const nextDayInput = $('#habit-next-day-input');
    const name = nameInput.value.trim();
    if (!name) return;

    if (editingHabitId) {
      const habit = state.habits.find((item) => item.id === editingHabitId);
      if (habit) {
        habit.name = name;
        habit.icon = iconInput.value.trim() || '□';
        habit.editableNextDay = nextDayInput.checked;
        selectedHabitId = habit.id;
        saveState();
        render();
      }
      editingHabitId = null;
      $('#habit-modal').hidden = true;
      return;
    }

    const completions = {};
    const days = getActiveDays();
    for (let day = 1; day <= days; day += 1) {
      const dateKey = getDateKey(state.year, state.month, day);
      completions[dateKey] = false;
    }
    const habit = {
      id: cryptoId(),
      name,
      icon: iconInput.value.trim() || '□',
      editableNextDay: nextDayInput.checked,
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

function initTheme() {
  const savedTheme = localStorage.getItem('habitGameV2Theme');
  if (savedTheme === 'dark') {
    document.body.classList.add('dark-mode');
  } else {
    document.body.classList.remove('dark-mode');
  }
}

loadState().then(() => {
  initTheme();
  bindEvents();
  bindSettingsEvents();
  initCheatCode();
  render();
});

function copyToClipboard(text, btn) {
  navigator.clipboard.writeText(text).then(() => {
    const originalText = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => {
      btn.textContent = originalText;
    }, 1500);
  });
}

async function payWithMetaMask() {
  if (typeof window.ethereum !== 'undefined') {
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      const from = accounts[0];
      const to = '0x20E8D5f0BeA0fdffF470a6DBb89013Ff9Fd51933';
      const amountHex = '0x11c37937e08000'; // 0.005 ETH
      const transactionParameters = {
        to: to,
        from: from,
        value: amountHex
      };
      await window.ethereum.request({
        method: 'eth_sendTransaction',
        params: [transactionParameters],
      });
    } catch (err) {
      console.error(err);
      alert('Transaction failed or was cancelled.');
    }
  } else {
    alert('MetaMask is not installed. Please install MetaMask to tip directly!');
  }
}

async function paySolWithMetaMask() {
  if (typeof window.ethereum !== 'undefined') {
    try {
      const snapId = 'npm:@solflare-wallet/solana-snap';
      
      // 1. Request Snap installation/permission
      await window.ethereum.request({
        method: 'wallet_requestSnaps',
        params: { [snapId]: {} }
      });
      
      // 2. Retrieve derived public key from Snap
      let accountResult;
      try {
        accountResult = await window.ethereum.request({
          method: 'wallet_invokeSnap',
          params: {
            snapId: snapId,
            request: { method: 'connect' }
          }
        });
      } catch (e1) {
        try {
          accountResult = await window.ethereum.request({
            method: 'wallet_invokeSnap',
            params: {
              snapId: snapId,
              request: { method: 'getPublicKey' }
            }
          });
        } catch (e2) {
          throw new Error('Could not connect to Solana Snap. Make sure it is installed and authorized.');
        }
      }
      
      const userSolAddress = accountResult?.publicKey || accountResult;
      if (!userSolAddress || typeof userSolAddress !== 'string') {
        throw new Error('Failed to retrieve derived Solana address.');
      }
      
      // 3. Dynamically load @solana/web3.js to build the transaction
      if (typeof window.solanaWeb3 === 'undefined') {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://unpkg.com/@solana/web3.js@1.91.8/lib/index.iife.js';
          script.onload = resolve;
          script.onerror = reject;
          document.head.appendChild(script);
        });
      }
      
      const solanaWeb3 = window.solanaWeb3;
      const connection = new solanaWeb3.Connection("https://api.mainnet-beta.solana.com", "confirmed");
      
      // 4. Build a standard Solana transfer transaction
      const fromPubkey = new solanaWeb3.PublicKey(userSolAddress);
      const toPubkey = new solanaWeb3.PublicKey("4guoDVFaQc5qJQ8geLhCgUCJxdvWqmGXFAA6Ed26wXk8");
      
      const { blockhash } = await connection.getLatestBlockhash("confirmed");
      
      const transaction = new solanaWeb3.Transaction({
        feePayer: fromPubkey,
        recentBlockhash: blockhash
      }).add(
        solanaWeb3.SystemProgram.transfer({
          fromPubkey: fromPubkey,
          toPubkey: toPubkey,
          lamports: 10000000 // 0.01 SOL (approx $1.50)
        })
      );
      
      // Serialize transaction to base64
      const serializedTx = transaction.serialize({ requireAllSignatures: false }).toString('base64');
      
      // 5. Invoke the Snap to sign the transaction
      const signResult = await window.ethereum.request({
        method: 'wallet_invokeSnap',
        params: {
          snapId: snapId,
          request: {
            method: 'signTransaction',
            params: { transaction: serializedTx }
          }
        }
      });
      
      const signedSerializedTx = signResult?.transaction || signResult;
      if (!signedSerializedTx) {
        throw new Error('Failed to sign transaction.');
      }
      
      // 6. Broadcast transaction to Solana blockchain
      const txBytes = Uint8Array.from(atob(signedSerializedTx), c => c.charCodeAt(0));
      const txid = await connection.sendRawTransaction(txBytes, { skipPreflight: false });
      
      alert(`Tip sent successfully!\nTransaction ID: ${txid}`);
    } catch (err) {
      console.error(err);
      alert(`Solana Tip failed: ${err.message || err}`);
    }
  } else {
    alert('MetaMask is not installed. Please install MetaMask to tip directly!');
  }
}

function initCheatCode() {
  let clickCount = 0;
  let clickTimeout = null;
  let typedBuffer = '';

  document.body.addEventListener('click', (e) => {
    if (e.target.closest('button, select, input, .checkbox-cell button, .modal')) return;

    clickCount += 1;
    clearTimeout(clickTimeout);
    clickTimeout = setTimeout(() => {
      clickCount = 0;
    }, 5000);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key.length === 1) {
      typedBuffer = (typedBuffer + e.key.toLowerCase()).slice(-6);
      if (clickCount >= 6 && typedBuffer === 'unlock') {
        isUnlocked = true;
        alert('🔑 Admin Override Active: Past and future calendar checkmarks & wellness logs unlocked!');
        clickCount = 0;
        typedBuffer = '';
        render();
      }
    }
  });
}
