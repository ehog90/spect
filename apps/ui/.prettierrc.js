module.exports = {
    printWidth: 110,
    tabWidth: 3,
    singleQuote: true,
    endOfLine: "auto",
      overrides: [
        {
      files: '*.html',
      options: {
        parser: 'html'
            }
        },
        {
      files: '*.component.html',
      options: {
        parser: 'angular'
            }
        }
    ]
}