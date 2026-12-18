// 《逢魔町》32 地点 + 10 兜底地点（共 84 张高画质 WebP，平均 ~171KB/张，走 jsDelivr 三镜像竞速）。
// 键格式优先使用「父地点/子地点」，由 locations.ts 的 imagesFor() 精确匹配。
const SCENE_ROOT = 'https://cdn.jsdelivr.net/gh/rumawaqem57-ship-it/Tokyo@main/assets/scenes/';

const sceneSlugs: Record<string, string> = {
  '车站/候车区': 'station-waiting',
  '车站/末班车厢': 'station-train',
  '车站/站台': 'station-platform',
  '废弃疗养院/地下配电室': 'sanatorium-power',
  '废弃疗养院/荒废大厅': 'sanatorium-hall',
  '废弃疗养院/旧病房走廊': 'sanatorium-corridor',
  '公园/步道': 'park-path',
  '公园/湖边': 'park-lake',
  '公园/旧神社': 'park-shrine',
  '公园/长椅': 'park-bench',
  '江晚照的公寓/公寓暗巷': 'wanzhao-alley',
  '江晚照的公寓/客厅': 'wanzhao-living',
  '江晚照的公寓/卧室': 'wanzhao-bedroom',
  '界境裂痕/白桔梗花境': 'rift-bellflower',
  '界境裂痕/第四站台': 'rift-platform4',
  '界境裂痕/古神雪原': 'rift-snowfield',
  '界境裂痕/镜廊回廊': 'rift-mirror',
  '界境裂痕/深层裂隙': 'rift-abyss',
  '界境裂痕/夜航黑市': 'rift-market',
  '暮川事务所/二楼厨房': 'office-kitchen',
  '暮川事务所/二楼客厅': 'office-living',
  '暮川事务所/二楼林栖房间': 'office-linqi',
  '暮川事务所/二楼主角房间': 'office-player',
  '暮川事务所/一楼事务所': 'office-main',
  '商店街/超市': 'street-market',
  '商店街/城西旧花店': 'street-florist',
  '商店街/街道': 'street-main',
  '商店街/小餐馆': 'street-diner',
  '商店街/药店': 'street-pharmacy',
  '温绫的咖啡馆/吧台': 'cafe-counter',
  '温绫的咖啡馆/后厨': 'cafe-kitchen',
  '温绫的咖啡馆/靠窗座位': 'cafe-window',
  // 原 koi 兜底条目
  公寓一室: 'legacy-apartment',
  便利店: 'legacy-konbini',
  喫茶店: 'legacy-cafe',
  家庭餐厅: 'legacy-diner',
  教室: 'legacy-classroom',
  社团活动室: 'legacy-clubroom',
  教师办公室: 'legacy-office',
  研究室: 'legacy-office',
  网吧包厢: 'legacy-netcafe',
  参道: 'legacy-shrine-path',
  本殿: 'legacy-shrine-hall',
};

export const LOCATION_IMAGES: Record<string, { day: string; night: string }> = Object.fromEntries(
  Object.entries(sceneSlugs).map(([key, slug]) => [
    key,
    { day: `${SCENE_ROOT}${slug}-day.webp`, night: `${SCENE_ROOT}${slug}-night.webp` },
  ]),
);
