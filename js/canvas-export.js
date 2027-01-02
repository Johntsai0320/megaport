/**
 * 2027 大港開唱 — HTML5 Canvas 團序海報產生器與文字匯出模組
 * 支援 3 套大港配色主題（大港烈橘 / 大港海藍 / 港夜橘黑）
 * 零外部依賴、無 CORS 問題，直接繪製高清 PNG
 */

import { FESTIVAL_META } from '../data/artists.js';
import { STAGE_MAP, PACE_OPTIONS, BRIDGE_MODES } from '../data/stages.js';

const THEMES = {
  megaport: {
    bg: '#ECECE7',
    bgAlt: '#DFDFD7',
    surface: '#FFFFFF',
    headerInk: '#111418',
    headerMuted: '#3D454D',
    headerEyebrow: '#FF4D00',
    footerInk: '#111418',
    footerMuted: '#4E565E',
    footerBorder: '#111418',
    topBar: '#FF4D00',
    bottomBar: '#111418',
    ink: '#111418',
    muted: '#3D454D',
    subtle: '#66707A',
    accent: '#FF4D00',
    day1HeaderBg: '#111418',
    day1HeaderInk: '#FFD200',
    day2HeaderBg: '#FF4D00',
    day2HeaderInk: '#FFFFFF',
    border: '#1E242B',
    wave: '#FF4D00',
    clash: '#D92323',
    walkBg: '#E6F5EE',
    walkInk: '#0E7C4B',
    tightBg: '#FFF6CC',
    tightInk: '#111418',
    rushBg: '#FDEAEA',
    rushInk: '#D92323',
    emptyText: '#111418',
    emptySub: '#4E565E'
  },
  ocean: {
    bg: '#0047B3',
    bgAlt: '#003B94',
    surface: '#FFFFFF',
    headerInk: '#FFFFFF',
    headerMuted: '#D6E5FF',
    headerEyebrow: '#FFD200',
    footerInk: '#FFFFFF',
    footerMuted: '#D6E5FF',
    footerBorder: 'rgba(255, 255, 255, 0.45)',
    topBar: '#FFD200',
    bottomBar: '#111418',
    ink: '#111418',
    muted: '#3D454D',
    subtle: '#66707A',
    accent: '#FF4D00',
    day1HeaderBg: '#111418',
    day1HeaderInk: '#FFFFFF',
    day2HeaderBg: '#FFD200',
    day2HeaderInk: '#111418',
    border: '#111418',
    wave: '#FFD200',
    clash: '#D92323',
    walkBg: '#E6F5EE',
    walkInk: '#0E7C4B',
    tightBg: '#FFF6CC',
    tightInk: '#111418',
    rushBg: '#FDEAEA',
    rushInk: '#D92323',
    emptyText: '#111418',
    emptySub: '#4E565E'
  },
  night: {
    bg: '#111418',
    bgAlt: '#1B2028',
    surface: '#1A2027',
    headerInk: '#FFFFFF',
    headerMuted: '#B8C0C8',
    headerEyebrow: '#FF5500',
    footerInk: '#F4F4F0',
    footerMuted: '#9AA3AC',
    footerBorder: '#343C46',
    topBar: '#FF5500',
    bottomBar: '#FFD200',
    ink: '#F4F4F0',
    muted: '#AEB6BF',
    subtle: '#7D8790',
    accent: '#FF5500',
    day1HeaderBg: '#252D37',
    day1HeaderInk: '#FFD200',
    day2HeaderBg: '#FF5500',
    day2HeaderInk: '#FFFFFF',
    border: '#343C46',
    wave: '#FFD200',
    clash: '#E53935',
    walkBg: '#102C22',
    walkInk: '#6EE7B7',
    tightBg: '#3B3009',
    tightInk: '#FFD200',
    rushBg: '#3E1718',
    rushInk: '#FCA5A5',
    emptyText: '#F4F4F0',
    emptySub: '#AEB6BF'
  }
};

function drawRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawWaveDivider(ctx, x, y, width, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  const seg = 28;
  ctx.moveTo(x, y);
  for (let px = 0; px < width; px += seg) {
    const idx = Math.round(px / seg);
    const dir = idx % 2 === 0 ? 1 : -1;
    const endX = Math.min(width, px + seg);
    const cpX = x + (px + endX) * 0.5;
    const cpY = y + dir * 7.85;
    ctx.quadraticCurveTo(cpX, cpY, x + endX, y);
  }
  ctx.stroke();
  ctx.restore();
}

