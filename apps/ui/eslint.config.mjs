import path from "node:path";
import { fileURLToPath } from "node:url";
import js from "@eslint/js";
import { FlatCompat } from "@eslint/eslintrc";
import angular from "angular-eslint";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const compat = new FlatCompat({
    baseDirectory: __dirname,
    recommendedConfig: js.configs.recommended,
    allConfig: js.configs.all
});

export default [{
    ignores: ["projects/**/*"],
}, ...compat.extends("prettier", "plugin:prettier/recommended"), ...compat.extends(
    "plugin:@typescript-eslint/recommended",
    "plugin:prettier/recommended",
).map(config => ({
    ...config,
    files: ["**/*.ts"],
})), ...angular.configs.tsRecommended.map(config => ({
    ...config,
    files: ["**/*.ts"],
})), {
    files: ["**/*.ts"],
    processor: angular.processInlineTemplates,

    languageOptions: {
        ecmaVersion: 5,
        sourceType: "script",

        parserOptions: {
            projectService: true,
            tsconfigRootDir: __dirname,
        },
    },

    rules: {
        "@typescript-eslint/no-empty-function": "warn",
        "@typescript-eslint/no-inferrable-types": "warn",
        "@angular-eslint/no-empty-lifecycle-method": "warn",
        // Migration sets ChangeDetectionStrategy.Eager to keep current behavior; OnPush is a separate change.
        "@angular-eslint/prefer-on-push-component-change-detection": "off",
        "@typescript-eslint/no-explicit-any": "warn",
        "@typescript-eslint/no-unused-vars": "warn",
        "@typescript-eslint/consistent-type-definitions": ["error", "type"],

        "@angular-eslint/component-selector": ["error", {
            type: "element",
            prefix: "regor",
            style: "kebab-case",
        }],

        "@angular-eslint/directive-selector": ["error", {
            type: "attribute",
            prefix: "regor",
            style: "camelCase",
        }],

        "@typescript-eslint/member-ordering": ["error", {
            default: [
                "public-static-field",
                "protected-static-field",
                "private-static-field",
                "public-decorated-field",
                "protected-decorated-field",
                "private-decorated-field",
                "constructor",
                "public-decorated-method",
                "public-instance-method",
                "public-method",
            ],
        }],

        "prefer-arrow-callback": ["error", {
            allowNamedFunctions: true,
        }],

        "prefer-arrow/prefer-arrow-functions": "off",
        "no-underscore-dangle": 0,
    },
}, ...angular.configs.templateRecommended.map(config => ({
    ...config,
    files: ["**/*.html"],
})), {
    files: ["**/*.html"],
    rules: {},
}, ...compat.extends("plugin:prettier/recommended").map(config => ({
    ...config,
    files: ["**/*.html"],
})), {
    files: ["**/*.html"],

    rules: {
        "prettier/prettier": ["error", {
            parser: "angular",
        }],
    },
}];