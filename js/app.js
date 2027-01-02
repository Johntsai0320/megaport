/**
 * 2027 大港開唱 排團序與跑場攻略 — 主應用程式邏輯
 */

import {
  FESTIVAL_META,
  ARTISTS,
  SAMPLE_PLAN,
  timeToMinutes,
  getSpotifyArtistUrl,
  getSpotifyTrackUrl,
  getYouTubeSearchUrl
} from '../data/artists.js';
import { STAGES, STAGE_MAP, estimateTransfer } from '../data/stages.js';
let _canvasExportPromise = null;
function loadCanvasExport() {
  if (!_canvasExportPromise) _canvasExportPromise = import('./canvas-export.js');
  return _canvasExportPromise;
}

const ARTIST_MAP = new Map(ARTISTS.map((a) => [a.id, a]));
const ARTIST_HAYSTACK = new Map(
  ARTISTS.map((a) => [
    a.id,
    [a.name, a.enName || '', a.origin || '', a.genre || '', ...(a.tags || []), a.summary || '', a.highlight || '', a.bio || '']
      .join(' ')
      .toLowerCase()
  ])
);
const dirtyViews = new Set(['lineup', 'timetable', 'schedule', 'export']);
let saveStateTimer = null;
let posterRafId = 0;
let isSearchingIME = false;

const STORAGE_KEY = 'megaport2027_planner_v1';

const SPOTIFY_ICON_SVG = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm5.503 17.308a.748.748 0 0 1-1.03.249c-2.82-1.724-6.372-2.114-10.556-1.159a.749.749 0 0 1-.334-1.46c4.578-1.046 8.504-.596 11.671 1.34.354.216.465.677.249 1.03zm1.469-3.268a.936.936 0 0 1-1.287.308c-3.228-1.984-8.15-2.559-11.969-1.4a.938.938 0 0 1-.545-1.795c4.362-1.324 9.787-.683 13.493 1.594a.936.936 0 0 1 .308 1.293zm.126-3.403c-3.872-2.299-10.261-2.511-13.957-1.389a1.123 1.123 0 1 1-.651-2.15c4.244-1.288 11.299-1.039 15.756 1.607a1.123 1.123 0 0 1-1.148 1.932z"/></svg>`;

const defaultState = {
  activeView: 'lineup',
  search: '',
  categoryFilter: 'all',
  stageFilter: 'all',
  waveFilter: 'all',
  ttDay: 1,
  schDay: 1,
  pace: 'normal',
  crowdBuffer: true,
  bridgeMode: 'dagang',
  selections: {},   // { [artistId]: 1 | 2 }
  skipped: {},      // { [artistId]: true }
  customSlots: {},  // { [artistId]: { day, stageId, start, end } }
  exportFormat: 'story',
  exportDay: '1',
  exportTheme: 'megaport',
  exportTitle: '我的大港必衝團序',
  exportShowWalk: true,
  exportShowMust: true,
  exportHideSkipped: true
};

const VALID_THEMES = ['megaport', 'ocean', 'night'];
const VALID_BRIDGE_MODES = ['none', 'qiaowang', 'dagang', 'peak'];
const state = loadState();
let currentModalArtistId = null;
let toastTimer = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultState };
    const parsed = JSON.parse(raw);
    return {
      ...defaultState,
      ...parsed,
      bridgeMode: VALID_BRIDGE_MODES.includes(parsed.bridgeMode) ? parsed.bridgeMode : 'dagang',
      exportTheme: VALID_THEMES.includes(parsed.exportTheme) ? parsed.exportTheme : 'megaport',
      selections: parsed.selections && typeof parsed.selections === 'object' ? parsed.selections : {},
      skipped: parsed.skipped && typeof parsed.skipped === 'object' ? parsed.skipped : {},
      customSlots: parsed.customSlots && typeof parsed.customSlots === 'object' ? parsed.customSlots : {}
    };
  } catch {
    return { ...defaultState };
  }
}

function flushSaveState() {
  if (saveStateTimer) {
    clearTimeout(saveStateTimer);
    saveStateTimer = null;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      selections: state.selections,
      skipped: state.skipped,
      customSlots: state.customSlots,
      pace: state.pace,
      crowdBuffer: state.crowdBuffer,
      bridgeMode: state.bridgeMode,
      exportFormat: state.exportFormat,
      exportDay: state.exportDay,
      exportTheme: state.exportTheme,
      exportTitle: state.exportTitle,
      exportShowWalk: state.exportShowWalk,
      exportShowMust: state.exportShowMust,
      exportHideSkipped: state.exportHideSkipped
    }));
  } catch {
    // Ignore storage quota errors
  }
}

function saveState() {
  if (saveStateTimer) clearTimeout(saveStateTimer);
  saveStateTimer = setTimeout(flushSaveState, 200);
}
window.addEventListener('pagehide', flushSaveState);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2400);
}

function getSlot(artist) {
  const custom = state.customSlots[artist.id];
  if (custom) {
    return {
      day: Number(custom.day),
      stageId: custom.stageId,
      start: custom.start,
      end: custom.end,
      isCustom: true
    };
  }
  return {
    day: artist.day,
    stageId: artist.stageId,
    start: artist.start,
    end: artist.end,
    isCustom: false
  };
}

function getSelectedCount() {
  return Object.keys(state.selections).filter((id) => state.selections[id] > 0).length;
}

function isOverlapping(aSlot, bSlot) {
  if (aSlot.day !== bSlot.day) return false;
  const aS = timeToMinutes(aSlot.start);
  const aE = timeToMinutes(aSlot.end);
  const bS = timeToMinutes(bSlot.start);
  const bE = timeToMinutes(bSlot.end);
  return Math.max(aS, bS) < Math.min(aE, bE);
}

