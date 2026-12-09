import { Schema, model, models } from "mongoose";

const AttendanceSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: Date, required: true, index: true }, // Calendar-day marker: UTC midnight of the company-local day (see lib/attendance-day.ts)
    checkIn: { type: Date, default: Date.now },
    checkOut: { type: Date },
    status: { type: String, enum: ["present", "leave"], default: "present" },
    // Overtime accrued for this day: worked hours beyond the policy minimum
    // (company minWorkHours) once a check-out is recorded.
    overtimeMinutes: { type: Number, default: 0 },
  },
  { timestamps: true }
);

AttendanceSchema.index({ user: 1, date: 1 }, { unique: true });

if (process.env.NODE_ENV === "development") {
  delete (models as any).Attendance;
}

export const Attendance = models.Attendance || model("Attendance", AttendanceSchema);
