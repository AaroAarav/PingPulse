import mongoose from 'mongoose';

const allowedIntervals = [1, 5, 10, 30, 60];
const allowedStatuses = ['up', 'down', 'unknown'];

const monitorSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2048,
      validate: {
        validator(value) {
          try {
            const parsed = new URL(value);
            const isHttp = parsed.protocol === 'http:' || parsed.protocol === 'https:';
            const hasCredentials = Boolean(parsed.username || parsed.password);
            return isHttp && !hasCredentials;
          } catch {
            return false;
          }
        },
        message: 'URL must be a valid http or https URL without credentials',
      },
    },
    intervalMinutes: {
      type: Number,
      default: 5,
      enum: allowedIntervals,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    currentStatus: {
      type: String,
      default: 'unknown',
      enum: allowedStatuses,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastStatusChangeAt: {
      type: Date,
      default: null,
    },
    nextCheckAt: {
      type: Date,
      default: () => new Date(),
    },
    lastError: {
      type: String,
      default: null,
      maxlength: 200,
    },
    lastManualCheckAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, result) {
        result.id = result._id.toString();
        delete result._id;
        delete result.__v;
        delete result.lastManualCheckAt;
        return result;
      },
    },
  },
);

// Normalize valid http/https URLs before validation and save so unique index checks match canonical URLs.
monitorSchema.pre('validate', function normalizeUrl() {
  if (typeof this.url !== 'string') {
    return;
  }

  try {
    const parsed = new URL(this.url.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      this.url = parsed.href;
    }
  } catch {
    // Let the schema validator report invalid URLs cleanly.
  }
});

monitorSchema.index({ user: 1, createdAt: -1 });
monitorSchema.index({ user: 1, url: 1 }, { unique: true });
monitorSchema.index({ isActive: 1, nextCheckAt: 1 });

const Monitor = mongoose.models.Monitor || mongoose.model('Monitor', monitorSchema);

export default Monitor;