function computeDaySchedule(day, { includeSkipped = true } = {}) {
  const items = ARTISTS
    .filter((artist) => state.selections[artist.id] > 0)
    .map((artist) => ({
      artist,
      slot: getSlot(artist),
      priority: state.selections[artist.id],
      skipped: Boolean(state.skipped[artist.id])
    }))
    .filter((item) => item.slot.day === day)
    .filter((item) => includeSkipped || !item.skipped)
    .sort((a, b) => {
      const diff = timeToMinutes(a.slot.start) - timeToMinutes(b.slot.start);
      if (diff !== 0) return diff;
      return b.priority - a.priority;
    });

  // Compute transfers & clashes among active items
  const activeItems = items.filter((item) => !item.skipped);
  const transfers = new Array(items.length).fill(null);
  let totalWalkMinutes = 0;
  let totalPureWalkMinutes = 0;
  let totalBridgeQueueMinutes = 0;
  let bridgeCrossings = 0;
  let totalMeters = 0;
  let clashCount = 0;
  const clashPairs = [];

  // Detect all active clash pairs (sweep-line since activeItems is sorted by start)
  const activeEnds = activeItems.map((it) => timeToMinutes(it.slot.end));
  const activeStarts = activeItems.map((it) => timeToMinutes(it.slot.start));
  for (let i = 0; i < activeItems.length; i += 1) {
    const endI = activeEnds[i];
    for (let j = i + 1; j < activeItems.length; j += 1) {
      if (activeStarts[j] >= endI) break;
      clashCount += 1;
      clashPairs.push([activeItems[i], activeItems[j]]);
    }
  }

  // Consecutive transfers between adjacent active items
  for (let i = 0; i < activeItems.length - 1; i += 1) {
    const curr = activeItems[i];
    const next = activeItems[i + 1];
    const currEnd = timeToMinutes(curr.slot.end);
    const nextStart = timeToMinutes(next.slot.start);
    const gapMinutes = nextStart - currEnd;
    const est = estimateTransfer(curr.slot.stageId, next.slot.stageId, state.pace, state.crowdBuffer, state.bridgeMode);

    let status = 'comfortable';
    let overlapMinutes = 0;
    if (gapMinutes < 0) {
      status = 'clash';
      overlapMinutes = Math.abs(gapMinutes);
    } else if (est.sameStage) {
      status = 'same';
    } else if (gapMinutes < est.minutes) {
      status = 'rush';
    } else if (gapMinutes <= est.minutes + 5) {
      status = 'tight';
    } else {
      status = 'comfortable';
    }

    if (status !== 'clash') {
      totalWalkMinutes += est.minutes;
      totalPureWalkMinutes += est.walkMinutes;
      totalBridgeQueueMinutes += est.bridgeQueueMinutes;
      if (est.crossesBridge) bridgeCrossings += 1;
      totalMeters += est.meters;
    }

    const origIdx = items.indexOf(curr);
    if (origIdx !== -1) {
      transfers[origIdx] = {
        from: curr,
        to: next,
        sameStage: est.sameStage,
        walkMinutes: est.minutes,
        pureWalkMinutes: est.walkMinutes,
        bridgeQueueMinutes: est.bridgeQueueMinutes,
        crossesBridge: est.crossesBridge,
        meters: est.meters,
        gapMinutes,
        overlapMinutes,
        status
      };
    }
  }

  return {
    day,
    label: FESTIVAL_META.dayLabels[day]?.full || `Day ${day}`,
    items,
    activeItems,
    transfers,
    clashPairs,
    stats: {
      totalCount: items.length,
      activeCount: activeItems.length,
      mustCount: activeItems.filter((it) => it.priority === 2).length,
      skippedCount: items.filter((it) => it.skipped).length,
      walkMinutes: totalWalkMinutes,
      pureWalkMinutes: totalPureWalkMinutes,
      bridgeQueueMinutes: totalBridgeQueueMinutes,
      bridgeCrossings,
      meters: totalMeters,
      clashCount
    }
  };
}

function getSelectedClashSet(day) {
  const schedule = computeDaySchedule(day, { includeSkipped: false });
  const ids = new Set();
  schedule.clashPairs.forEach(([a, b]) => {
    ids.add(a.artist.id);
    ids.add(b.artist.id);
  });
  return ids;
}

function cyclePriority(artistId) {
  const current = state.selections[artistId] || 0;
  const next = current === 0 ? 1 : current === 1 ? 2 : 0;
  if (next === 0) {
    delete state.selections[artistId];
    delete state.skipped[artistId];
    showToast('已從團序移除');
  } else {
    state.selections[artistId] = next;
    delete state.skipped[artistId];
    showToast(next === 2 ? '🔥 已標記為必看！' : '✓ 已加入想看清單');
  }
  saveState();
  renderAll();
}

function setPriority(artistId, prio) {
  if (prio === 0) {
    delete state.selections[artistId];
    delete state.skipped[artistId];
  } else {
    state.selections[artistId] = prio;
    delete state.skipped[artistId];
  }
  saveState();
  renderAll();
}

function switchView(viewName) {
  state.activeView = viewName;
  document.querySelectorAll('.view-panel').forEach((panel) => {
    panel.classList.toggle('is-active', panel.id === `view-${viewName}`);
  });
  document.querySelectorAll('.nav-tab, .mobile-tab').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === viewName);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (dirtyViews.has(viewName)) {
    dirtyViews.delete(viewName);
    if (viewName === 'lineup') renderLineupView();
    else if (viewName === 'export') updatePosterPreview();
    else if (viewName === 'schedule') renderScheduleView();
    else if (viewName === 'timetable') renderTimetableView();
  }
}

/* =========================================================
   Renderers
   ========================================================= */

function updateCounts() {
  const total = getSelectedCount();
  const navCount = document.getElementById('nav-selected-count');
  const pillCount = document.getElementById('pill-selected-count');
  const mobileBadge = document.getElementById('mobile-selected-count');
  if (navCount) navCount.textContent = String(total);
  if (pillCount) pillCount.textContent = String(total);
  if (mobileBadge) {
    mobileBadge.textContent = String(total);
    mobileBadge.hidden = total === 0;
  }
}

