import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  name: { type: String },
  avatar: { type: String, default: 'initial' },
  friends: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  passwordHash: { type: String, required: true },
  isVerified: { type: Boolean, default: false }
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
