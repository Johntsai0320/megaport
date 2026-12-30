/**
 * 2027 大港開唱 Megaport Festival — 高雄駁二藝術特區舞台與步行距離資料
 * 步行時間依據駁二藝術特區（蓬萊區 → 大勇／大義區 → 高流灣區）實際地理配置推估
 */

export const STAGES = [
  {
    id: 'nanbatian',
    name: '南霸天',
    enName: 'NANBATIAN',
    zone: '蓬萊區',
    bridgeSide: 'penglai',
    type: '戶外大型主舞台',
    desc: '港邊最具指標性的戶外主舞台，白天飽覽高雄港景，夜晚聲光氣勢磅礴。',
    color: '#FF4D00',
    softBg: '#FFF0E8',
    coords: { x: 100, y: 155 }
  },
  {
    id: 'kamome',
    name: '卡魔麥',
    enName: 'KAMOME',
    zone: '蓬萊區',
    bridgeSide: 'penglai',
    type: '室內重型搖滾倉庫',
    desc: '取自海鷗日文カモメ，主打重型搖滾、金屬與龐克，是本格派樂迷聖地。',
    color: '#181B20',
    softBg: '#EAECF0',
    coords: { x: 175, y: 95 }
  },
  {
    id: 'qingchunmeng',
    name: '青春夢',
    enName: 'QINGCHUNMENG',
    zone: '蓬萊區',
    bridgeSide: 'penglai',
    type: '戶外免費新秀舞台',
    desc: '近年增設的免費戶外舞台，聚焦初登大港或成團年輕的新銳樂團。',
    color: '#3B8C2A',
    softBg: '#ECF5E9',
    coords: { x: 230, y: 176 }
  },
  {
    id: 'haibolang',
    name: '海波浪',
    enName: 'HAIBOLANG',
    zone: '大勇區',
    bridgeSide: 'dayi',
    type: 'LIVE WAREHOUSE 大庫室內',
    desc: '位於 LIVE WAREHOUSE 大庫的室內舞台，冷氣舒適、音響紮實。',
    color: '#008B9A',
    softBg: '#E4F5F7',
    coords: { x: 405, y: 102 }
  },
  {
    id: 'lanbaoshi',
    name: '藍寶石',
    enName: 'LANBAOSHI',
    zone: '大勇區',
    bridgeSide: 'dayi',
    type: 'LIVE WAREHOUSE 小庫室內',
    desc: '致敬高雄藍寶石大歌廳，融合綜藝、跨界企劃與趣味對決的特色舞台。',
    color: '#0F766E',
    softBg: '#E6F4F2',
    coords: { x: 445, y: 174 }
  },
  {
    id: 'chutoutian',
    name: '出頭天',
    enName: 'CHUTOUTIAN',
    zone: '大勇／大義區',
    bridgeSide: 'dayi',
    type: '頂樓海景天臺',
    desc: '大港最靠近太陽的頂樓天臺舞台，以民謠與輕快作品為主，落日視野絕佳。',
    color: '#E08E00',
    softBg: '#FFF4DC',
    coords: { x: 540, y: 118 }
  },
  {
    id: 'hailongwang',
    name: '海龍王',
    enName: 'HAILONGWANG',
    zone: '高流灣區',
    bridgeSide: 'dayi',
    type: '海音館最大室內舞台',
    desc: '歷史最悠久且規模最大的室內舞台，沉浸式視聽效果適合國際與大編制演出。',
    color: '#0057D9',
    softBg: '#E8F1FF',
    coords: { x: 685, y: 105 }
  },
  {
    id: 'nvshenlong',
    name: '女神龍',
    enName: 'NVSHENLONG',
    zone: '高流灣區',
    bridgeSide: 'dayi',
    type: '戶外海風廣場主舞台',
    desc: '高雄灣區大型戶外舞台，氣氛多元開闊，適合在港邊微風中欣賞壓軸演出。',
    color: '#D81B60',
    softBg: '#FCE8F0',
    coords: { x: 735, y: 175 }
  }
];

export const STAGE_MAP = Object.fromEntries(STAGES.map((stage) => [stage.id, stage]));

/**
 * 8x8 對稱步行基準分鐘數矩陣（正常步速，不含散場人潮緩衝與過橋排隊）
 */
