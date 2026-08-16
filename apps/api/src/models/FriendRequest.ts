import mongoose from 'mongoose';

const friendRequestSchema = new mongoose.Schema({
  requester: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipientEmail: { type: String, required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  token: { type: String, required: true, unique: true },
  status: { type: String, enum: ['pending', 'accepted', 'cancelled'], default: 'pending' }
}, { timestamps: true });

export const FriendRequest = mongoose.model('FriendRequest', friendRequestSchema);
