module.exports = {
  apps: [{
    name: 'wa-bot',
    script: 'src/index.js',
    node_args: '--disable-warning=ExperimentalWarning',
    autorestart: true,
    max_memory_restart: '400M',
    env: { NODE_ENV: 'production' },
  }],
};
