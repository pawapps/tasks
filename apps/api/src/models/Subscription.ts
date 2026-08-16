import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false },
  subscription: { type: Object, required: true },
}, { timestamps: true });

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
