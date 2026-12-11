import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 50,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, result) {
        return {
          id: result._id.toString(),
          name: result.name,
          email: result.email,
          createdAt: result.createdAt,
        };
      },
    },
  },
);

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