function renderLineupView() {
  const grid = document.getElementById('artist-grid');
  if (!grid) return;

  const q = state.search.trim().toLowerCase();
  const filtered = ARTISTS.filter((artist) => {
    const slot = getSlot(artist);
    if (state.stageFilter !== 'all' && slot.stageId !== state.stageFilter) return false;
    if (state.waveFilter !== 'all' && String(artist.wave) !== state.waveFilter) return false;

    if (state.categoryFilter === 'day1' && slot.day !== 1) return false;
    if (state.categoryFilter === 'day2' && slot.day !== 2) return false;
    if (state.categoryFilter === 'overseas' && !['JP', 'MN', 'TH', 'KR'].includes(artist.country)) return false;
    if (state.categoryFilter === 'collab' && !artist.isCollab) return false;
    if (state.categoryFilter === 'taiwan' && artist.country !== 'TW') return false;
    if (state.categoryFilter === 'selected' && !(state.selections[artist.id] > 0)) return false;

    if (q) {
      const hay = [
        artist.name,
        artist.enName,
        artist.countryLabel,
        artist.bio,
        ...artist.genres,
        ...artist.tracks,
        STAGE_MAP[slot.stageId]?.name || ''
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const countEl = document.getElementById('lineup-result-count');
  if (countEl) {
    countEl.textContent = `顯示 ${filtered.length} / ${ARTISTS.length} 組演出`;
  }

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>找不到符合條件的表演者</h3>
        <p>試著清除搜尋字詞或切換分類篩選。</p>
        <button type="button" class="btn btn-primary" id="btn-reset-filters">重設所有篩選</button>
      </div>`;
    grid.querySelector('#btn-reset-filters')?.addEventListener('click', () => {
      state.search = '';
      state.categoryFilter = 'all';
      state.stageFilter = 'all';
      state.waveFilter = 'all';
      document.getElementById('search-input').value = '';
      document.getElementById('stage-filter').value = 'all';
      document.getElementById('wave-filter').value = 'all';
      document.querySelectorAll('#category-pills .filter-pill').forEach((p) => {
        p.classList.toggle('is-active', p.dataset.filter === 'all');
      });
      renderLineupView();
    });
    return;
  }

  grid.innerHTML = filtered.map((artist) => {
    const slot = getSlot(artist);
    const stage = STAGE_MAP[slot.stageId];
    const prio = state.selections[artist.id] || 0;
    const cardStateClass = prio === 2 ? 'is-must' : prio === 1 ? 'is-want' : '';
    const pickClass = prio === 2 ? 'is-must' : prio === 1 ? 'is-want' : '';
    const pickLabel = prio === 2 ? '🔥 必看' : prio === 1 ? '✓ 想看' : '＋ 加入';
    const spotifyUrl = getSpotifyArtistUrl(artist.spotifyQueries[0]?.query || artist.name);

    return `
      <article class="artist-card ${cardStateClass}" data-artist-id="${escapeHtml(artist.id)}" tabindex="0" role="button" aria-label="檢視 ${escapeHtml(artist.name)} 詳細介紹">
        <div class="card-top">
          <div class="card-badges">
            <span class="badge badge-stage" style="background:${stage.color}">${escapeHtml(stage.name)}</span>
            <span class="badge badge-country">${escapeHtml(artist.countryLabel)}</span>
            ${artist.isCollab ? '<span class="badge badge-collab">限定共演</span>' : ''}
            <span class="badge badge-wave">W${artist.wave}</span>
          </div>
        </div>
        <div>
          <h3 class="card-name">${escapeHtml(artist.name)}</h3>
          <div class="card-en">${escapeHtml(artist.enName)}</div>
        </div>
        <div class="card-slot">
          <span>Day ${slot.day}</span>
          <span class="tabular">${escapeHtml(slot.start)}–${escapeHtml(slot.end)}</span>
          ${slot.isCustom ? '<span class="is-custom-dot">• 已自訂</span>' : ''}
        </div>
        <p class="card-bio">${escapeHtml(artist.bio)}</p>
        <div class="card-genres">
          ${artist.genres.map((g) => `<span class="genre-chip">${escapeHtml(g)}</span>`).join('')}
        </div>
        <div class="card-footer">
          <a class="spotify-mini" href="${escapeHtml(spotifyUrl)}" target="_blank" rel="noopener noreferrer" data-stop-card="true" title="前往 Spotify 搜尋 ${escapeHtml(artist.name)}">
            ${SPOTIFY_ICON_SVG}
            <span>Spotify</span>
          </a>
          <button type="button" class="pick-btn ${pickClass}" data-pick-id="${escapeHtml(artist.id)}" data-stop-card="true">
            ${pickLabel}
          </button>
        </div>
      </article>
    `;
  }).join('');

  if (!grid.dataset.delegated) {
    grid.dataset.delegated = '1';
    grid.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-pick-id]');
      if (pick) {
        e.stopPropagation();
        cyclePriority(pick.dataset.pickId);
        return;
      }
      if (e.target.closest('[data-stop-card="true"]')) return;
      const card = e.target.closest('.artist-card');
      if (card) openArtistModal(card.dataset.artistId);
    });
    grid.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('.artist-card');
      if (!card) return;
      e.preventDefault();
      openArtistModal(card.dataset.artistId);
    });
  }
}

function renderTimetableView() {
  const container = document.getElementById('timetable-grid');
  if (!container) return;

  const day = state.ttDay;
  document.querySelectorAll('[data-tt-day]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.ttDay) === day);
  });

  const startHour = 13;
  const endHour = 22;
  const startMin = startHour * 60;
  const pxPerMin = 1.45;
  const totalHeight = (endHour - startHour) * 60 * pxPerMin;
  const clashIds = getSelectedClashSet(day);

  const headerHtml = [
    '<div class="tt-corner">時間</div>',
    ...STAGES.map((stage) => `
      <div class="tt-stage-head" style="background:${stage.color}">
        <div class="tt-stage-name">${escapeHtml(stage.name)}</div>
        <div class="tt-stage-zone">${escapeHtml(stage.zone)}</div>
      </div>
    `)
  ].join('');

  let axisLabels = '';
  let gridLines = '';
  for (let h = startHour; h <= endHour; h += 1) {
    const top = (h - startHour) * 60 * pxPerMin;
    if (h < endHour) {
      const labelStyle = h === startHour ? `top:${top + 2}px;transform:none;` : `top:${top}px`;
      axisLabels += `<div class="tt-hour-label" style="${labelStyle}">${String(h).padStart(2, '0')}:00</div>`;
      gridLines += `<div class="tt-gridline" style="top:${top}px"></div>`;
      gridLines += `<div class="tt-gridline is-half" style="top:${top + 30 * pxPerMin}px"></div>`;
    }
  }

  const timeAxisHtml = `<div class="tt-time-axis" style="height:${totalHeight}px">${axisLabels}</div>`;

  const columnsHtml = STAGES.map((stage) => {
    const dayEvents = ARTISTS
      .map((artist) => ({ artist, slot: getSlot(artist) }))
      .filter((item) => item.slot.day === day && item.slot.stageId === stage.id);

    const blocks = dayEvents.map(({ artist, slot }) => {
      const sMin = Math.max(startMin, timeToMinutes(slot.start));
      const eMin = Math.min(endHour * 60, timeToMinutes(slot.end));
      const top = (sMin - startMin) * pxPerMin;
      const height = Math.max(40, (eMin - sMin) * pxPerMin);
      const prio = state.selections[artist.id] || 0;
      const isClash = prio > 0 && !state.skipped[artist.id] && clashIds.has(artist.id);
      const stateCls = `${prio === 2 ? 'is-must' : prio === 1 ? 'is-want' : ''} ${isClash ? 'is-clash' : ''}`.trim();
      const quickIcon = prio === 2 ? '🔥' : prio === 1 ? '✓' : '＋';

      return `
        <div class="tt-event ${stateCls}" style="top:${top}px;height:${height}px;border-left-color:${stage.color}" data-artist-id="${escapeHtml(artist.id)}" title="${escapeHtml(artist.name)}（${escapeHtml(slot.start)}–${escapeHtml(slot.end)}）">
          <div class="tt-event-head">
            <span class="tt-event-name">${escapeHtml(artist.name)}</span>
            <button type="button" class="tt-quick-pick" data-tt-pick="${escapeHtml(artist.id)}" aria-label="切換 ${escapeHtml(artist.name)} 選取狀態">${quickIcon}</button>
          </div>
          <div class="tt-event-time">${escapeHtml(slot.start)}–${escapeHtml(slot.end)}</div>
        </div>
      `;
    }).join('');

    return `<div class="tt-stage-col" style="height:${totalHeight}px">${gridLines}${blocks}</div>`;
  }).join('');

  container.innerHTML = headerHtml + timeAxisHtml + columnsHtml;

  if (!container.dataset.delegated) {
    container.dataset.delegated = '1';
    container.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-tt-pick]');
      if (pick) {
        e.stopPropagation();
        cyclePriority(pick.dataset.ttPick);
        return;
      }
      const ev = e.target.closest('.tt-event');
      if (ev) openArtistModal(ev.dataset.artistId);
    });
  }
}

function renderScheduleView() {
  const day = state.schDay;
  document.querySelectorAll('[data-sch-day]').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.schDay) === day);
  });
  document.querySelectorAll('[data-pace]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.pace === state.pace);
  });
  document.querySelectorAll('[data-bridge-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.bridgeMode === state.bridgeMode);
  });
  const crowdToggle = document.getElementById('toggle-crowd-buffer');
  if (crowdToggle) crowdToggle.checked = state.crowdBuffer;

  const schedule = computeDaySchedule(day, { includeSkipped: true });

  // Restore skipped button visibility
  const restoreBtn = document.getElementById('btn-restore-skipped');
  if (restoreBtn) {
    restoreBtn.hidden = schedule.stats.skippedCount === 0;
  }

  // Stats strip
  const statsEl = document.getElementById('schedule-stats');
  if (statsEl) {
    const bridgeSub = schedule.stats.bridgeCrossings > 0
      ? `含過橋 ${schedule.stats.bridgeCrossings} 次／排隊 ${schedule.stats.bridgeQueueMinutes} 分`
      : '無須過大港橋';
    statsEl.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">安排場次</div>
        <div class="stat-value">${schedule.stats.activeCount}<span class="stat-unit">場</span></div>
      </div>
      <div class="stat-card">
        <div class="stat-label">必看場次</div>
        <div class="stat-value is-accent">${schedule.stats.mustCount}<span class="stat-unit">場</span></div>
      </div>
      <div class="stat-card">
        <div class="stat-label">預估跑場步行</div>
        <div class="stat-value">${schedule.stats.walkMinutes}<span class="stat-unit">分</span></div>
        <div class="stat-sub">${bridgeSub}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">預估總距離</div>
        <div class="stat-value">${(schedule.stats.meters / 1000).toFixed(2)}<span class="stat-unit">km</span></div>
      </div>
      <div class="stat-card">
        <div class="stat-label">衝堂重疊</div>
        <div class="stat-value ${schedule.stats.clashCount > 0 ? 'is-danger' : ''}">${schedule.stats.clashCount}<span class="stat-unit">組</span></div>
      </div>
    `;
  }

  // Timeline list
  const timelineContainer = document.getElementById('timeline-container');
  if (timelineContainer) {
    if (schedule.items.length === 0) {
      timelineContainer.innerHTML = `
        <div class="empty-state">
          <h3>Day ${day} 還沒有安排任何場次</h3>
          <p>先到「陣容總覽」挑選想聽的團，或直接載入範例團序體驗跑場時間估計與路線圖。</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-accent" id="btn-empty-sample">一鍵載入範例團序</button>
            <button type="button" class="btn" id="btn-empty-goto-lineup">前往陣容總覽</button>
          </div>
        </div>
      `;
      timelineContainer.querySelector('#btn-empty-sample')?.addEventListener('click', loadSamplePlan);
      timelineContainer.querySelector('#btn-empty-goto-lineup')?.addEventListener('click', () => switchView('lineup'));
    } else {
      const rows = schedule.items.map((entry, idx) => {
        const stage = STAGE_MAP[entry.slot.stageId];
        const tr = schedule.transfers[idx];
        const spotifyUrl = getSpotifyArtistUrl(entry.artist.spotifyQueries[0]?.query || entry.artist.name);

        let transferHtml = '';
        if (tr) {
          const statusMap = {
            same: { cls: 'is-same', badge: '同舞台', desc: `免移動 · 休息 ${tr.gapMinutes} 分` },
            comfortable: { cls: 'is-comfortable', badge: '充裕', desc: `空檔 ${tr.gapMinutes} 分 · 餘裕 ${tr.gapMinutes - tr.walkMinutes} 分` },
            tight: { cls: 'is-tight', badge: '緊湊', desc: `空檔 ${tr.gapMinutes} 分 · 建議提早離場` },
            rush: { cls: 'is-rush', badge: '趕場警告', desc: `空檔 ${tr.gapMinutes} 分 < 需 ${tr.walkMinutes} 分（差 ${tr.walkMinutes - tr.gapMinutes} 分）` },
            clash: { cls: 'is-clash', badge: '⚡ 衝堂', desc: `時段重疊 ${tr.overlapMinutes} 分鐘，可用抽籤或略過決定` }
          };
          const meta = statusMap[tr.status];
          const fromStage = STAGE_MAP[tr.from.slot.stageId];
          const toStage = STAGE_MAP[tr.to.slot.stageId];
          const bridgeChip = tr.crossesBridge
            ? `<span class="bridge-chip">${tr.bridgeQueueMinutes > 0 ? '🌉 過大港橋／橋王' : '🌉 須過橋（未計排隊）'}</span>`
            : '';
          const routeText = tr.sameStage
            ? `留在 ${escapeHtml(fromStage.name)}`
            : (tr.crossesBridge
              ? `🚶 ${escapeHtml(fromStage.name)} → ${escapeHtml(toStage.name)}｜總計約 ${tr.walkMinutes} 分（步行 ${tr.pureWalkMinutes} 分 + 過橋排隊 ${tr.bridgeQueueMinutes} 分 · ${tr.meters}m）`
              : `🚶 ${escapeHtml(fromStage.name)} → ${escapeHtml(toStage.name)}｜約 ${tr.walkMinutes} 分（${tr.meters}m）`);
          transferHtml = `
            <div class="transfer-row">
              <div class="transfer-rail" aria-hidden="true"></div>
              <div class="transfer-pill ${meta.cls}">
                <span>${routeText}${bridgeChip}</span>
                <span class="transfer-status-badge">${meta.badge} · ${meta.desc}</span>
              </div>
            </div>
          `;
        }

        return `
          <div class="tl-item">
            <div class="tl-time">
              ${escapeHtml(entry.slot.start)}
              <span class="tl-time-end">${escapeHtml(entry.slot.end)}</span>
            </div>
            <article class="tl-card ${entry.skipped ? 'is-skipped' : ''} ${entry.priority === 2 ? 'is-must' : ''}" style="border-left-color:${stage.color}" data-artist-id="${escapeHtml(entry.artist.id)}">
              <div class="tl-card-head">
                <div>
                  <div class="card-badges">
                    <span class="badge badge-stage" style="background:${stage.color}">${escapeHtml(stage.name)} · ${escapeHtml(stage.zone)}</span>
                    ${entry.priority === 2 ? '<span class="badge badge-collab">🔥 必看</span>' : '<span class="badge badge-country">✓ 想看</span>'}
                    ${entry.skipped ? '<span class="badge badge-wave">已略過</span>' : ''}
                  </div>
                  <h3 class="tl-card-title">${escapeHtml(entry.artist.name)}</h3>
                </div>
                <div class="tl-card-actions" data-stop-card="true">
                  <button type="button" class="btn btn-sm" data-toggle-skip="${escapeHtml(entry.artist.id)}">${entry.skipped ? '恢復' : '略過'}</button>
                  <button type="button" class="btn btn-sm btn-ghost" data-remove-id="${escapeHtml(entry.artist.id)}" title="移除場次">移除</button>
                </div>
              </div>
              <div class="tl-card-meta">
                <span>${escapeHtml(entry.artist.countryLabel)}</span>
                <span>${escapeHtml(entry.artist.genres.slice(0, 2).join(' / '))}</span>
                <a class="spotify-mini" href="${escapeHtml(spotifyUrl)}" target="_blank" rel="noopener noreferrer" data-stop-card="true">
                  ${SPOTIFY_ICON_SVG}<span>Spotify</span>
                </a>
              </div>
            </article>
          </div>
          ${transferHtml}
        `;
      }).join('');

      timelineContainer.innerHTML = `<div class="timeline-list">${rows}</div>`;

      if (!timelineContainer.dataset.delegated) {
        timelineContainer.dataset.delegated = '1';
        timelineContainer.addEventListener('click', (e) => {
          const skipBtn = e.target.closest('[data-toggle-skip]');
          if (skipBtn) {
            e.stopPropagation();
            const id = skipBtn.dataset.toggleSkip;
            if (state.skipped[id]) delete state.skipped[id];
            else state.skipped[id] = true;
            saveState();
            dirtyViews.add('export');
            renderScheduleView();
            return;
          }
          const rmBtn = e.target.closest('[data-remove-id]');
          if (rmBtn) {
            e.stopPropagation();
            setPriority(rmBtn.dataset.removeId, 0);
            showToast('已從團序移除');
            return;
          }
          if (e.target.closest('[data-stop-card="true"]')) return;
          const card = e.target.closest('.tl-card');
          if (card) openArtistModal(card.dataset.artistId);
        });
      }
    }
  }

  renderPier2Map(schedule);
}

function renderPier2Map(schedule) {
  const svg = document.getElementById('pier2-map');
  const label = document.getElementById('map-day-label');
  const routeList = document.getElementById('map-route-list');
  if (!svg) return;
  if (label) label.textContent = FESTIVAL_META.dayLabels[schedule.day]?.short || `Day ${schedule.day}`;

  // Coastline, harbor water, Third Basin waterway & 3 zones
  const baseMap = `
    <defs>
      <marker id="route-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#FF4D00"></path>
      </marker>
    </defs>
    <!-- Harbor water at bottom + Third Basin vertical channel -->
    <path d="M 0 212 Q 160 202 298 208 L 298 42 L 336 42 L 336 210 Q 580 202 820 208 L 820 260 L 0 260 Z" fill="#BBD7F8" />
    <path d="M 0 226 Q 210 216 420 228 T 820 222" stroke="#0057D9" stroke-width="1.8" fill="none" stroke-dasharray="6 6" opacity="0.65" />
    <text x="317" y="34" text-anchor="middle" font-size="10" font-weight="800" fill="#0044A8">第三船渠</text>
    <text x="410" y="247" text-anchor="middle" font-size="12" font-weight="800" fill="#0044A8" letter-spacing="4">高雄港灣 KAOHSIUNG HARBOR</text>

    <!-- Zone blocks -->
    <rect x="28" y="42" width="268" height="162" rx="12" fill="#E5E5DF" stroke="#111418" stroke-width="1.2" stroke-dasharray="5 4" />
    <text x="162" y="62" text-anchor="middle" font-size="12" font-weight="800" fill="#111418">蓬萊倉庫區（輕軌 C13）</text>

    <rect x="338" y="42" width="258" height="162" rx="12" fill="#E5E5DF" stroke="#111418" stroke-width="1.2" stroke-dasharray="5 4" />
    <text x="467" y="62" text-anchor="middle" font-size="12" font-weight="800" fill="#111418">大勇／大義區（輕軌 C12）</text>

    <rect x="620" y="42" width="172" height="162" rx="12" fill="#DFE6EE" stroke="#111418" stroke-width="1.2" stroke-dasharray="5 4" />
    <text x="706" y="62" text-anchor="middle" font-size="12" font-weight="800" fill="#111418">高流灣區（C11）</text>

    <!-- Walking promenade spine -->
    <line x1="80" y1="145" x2="760" y2="145" stroke="#CFCFC6" stroke-width="8" stroke-linecap="round" />

    <!-- Great Harbor Bridge / Qiaowang pontoon bridge deck -->
    <rect x="292" y="135" width="50" height="20" rx="4" fill="#FFD200" stroke="#111418" stroke-width="2" />
    <line x1="292" y1="145" x2="342" y2="145" stroke="#FF4D00" stroke-width="2.5" stroke-dasharray="5 4" />
    <text x="317" y="128" text-anchor="middle" font-size="10" font-weight="900" fill="#111418">大港橋</text>
    <text x="317" y="170" text-anchor="middle" font-size="10" font-weight="900" fill="#D93E00">橋王浮橋</text>
  `;

  // Route lines connecting consecutive active sets
  const active = schedule.activeItems;
  let routePaths = '';
  for (let i = 0; i < active.length - 1; i += 1) {
    const a = STAGE_MAP[active[i].slot.stageId];
    const b = STAGE_MAP[active[i + 1].slot.stageId];
    if (!a || !b || a.id === b.id) continue;
    routePaths += `<line x1="${a.coords.x}" y1="${a.coords.y}" x2="${b.coords.x}" y2="${b.coords.y}" stroke="#FF4D00" stroke-width="3.2" stroke-dasharray="7 5" opacity="0.92" marker-end="url(#route-arrow)" />`;
  }

  // Stage visit order tags
  const visitOrders = {};
  active.forEach((item, idx) => {
    if (!visitOrders[item.slot.stageId]) visitOrders[item.slot.stageId] = [];
    visitOrders[item.slot.stageId].push(idx + 1);
  });

  const stagePins = STAGES.map((stage) => {
    const orders = visitOrders[stage.id] || [];
    const activePin = orders.length > 0;
    const badgeText = orders.join(',');
    return `
      <g>
        <circle cx="${stage.coords.x}" cy="${stage.coords.y}" r="${activePin ? 14 : 10}" fill="${stage.color}" stroke="#FFFFFF" stroke-width="${activePin ? 3 : 2}" />
        <text x="${stage.coords.x}" y="${stage.coords.y + 4}" text-anchor="middle" font-size="${orders.length > 2 ? 8 : 10}" font-weight="800" fill="#FFFFFF">${activePin ? badgeText : ''}</text>
        <text x="${stage.coords.x}" y="${stage.coords.y + 28}" text-anchor="middle" font-size="12" font-weight="800" fill="#111418">${escapeHtml(stage.name)}</text>
      </g>
    `;
  }).join('');

  svg.innerHTML = baseMap + routePaths + stagePins;

  if (routeList) {
    if (active.length === 0) {
      routeList.innerHTML = '<span>加入演出場次後，這裡將標示移動順序與各段步行估算。</span>';
    } else {
      routeList.innerHTML = active.slice(0, 8).map((item, idx) => {
        const st = STAGE_MAP[item.slot.stageId];
        return `
          <div class="route-step">
            <span><strong>${idx + 1}.</strong> ${escapeHtml(item.slot.start)} ${escapeHtml(item.artist.name)}</span>
            <span style="color:${st.color};font-weight:700;">${escapeHtml(st.name)}</span>
          </div>
        `;
      }).join('') + (active.length > 8 ? `<div class="route-step"><span>…其餘 ${active.length - 8} 場請見左側時間軸</span></div>` : '');
    }
  }
}

function getExportDaysData() {
  const modes = state.exportDay === 'both' ? [1, 2] : [Number(state.exportDay)];
  return modes.map((day) => computeDaySchedule(day, { includeSkipped: !state.exportHideSkipped }));
}

function updatePosterPreview() {
  if (posterRafId) return;
  posterRafId = requestAnimationFrame(async () => {
    posterRafId = 0;
    const canvas = document.getElementById('poster-canvas');
    if (!canvas) return;
    const { renderSchedulePoster } = await loadCanvasExport();
    const daysData = getExportDaysData();
    renderSchedulePoster(canvas, {
      format: state.exportFormat,
      dayMode: state.exportDay,
      theme: state.exportTheme,
      customTitle: state.exportTitle,
      showWalk: state.exportShowWalk,
      showMust: state.exportShowMust,
      pace: state.pace,
      bridgeMode: state.bridgeMode,
      daysData
    });

    const sizeNote = document.getElementById('canvas-size-note');
    if (sizeNote) {
      sizeNote.textContent = state.exportFormat === 'story'
        ? '解析度 1080 × 1920 px（IG 限動比例 9:16）'
        : '解析度 1080 × 1350 px（貼文海報比例 4:5）';
    }
  });
}

function renderAll() {
  dirtyViews.add('lineup');
  dirtyViews.add('timetable');
  dirtyViews.add('schedule');
  dirtyViews.add('export');
  updateCounts();
  const v = state.activeView;
  dirtyViews.delete(v);
  if (v === 'lineup') renderLineupView();
  else if (v === 'timetable') renderTimetableView();
  else if (v === 'schedule') renderScheduleView();
  else if (v === 'export') updatePosterPreview();
}

/* =========================================================
   Modals (Artist Detail & Clash Lottery)
   ========================================================= */

function openArtistModal(artistId) {
  const artist = ARTIST_MAP.get(artistId);
  if (!artist) return;
  currentModalArtistId = artistId;

  const slot = getSlot(artist);
  const stage = STAGE_MAP[slot.stageId];
  const prio = state.selections[artist.id] || 0;

  document.getElementById('modal-badges').innerHTML = `
    <span class="badge badge-stage" style="background:${stage.color}">${escapeHtml(stage.name)} · ${escapeHtml(stage.zone)}</span>
    <span class="badge badge-country">${escapeHtml(artist.countryLabel)}</span>
    ${artist.isCollab ? '<span class="badge badge-collab">限定共演</span>' : ''}
    <span class="badge badge-wave">第 ${artist.wave} 波公布</span>
    <span class="badge badge-country tabular">Day ${slot.day} ${escapeHtml(slot.start)}–${escapeHtml(slot.end)}</span>
  `;
  document.getElementById('modal-artist-name').textContent = artist.name;
  document.getElementById('modal-artist-en').textContent = `${artist.enName} · ${artist.genres.join(' / ')}`;

  const spotifyButtons = artist.spotifyQueries.map((sq) => `
    <a class="btn btn-spotify" href="${escapeHtml(getSpotifyArtistUrl(sq.query))}" target="_blank" rel="noopener noreferrer">
      ${SPOTIFY_ICON_SVG}
      <span>Spotify：${escapeHtml(sq.label)}</span>
    </a>
  `).join('');

  const trackRows = artist.tracks.map((track) => {
    const primaryQuery = artist.spotifyQueries[0]?.label || artist.name;
    return `
      <a class="track-link" href="${escapeHtml(getSpotifyTrackUrl(primaryQuery, track))}" target="_blank" rel="noopener noreferrer">
        <span>♪ ${escapeHtml(track)}</span>
        <span>在 Spotify 搜尋 ↗</span>
      </a>
    `;
  }).join('');

  const stageOptions = STAGES.map((st) => `
    <option value="${st.id}" ${slot.stageId === st.id ? 'selected' : ''}>${escapeHtml(st.name)}（${escapeHtml(st.zone)}）</option>
  `).join('');

  const body = document.getElementById('modal-artist-body');
  body.innerHTML = `
    <div>
      <div class="modal-section-label">加入我的團序</div>
      <div class="priority-switch">
        <button type="button" class="prio-opt ${prio === 0 ? 'is-active-none' : ''}" data-modal-prio="0">未選取</button>
        <button type="button" class="prio-opt ${prio === 1 ? 'is-active-want' : ''}" data-modal-prio="1">✓ 想看</button>
        <button type="button" class="prio-opt ${prio === 2 ? 'is-active-must' : ''}" data-modal-prio="2">🔥 必看</button>
      </div>
    </div>

    <div>
      <div class="modal-section-label">歌手／樂團介紹</div>
      <p class="modal-bio">${escapeHtml(artist.bio)}</p>
    </div>

    <div>
      <div class="modal-section-label">前往 Spotify 與相關頁面</div>
      <div class="link-cluster">
        ${spotifyButtons}
        <a class="btn" href="${escapeHtml(getYouTubeSearchUrl(artist.youtubeQuery))}" target="_blank" rel="noopener noreferrer">YouTube Live ↗</a>
        <a class="btn" href="${escapeHtml(FESTIVAL_META.officialSpotifySearch)}" target="_blank" rel="noopener noreferrer">大港歌單 ↗</a>
        <a class="btn" href="${escapeHtml(FESTIVAL_META.officialArtistsUrl)}" target="_blank" rel="noopener noreferrer">大港官網 ↗</a>
      </div>
    </div>

    <div>
      <div class="modal-section-label">必聽代表作（點擊於 Spotify 搜尋）</div>
      <div class="track-list">${trackRows}</div>
    </div>

    <details class="slot-editor" ${slot.isCustom ? 'open' : ''}>
      <summary>⚙️ 自訂模擬日期／舞台／時段 ${slot.isCustom ? '（目前使用自訂時段）' : ''}</summary>
      <form id="slot-edit-form">
        <div class="slot-form-grid">
          <label>
            演出日期
            <select name="day" class="select">
              <option value="1" ${slot.day === 1 ? 'selected' : ''}>Day 1 · 3/20（六）</option>
              <option value="2" ${slot.day === 2 ? 'selected' : ''}>Day 2 · 3/21（日）</option>
            </select>
          </label>
          <label>
            演出舞台
            <select name="stageId" class="select">${stageOptions}</select>
          </label>
          <label>
            開始時間
            <input name="start" type="time" class="input tabular" value="${escapeHtml(slot.start)}" required />
          </label>
          <label>
            結束時間
            <input name="end" type="time" class="input tabular" value="${escapeHtml(slot.end)}" required />
          </label>
        </div>
        <div class="slot-form-actions">
          <button type="submit" class="btn btn-sm btn-primary">儲存時段</button>
          ${slot.isCustom ? '<button type="button" class="btn btn-sm" id="btn-reset-single-slot">還原預設</button>' : ''}
        </div>
      </form>
    </details>
  `;

  body.querySelectorAll('[data-modal-prio]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Number(btn.dataset.modalPrio);
      setPriority(artist.id, next);
      openArtistModal(artist.id);
      showToast(next === 2 ? '🔥 已標記為必看！' : next === 1 ? '✓ 已加入想看清單' : '已從團序移除');
    });
  });

  body.querySelector('#slot-edit-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const start = String(fd.get('start'));
    const end = String(fd.get('end'));
    if (timeToMinutes(end) <= timeToMinutes(start)) {
      showToast('結束時間必須晚於開始時間');
      return;
    }
    state.customSlots[artist.id] = {
      day: Number(fd.get('day')),
      stageId: String(fd.get('stageId')),
      start,
      end
    };
    saveState();
    renderAll();
    openArtistModal(artist.id);
    showToast('已更新自訂時段並重算跑場時間');
  });

  body.querySelector('#btn-reset-single-slot')?.addEventListener('click', () => {
    delete state.customSlots[artist.id];
    saveState();
    renderAll();
    openArtistModal(artist.id);
    showToast('已還原預設模擬時段');
  });

  document.getElementById('artist-modal').classList.add('is-open');
}

