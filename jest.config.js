// jest.config.js
/** @type {import('@jest/types').Config.InitialOptions} */

module.exports = {
  // Test environment
  testEnvironment: 'node',
  
  // Test patterns - support both JS and TS
  testMatch: [
    '**/src/**/__tests__/**/*.test.[jt]s?(x)',
    '**/src/**/*.test.[jt]s?(x)',
    // The CI-gate scripts carry real logic (diff scanning, report formatting)
    // and lived without any coverage until ADR-082 gave one of them a rule to
    // enforce. They are not under a `src/`, so they need their own pattern.
    '**/scripts/__tests__/**/*.test.[jt]s'
  ],
  
  // Transform configuration - ts-jest for TS, babel-jest for JS
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      tsconfig: 'tsconfig.json',
      isolatedModules: true
    }],
    '^.+\\.jsx?$': ['babel-jest', {
      presets: [
        ['@babel/preset-env', { targets: { node: 'current' } }]
      ]
    }]
  },

  // File extensions to consider
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],

  // Test timeout (increased for deployment tests)
  testTimeout: 30000,
  
  // Setup files
  setupFilesAfterEnv: [
    '<rootDir>/jest.setup.js'
  ],

  // Module paths
  moduleDirectories: ['node_modules', 'src'],

  // Coverage configuration (only collect when explicitly requested)
  collectCoverage: false,
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov'],
  collectCoverageFrom: [
    'src/commands/*.{js,ts}',
    'packages/plugin-api/src/**/*.{js,ts}',
    // Include DSL/runtime for TDD Guardian phase.
    // Runtime is now the packages/runtime package (ADR-064); collected here so
    // its per-file coverage gates keep enforcing.
    'packages/dsl/src/**/*.{js,ts}',
    'packages/runtime/src/**/*.{js,ts}',
    'src/build/**/*.{js,ts}',
    '!src/**/index.{js,ts}',
    '!src/**/__tests__/**',
    '!src/**/*.test.{js,ts}',
    '!src/**/*.d.ts',          // Skip - TypeScript declaration files have no executable code
    '!packages/dsl/src/**/__tests__/**',
    '!packages/dsl/src/**/*.test.{js,ts}',
    '!packages/dsl/src/**/*.d.ts',
    '!packages/dsl/src/index.ts',
    '!src/**/fixtures/**',
    '!packages/runtime/src/**/__tests__/**',
    '!packages/runtime/src/**/*.test.{js,ts}',
    '!packages/runtime/src/**/*.d.ts',
    '!packages/runtime/src/index.ts'
  ],
  
  // Coverage thresholds. Phase 1.1 adds per-file thresholds for the four
  // newly-covered files (api.ts, schemas.ts; graphql-ws-client.ts's
  // entry went with its class in #387 — the file is an interface now)
  // and tightens the global floor.
  //
  // Targets (from the production-readiness roadmap):
  //   Commands: 90% statements / 85% branches / 90% functions / 90% lines
  //   Runtime:  95% statements / 90% branches / 100% functions / 95% lines
  //
  // Local thresholds match CI so contributors hit the same gate before push.
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    },
    // Enforce strict coverage locally for DSL Type System
    'packages/dsl/src/type-system.ts': {
      branches: 99,
      functions: 100,
      lines: 100,
      statements: 100
    },
    // Enforce strict coverage locally for Runtime BaseMFE
    'packages/runtime/src/base-mfe.ts': {
      branches: 90,
      functions: 100,
      lines: 95,
      statements: 95
    },
    // Phase 1.1: command-layer coverage targets
    'packages/plugin-api/src/commands/api.ts': {
      branches: 85,
      functions: 90,
      lines: 90,
      statements: 90
    },
    'src/commands/schemas.ts': {
      branches: 85,
      functions: 90,
      lines: 90,
      statements: 90
    }
  },

  // Handle timers
  fakeTimers: {
    enableGlobally: true
  },

  // Ignore patterns - exclude example projects and dist
  testPathIgnorePatterns: [
    '/node_modules/',
    '/dist/',
    '/examples/',
    // A generated MFE with its own jest and dependencies, like the examples (ADR-116).
    '/packages/workspace/decomposition-workspace/'
  ],

  // Test environment configuration
  testEnvironmentOptions: {
    url: 'http://localhost'
  },

  // Error handling
  bail: false,
  verbose: true,

  // Handle module mocks
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@seans-mfe/contracts$': '<rootDir>/packages/contracts/src/index.ts',
    '^@seans-mfe/contracts/(.*)$': '<rootDir>/packages/contracts/src/$1',
    '^@seans-mfe/dsl$': '<rootDir>/packages/dsl/src/index.ts',
    '^@seans-mfe/decompose$': '<rootDir>/packages/decompose/src/index.ts',
    '^@seans-mfe/flow$': '<rootDir>/packages/flow/src/index.ts',
    '^@seans-mfe/plugin-coder$': '<rootDir>/packages/plugin-coder/src/index.ts',
    '^@seans-mfe/workspace$': '<rootDir>/packages/workspace/src/index.ts',
    '^@seans-mfe/dsl/(.*)$': '<rootDir>/packages/dsl/src/$1',
    '^@seans-mfe/codegen$': '<rootDir>/packages/codegen/src/index.ts',
    '^@seans-mfe/codegen/(.*)$': '<rootDir>/packages/codegen/src/$1',
    '^@seans-mfe/plugin-bff$': '<rootDir>/packages/plugin-bff/src/index.ts',
    '^@seans-mfe/plugin-bff/(.*)$': '<rootDir>/packages/plugin-bff/src/$1',
    '^@seans-mfe/framework-swift$': '<rootDir>/packages/framework-swift/src/index.ts',
    '^@seans-mfe/framework-swift/(.*)$': '<rootDir>/packages/framework-swift/src/$1',
    '^@seans-mfe/framework-rust$': '<rootDir>/packages/framework-rust/src/index.ts',
    '^@seans-mfe/framework-rust/(.*)$': '<rootDir>/packages/framework-rust/src/$1',
    '^@seans-mfe/oclif-base$': '<rootDir>/packages/oclif-base/src/index.ts',
    '^@seans-mfe/oclif-base/(.*)$': '<rootDir>/packages/oclif-base/src/$1',
    '^@seans-mfe/framework-react$': '<rootDir>/packages/framework-react/src/index.ts',
    '^@seans-mfe/framework-react/(.*)$': '<rootDir>/packages/framework-react/src/$1',
    '^@seans-mfe/framework-angular$': '<rootDir>/packages/framework-angular/src/index.ts',
    '^@seans-mfe/framework-angular/(.*)$': '<rootDir>/packages/framework-angular/src/$1',
    '^@seans-mfe/framework-solid$': '<rootDir>/packages/framework-solid/src/index.ts',
    '^@seans-mfe/framework-solid/(.*)$': '<rootDir>/packages/framework-solid/src/$1',
    '^@seans-mfe/framework-qwik$': '<rootDir>/packages/framework-qwik/src/index.ts',
    '^@seans-mfe/framework-qwik/(.*)$': '<rootDir>/packages/framework-qwik/src/$1',
    '^sentinel$': '<rootDir>/packages/sentinel/src/index.ts',
    '^sentinel/(.*)$': '<rootDir>/packages/sentinel/src/$1'
  }
};