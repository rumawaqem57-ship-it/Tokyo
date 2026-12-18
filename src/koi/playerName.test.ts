import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePlayerMacro, sanitizePlayerName } from './playerName.ts';
import { DEFAULT_STAT_DATA, resolveStatDataMacros } from './game/mvuState.ts';

test('sanitizePlayerName 过滤空白与宏字面量，保留真实玩家名', () => {
  assert.equal(sanitizePlayerName('  林川  '), '林川');
  assert.equal(sanitizePlayerName(''), '');
  assert.equal(sanitizePlayerName('<user>'), '');
  assert.equal(sanitizePlayerName('{{user}}'), '');
  assert.equal(sanitizePlayerName('{{ USER }}'), '');
  assert.equal(sanitizePlayerName('[玩家名]'), '');
});

test('resolvePlayerMacro 统一替换 <user> / {{user}} / {{name}} / [玩家名]', () => {
  const raw = '邀{{user}}与<user>趁日落前前往{{ USER }}的房间（[玩家名] / {{name}}）';
  assert.equal(
    resolvePlayerMacro(raw, '上杉木'),
    '邀上杉木与上杉木趁日落前前往上杉木的房间（上杉木 / 上杉木）',
  );
  assert.equal(resolvePlayerMacro('连带着<user>体内的本源发烫', '<user>', '守境者'), '连带着守境者体内的本源发烫');
  assert.equal(resolvePlayerMacro('无宏文本', '上杉木'), '无宏文本');
});

test('resolveStatDataMacros 替换委托进度与其他状态字段里的 <user> 与 {{user}}', () => {
  const sample = {
    ...DEFAULT_STAT_DATA,
    世界: {
      ...DEFAULT_STAT_DATA.世界,
      当前地点: '暮川事务所/二楼<user>房间',
      当前委托: {
        ...DEFAULT_STAT_DATA.世界.当前委托,
        进度: '谢霜序登门，邀{{user}}与<user>趁日落逢魔前同去查探',
      },
    },
    女主: {
      ...DEFAULT_STAT_DATA.女主,
      林栖: {
        ...DEFAULT_STAT_DATA.女主.林栖,
        当前状态: '正替<user>温着陈皮蜂蜜水，等{{user}}出门',
      },
    },
  };
  const resolved = resolveStatDataMacros(sample, '林川');
  assert.equal(resolved.世界.当前地点, '暮川事务所/二楼林川房间');
  assert.equal(resolved.世界.当前委托.进度, '谢霜序登门，邀林川与林川趁日落逢魔前同去查探');
  assert.equal(resolved.女主.林栖.当前状态, '正替林川温着陈皮蜂蜜水，等林川出门');
  assert.ok(!resolved.世界.当前委托.进度.includes('{{user}}'));
  assert.ok(!resolved.世界.当前委托.进度.includes('<user>'));
});