function closeArtistModal() {
  currentModalArtistId = null;
  document.getElementById('artist-modal').classList.remove('is-open');
}

function openLotteryModal() {
  const schedule = computeDaySchedule(state.schDay, { includeSkipped: false });
  const body = document.getElementById('lottery-body');
  if (schedule.clashPairs.length === 0) {
    body.innerHTML = `
      <div class="lottery-stage">
        <div class="lottery-winner" style="color:var(--success)">目前沒有衝堂！</div>
        <div class="lottery-meta">Day ${state.schDay} 所有已選場次都沒有時段重疊，放心去跑場吧！</div>
      </div>
    `;
    document.getElementById('lottery-modal').classList.add('is-open');
    return;
  }

  const pair = schedule.clashPairs[0];
  const [a, b] = pair;
  body.innerHTML = `
    <div class="lottery-stage">
      <div class="lottery-pair">撞團組別（Day ${state.schDay} 共 ${schedule.clashPairs.length} 組衝堂）</div>
      <div style="font-weight:700;font-size:14px;margin-bottom:12px;">
        ${escapeHtml(a.artist.name)}（${escapeHtml(a.slot.start)}） VS ${escapeHtml(b.artist.name)}（${escapeHtml(b.slot.start)}）
      </div>
      <div class="lottery-winner" id="lottery-result">準備開抽…</div>
      <div class="lottery-meta" id="lottery-meta">抽中者將保留在團序，另一組標記為「略過」。</div>
    </div>
    <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
      <button type="button" class="btn btn-accent" id="btn-spin-lottery">🎲 開始抽籤</button>
      <button type="button" class="btn" id="btn-apply-lottery" hidden>套用結果</button>
    </div>
  `;

  let winner = null;
  let loser = null;
  const resultEl = body.querySelector('#lottery-result');
  const spinBtn = body.querySelector('#btn-spin-lottery');
  const applyBtn = body.querySelector('#btn-apply-lottery');

  spinBtn.addEventListener('click', () => {
    spinBtn.disabled = true;
    applyBtn.hidden = true;
    let ticks = 0;
    const timer = setInterval(() => {
      const pick = ticks % 2 === 0 ? a : b;
      resultEl.textContent = pick.artist.name;
      ticks += 1;
      if (ticks > 14) {
        clearInterval(timer);
        const winA = Math.random() < 0.5;
        winner = winA ? a : b;
        loser = winA ? b : a;
        resultEl.textContent = `🎉 ${winner.artist.name}`;
        spinBtn.disabled = false;
        spinBtn.textContent = '重抽一次';
        applyBtn.hidden = false;
      }
    }, 75);
  });

  applyBtn.addEventListener('click', () => {
    if (!loser) return;
    state.skipped[loser.artist.id] = true;
    saveState();
    renderScheduleView();
    document.getElementById('lottery-modal').classList.remove('is-open');
    showToast(`保留「${winner.artist.name}」，已略過「${loser.artist.name}」`);
  });

  document.getElementById('lottery-modal').classList.add('is-open');
}

