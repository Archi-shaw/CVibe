const mongoose = require('mongoose');
const logger = require('../utils/logger');

mongoose.set('strictQuery', true);

async function connectDb(url = process.env.MONGODB_URL) {
  await mongoose.connect(url, { serverSelectionTimeoutMS: 10000 });
  logger.info('MongoDB connected');
  return mongoose.connection;
}

module.exports = connectDb;
