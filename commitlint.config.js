// commitlint.config.js
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Scope is required: feat(scope): ...
    'scope-empty': [2, 'never'],
    // Only allow service names as scopes
    'scope-enum': [
      2,
      'always',
      [
        'financial-service',
        'management-service',
        'auth-service',
        'frontend',
      ],
    ],
  },
};
