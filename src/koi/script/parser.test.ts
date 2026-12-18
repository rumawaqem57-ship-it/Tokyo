import assert from 'node:assert/strict';
import { detectBattleState } from '../battle/state.ts';
import { extractOptions, extractPlayable, parseScript, stripThinking } from './parser.ts';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log('  ok -', name);
}

const fullSample = `<think>
这段是思维链，播放器不能看见。
</think>

<content>
[scene:住宅/公寓一室-夜]
林栖[担心]:"哥哥，你回来得好晚。"
<user>:"路上遇到点事。"
林栖[平静]:*他肯定又在查那件事。*
窗外的雨还在下，公寓里只开着一盏灯。
</content>`;

console.log('S1 · scriptParser 单测');

test('stripThinking 成对剥离所有思维链标签', () => {
  const raw = '<think>a</think>正文<Chain_of_Thought>b</Chain_of_Thought>';
  assert.equal(stripThinking(raw), '正文');
});

test('extractPlayable 优先取 <content> 块', () => {
  const playable = extractPlayable(fullSample);
  assert.ok(!playable.includes('思维链'));
  assert.ok(playable.includes('哥哥，你回来得好晚。'));
});

test('无 <content> 时降级为剥完思维链的全文', () => {
  const raw = '<thinking>藏起来</thinking>\n旁白第一行\n灯[冷淡]:"……"';
  const playable = extractPlayable(raw);
  assert.ok(playable.startsWith('旁白第一行'));
  assert.ok(!playable.includes('藏起来'));
});

test('多个 <content> 块按顺序合并', () => {
  const raw = '<content>第一段</content>\n<content>第二段</content>';
  assert.equal(extractPlayable(raw), '第一段\n第二段');
});

test('预设演出层只取 <content> 正文，丢掉其他标签块', () => {
  const raw = `<konatan_planning~>这里是思考</konatan_planning~><content>
[scene:住宅/客厅-夜]
灯[平静]:"你回来了。"
<tucao>这里的吐槽不能播</tucao>
</content>
<tucao>正文结束后的吐槽</tucao>
<details><summary>摘要</summary>摘要内容</details>
<options>选项</options>`;
  const playable = extractPlayable(raw);
  assert.ok(playable.includes('你回来了。'));
  assert.ok(!playable.includes('这里是思考'));
  assert.ok(!playable.includes('吐槽'));
  assert.ok(!playable.includes('摘要'));
  assert.ok(!playable.includes('选项'));
});

test('工具调用 JSON 只取 content 字段', () => {
  const raw = JSON.stringify({
    content: '<content>[scene:住宅/客厅-夜]\n灯[平静]:"你回来了。"</content>',
  });
  const playable = extractPlayable(raw);
  assert.ok(playable.includes('你回来了。'));
  assert.ok(!playable.includes('content'));
});

test('小猫之神思维链标签容忍大小写、属性与波浪号', () => {
  for (const tag of ['think_nya', 'think_nya~', 'report_nya', 'report_nya~']) {
    const raw = `<${tag.toUpperCase()} lang="zh">不要播<options>草稿</${tag}> <!-- </think> -->正文`;
    assert.equal(stripThinking(raw).trim(), '正文', tag);
  }
});

test('小猫之神 3.7 Full 取 game 正文，保留说话人并清洗 option 标签', () => {
  const raw = `<think_nya>内部记录里写了 <options> 字面量。</think_nya><!--</think>-->
<game mode="story">
<!--speaker:林栖-->
“走吧。”
</game>
<options>
<option><b>😏 摸摸她的头</b></option>
<OPTION id="2"><span>问她去哪儿</span></OPTION>
<option>问她去哪儿</option>
>选项一：不要用这条兜底。
>选项二：也不要用这条兜底。
</options>
<summary>场景摘要</summary>
<comment>作者吐槽</comment>`;
  assert.equal(extractPlayable(raw), '<!--speaker:林栖-->\n“走吧。”');
  assert.deepEqual(parseScript(raw).map(({ speaker, text }) => [speaker, text]), [['林栖', '走吧。']]);
  assert.deepEqual(extractOptions(raw), ['😏 摸摸她的头', '问她去哪儿']);
});

test('game 内嵌多个 content 时只读 content，否则按顺序合并 game', () => {
  const raw = '<game>旁白占位<content>第一段</content><content lang="zh">第二段</content></game><game>外层文字</game>';
  assert.equal(extractPlayable(raw), '第一段\n第二段');
  assert.equal(extractPlayable('外层文字<game>第一段</game><GAME>第二段</GAME>'), '第一段\n第二段');
});