/* =========================================================
   Actions: Sample Plan, Smart Schedule, JSON Export/Import
   ========================================================= */

function loadSamplePlan() {
  state.selections = { ...SAMPLE_PLAN };
  state.skipped = {};
  saveState();
  renderAll();
  showToast('已載入雙日範例團序（共 23 場，含衝堂與跑場路線）！');
}

function runSmartSchedule() {
  const day = state.schDay;
  // Clear previous skips on this day first
  ARTISTS.forEach((artist) => {
    if (getSlot(artist).day === day) delete state.skipped[artist.id];
  });

  const candidates = ARTISTS
    .filter((artist) => state.selections[artist.id] > 0)
    .map((artist) => ({
      artist,
      slot: getSlot(artist),
      priority: state.selections[artist.id]
    }))
    .filter((it) => it.slot.day === day)
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return timeToMinutes(a.slot.start) - timeToMinutes(b.slot.start);
    });

  const accepted = [];
  let skippedCount = 0;

  candidates.forEach((cand) => {
    const conflicts = accepted.some((acc) => isOverlapping(acc.slot, cand.slot));
    if (conflicts) {
      state.skipped[cand.artist.id] = true;
      skippedCount += 1;
    } else {
      accepted.push(cand);
    }
  });

  saveState();
  renderAll();
  showToast(
    skippedCount > 0
      ? `智慧排程完成！優先保留 ${accepted.length} 場，略過 ${skippedCount} 場重疊演出`
      : '目前團序已無衝堂，不須調整！'
  );
}