function truncateText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 1;
  let hi = text.length - 1;
  let best = 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return `${text.slice(0, best)}…`;
}

/**
 * 繪製團序海報至指定的 canvas 元素
 */
export function renderSchedulePoster(canvas, config) {
  if (!canvas) return;
  const {
    format = 'story',
    dayMode = '1',
    theme: themeKey = 'megaport',
    customTitle = '我的大港必衝團序',
    showWalk = true,
    showMust = true,
    pace = 'normal',
    daysData = []
  } = config;

  const width = 1080;
  const height = format === 'story' ? 1920 : 1350;
  const ctx = canvas.getContext('2d');
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  } else {
    ctx.clearRect(0, 0, width, height);
  }
  const theme = THEMES[themeKey] || THEMES.megaport;
  const fontFamily = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  const monoFamily = '"JetBrains Mono", ui-monospace, monospace';

  // Background fill
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  // Top & Bottom Megaport bands
  ctx.fillStyle = theme.topBar;
  ctx.fillRect(0, 0, width, 18);

  const padX = 64;
  const contentW = width - padX * 2;
  let cursorY = format === 'story' ? 92 : 66;

  // Eyebrow
  ctx.fillStyle = theme.headerEyebrow;
  ctx.font = `700 22px "Space Grotesk", ${fontFamily}`;
  ctx.textBaseline = 'top';
  ctx.fillText('MEGAPORT FESTIVAL 2027  ·  KAOHSIUNG PIER-2', padX, cursorY);
  cursorY += 38;

  // Main title
  ctx.fillStyle = theme.headerInk;
  const titleText = (customTitle || '我的大港必衝團序').trim();
  ctx.font = `900 ${format === 'story' ? 62 : 52}px ${fontFamily}`;
  ctx.fillText(truncateText(ctx, titleText, contentW), padX, cursorY);
  cursorY += format === 'story' ? 84 : 70;

  // Subtitle
  const dateText = dayMode === 'both'
    ? '2027/03/20 (六) – 03/21 (日)｜雙日跑場總表'
    : FESTIVAL_META.dayLabels[Number(dayMode)]?.full || FESTIVAL_META.dates;
  ctx.fillStyle = theme.headerMuted;
  ctx.font = `600 24px ${fontFamily}`;
  ctx.fillText(`${dateText}  ·  ${FESTIVAL_META.venue}`, padX, cursorY);
  cursorY += 46;

  drawWaveDivider(ctx, padX, cursorY, contentW, theme.wave);
  cursorY += 34;

  // Footer reservation
  const footerH = format === 'story' ? 148 : 124;
  const availH = height - cursorY - footerH;

  const totalSets = daysData.reduce((acc, d) => acc + d.items.length, 0);
  const totalTransfers = showWalk
    ? daysData.reduce((acc, d) => acc + d.transfers.filter(Boolean).length, 0)
    : 0;
  const totalHeaders = daysData.length > 1 ? daysData.length : 0;

  if (totalSets === 0) {
    drawRoundRect(ctx, padX, cursorY + 40, contentW, 240, 16);
    ctx.fillStyle = theme.surface;
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = theme.emptyText;
    ctx.font = `700 32px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText('尚未選擇任何演出場次', width / 2, cursorY + 115);
    ctx.fillStyle = theme.emptySub;
    ctx.font = `500 22px ${fontFamily}`;
    ctx.fillText('回到「陣容總覽」挑選想看的團，即可自動產生高清海報', width / 2, cursorY + 170);
    ctx.textAlign = 'left';
  } else {
    const columns = dayMode === 'both' && totalSets > 10 ? 2 : 1;
    if (columns === 2) {
      const colGap = 32;
      const colW = (contentW - colGap) / 2;
      daysData.slice(0, 2).forEach((dayBlock, colIdx) => {
        const colX = padX + colIdx * (colW + colGap);
        let y = cursorY;

        drawRoundRect(ctx, colX, y, colW, 50, 10);
        ctx.fillStyle = colIdx === 0 ? theme.day1HeaderBg : theme.day2HeaderBg;
        ctx.fill();
        ctx.fillStyle = colIdx === 0 ? theme.day1HeaderInk : theme.day2HeaderInk;
        ctx.font = `800 22px ${fontFamily}`;
        ctx.fillText(dayBlock.label, colX + 18, y + 13);
        y += 62;

        const items = dayBlock.items;
        const transfers = dayBlock.transfers;
        const count = Math.max(items.length, 1);
        const colAvail = availH - 76; // 62px header + 14px safety margin above footer
        const hasWalk = showWalk && items.length > 1;
        const walkRatio = hasWalk ? 0.34 : 0;
        const gapRatio = count > 1 ? 0.1 : 0;
        const totalUnits = count + (count - 1) * (walkRatio + gapRatio);
        const rawUnit = colAvail / Math.max(totalUnits, 1);

        // Scale down cleanly without forcing a minimum that would overflow colAvail
        let cardH = Math.min(104, rawUnit);
        let walkH = hasWalk ? Math.min(30, rawUnit * walkRatio) : 0;
        let gapH = count > 1 ? Math.min(10, rawUnit * gapRatio) : 0;

        // Extra safeguard if floating point or high item count exceeds colAvail
        const usedH = count * cardH + (count - 1) * (walkH + gapH);
        if (usedH > colAvail) {
          const factor = colAvail / usedH;
          cardH *= factor;
          walkH *= factor;
          gapH *= factor;
        }

        const compact = cardH < 52;
        const fontSizeName = compact ? Math.max(15, Math.floor(cardH * 0.37)) : (cardH < 66 ? 18 : 22);
        const fontSizeTime = compact ? Math.max(12, Math.floor(cardH * 0.29)) : (cardH < 66 ? 15 : 18);
        const badgeH = compact ? Math.max(18, Math.floor(cardH * 0.38)) : 24;
        const badgeFont = compact ? Math.max(11, Math.floor(badgeH * 0.6)) : 14;
        const topPad = compact ? Math.max(5, Math.floor(cardH * 0.11)) : 10;
        const botPad = compact ? Math.max(5, Math.floor(cardH * 0.12)) : 10;

        items.forEach((entry, idx) => {
          const stage = STAGE_MAP[entry.slot.stageId];
          const isMust = showMust && entry.priority === 2;

          drawRoundRect(ctx, colX, y, colW, cardH, compact ? 7 : 10);
          ctx.fillStyle = entry.skipped ? theme.bgAlt : theme.surface;
          ctx.fill();
          ctx.strokeStyle = isMust ? theme.accent : theme.border;
          ctx.lineWidth = isMust ? 2.5 : 1.5;
          ctx.stroke();

          drawRoundRect(ctx, colX, y, 7, cardH, 3);
          ctx.fillStyle = stage ? stage.color : theme.ink;
          ctx.fill();

          ctx.fillStyle = theme.muted;
          ctx.font = `700 ${fontSizeTime}px ${monoFamily}`;
          ctx.fillText(`${entry.slot.start}–${entry.slot.end}`, colX + 16, y + topPad);

          const stageLabel = stage ? stage.name : '';
          ctx.font = `700 ${badgeFont}px ${fontFamily}`;
          const stW = ctx.measureText(stageLabel).width + 14;
          drawRoundRect(ctx, colX + colW - stW - 10, y + Math.max(4, topPad - 1), stW, badgeH, badgeH / 2);
          ctx.fillStyle = stage ? stage.color : theme.ink;
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(stageLabel, colX + colW - stW - 3, y + Math.max(4, topPad - 1) + (badgeH - badgeFont) / 2 - 0.5);

          ctx.fillStyle = theme.ink;
          ctx.font = `800 ${fontSizeName}px ${fontFamily}`;
          const prefix = isMust ? '🔥 ' : '';
          const maxNameW = colW - 26;
          ctx.fillText(truncateText(ctx, `${prefix}${entry.artist.name}`, maxNameW), colX + 16, y + cardH - fontSizeName - botPad);

          y += cardH;

          const tr = transfers[idx];
          if (showWalk && tr && idx < items.length - 1) {
            y += gapH / 2;
            const badgeColorBg = tr.status === 'clash' ? theme.clash : (tr.status === 'rush' ? theme.rushBg : (tr.status === 'tight' ? theme.tightBg : theme.walkBg));
            const badgeColorInk = tr.status === 'clash' ? '#FFFFFF' : (tr.status === 'rush' ? theme.rushInk : (tr.status === 'tight' ? theme.tightInk : theme.walkInk));
            drawRoundRect(ctx, colX + 12, y, colW - 24, walkH, Math.min(7, walkH / 3));
            ctx.fillStyle = badgeColorBg;
            ctx.fill();
            ctx.fillStyle = badgeColorInk;
            const trFontSize = Math.max(11, Math.min(14, Math.floor(walkH - 6)));
            ctx.font = `700 ${trFontSize}px ${fontFamily}`;
            const brCompact = tr.crossesBridge && tr.bridgeQueueMinutes > 0 ? `（過橋+${tr.bridgeQueueMinutes}）` : (tr.crossesBridge ? '（須過橋）' : '');
            const trText = tr.status === 'clash'
              ? `衝堂重疊 ${tr.overlapMinutes} 分`
              : (tr.sameStage ? `同舞台免移動 · 休息 ${tr.gapMinutes} 分` : `共 ${tr.walkMinutes} 分${brCompact} · 空檔 ${tr.gapMinutes} 分`);
            ctx.fillText(truncateText(ctx, trText, colW - 44), colX + 22, y + (walkH - trFontSize) / 2 - 0.5);
            y += walkH + gapH / 2;
          } else {
            y += gapH;
          }
        });
      });
    } else {
      const unitWeight = totalSets + totalTransfers * 0.42 + (totalSets - 1) * 0.14 + totalHeaders * 0.6;
      const baseUnit = availH / Math.max(unitWeight, 1);
      const cardH = Math.min(112, Math.max(66, baseUnit));
      const walkH = Math.min(40, Math.max(26, baseUnit * 0.42));
      const gapH = Math.min(14, Math.max(6, baseUnit * 0.14));

      let y = cursorY;
      daysData.forEach((dayBlock) => {
        if (totalHeaders > 0) {
          drawRoundRect(ctx, padX, y, contentW, 48, 10);
          ctx.fillStyle = dayBlock.day === 1 ? theme.day1HeaderBg : theme.day2HeaderBg;
          ctx.fill();
          ctx.fillStyle = dayBlock.day === 1 ? theme.day1HeaderInk : theme.day2HeaderInk;
          ctx.font = `800 22px ${fontFamily}`;
          ctx.fillText(dayBlock.label, padX + 20, y + 12);
          y += 60;
        }

        dayBlock.items.forEach((entry, idx) => {
          const stage = STAGE_MAP[entry.slot.stageId];
          const isMust = showMust && entry.priority === 2;

          drawRoundRect(ctx, padX, y, contentW, cardH, 12);
          ctx.fillStyle = entry.skipped ? theme.bgAlt : theme.surface;
          ctx.fill();
          ctx.strokeStyle = isMust ? theme.accent : theme.border;
          ctx.lineWidth = isMust ? 3.5 : 2;
          ctx.stroke();

          drawRoundRect(ctx, padX, y, 10, cardH, 5);
          ctx.fillStyle = stage ? stage.color : theme.ink;
          ctx.fill();

          ctx.fillStyle = theme.ink;
          ctx.font = `800 ${cardH < 78 ? 24 : 28}px ${monoFamily}`;
          ctx.fillText(entry.slot.start, padX + 28, y + (cardH < 78 ? 14 : 22));
          ctx.fillStyle = theme.subtle;
          ctx.font = `600 ${cardH < 78 ? 18 : 20}px ${monoFamily}`;
          ctx.fillText(entry.slot.end, padX + 28, y + cardH - (cardH < 78 ? 26 : 36));

          ctx.strokeStyle = themeKey === 'night' ? '#343C46' : '#D5D5CC';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(padX + 148, y + 16);
          ctx.lineTo(padX + 148, y + cardH - 16);
          ctx.stroke();

          const stageLabel = stage ? `${stage.name} · ${stage.zone}` : '';
          ctx.font = `700 18px ${fontFamily}`;
          const stW = ctx.measureText(stageLabel).width + 26;
          drawRoundRect(ctx, padX + contentW - stW - 22, y + (cardH - 36) / 2, stW, 36, 18);
          ctx.fillStyle = stage ? stage.color : theme.ink;
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(stageLabel, padX + contentW - stW - 9, y + (cardH - 18) / 2 - 2);

          const prefix = isMust ? '🔥 ' : '';
          const nameMaxW = contentW - 182 - stW - 36;
          ctx.fillStyle = theme.ink;
          ctx.font = `800 ${cardH < 78 ? 25 : 30}px ${fontFamily}`;
          const nameY = cardH < 78 ? y + 16 : y + 24;
          ctx.fillText(truncateText(ctx, `${prefix}${entry.artist.name}`, nameMaxW), padX + 174, nameY);

          if (cardH >= 80) {
            ctx.fillStyle = theme.muted;
            ctx.font = `500 18px ${fontFamily}`;
            const sub = `${entry.artist.countryLabel} · ${entry.artist.genres.slice(0, 2).join(' / ')}`;
            ctx.fillText(truncateText(ctx, sub, nameMaxW), padX + 174, y + cardH - 34);
          }

          y += cardH;

          const tr = dayBlock.transfers[idx];
          if (showWalk && tr && idx < dayBlock.items.length - 1) {
            y += gapH / 2;
            const badgeBg = tr.status === 'clash' ? theme.clash : (tr.status === 'rush' ? theme.rushBg : (tr.status === 'tight' ? theme.tightBg : theme.walkBg));
            const badgeInk = tr.status === 'clash' ? '#FFFFFF' : (tr.status === 'rush' ? theme.rushInk : (tr.status === 'tight' ? theme.tightInk : theme.walkInk));
            drawRoundRect(ctx, padX + 148, y, contentW - 148, walkH, 9);
            ctx.fillStyle = badgeBg;
            ctx.fill();

            ctx.fillStyle = badgeInk;
            ctx.font = `700 ${Math.max(15, Math.min(18, walkH - 12))}px ${fontFamily}`;
            const brFull = tr.crossesBridge && tr.bridgeQueueMinutes > 0
              ? `（含過橋+${tr.bridgeQueueMinutes}分）`
              : (tr.crossesBridge ? '（須過橋）' : `（約 ${tr.meters}m）`);
            const statusLabel = {
              clash: `⚡ 衝堂重疊 ${tr.overlapMinutes} 分鐘`,
              rush: `趕場警告：需 ${tr.walkMinutes} 分${tr.crossesBridge && tr.bridgeQueueMinutes > 0 ? `（含過橋+${tr.bridgeQueueMinutes}分）` : ''}／空檔 ${tr.gapMinutes} 分`,
              tight: `緊湊移動：需 ${tr.walkMinutes} 分${tr.crossesBridge && tr.bridgeQueueMinutes > 0 ? `（含過橋+${tr.bridgeQueueMinutes}分）` : ''}／空檔 ${tr.gapMinutes} 分`,
              comfortable: `🚶 移動 ${tr.walkMinutes} 分${brFull}· 空檔 ${tr.gapMinutes} 分`,
              same: `📍 同舞台免移動 · 休息 ${tr.gapMinutes} 分`
            }[tr.status];
            ctx.fillText(truncateText(ctx, statusLabel, contentW - 180), padX + 168, y + (walkH - Math.max(15, Math.min(18, walkH - 12))) / 2 - 1);
            y += walkH + gapH / 2;
          } else {
            y += gapH;
          }
        });
      });
    }
  }

  // Footer Summary Bar
  const footY = height - footerH + 16;
  ctx.strokeStyle = theme.footerBorder;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(padX, footY);
  ctx.lineTo(width - padX, footY);
  ctx.stroke();

  const totalWalkMin = daysData.reduce((acc, d) => acc + d.stats.walkMinutes, 0);
  const totalMeters = daysData.reduce((acc, d) => acc + d.stats.meters, 0);
  const totalMust = daysData.reduce((acc, d) => acc + d.stats.mustCount, 0);
  const totalBridgeCrossings = daysData.reduce((acc, d) => acc + (d.stats.bridgeCrossings || 0), 0);
  const paceLabel = PACE_OPTIONS[pace]?.label || '正常步行';
  const bridgeLabel = BRIDGE_MODES[config.bridgeMode]?.label || '大港橋 +10分';

  ctx.fillStyle = theme.footerInk;
  ctx.font = `800 22px ${fontFamily}`;
  ctx.fillText(
    `共 ${totalSets} 場  ·  必看 ${totalMust} 場  ·  移動 ${totalWalkMin} 分（${(totalMeters / 1000).toFixed(2)} km）`,
    padX,
    footY + 26
  );

  ctx.fillStyle = theme.footerMuted;
  ctx.font = `500 18px ${fontFamily}`;
  ctx.fillText(
    `速度：${paceLabel}｜過橋：${bridgeLabel}${totalBridgeCrossings > 0 ? `（共 ${totalBridgeCrossings} 次）` : ''}｜模擬預排僅供參考`,
    padX,
    footY + 64
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = theme.headerEyebrow;
  ctx.font = `800 21px "Space Grotesk", ${fontFamily}`;
  ctx.fillText('2027.03.20–21', width - padX, footY + 26);
  ctx.textAlign = 'left';

  // Bottom Megaport bar
  ctx.fillStyle = theme.bottomBar;
  ctx.fillRect(0, height - 16, width, 16);
}

/**
 * 將 canvas 下載為 PNG 檔案
 */
export function downloadCanvasPng(canvas, filename) {
  const trigger = (href, revoke) => {
    const link = document.createElement('a');
    link.download = filename;
    link.href = href;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (revoke) setTimeout(() => URL.revokeObjectURL(href), 1500);
  };
  if (typeof canvas.toBlob === 'function') {
    canvas.toBlob((blob) => {
      if (!blob) {
        trigger(canvas.toDataURL('image/png'), false);
        return;
      }
      trigger(URL.createObjectURL(blob), true);
    }, 'image/png');
  } else {
    trigger(canvas.toDataURL('image/png'), false);
  }
}

/**
 * 產生純文字團序（方便貼到 LINE / Threads）
 */
export function generateTextSchedule(config) {
  const { customTitle = '我的大港必衝團序', daysData = [], pace = 'normal', bridgeMode = 'dagang' } = config;
  const bridgeLabel = BRIDGE_MODES[bridgeMode]?.label || '大港橋 +10分';
  const lines = [
    `🌊 ${customTitle}（2027 大港開唱）`,
    `📍 ${FESTIVAL_META.venue}｜步行：${PACE_OPTIONS[pace]?.label || '正常步行'}｜過橋：${bridgeLabel}`,
    ''
  ];

  daysData.forEach((dayBlock) => {
    lines.push(`【${dayBlock.label}】`);
    if (dayBlock.items.length === 0) {
      lines.push('  （尚未選取場次）');
    } else {
      dayBlock.items.forEach((entry, idx) => {
        const stage = STAGE_MAP[entry.slot.stageId];
        const mustTag = entry.priority === 2 ? '🔥 ' : '';
        lines.push(`  ${entry.slot.start}–${entry.slot.end}｜${stage?.name || ''}｜${mustTag}${entry.artist.name}`);
        const tr = dayBlock.transfers[idx];
        if (tr && idx < dayBlock.items.length - 1) {
          if (tr.status === 'clash') {
            lines.push(`    ↳ ⚡ 衝堂重疊 ${tr.overlapMinutes} 分`);
          } else if (tr.sameStage) {
            lines.push(`    ↳ 同舞台免移動（休息 ${tr.gapMinutes} 分）`);
          } else if (tr.crossesBridge) {
            const qText = tr.bridgeQueueMinutes > 0
              ? `步行 ${tr.pureWalkMinutes} 分 + 過橋排隊 ${tr.bridgeQueueMinutes} 分`
              : `步行 ${tr.pureWalkMinutes} 分，未計過橋排隊`;
            lines.push(`    ↳ 🌉 過大港橋／橋王：總計 ${tr.walkMinutes} 分（${qText} · ${tr.meters}m）/ 空檔 ${tr.gapMinutes} 分`);
          } else {
            lines.push(`    ↳ 步行約 ${tr.walkMinutes} 分（${tr.meters}m）/ 空檔 ${tr.gapMinutes} 分`);
          }
        }
      });
    }
    const bridgeStat = dayBlock.stats.bridgeCrossings > 0
      ? `，含過橋 ${dayBlock.stats.bridgeCrossings} 次／排隊 ${dayBlock.stats.bridgeQueueMinutes} 分`
      : '';
    lines.push(
      `  小計：${dayBlock.stats.activeCount} 場，預估移動 ${dayBlock.stats.walkMinutes} 分（${(dayBlock.stats.meters / 1000).toFixed(2)} km${bridgeStat}）`,
      ''
    );
  });

  lines.push('※ 註：官方正式時間表未公布前為模擬預排，異動請以大港開唱官方公告為準。');
  return lines.join('\n');
}
