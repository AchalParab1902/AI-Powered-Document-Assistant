import mongoose from 'mongoose';

// One request for a new password or email address, confirmed with a code sent by email.
// Holds no code or token in readable form. MongoDB deletes expired ones itself.
const passwordRequestSchema = new mongoose.Schema({
  // Random, known only to the browser that asked. Guessing a code needs it, so
  // nobody else can use up the tries.
  requestId: { type: String, required: true, unique: true },
  // forgot: signed out, the code is followed by a new password.
  // change: signed in, the new password was already given.
  // email: signed in, the code goes to the new address.
  purpose: { type: String, required: true, enum: ['forgot', 'change', 'email'] },
  // null if the email has no account: such a request behaves like any other,
  // so the answers do not reveal which emails are registered.
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  codeHash: { type: String, default: null },
  attempts: { type: Number, default: 0 },
  resetTokenHash: { type: String, default: null, index: true }, // forgot, once the code was correct
  newPasswordHash: { type: String, default: null }, // change
  newEmail: { type: String, default: null }, // email
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});

export default mongoose.model('PasswordRequest', passwordRequestSchema);