test('小猫之神工具调用正文使用 game_content、game、story_body、content 的优先级', () => {
  const fields = Object.entries({ game_content: '优先正文', game: '游戏正文', story_body: '故事正文', content: '旧格式正文' });
  for (const [index, [, expected]] of fields.entries()) {
    assert.equal(extractPlayable(JSON.stringify(Object.fromEntries(fields.slice(index)))), expected);
  }
});

test('解码工具调用 arguments 里的正文和字符串选项', () => {
  const raw = JSON.stringify({
    content: '外层占位',
    tool_calls: [{ function: { arguments: JSON.stringify({
      game_content: '<think_nya>草稿</think_nya><game><content>第一句。\n“第二句。”</content></game>',
      options: '<option><b>👋 打招呼</b></option>',
    }) } }],
  });
  assert.equal(extractPlayable(raw), '第一句。\n“第二句。”');
  assert.deepEqual(extractOptions(raw), ['👋 打招呼']);
  assert.deepEqual(extractOptions(JSON.stringify({ game: '正文。', options: '>选项一：继续\n>选项二：回头' })), ['继续', '回头']);
});

test('Izumi 1029 丢弃孤立规划尾标记、演出附注和弹幕页脚，保留正文与选项', () => {
  const raw = `思维链里先写字面量 <options>，再开始正文。
>选项一：假选项甲
>选项二：假选项乙
</konatan_planning~>
<tucao>吐槽</tucao>
<disclaimer>免责声明</disclaimer>
走廊没人。
<!-- technical footer START
<danmu>弹幕</danmu>
<options><option>页脚里的假选项</option></options>
TECHNICAL FOOTER END -->
<advice>建议</advice>
<current_event>当前事件</current_event><progress>进度</progress>
<options>
>选项一：往楼下走。
>选项二：先敲门。
</options>
<done>`;
  assert.equal(extractPlayable(raw), '走廊没人。');
  assert.deepEqual(extractOptions(raw), ['往楼下走。', '先敲门。']);
});

test('Izumi 孤立规划尾标记出现在正文块内时保留前文', () => {
  for (const tag of ['content', 'game']) {
    assert.equal(extractPlayable(`<${tag}>前文。</konatan_planning~>后文。</${tag}>`), '前文。后文。');
  }
  assert.equal(extractPlayable('可播前文。<konatan_planning~>草稿</konatan_planning~>可播后文。'), '可播前文。可播后文。');
});

test('正文降级时清掉残余标签、围栏和演出块', () => {
  const raw = [
    '```start', '<game>（第2楼）', '路灯亮了。',
    '<option>独立选项</option><os>心声</os><background>背景信息</background>',
    '</content></report_nya~></think_nya></comment></summary></background>',
    '<!-- </think> -->', '<done>', '`<done>`', '```end',
  ].join('\n');
  assert.equal(extractPlayable(raw), '路灯亮了。');
});

test('行首未闭合演出层标签会截去后续内容', () => {
  for (const tag of ['comment', 'background', 'summary', 'think_nya', 'report_nya~']) {
    assert.equal(extractPlayable(`<game>路灯亮了。\n  <${tag} lang="zh">剩下的是附注</game>`), '路灯亮了。', tag);
  }
  assert.equal(extractPlayable('<comment />\n路灯亮了。'), '路灯亮了。');
});

test('选项列表兜底只取明确标记行，去重且最多保留六条', () => {
  const raw = `<options class="choices">
这一行是说明。
> 第一个
＞ 第二个
- 第三个
* 第四个
• 第四个
1. 第五个
2、 第六个
- 第七个
</options>`;
  assert.deepEqual(extractOptions(raw), ['第一个', '第二个', '第三个', '第四个', '第五个', '第六个']);
  assert.deepEqual(extractOptions('<options>- 只有一条\n这行是正文</options>'), []);
  assert.deepEqual(extractOptions('> 独立引用\n> 也是独立引用'), []);
});

