import dotenv from 'dotenv';
import mongoose from 'mongoose';
import app from './app';

dotenv.config();

const PORT = process.env.PORT || 4000;

async function main() {
  const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/task-tracker';
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');

  app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
