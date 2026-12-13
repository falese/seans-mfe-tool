/**
 * The serverless Halcyon: the four station components, unchanged, in one
 * page with the simulation in WebAssembly. Built by ./build.sh, which runs
 * this with the stations' own installed toolchain (no install of its own).
 */
const path = require('path');
// Resolved from the bridge's install: this directory has none of its own.
const rspack = require(require.resolve('@rspack/core', { paths: [path.resolve(__dirname, '..', 'halcyon-bridge')] }));

const H = path.resolve(__dirname, '..');
const nm = (mfe) => path.join(H, mfe, 'node_modules');
const helmSrc = path.join(H, 'halcyon-helm', 'src');
// Babel resolves presets from the working directory; name them absolutely.
const fromHelm = (pkg) => require.resolve(pkg, { paths: [path.join(H, 'halcyon-helm')] });

module.exports = {
  mode: 'production',
  entry: path.join(__dirname, 'src', 'main.tsx'),
  output: { path: path.join(__dirname, 'dist'), filename: 'halcyon.[contenthash:8].js', publicPath: 'auto', clean: true },
  resolve: {
    extensions: ['.tsx', '.ts', '.jsx', '.js', '.json'],
    // One React, one Solid, one runtime: the bridge's copies first, then the
    // helm's (Solid), then normal lookup for packages' own dependencies.
    modules: [nm('halcyon-bridge'), nm('halcyon-helm'), 'node_modules'],
  },
  resolveLoader: { modules: [nm('halcyon-helm'), nm('halcyon-bridge')] },
  module: {
    rules: [
      {
        test: /\.(jsx?|tsx?)$/,
        include: helmSrc,
        use: { loader: 'babel-loader', options: { presets: [fromHelm('babel-preset-solid'), fromHelm('@babel/preset-typescript')] } },
      },
      {
        test: /\.(jsx?|tsx?)$/,
        exclude: [helmSrc, /node_modules/],
        loader: 'builtin:swc-loader',
        options: { jsc: { parser: { syntax: 'typescript', tsx: true }, transform: { react: { runtime: 'automatic' } } } },
        type: 'javascript/auto',
      },
    ],
  },
  plugins: [
    // Each station's two platform modules → the serverless stand-ins.
    new rspack.NormalModuleReplacementPlugin(/platform\/(base-mfe\/bootstrap|bff\/bff)$/, (resource) => {
      const station = /halcyon-(bridge|helm|tactical|engineering)/.exec(resource.context)?.[1];
      if (!station) return;
      resource.request = resource.request.endsWith('bootstrap')
        ? path.join(__dirname, 'src', 'stubs', `bootstrap-${station}.ts`)
        : path.join(__dirname, 'src', 'stubs', 'bff.ts');
    }),
    new rspack.HtmlRspackPlugin({ template: path.join(__dirname, 'index.html'), inject: 'body' }),
    new rspack.DefinePlugin({ 'process.env.NODE_ENV': JSON.stringify('production') }),
  ],
  performance: { hints: false },
};
