import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'public/**/*', 'tests/**/*', 'server.js', 'scripts/**/*', 'firestore.rules.test.ts'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
