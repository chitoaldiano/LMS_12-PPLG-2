import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface IPasswordResetRequest extends Document {
  user: Types.ObjectId;
  identifier: string;
  catatan?: string;
  status: "pending" | "approved" | "rejected";
  diprosesOleh?: Types.ObjectId | null;
  waktuDiproses?: Date | null;
}

const PasswordResetRequestSchema = new Schema<IPasswordResetRequest>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    identifier: { type: String, required: true, trim: true },
    catatan: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    diprosesOleh: { type: Schema.Types.ObjectId, ref: "User", default: null },
    waktuDiproses: { type: Date, default: null },
  },
  { timestamps: true }
);

PasswordResetRequestSchema.index({ status: 1, createdAt: -1 });

export default (mongoose.models.PasswordResetRequest as Model<IPasswordResetRequest>) ||
  mongoose.model<IPasswordResetRequest>("PasswordResetRequest", PasswordResetRequestSchema);
