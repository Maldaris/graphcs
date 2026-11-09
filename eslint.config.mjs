import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  eslint.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-unused-expressions": "off",
      // Ensure type-only exports use 'export type' for ESM compatibility
      "@typescript-eslint/consistent-type-exports": ["error", {
        fixMixedExportsWithInlineTypeSpecifier: true,
      }],
      // Disallow getter/setter syntax - causes issues with Immer proxies
      "no-restricted-syntax": ["error", {
        selector: "MethodDefinition[kind='get']",
        message: "Getters are not allowed - they cause issues with Immer proxies. Use regular methods or properties instead.",
      }, {
        selector: "MethodDefinition[kind='set']",
        message: "Setters are not allowed - they cause issues with Immer proxies. Use regular methods or properties instead.",
      }],
    }
  }
);
