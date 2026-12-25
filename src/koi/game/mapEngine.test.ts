import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOCATION_IMAGES } from '../playback/locationImages.ts';
import { DEFAULT_STAT_DATA } from './mvuState.ts';
import {
  ALL_MAP_NODES, MAP_NODE_BY_ID, MAP_VIEWBOX, RIFT_NODES, SURFACE_NODES, buildMapSnapshot,
  buildTravelPrompt, clampMapOffset, computeCenterOffset, isNightFromStat, previewImageFor,
  resolveHeroineMapPins, resolveMapCommissions, resolveMapLocation, subLocationPath, type MapBookmark,
} from './mapEngine.ts';

test('两层共十四个节点，每个子地点都能匹配回原节点，裂痕入口双向一致', () => {
  assert.deepEqual(MAP_VIEWBOX, { width: 320, height: 340 });
  assert.equal(SURFACE_NODES.length, 8);
  assert.equal(RIFT_NODES.length, 6);
  assert.equal(Object.keys(MAP_NODE_BY_ID).length, ALL_MAP_NODES.length);
  for (const node of ALL_MAP_NODES) {
    assert.ok(node.x > 0 && node.x < MAP_VIEWBOX.width);
    assert.ok(node.y > 0 && node.y < MAP_VIEWBOX.height);
    for (const sub of node.subLocations) {
      const path = subLocationPath(node, sub);
      assert.deepEqual(resolveMapLocation(path), {
        layer: node.layer, nodeId: node.id, subLocation: sub, path, isDynamic: false,
      });
    }
  }
  for (const node of RIFT_NODES) {
    assert.ok(MAP_NODE_BY_ID[node.linkedSurfaceId!]?.linkedRiftIds?.includes(node.id));
  }
});

test('优先按主线地点匹配，空地点才采用场景路径，兼容旧名和子地点', () => {
  const cases = [
    ['  万事屋 / 二楼<user>房间  ', 'office', '暮川事务所/二楼主角房间'],
    ['织语咖啡馆/吧台', 'cafe', '温绫的咖啡馆/吧台'],
    ['城西老街/旧花店', 'street', '商店街/城西旧花店'],
    ['旧花店', 'street', '商店街/城西旧花店'],
    ['公园/旧神社', 'shrine', '旧神社/旧神社'],
    ['北郊旧神社 · 深处鸟居', 'shrine', '旧神社/深处鸟居'],
    ['站台', 'station', '车站/站台'],
    ['南区电车站／候车区', 'station', '车站/候车区'],
    ['第四站台', 'rift-platform', '界境裂痕/第四站台'],
    ['界境裂痕/夜航黑市', 'rift-market', '界境裂痕/夜航黑市'],
    ['界境裂痕', 'rift-deep', '界境裂痕/深层裂隙'],
  ];
  for (const [raw, nodeId, path] of cases) {
    const result = resolveMapLocation(raw, '公园/湖边');
    assert.equal(result.nodeId, nodeId, raw);
    assert.equal(result.path, path, raw);
  }
  assert.equal(resolveMapLocation('  ', '公园/湖边').nodeId, 'park');
  assert.equal(resolveMapLocation('临海旧码头/仓库', '公园/湖边').nodeId, 'dynamic-current');
});

test('新地点保留主线原始路径，当前位置、在场搭档和新委托一起显示', () => {
  const path = '临海旧码头/仓库';
  const statData = {
    ...DEFAULT_STAT_DATA,
    世界: {
      ...DEFAULT_STAT_DATA.世界,
      当前地点: path,
      当前委托: { ...DEFAULT_STAT_DATA.世界.当前委托, 名称: '寻找遗失的货单' },
    },
  };
  const bookmark: MapBookmark = {
    nodeId: 'dynamic-current', layer: 'surface', path, label: '旧码头仓库', setAt: '2026-12-18T00:00:00Z',
  };
  const snapshot = buildMapSnapshot(statData, { bookmark });
  assert.deepEqual(snapshot.playerLoc, {
    layer: 'surface', nodeId: 'dynamic-current', subLocation: '仓库', path,
    isDynamic: true, dynamicLabel: path,
  });
  assert.equal(snapshot.nodes.length, 15);
  const current = snapshot.byId['dynamic-current'];
  assert.deepEqual([current.x, current.y], [156, 226]);
  assert.equal(subLocationPath(current, '仓库'), path);
  assert.equal(current.isCurrent, true);
  assert.equal(current.isBookmarked, true);
  assert.equal(current.previewImage, undefined);
  assert.deepEqual(current.heroines.map(pin => pin.heroId), ['林栖', '谢霜序']);
  assert.ok(current.heroines.every(pin => pin.layer === 'surface' && pin.isPresent));
  assert.equal(current.hasLiveCommission, true);
  assert.equal(current.commissions[0].id, 'live-custom');
  assert.equal(buildMapSnapshot(statData, { bookmark: { ...bookmark, path: '另一处/仓库' } })
    .byId['dynamic-current'].isBookmarked, false);
});

