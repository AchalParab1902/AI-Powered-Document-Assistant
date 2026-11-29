import 'dotenv/config';

// Central place for reading environment variables, so the rest of the
// code never touches process.env directly.
const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
};

env.isProduction = env.nodeEnv === 'production';

export default env;
