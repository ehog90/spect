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
            'plugin:@angular-eslint/ng-cli-compat',
            'plugin:@angular-eslint/ng-cli-compat--formatting-add-on',
            'plugin:@angular-eslint/template/process-inline-templates',
         ],
         rules: {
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
   ],
   extends: ['prettier', 'plugin:prettier/recommended'],
};
