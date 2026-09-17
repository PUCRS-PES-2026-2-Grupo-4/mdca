// commitlint.config.js
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Scope is required: feat(scope): ...
    'scope-empty': [2, 'never'],
    // Only allow service names and general scopes
    'scope-enum': [
      2,
      'always',
      [
        // Services (trigger release-please)
        'financial-service',
        'management-service',
        'auth-service',
        'frontend',
        // General (no release triggered)
        'repo',
        'ci',
        'docs',
        'infra',
      ],
    ],
  },
};
