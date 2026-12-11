import mongoose from 'mongoose';

const allowedStatuses = ['up', 'down'];

const checkResultSchema = new mongoose.Schema(
  {
    monitor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Monitor',
      required: true,
    },
    status: {
      type: String,
      required: true,
      enum: allowedStatuses,
    },
    statusCode: {
      type: Number,
      default: null,
    },
    responseTimeMs: {
      type: Number,
      default: null,
      min: 0,
    },
    error: {
      type: String,
      default: null,
      maxlength: 200,
    },
    checkedAt: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform(doc, result) {
        result.id = result._id.toString();
        delete result._id;
        delete result.__v;
        return result;
      },
    },
  },
);

checkResultSchema.index({ monitor: 1, checkedAt: -1 });
checkResultSchema.index({ checkedAt: 1 }, { expireAfterSeconds: 2592000 });

const CheckResult = mongoose.models.CheckResult || mongoose.model('CheckResult', checkResultSchema);

export default CheckResult;
