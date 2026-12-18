import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import HtmlWebpackPlugin from 'html-webpack-plugin';

const require = createRequire(import.meta.url);
const HtmlInlineScriptPlugin = require('html-inline-script-webpack-plugin');
const webpackRequire = createRequire(require.resolve('webpack'));
const TerserPlugin = webpackRequire('minimizer-webpack-plugin');

const ROOT = fs.realpathSync(import.meta.dirname);
const DEFAULT_PROJECT = 'koi';

/**
 * 按项目名构建：src/<project>/index.html + index.ts 或 index.tsx → dist/<project>/index.html。
 * CSS 经 PostCSS 处理后随脚本注入，Koi 生产构建会无损压缩 CSS 文本。
 */
export default (env = {}, argv = {}) => {
  const project = String(env.project || DEFAULT_PROJECT).replace(/[^a-zA-Z0-9_-]/g, '');
  const projectDir = path.join(ROOT, 'src', project);
  const template = path.join(projectDir, 'index.html');
  const tsxEntry = path.join(projectDir, 'index.tsx');
  const tsEntry = path.join(projectDir, 'index.ts');
  const entry = fs.existsSync(tsxEntry) ? tsxEntry : tsEntry;

  if (!project) throw new Error('[build] 项目名不能为空');
  if (!fs.existsSync(template)) throw new Error(`[build] 缺少页面模板：${template}`);
  if (!fs.existsSync(entry)) throw new Error(`[build] 缺少入口文件：${tsxEntry} 或 ${tsEntry}`);

  const mode = argv.mode ?? 'production';
  const isProduction = mode === 'production';

  const cssUse = [
    'style-loader',
    { loader: 'css-loader', options: { url: false } },
    'postcss-loader',
  ];

  const packKoiCss = isProduction && project === 'koi';
  const plugins = [
    new HtmlWebpackPlugin({
      template,
      filename: 'index.html',
      scriptLoading: 'module',
      // 脚本注入到 <body> 末尾：页面 DOM 先存在，模块再初始化。
      inject: 'body',
      cache: false,
      minify: isProduction,
    }),
    new HtmlInlineScriptPlugin(),
  ];

  return {
    mode,
    context: ROOT,
    // 正式产物必须是“一个 html 文件”，所以不留 sourceMappingURL 外链；
    // 开发模式保留 source map 便于在浏览器里断点。
    devtool: isProduction ? false : 'eval-source-map',
    entry,
    output: {
      path: path.join(ROOT, 'dist', project),
      filename: 'index.js',
      publicPath: '',
      clean: true,
    },
    target: 'web',
    resolve: {
      extensions: ['.tsx', '.ts', '.jsx', '.js', '.css'],
      alias: {
        '@': path.join(ROOT, 'src'),
        react: fs.realpathSync(path.join(ROOT, 'node_modules', 'react')),
        'react-dom': fs.realpathSync(path.join(ROOT, 'node_modules', 'react-dom')),
      },
    },
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          loader: 'ts-loader',
          options: {
            transpileOnly: true,
            compilerOptions: {
              noUnusedLocals: false,
              noUnusedParameters: false,
            },
          },
          exclude: /node_modules/,
        },
        {
          test: /\.css$/i,
          use: packKoiCss
            ? [path.join(ROOT, 'scripts', 'pack-koi-css.cjs')]
            : cssUse,
        },
      ],
    },
    plugins,
    optimization: {
      minimize: isProduction,
      minimizer: [new TerserPlugin({
        extractComments: false,
        terserOptions: {
          ecma: 2020,
          module: true,
          toplevel: true,
          format: { comments: false, ecma: 2020 },
          compress: { passes: 3, ecma: 2020, module: true, toplevel: true, unsafe_arrows: true, pure_getters: true },
          mangle: { module: true, toplevel: true },
        },
      })],
    },
    performance: {
      hints: false,
    },
  };
};