function exportJson() {
  const payload = {
    festival: FESTIVAL_META.title,
    exportedAt: new Date().toISOString(),
    selections: state.selections,
    skipped: state.skipped,
    customSlots: state.customSlots
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'megaport-2027-plan.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('已匯出團序與自訂時段 JSON');
}

function importJson(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result));
      if (data.selections && typeof data.selections === 'object') {
        state.selections = data.selections;
      }
      if (data.skipped && typeof data.skipped === 'object') {
        state.skipped = data.skipped;
      }
      if (data.customSlots && typeof data.customSlots === 'object') {
        state.customSlots = data.customSlots;
      }
      // Support flat array of official slot overrides [{ id, day, stageId, start, end }]
      if (Array.isArray(data.slots)) {
        data.slots.forEach((entry) => {
          if (entry.id && STAGE_MAP[entry.stageId] && (entry.day === 1 || entry.day === 2)) {
            state.customSlots[entry.id] = {
              day: entry.day,
              stageId: entry.stageId,
              start: entry.start,
              end: entry.end
            };
          }
        });
      }
      saveState();
      renderAll();
      showToast('已成功匯入 JSON 設定');
    } catch {
      showToast('匯入失敗：JSON 格式不正確');
    }
  };
  reader.readAsText(file);
}

/* =========================================================
   Initialization & Event Wiring
   ========================================================= */

