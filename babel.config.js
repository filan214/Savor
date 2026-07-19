module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // inline-import lets Drizzle's generated migrations import `.sql` files as strings.
    plugins: [['inline-import', { extensions: ['.sql'] }]],
  };
};
