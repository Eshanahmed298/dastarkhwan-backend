
import { createApp } from '../src/app.js';
import { db } from '../src/db/index.js';

const app = createApp();

let dbReady;

export default async function handler(req, res) {
  try {
    if (!dbReady) {
      dbReady = db.init();
    }

    await dbReady;
    return app(req, res);
  } catch (error) {
    console.error('Backend startup error:', error);

    return res.status(500).json({
      error: 'Backend startup failed',
      message: error.message,
    });
  }
}