test('小说体引号对白按上下文补说话人', () => {
  const raw = `[scene:住宅/客厅-夜]
桐谷朔停下脚步，向她打了声招呼。
“你好。”
<!--speaker:林栖-->
“桐谷同学。”`;
  const lines = parseScript(raw, {
    names: ['桐谷朔', '林栖'],
    defaultSpeaker: '桐谷朔',
  });
  const dialogs = lines.filter(line => line.type === 'dialog');
  assert.equal(dialogs.length, 2);
  assert.equal(dialogs[0].speaker, '桐谷朔');
  assert.equal(dialogs[1].speaker, '林栖');
});

test('基础四类行 + 场景继承', () => {
  const lines = parseScript(fullSample);

  assert.equal(lines.length, 4);

  assert.deepEqual(lines[0], {
    type: 'dialog',
    speaker: '林栖',
    emotion: '担心',
    text: '哥哥，你回来得好晚。',
    location: { path: '住宅/公寓一室', displayName: '公寓一室', phase: '夜' },
  });

  assert.equal(lines[1].type, 'dialog');
  assert.equal(lines[1].speaker, '<user>');
  assert.equal(lines[1].text, '路上遇到点事。');

  assert.equal(lines[2].type, 'thought');
  assert.equal(lines[2].speaker, '林栖');
  assert.equal(lines[2].emotion, '平静');
  assert.equal(lines[2].text, '他肯定又在查那件事。');

  assert.equal(lines[3].type, 'narrator');
  assert.equal(lines[3].text, '窗外的雨还在下，公寓里只开着一盏灯。');

  // 场景对之后所有行生效，不是只对下一行
  for (const line of lines) {
    assert.equal(line.location?.path, '住宅/公寓一室');
    assert.equal(line.location?.phase, '夜');
  }
});

test('场景切换后新行使用新场景', () => {
  const raw = `<content>
[scene:住宅/公寓一室-夜]
林栖[担心]:"早点睡。"
[scene:店/便利店-昼]
温绫[疲惫]:"欢迎光临。"
</content>`;
  const lines = parseScript(raw);
  assert.equal(lines[0].location?.path, '住宅/公寓一室');
  assert.equal(lines[1].location?.path, '店/便利店');
  assert.equal(lines[1].location?.phase, '昼');
});

test('全角冒号与全角引号也容忍', () => {
  const raw = '<content>灯[冷淡]：“……你来了。”</content>';
  const [line] = parseScript(raw);
  assert.equal(line.type, 'dialog');
  assert.equal(line.speaker, '灯');
  assert.equal(line.text, '……你来了。');
});

test('行首 [人物:名字] 标签替换为说话人', () => {
  const raw = '<content>[人物:茶客甲][害怕]:"那东西……真的存在吗？"</content>';
  const [line] = parseScript(raw);
  assert.equal(line.type, 'dialog');
  assert.equal(line.speaker, '茶客甲');
  assert.equal(line.emotion, '害怕');
});

test('旁白里的引号台词不误判为对话', () => {
  const raw = '<content>他低声说了句"别去"，然后走了。</content>';
  const [line] = parseScript(raw);
  assert.equal(line.type, 'narrator');
});

test('空行与纯空白被跳过', () => {
  const raw = '<content>\n\n   \n[scene:学校/教室-昼]\n\n林栖[平静]:"上课了。"\n</content>';
  const lines = parseScript(raw);
  assert.equal(lines.length, 1);
});

test('抽 <options> 块：四条、前缀剥净、不进正文', () => {
  const raw = `<content>
林栖[担心]:"哥哥，你回来得好晚。"
<options>
>选项一：走过去拍拍她的头。
>选项二：先把伞收好，再回答。
>选项三：问她今天怎么还没睡。
>选项四：把便利店袋子递过去。
</options>
</content>`;
  const options = extractOptions(raw);
  assert.equal(options.length, 4);
  assert.equal(options[0], '走过去拍拍她的头。');
  assert.equal(options[3], '把便利店袋子递过去。');

  const lines = parseScript(raw);
  assert.equal(lines.length, 1);
  assert.ok(!lines.some(line => line.text.includes('选项一')));
});

test('没有 <options> 包裹时按「选项X：」兜底抽取', () => {
  const raw = `<content>
灯[冷淡]:"你还在查那件事？"
选项一：承认。
选项二：岔开话题。
选项三：反问她。
</content>`;
  const options = extractOptions(raw);
  assert.equal(options.length, 3);
  assert.equal(options[1], '岔开话题。');
});

test('单条「选项一」不误判（需连续两条以上）', () => {
  const raw = '<content>她提了一句「选项一：随便看看」就走了。</content>';
  assert.equal(extractOptions(raw).length, 0);
});