function initControls() {
  // Populate stage dropdown
  const stageSelect = document.getElementById('stage-filter');
  if (stageSelect) {
    STAGES.forEach((stage) => {
      const opt = document.createElement('option');
      opt.value = stage.id;
      opt.textContent = `${stage.name}（${stage.zone}）`;
      stageSelect.appendChild(opt);
    });
    stageSelect.addEventListener('change', (e) => {
      state.stageFilter = e.target.value;
      renderLineupView();
    });
  }

  document.getElementById('wave-filter')?.addEventListener('change', (e) => {
    state.waveFilter = e.target.value;
    renderLineupView();
  });

  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('compositionstart', () => { isSearchingIME = true; });
    searchInput.addEventListener('compositionend', (e) => {
      isSearchingIME = false;
      state.search = e.target.value;
      renderLineupView();
    });
    searchInput.addEventListener('input', (e) => {
      if (isSearchingIME) return;
      state.search = e.target.value;
      renderLineupView();
    });
  }

  document.querySelectorAll('#category-pills .filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      state.categoryFilter = pill.dataset.filter;
      document.querySelectorAll('#category-pills .filter-pill').forEach((p) => {
        p.classList.toggle('is-active', p === pill);
      });
      renderLineupView();
    });
  });

  // Navigation tabs
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  document.querySelectorAll('[data-jump-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jumpView));
  });

  // Top notice actions
  document.getElementById('btn-load-sample-top')?.addEventListener('click', loadSamplePlan);
  document.getElementById('btn-clear-all-top')?.addEventListener('click', () => {
    if (getSelectedCount() === 0) {
      showToast('目前沒有已選取的場次');
      return;
    }
    state.selections = {};
    state.skipped = {};
    saveState();
    renderAll();
    showToast('已清空所有已選場次');
  });

  // Timetable day switcher
  document.querySelectorAll('[data-tt-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.ttDay = Number(btn.dataset.ttDay);
      renderTimetableView();
    });
  });

  // Schedule controls
  document.querySelectorAll('[data-sch-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.schDay = Number(btn.dataset.schDay);
      renderScheduleView();
    });
  });

  document.querySelectorAll('[data-pace]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.pace = btn.dataset.pace;
      saveState();
      renderScheduleView();
      if (state.activeView === 'export') updatePosterPreview();
    });
  });

  document.querySelectorAll('[data-bridge-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.bridgeMode = btn.dataset.bridgeMode;
      saveState();
      renderScheduleView();
      if (state.activeView === 'export') updatePosterPreview();
    });
  });

  document.getElementById('toggle-crowd-buffer')?.addEventListener('change', (e) => {
    state.crowdBuffer = e.target.checked;
    saveState();
    renderScheduleView();
    if (state.activeView === 'export') updatePosterPreview();
  });

  document.getElementById('btn-smart-schedule')?.addEventListener('click', runSmartSchedule);
  document.getElementById('btn-restore-skipped')?.addEventListener('click', () => {
    ARTISTS.forEach((a) => {
      if (getSlot(a).day === state.schDay) delete state.skipped[a.id];
    });
    saveState();
    renderScheduleView();
    showToast('已復原當日所有略過的場次');
  });
  document.getElementById('btn-lottery')?.addEventListener('click', openLotteryModal);

  // Export panel sync
  document.querySelectorAll('[data-export-format]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.exportFormat === state.exportFormat);
    btn.addEventListener('click', () => {
      state.exportFormat = btn.dataset.exportFormat;
      document.querySelectorAll('[data-export-format]').forEach((b) => b.classList.toggle('is-active', b === btn));
      saveState();
      updatePosterPreview();
    });
  });

  document.querySelectorAll('[data-export-day]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.exportDay === state.exportDay);
    btn.addEventListener('click', () => {
      state.exportDay = btn.dataset.exportDay;
      document.querySelectorAll('[data-export-day]').forEach((b) => b.classList.toggle('is-active', b === btn));
      saveState();
      updatePosterPreview();
    });
  });

  document.querySelectorAll('[data-export-theme]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.exportTheme === state.exportTheme);
    btn.addEventListener('click', () => {
      state.exportTheme = btn.dataset.exportTheme;
      document.querySelectorAll('[data-export-theme]').forEach((b) => b.classList.toggle('is-active', b === btn));
      saveState();
      updatePosterPreview();
    });
  });

  const titleInput = document.getElementById('export-title-input');
  if (titleInput) {
    titleInput.value = state.exportTitle;
    titleInput.addEventListener('input', (e) => {
      state.exportTitle = e.target.value;
      saveState();
      updatePosterPreview();
    });
  }

  const walkCheck = document.getElementById('export-show-walk');
  if (walkCheck) {
    walkCheck.checked = state.exportShowWalk;
    walkCheck.addEventListener('change', (e) => {
      state.exportShowWalk = e.target.checked;
      saveState();
      updatePosterPreview();
    });
  }

  const mustCheck = document.getElementById('export-show-must');
  if (mustCheck) {
    mustCheck.checked = state.exportShowMust;
    mustCheck.addEventListener('change', (e) => {
      state.exportShowMust = e.target.checked;
      saveState();
      updatePosterPreview();
    });
  }

  const skipCheck = document.getElementById('export-hide-skipped');
  if (skipCheck) {
    skipCheck.checked = state.exportHideSkipped;
    skipCheck.addEventListener('change', (e) => {
      state.exportHideSkipped = e.target.checked;
      saveState();
      updatePosterPreview();
    });
  }

  document.getElementById('btn-download-png')?.addEventListener('click', async () => {
    const canvas = document.getElementById('poster-canvas');
    if (!canvas) return;
    const { renderSchedulePoster, downloadCanvasPng } = await loadCanvasExport();
    renderSchedulePoster(canvas, {
      format: state.exportFormat,
      dayMode: state.exportDay,
      theme: state.exportTheme,
      customTitle: state.exportTitle,
      showWalk: state.exportShowWalk,
      showMust: state.exportShowMust,
      pace: state.pace,
      bridgeMode: state.bridgeMode,
      daysData: getExportDaysData()
    });
    const suffix = state.exportDay === 'both' ? 'both' : `day${state.exportDay}`;
    downloadCanvasPng(canvas, `megaport-2027-${suffix}-${state.exportFormat}.png`);
    showToast('已下載高清團序圖 PNG！');
  });

  document.getElementById('btn-copy-text')?.addEventListener('click', async () => {
    const { generateTextSchedule } = await loadCanvasExport();
    const text = generateTextSchedule({
      customTitle: state.exportTitle,
      daysData: getExportDaysData(),
      pace: state.pace,
      bridgeMode: state.bridgeMode
    });
    try {
      await navigator.clipboard.writeText(text);
      showToast('已複製純文字團序到剪貼簿！');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('已複製純文字團序到剪貼簿！');
    }
  });

  document.getElementById('btn-export-json')?.addEventListener('click', exportJson);
  document.getElementById('input-import-json')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) importJson(file);
    e.target.value = '';
  });
  document.getElementById('btn-reset-slots')?.addEventListener('click', () => {
    state.customSlots = {};
    saveState();
    renderAll();
    showToast('已還原所有預設模擬時段');
  });

  // Modal close handlers
  document.getElementById('btn-close-artist-modal')?.addEventListener('click', closeArtistModal);
  document.getElementById('artist-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'artist-modal') closeArtistModal();
  });
  document.getElementById('btn-close-lottery-modal')?.addEventListener('click', () => {
    document.getElementById('lottery-modal').classList.remove('is-open');
  });
  document.getElementById('lottery-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'lottery-modal') {
      document.getElementById('lottery-modal').classList.remove('is-open');
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeArtistModal();
      document.getElementById('lottery-modal')?.classList.remove('is-open');
    }
  });
}

// Boot
initControls();
renderAll();
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => {
    if (state.activeView === 'export') updatePosterPreview();
  });
}
