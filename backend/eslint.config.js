import js from "../front/node_modules/@eslint/js/src/index.js";
import globals from "../front/node_modules/globals/index.js";
export default [
  { ignores: ["node_modules/**"] },
  {
    ...js.configs.recommended,
    languageOptions: { globals: globals.node },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },
];