export const WALK_MINUTES = {
  nanbatian: {
    nanbatian: 0,
    kamome: 4,
    qingchunmeng: 5,
    haibolang: 8,
    lanbaoshi: 9,
    chutoutian: 11,
    hailongwang: 13,
    nvshenlong: 14
  },
  kamome: {
    nanbatian: 4,
    kamome: 0,
    qingchunmeng: 4,
    haibolang: 6,
    lanbaoshi: 7,
    chutoutian: 9,
    hailongwang: 12,
    nvshenlong: 13
  },
  qingchunmeng: {
    nanbatian: 5,
    kamome: 4,
    qingchunmeng: 0,
    haibolang: 6,
    lanbaoshi: 7,
    chutoutian: 9,
    hailongwang: 11,
    nvshenlong: 12
  },
  haibolang: {
    nanbatian: 8,
    kamome: 6,
    qingchunmeng: 6,
    haibolang: 0,
    lanbaoshi: 2,
    chutoutian: 5,
    hailongwang: 7,
    nvshenlong: 8
  },
  lanbaoshi: {
    nanbatian: 9,
    kamome: 7,
    qingchunmeng: 7,
    haibolang: 2,
    lanbaoshi: 0,
    chutoutian: 4,
    hailongwang: 6,
    nvshenlong: 7
  },
  chutoutian: {
    nanbatian: 11,
    kamome: 9,
    qingchunmeng: 9,
    haibolang: 5,
    lanbaoshi: 4,
    chutoutian: 0,
    hailongwang: 5,
    nvshenlong: 6
  },
  hailongwang: {
    nanbatian: 13,
    kamome: 12,
    qingchunmeng: 11,
    haibolang: 7,
    lanbaoshi: 6,
    chutoutian: 5,
    hailongwang: 0,
    nvshenlong: 3
  },
  nvshenlong: {
    nanbatian: 14,
    kamome: 13,
    qingchunmeng: 12,
    haibolang: 8,
    lanbaoshi: 7,
    chutoutian: 6,
    hailongwang: 3,
    nvshenlong: 0
  }
};

export const PACE_OPTIONS = {
  chill: { label: '悠閒散步', multiplier: 1.25, desc: '留點餘裕買飲料拍照' },
  normal: { label: '正常步行', multiplier: 1.0, desc: '一般聽團仔移動速度' },
  rush: { label: '急行軍', multiplier: 0.75, desc: '快步穿越搶前排' }
};

/**
 * 大港橋／橋王（海上浮橋）排隊緩衝設定
 * 蓬萊區（南霸天、卡魔麥、青春夢）↔ 大義／高流側（海波浪、藍寶石、出頭天、海龍王、女神龍）須跨越第三船渠
 */
export const BRIDGE_MODES = {
  none: { label: '不計排隊', short: '0分', minutes: 0, desc: '略過過橋排隊時間' },
  qiaowang: { label: '橋王浮橋 +6分', short: '橋王 +6分', minutes: 6, desc: '手環專用浮橋一般人流' },
  dagang: { label: '大港橋 +10分', short: '大港橋 +10分', minutes: 10, desc: '大港橋一般換場排隊' },
  peak: { label: '尖峰管制 +15分', short: '尖峰 +15分', minutes: 15, desc: '大團散場單向人流管制' }
};

/**
 * 判斷兩舞台之間是否需要橫跨大港橋／橋王
 * @param {string} fromStageId
 * @param {string} toStageId
 * @returns {boolean}
 */
export function requiresBridgeCrossing(fromStageId, toStageId) {
  const from = STAGE_MAP[fromStageId];
  const to = STAGE_MAP[toStageId];
  return Boolean(from && to && from.bridgeSide !== to.bridgeSide);
}

/**
 * 估算兩舞台間跑場時間與距離（含大港橋／橋王排隊時間）
 * @param {string} fromStageId
 * @param {string} toStageId
 * @param {'chill'|'normal'|'rush'} pace
 * @param {boolean} crowdBuffer 是否加上散場人潮緩衝（+3 分鐘）
 * @param {'none'|'qiaowang'|'dagang'|'peak'} bridgeMode 大港橋／橋王排隊模式
 * @returns {{ minutes: number, walkMinutes: number, bridgeQueueMinutes: number, crossesBridge: boolean, meters: number, sameStage: boolean, baseMinutes: number }}
 */
export function estimateTransfer(fromStageId, toStageId, pace = 'normal', crowdBuffer = true, bridgeMode = 'dagang') {
  if (!fromStageId || !toStageId || fromStageId === toStageId) {
    return {
      minutes: 0,
      walkMinutes: 0,
      bridgeQueueMinutes: 0,
      crossesBridge: false,
      meters: 0,
      sameStage: true,
      baseMinutes: 0
    };
  }
  const row = WALK_MINUTES[fromStageId];
  const base = row && typeof row[toStageId] === 'number' ? row[toStageId] : 8;
  const mult = PACE_OPTIONS[pace] ? PACE_OPTIONS[pace].multiplier : 1.0;
  const buffer = crowdBuffer ? 3 : 0;
  const walkMinutes = Math.max(1, Math.round(base * mult) + buffer);
  const crossesBridge = requiresBridgeCrossing(fromStageId, toStageId);
  const queueBase = BRIDGE_MODES[bridgeMode] ? BRIDGE_MODES[bridgeMode].minutes : 10;
  const bridgeQueueMinutes = crossesBridge ? queueBase : 0;
  const minutes = walkMinutes + bridgeQueueMinutes;
  const meters = Math.round(base * 78);
  return {
    minutes,
    walkMinutes,
    bridgeQueueMinutes,
    crossesBridge,
    meters,
    sameStage: false,
    baseMinutes: base
  };
}
