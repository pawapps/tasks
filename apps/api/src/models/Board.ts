import mongoose from 'mongoose';

const boardSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  color: { type: String },
  // shared permissions for friends: user + permissions
  shared: [{
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    admin: { type: Boolean, default: false },
    canAddTasks: { type: Boolean, default: true }
  }]
}, { timestamps: true });

export const Board = mongoose.model('Board', boardSchema);
