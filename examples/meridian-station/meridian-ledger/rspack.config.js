const rspack = require('@rspack/core');
const { ModuleFederationPlugin } = rspack.container;
const path = require('path');

/** @type {import('@rspack/cli').Configuration} */
module.exports = {
  entry: {
    main: './src/index.tsx',
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    publicPath: 'auto',
    // Content-hashed filenames let the immutable-cache headers in the nginx
    // config be safe: a new build emits new filenames, so clients never serve
    // a stale bundle. remoteEntry.js is exempt (fixed name, served no-cache).
    filename: '[name].[contenthash].js',
    chunkFilename: '[name].[contenthash].js',
    clean: true,
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.jsx', '.js', '.json'],
    // @seans-mfe-tool/runtime is resolved as a workspace dependency via the
    // monorepo's npm workspaces (declared at the repo root). rspack walks up
    // node_modules and picks it up via the symlink created on `npm install`.
    // node_modules order: app-local first, then upward (workspace root).
    modules: [path.resolve(__dirname, 'node_modules'), 'node_modules'],
  },
  devServer: {
    port: 5009,
    host: '0.0.0.0',
    hot: true,
    historyApiFallback: true,
    static: {
      directory: path.join(__dirname, 'public'),
      publicPath: '/static',
    },
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "X-Requested-With, content-type, Authorization"
    }
  },
  module: {
    rules: [
      {
        // Solid JSX is a compiler transform (ADR-130): babel-preset-solid turns
        // it into DOM templates plus fine-grained effects. SWC's React
        // transform would emit createElement calls that nothing here provides.
        test: /\.(jsx?|tsx?)$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: ['babel-preset-solid', '@babel/preset-typescript'],
          },
        },
      },
      {
        test: /\.css$/,
        use: [
          {
            loader: 'builtin:lightningcss-loader',
            options: {
              targets: 'defaults'
            }
          }
        ],
        type: 'css'
      }
    ],
  },
  plugins: [
    new rspack.DefinePlugin({
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
    }),
    new rspack.HtmlRspackPlugin({
      template: path.join(__dirname, 'public/index.html'),
      inject: true,
      publicPath: '/'
    }),
    new ModuleFederationPlugin({
      name: 'meridian_ledger',
      filename: 'remoteEntry.js',
      exposes: {
        './App': './src/remote.tsx',
      },
      // NOTE on `eager: true`: shared singletons are bundled eagerly so this MFE
      // also runs standalone (its own index.tsx entry) without a host providing
      // them. The tradeoff is a larger remote bundle. In a shell-only deployment
      // where the host owns these singletons, set `eager: false` here and ensure
      // the shell provides them eagerly. See ADR-044.
      //
      // `solid-js/web` and `solid-js/store` are listed beside `solid-js`
      // because a subpath is its own share key: sharing only the root lets a
      // host and this remote each run a reactive runtime of their own (ADR-130).
      shared: {
        'solid-js': {
          singleton: true,
          requiredVersion: '~1.9.9',
          eager: true
        },
        'solid-js/web': {
          singleton: true,
          requiredVersion: '~1.9.9',
          version: require('solid-js/package.json').version,
          eager: true
        },
        'solid-js/store': {
          singleton: true,
          requiredVersion: '~1.9.9',
          version: require('solid-js/package.json').version,
          eager: true
        }
      },
    }),
  ]
};