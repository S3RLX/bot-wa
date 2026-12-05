module.exports = {
  apps: [
    {
      name: 'wa-bot',
      script: 'src/index.js',
      autorestart: true,
      max_memory_restart: '400M',
      env: { NODE_ENV: 'production' },
    },
  ],
};