test('选项里的思考链与占位方括号被清掉', () => {
  const raw = `<think>内部推理</think>
<options>
>选项一：**[激动]** 冲上去抱住她。
>选项二：「先冷静一下。」
</options>`;
  const options = extractOptions(raw);
  assert.equal(options.length, 2);
  assert.equal(options[0], '[激动] 冲上去抱住她。');
  assert.equal(options[1], '先冷静一下。');
});

test('<options> 里混入思维链时只取带前缀的行', () => {
  const raw = `<content>
何清推开门。
<options>
（4つの選択肢）を配置する。
文字数コントロール：風景のディテールを丁寧に描写する。
よし、準備完了！最高の映画的オープニングを書いてやるぞ！
>选项一：直接走进去。
>选项二：先在门口听一会儿。
</options>
</content>`;
  const options = extractOptions(raw);
  assert.equal(options.length, 2);
  assert.equal(options[0], '直接走进去。');
  assert.equal(options[1], '先在门口听一会儿。');
});

test('<options> 里全是思维链（无前缀）时不产选项', () => {
  const raw = `<content>
正文。
<options>
01 （4つの選択肢）を配置する。
02 文字数コントロール：800トークン以上は確保する。
03 よし、準備完了！
</options>
</content>`;
  assert.equal(extractOptions(raw).length, 0);
});

test('漏掉 </options> 时不污染正文，选项仍能解析', () => {
  const raw = `<content>
林栖点了点头。
<options>
>选项一：去便利店看看。
>选项二：留在公寓等她。
</content>`;
  const lines = parseScript(raw);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, '林栖点了点头。');
  assert.equal(extractOptions(raw).length, 2);
});

test('思维链标签大小写不一致也剥得掉', () => {
  const raw = '<content><Think>内部推理</think>林栖[平静]:"走吧。"</content>';
  const [line] = parseScript(raw);
  assert.equal(line.speaker, '林栖');
  assert.ok(!line.text.includes('内部推理'));
});

test('思维链里写了 <options> 字面量时不会吞掉正文与真选项', () => {
  const raw = `<konatan_planning~>
- 思考をすぐ日本語に切り替える！
- 本文の前に <tucao>、本文の後に <options>（4つの選択肢）を配置する。
- 文字数コントロール：800トークン以上。
</konatan_planning~><tucao>这是第一幕的吐槽。</tucao>社团楼二层的走廊里没开灯。

何清站在走廊中段的那扇木门前。

<options>
>选项一：走过去看看那扇门。
>选项二：先敲两下门。
</options>`;

  const playable = extractPlayable(raw);
  assert.ok(playable.includes('社团楼二层的走廊里没开灯'), '正文第一段应保留');
  assert.ok(playable.includes('何清站在走廊中段'), '正文第二段应保留');
  assert.ok(!playable.includes('4つの選択肢'), '思维链不应进正文');
  assert.ok(!playable.includes('这是第一幕的吐槽'), 'tucao 不应进正文');

  const options = extractOptions(raw);
  assert.equal(options.length, 2);
  assert.equal(options[0], '走过去看看那扇门。');
  assert.equal(options[1], '先敲两下门。');
});

test('konatan_planning 不带波浪号时也能剥', () => {
  const raw = '<konatan_planning>内部计划</konatan_planning><content>林栖点了点头。</content>';
  const lines = parseScript(raw);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].text, '林栖点了点头。');
});

test('正文提到 <options> 字面量但真的没有选项时不产选项', () => {
  const raw = '<content>她指了指白板右下角，那里写着"下次讨论 <options> 怎么写"。</content>';
  assert.equal(extractOptions(raw).length, 0);
  const [line] = parseScript(raw);
  assert.ok(line.text.includes('options'));
});

test('楼层标记（第2楼）整行被丢弃', () => {
  const raw = '<content>（第2楼）\n林栖点了点头。\n【第3楼】\n她转过身。\n第 4 层\n走廊空了。</content>';
  const lines = parseScript(raw);
  assert.equal(lines.length, 3);
  assert.ok(!lines.some(line => /第\s*\d+\s*[楼层層]/.test(line.text)));
});

test('引号对白推断不出说话人时留空，不挂默认名', () => {
  const raw = '<content>走廊里没有开灯。\n"你好。"</content>';
  const lines = parseScript(raw, { names: ['林栖'], defaultSpeaker: '' });
  assert.equal(lines[1].type, 'dialog');
  assert.equal(lines[1].speaker, undefined);
});

