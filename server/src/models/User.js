import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [60, 'Name cannot exceed 60 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true, // creates the unique index { email: 1 }
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      // Never returned by queries unless asked for with .select('+passwordHash').
      select: false,
    },
    // Optional, and missing until the user chooses one.
    username: { type: String, trim: true, lowercase: true, minlength: 3, maxlength: 30 },
    // When the profile photo was last changed; null without a photo (see ProfilePhoto.js).
    photoUpdatedAt: { type: Date, default: null },
    // null: not chosen yet, the browser decides.
    theme: { type: String, enum: ['light', 'dark', 'system', null], default: null },
    // What the user wants to be told about. Used in services/notificationService.js.
    notifications: {
      documentReady: { type: Boolean, default: true },
      documentFailed: { type: Boolean, default: true },
      email: { type: Boolean, default: false }, // also by email
      security: { type: Boolean, default: true },
    },
    // Part of every login token. Raising it ends all existing logins.
    tokenVersion: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      // Shape sent to clients: { id, name, username, email, photoUpdatedAt, theme,
      // notifications, createdAt, updatedAt }.
      // Internal fields are stripped whenever a user is sent as JSON.
      transform: (doc, ret) => {
        ret.id = String(ret._id);
        ret.username ??= null;
        delete ret._id;
        delete ret.passwordHash;
        delete ret.tokenVersion;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Unique, but only among users who have one.
userSchema.index({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } });

export default mongoose.model('User', userSchema);
