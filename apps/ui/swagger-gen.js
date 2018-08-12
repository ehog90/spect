const {generateTSFiles} = require('swagger-ts-generator');

const config = {
  file: './swagger.json'
};

generateTSFiles(
  config.file, // This can be either a file containing the Swagger json or the Swagger object itself
  {
    modelFolder: './src/app/entities/models',
    enumTSFile: './src/app/entities/enums.ts',
    generateClasses: false,
  }
);