test('正文提到卡名不会把后续对白全标成卡名', () => {
  const raw = '<content>她低声提起逢魔町这个词。\n"你好。"\n"请进。"</content>';
  // names 里没有卡名（逢魔町），所以不会被 findMentioned 捕获
  const lines = parseScript(raw, { names: ['林栖'], defaultSpeaker: '' });
  assert.equal(lines[1].speaker, undefined);
  assert.equal(lines[2].speaker, undefined);
});

test('给出了默认说话人时，推断失败才回落到它', () => {
  const raw = '<content>门开着。\n"进来吧。"</content>';
  const lines = parseScript(raw, { names: ['林栖'], defaultSpeaker: '何清' });
  assert.equal(lines[1].speaker, '何清');
});

test('同一角色的全名与简称归一到同一个名字', () => {
  const raw = `<content>
霜序[平静]:"你来了。"
谢霜序[平静]:"坐吧。"
霜序[平静]:"喝茶吗？"
</content>`;
  const lines = parseScript(raw, { aliases: { 霜序: '谢霜序' } });
  assert.deepEqual(
    lines.map(line => line.speaker),
    ['谢霜序', '谢霜序', '谢霜序'],
  );
});

test('小说体推断出来的简称也会归一', () => {
  const raw = '<content>霜序抬起头，把杯子推过来。\n"你来了。"</content>';
  const lines = parseScript(raw, {
    names: ['谢霜序', '霜序'],
    aliases: { 霜序: '谢霜序' },
  });
  assert.equal(lines[1].speaker, '谢霜序');
});

test('归一后说话人集合只剩一个键（立绘不会出两套）', () => {
  const raw = `<content>
霜序[平静]:"嗯。"
谢霜序[平静]:"……"
霜序[平静]:"走吧。"
</content>`;
  const lines = parseScript(raw, { aliases: { 霜序: '谢霜序' } });
  const unique = new Set(lines.map(line => line.speaker).filter(Boolean));
  assert.equal(unique.size, 1);
});

test('名字:"台词"（无情绪标签）且名字已知 → 精确识别并归一', () => {
  const raw = '<content>霜序:"你来了。"</content>';
  const lines = parseScript(raw, {
    names: ['谢霜序', '霜序'],
    aliases: { 霜序: '谢霜序' },
  });
  assert.equal(lines[0].type, 'dialog');
  assert.equal(lines[0].speaker, '谢霜序');
});

test('未知名字的 名字:"台词" 不当说话人', () => {
  const raw = '<content>注意:"别碰那个。"</content>';
  const lines = parseScript(raw, { names: ['林栖'], aliases: {} });
  assert.equal(lines[0].type, 'narrator');
});

test('[人物:名字]"台词" 精确取说话人并归一', () => {
  const raw = `<content>
[人物:霜序]“你来了。”
[人物:谢霜序]：“坐吧。”
</content>`;
  const lines = parseScript(raw, { aliases: { 霜序: '谢霜序' } });
  assert.equal(lines.length, 2);
  assert.equal(lines[0].type, 'dialog');
  assert.equal(lines[0].speaker, '谢霜序');
  assert.equal(lines[1].speaker, '谢霜序');
});

test('战斗标签进入，优先采用标签里的敌方名称', () => {
  const state = detectBattleState('[combat:start|裂隙妖影]\n敌方名称：旧敌人\n敌方弱点：雷击');
  assert.deepEqual(state, {
    signal: true, enemyName: '裂隙妖影', weakness: '雷击', highThreat: false, exitOutcome: 'victory',
  });
});

test('讨伐完成优先于战后提到的进战标记', () => {
  const state = detectBattleState('【讨伐成功】\n【重击】已被封住。\n敌方护盾：无');
  assert.equal(state.signal, false);
  assert.equal(state.exitOutcome, 'victory');
});

test('撤离中英文协议和非战斗意图', () => {
  for (const raw of ['【撤离成功】', '[battle:end|retreat]', '下回合意图：非战斗状态 · 暂避']) {
    assert.equal(detectBattleState(raw).signal, false);
    assert.equal(detectBattleState(raw).exitOutcome, 'disengage');
  }
});

