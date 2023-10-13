module.exports = {
   root: true,
   ignorePatterns: ['projects/**/*'],
   overrides: [
      {
         files: ['*.ts'],
         parserOptions: {
            createDefaultProgram: true,
            project: ['./tsconfig.json'],
         },
         extends: [
            'plugin:@typescript-eslint/recommended',
            'plugin:@angular-eslint/recommended',
            'plugin:@angular-eslint/template/process-inline-templates',
            'plugin:prettier/recommended',
         ],
         rules: {
            '@typescript-eslint/no-empty-function': 'warn',
            '@typescript-eslint/no-inferrable-types': 'warn',
            '@angular-eslint/no-empty-lifecycle-method': 'warn',
            '@typescript-eslint/no-explicit-any': 'warn',
            '@typescript-eslint/no-unused-vars': 'warn',
            '@angular-eslint/component-selector': [
               'error',
               {
                  type: 'element',
                  prefix: 'regor',
                  style: 'kebab-case',
               },
            ],
            '@angular-eslint/directive-selector': [
               'error',
               {
                  type: 'attribute',
                  prefix: 'regor',
                  style: 'camelCase',
               },
            ],
            '@typescript-eslint/member-ordering': [
               'error',
               {
                  default: [
                     'public-static-field',
                     'protected-static-field',
                     'private-static-field',
                     'public-decorated-field',
                     'protected-decorated-field',
                     'private-decorated-field',
                     'constructor',
                     'public-decorated-method',
                     'public-instance-method',
                     'public-method',
                  ],
               },
            ],
            'prefer-arrow-callback': ['error', { allowNamedFunctions: true }],
            'prefer-arrow/prefer-arrow-functions': 'off',
            'no-underscore-dangle': 0,
         },
      },
      {
         files: ['*.html'],
         extends: ['plugin:@angular-eslint/template/recommended'],
         rules: {},
      },
      {
         files: ['*.html'],
         extends: ['plugin:prettier/recommended'],
         rules: {
            'prettier/prettier': ['error', { parser: 'angular' }],
         },
      },
   ],
   extends: ['prettier', 'plugin:prettier/recommended'],
};