test('夜间提示优先，按主线时间选图，旧神社使用公园目录的图', () => {
  const time = (当前时间: string) => ({ ...DEFAULT_STAT_DATA, 世界: { ...DEFAULT_STAT_DATA.世界, 当前时间 } });
  for (const word of ['夜', '傍晚', '午夜', '凌晨', '深夜']) {
    assert.equal(isNightFromStat(time(word)), true);
  }
  for (const word of ['昼', '早', '上午', '午后', '下午', '白天']) {
    assert.equal(isNightFromStat(time(word), true), false);
  }
  assert.equal(isNightFromStat(time('14:00')), false);
  assert.equal(isNightFromStat(time('14:00'), true), true);
  const shrine = MAP_NODE_BY_ID.shrine!;
  assert.equal(previewImageFor(shrine, '旧神社', false), LOCATION_IMAGES['公园/旧神社'].day);
  assert.equal(previewImageFor(shrine, '旧神社', true), LOCATION_IMAGES['公园/旧神社'].night);
  const snapshot = buildMapSnapshot({
    ...time('晚上'),
    世界: { ...time('晚上').世界, 当前地点: '暮川事务所/二楼厨房' },
  });
  assert.equal(snapshot.byId.office.previewImage, LOCATION_IMAGES['暮川事务所/二楼厨房'].night);
});

test('搭档在场时随玩家进裂痕，其余女主从状态或常住点定位', () => {
  const statData = {
    ...DEFAULT_STAT_DATA,
    战局: { ...DEFAULT_STAT_DATA.战局, 在场搭档: ['林栖'] as const },
    女主: {
      ...DEFAULT_STAT_DATA.女主,
      林栖: { ...DEFAULT_STAT_DATA.女主.林栖, 当前状态: '在一楼看家' },
      谢霜序: { ...DEFAULT_STAT_DATA.女主.谢霜序, 当前状态: '暂未更新' },
      温绫: { ...DEFAULT_STAT_DATA.女主.温绫, 当前状态: '离开咖啡馆去了夜航黑市' },
      姜眠: { ...DEFAULT_STAT_DATA.女主.姜眠, 当前状态: '在湖边散步' },
    },
  };
  assert.deepEqual(resolveHeroineMapPins(statData, resolveMapLocation('第四站台')), [
    { heroId: '林栖', nodeId: 'rift-platform', layer: 'rift', isPresent: true },
    { heroId: '谢霜序', nodeId: 'street', layer: 'surface', isPresent: false },
    { heroId: '温绫', nodeId: 'rift-market', layer: 'rift', isPresent: false },
    { heroId: '姜眠', nodeId: 'park', layer: 'surface', isPresent: false },
    { heroId: '江晚照', nodeId: 'apartment', layer: 'surface', isPresent: false },
  ]);
});

test('裂痕委托同时出现在主节点和表层入口，只有主线委托标记为活跃', () => {
  const { activeCommissionId, badges } = resolveMapCommissions(DEFAULT_STAT_DATA);
  assert.equal(activeCommissionId, 'flower');
  assert.equal(badges.length, 10);
  const active = badges.find(item => item.isLive);
  assert.deepEqual([active?.id, active?.layer, active?.nodeId, active?.surfaceLinkNodeId],
    ['flower', 'rift', 'rift-flower', 'street']);
  const patrol = badges.find(item => item.id === 'street');
  assert.deepEqual([patrol?.layer, patrol?.nodeId, patrol?.surfaceLinkNodeId], ['surface', 'street', undefined]);
  const bookmark: MapBookmark = {
    nodeId: 'station', layer: 'surface', path: '车站/站台', label: '站台', setAt: '2026-12-18T00:00:00Z',
  };
  const { byId } = buildMapSnapshot(DEFAULT_STAT_DATA, { bookmark });
  assert.equal(byId['rift-flower'].hasLiveCommission, true);
  assert.equal(byId.street.hasLiveCommission, true);
  assert.ok(byId.street.commissions.includes(byId['rift-flower'].commissions[0]));
  assert.equal(byId.station.hasLiveCommission, false);
  assert.equal(byId.station.isBookmarked, true);
  assert.equal(byId.office.isCurrent, true);
});

test('行动文案区分原地巡查、表层移动与进入裂痕，开宏标记被转义', () => {
  const target = { path: '温绫的咖啡馆/吧台', label: '织语咖啡馆吧台', layer: 'surface' } as const;
  assert.match(buildTravelPrompt(target, { currentPath: '织语咖啡馆/吧台' }), /^我在织语咖啡馆吧台环视巡查/);
  assert.match(buildTravelPrompt(target, { currentPath: '温绫的咖啡馆/后厨', party: ['林栖', '温绫'] }),
    /^我和林栖、温绫动身前往织语咖啡馆吧台/);
  const rift = { path: '界境裂痕/第四站台', label: '第四站台{{user}}', layer: 'rift' } as const;
  assert.match(buildTravelPrompt(rift), /^我循着裂痕入口踏入第四站台｛｛user}}/);
  assert.match(buildTravelPrompt(rift, { currentPath: '第四站台' }), /环视巡查/);
});

test('一倍和一点五倍时可精确居中两侧节点，极端拖动时地图仍可见', () => {
  for (const viewport of [MAP_VIEWBOX, { width: 240, height: 200 }]) {
    for (const scale of [1, 1.5]) {
      for (const id of ['sanatorium', 'apartment']) {
        const node = MAP_NODE_BY_ID[id]!;
        const offset = computeCenterOffset(node, scale, viewport);
        assert.equal(offset.x + node.x * scale, viewport.width / 2);
        assert.equal(offset.y + node.y * scale, viewport.height / 2);
      }
      const negative = clampMapOffset({ x: -1e6, y: -1e6 }, scale, viewport);
      assert.ok(negative.x + MAP_VIEWBOX.width * scale > 0);
      assert.ok(negative.y + MAP_VIEWBOX.height * scale > 0);
      const positive = clampMapOffset({ x: 1e6, y: 1e6 }, scale, viewport);
      assert.ok(positive.x < viewport.width);
      assert.ok(positive.y < viewport.height);
    }
  }
});