test('JSONPatch 布尔值覆盖正文，保留显式未知弱点与结构化退出意图', () => {
  const raw = `<JSONPatch>[
    {"op":"replace","path":"/战局/战斗中","value":false},
    {"op":"replace","path":"/战局/敌方名称","value":"迷雾"},
    {"op":"replace","path":"/战局/敌方弱点","value":"未勘破"},
    {"op":"replace","path":"/战局/下回合意图","value":"安全脱身"}
  ]</JSONPatch>【进入战斗】\n敌方弱点：雷击`;
  assert.deepEqual(detectBattleState(raw), {
    signal: false, enemyName: '迷雾', weakness: null, highThreat: false, exitOutcome: 'disengage',
  });
});

test('结构化进战覆盖正文结束标记，高危意图来自变量块', () => {
  const raw = '<UpdateVariable>{"battle":{"active":true,"nextIntent":"蓄力抹杀","weakness":"冰"}}</UpdateVariable>【战斗结束】';
  const state = detectBattleState(raw);
  assert.equal(state.signal, true);
  assert.equal(state.highThreat, true);
  assert.equal(state.weakness, '冰');
});

test('独立读取思维链中的变量块，忽略其中的非结构化描述', () => {
  const raw = '<konatan_planning~>蓄力、撤离、【遭遇战】<UpdateVariable><JSONPatch>[{"path":"/battle/active","op":"add","value":true}]</JSONPatch></UpdateVariable></konatan_planning~><content>安静的路口。</content>';
  assert.deepEqual(detectBattleState(raw), {
    signal: true, enemyName: '未知目标', weakness: null, highThreat: false, exitOutcome: 'victory',
  });
});

test('旧 UpdateVariable 调用只读字面量，并采用最后一次更新', () => {
  const raw = '<UpdateVariable>_.set("战局.战斗中", false, true); _.set("战局.敌方名称", "影侍"); _.set("battle/active", false);</UpdateVariable>';
  assert.equal(detectBattleState(raw).signal, false);
  assert.equal(detectBattleState(raw).enemyName, '影侍');
});

test('无有效战斗信号时维持上一态', () => {
  for (const raw of [
    '日常街景，远处传来笑声。',
    '<think>【战斗开始】</think><analysis>下回合意图：蓄力</analysis><thinking>【遭遇战】</thinking>午饭时间。',
    '<konatan_planning~>【遭遇战】与敌方护盾：无</konatan_planning~>午饭时间。',
    '<JSONPatch>{"battle/active":"false"}</JSONPatch>安静的路口。',
    '<options>下回合意图：蓄力</options>午饭时间。',
  ]) assert.equal(detectBattleState(raw).signal, null);
});

test('正文护盾、近战标记和高危意图均可识别，弱点无时返回 null', () => {
  assert.equal(detectBattleState('敌方护盾：满').signal, true);
  assert.equal(detectBattleState('下回合意图：').signal, true);
  assert.equal(detectBattleState('【破防僵直】').signal, true);
  const state = detectBattleState('下回合意图：致命重击\n敌方：夜巡者\n敌方弱点：无');
  assert.equal(state.signal, true);
  assert.equal(state.highThreat, true);
  assert.equal(state.enemyName, '夜巡者');
  assert.equal(state.weakness, null);
});

test('变量协议只供状态提取，不进入播放正文', () => {
  const raw = '<content>雨停了。<JSONPatch>{"battle/active":true}</JSONPatch></content><UpdateVariable>隐藏</UpdateVariable>';
  assert.equal(extractPlayable(raw), '雨停了。');
  assert.equal(detectBattleState(raw).signal, true);
});

test('守境 MVU 更新块中的伪正文和伪选项均不进入播放器', () => {
  for (const tag of ['UpdateVariable', 'updatevariable', 'VariableUpdate', 'Analysis', 'JSONPatch', 'json_patch']) {
    const hidden = '<' + tag + '><content>模型内部记录</content>\n<options>\n选项一：伪选项\n选项二：伪选项二\n</options></' + tag + '>';
    const raw = hidden + '\n<content>林栖[平静]:"茶还热。"</content>\n<options>\n选项一：接过热茶\n选项二：查看信封\n</options>';
    assert.deepEqual(parseScript(raw).map(line => line.text), ['茶还热。'], tag);
    assert.deepEqual(extractOptions(raw), ['接过热茶', '查看信封'], tag);
    assert.deepEqual(extractOptions('<options>\n选项一：接过热茶\n' + hidden + '\n选项二：查看信封\n</options>'), ['接过热茶', '查看信封'], tag);
  }
});

console.log(`\n${passed} passed`);
