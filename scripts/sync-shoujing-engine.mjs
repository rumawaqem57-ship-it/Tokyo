import { createHash, randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const destination = fileURLToPath(new URL('../src/koi/battle/combat-engine.generated.mjs', import.meta.url));
const requiredFunctions = ['createBattleState', 'getAvailableCards', 'getEnemyIntent', 'resolveTurn', 'formatCompactCombatTag', 'compileTacticalPrompt'];
const requiredTables = ['COMBAT_RULES', 'TUNING_ACTIONS', 'ENGRAVINGS', 'ENEMIES', 'HEROES'];
const header = /^\/\/ AUTO-SYNCED FROM [^\r\n]+ \(sha256: ([a-f0-9]{64})\)\r?\n\/\/ Do not edit manually[^\r\n]*\r?\n\r?\n/;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function verifyEngine(file) {
  const bytes = await readFile(file);
  const match = header.exec(bytes.toString('utf8'));
  const body = match ? bytes.subarray(Buffer.byteLength(match[0])) : bytes;
  const hash = sha256(body);
  if (match && match[1] !== hash) {
    // Git 的文本换行转换可能只改变换行符。同步时仍记录源文件实际字节的摘要。
    const lf = body.toString('utf8').replace(/\r\n/g, '\n');
    if (![sha256(lf), sha256(lf.replace(/\n/g, '\r\n'))].includes(match[1])) {
      throw new Error(`SHA-256 不匹配：${file}`);
    }
  }
  const engine = await import(pathToFileURL(file).href);
  for (const name of requiredFunctions) {
    if (typeof engine[name] !== 'function') throw new Error(`缺少引擎函数 ${name}`);
  }
  for (const name of requiredTables) {
    if (!engine[name] || typeof engine[name] !== 'object') throw new Error(`缺少引擎数据 ${name}`);
  }
  return { body, hash };
}

async function main(args) {
  if (args.length === 0) {
    const { hash } = await verifyEngine(destination);
    console.log(`守境战斗引擎校验通过（SHA-256 ${hash}）`);
    return;
  }
  if (args.length !== 2 || args[0] !== '--from') throw new Error('用法：node scripts/sync-shoujing-engine.mjs [--from <path>]');
  const source = resolve(args[1]);
  const { body, hash } = await verifyEngine(source);
  const sourceName = basename(source).replace(/[\r\n]/g, ' ');
  const temp = `${destination}.${randomUUID()}.tmp.mjs`;
  const stamp = `// AUTO-SYNCED FROM ${sourceName} (sha256: ${hash})\n// Do not edit manually; re-run node scripts/sync-shoujing-engine.mjs after updating worldbook combat engine.\n\n`;
  try {
    await writeFile(temp, Buffer.concat([Buffer.from(stamp), body]), { flag: 'wx' });
    await verifyEngine(temp);
    await rename(temp, destination);
  } finally {
    await rm(temp, { force: true });
  }
  console.log(`守境战斗引擎已同步（SHA-256 ${hash}）`);
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
