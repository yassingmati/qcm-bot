const mongoose = require("mongoose");
const { Schema } = mongoose;

/**
 * Quiz
 * - category: ex 'py' or 'algo'
 * - points: points reward when correct
 * - attemptLimit: null or number (max attempts per user; null = unlimited)
 * - retryCooldown: seconds between attempts (optional)
 * - explanationVisibleAfterFirstAttempt: boolean
 */
const QuizSchema = new Schema({
  guildId: { type: String, index: true, required: true },
  question: { type: String, required: true },
  options: { type: [String], required: true },
  correctIndex: { type: Number, required: true },
  category: { type: String, default: "general", index: true },
  points: { type: Number, default: 5 },
  difficulty: { type: String, default: "moyen", index: true },
  attemptLimit: { type: Number, default: null }, // null => unlimited
  retryCooldown: { type: Number, default: 0 }, // seconds
  explanation: { type: String, default: "" },
  explanationAfterAttempt: { type: Boolean, default: true }, // show explanation after first attempt (if true)
  createdBy: String,
  createdAt: { type: Date, default: Date.now },
});
QuizSchema.index({ guildId: 1, category: 1, createdAt: -1 });

/**
 * Score per user (global)
 */
const ScoreSchema = new Schema({
  guildId: { type: String, index: true },
  userId: { type: String, index: true },
  score: { type: Number, default: 0 },
});
ScoreSchema.index({ guildId: 1, score: -1 });

/**
 * Progress: per user per quiz
 * - passed: true when user answered correctly
 * - attempts: number of attempts made
 * - lastAttemptAt: date
 */
const ProgressSchema = new Schema({
  guildId: { type: String, index: true },
  quizId: { type: Schema.Types.ObjectId, ref: "Quiz", index: true },
  userId: { type: String, index: true },
  passed: { type: Boolean, default: false },
  attempts: { type: Number, default: 0 },
  lastAttemptAt: Date,
});
ProgressSchema.index({ guildId: 1, userId: 1, quizId: 1 }, { unique: true });

/**
 * Bookmark: users can bookmark a quiz to try later
 */
const BookmarkSchema = new Schema({
  guildId: String,
  userId: String,
  quizId: { type: Schema.Types.ObjectId, ref: "Quiz" },
  createdAt: { type: Date, default: Date.now },
});
BookmarkSchema.index({ guildId: 1, userId: 1 });

/**
 * Homework: assignment record (one doc per assignment)
 * Submissions stored in Submission collection
 */
const HomeworkSchema = new Schema({
  guildId: { type: String, index: true },
  title: String,
  description: String,
  createdBy: String,
  createdAt: { type: Date, default: Date.now },
  deadline: Date,
});
HomeworkSchema.index({ guildId: 1, createdAt: -1 });

/**
 * Homework Submission (versioned)
 */
const SubmissionSchema = new Schema({
  homeworkId: { type: Schema.Types.ObjectId, ref: "Homework", index: true },
  guildId: { type: String, index: true },
  userId: { type: String, index: true },
  attachmentUrl: String,
  messageUrl: String,
  submittedAt: { type: Date, default: Date.now },
  graded: { type: Boolean, default: false },
  grade: String,
  graderId: String,
  gradeComment: String,
});
SubmissionSchema.index({ homeworkId: 1, userId: 1, submittedAt: -1 });

module.exports = {
  Quiz: mongoose.model("Quiz", QuizSchema),
  Score: mongoose.model("Score", ScoreSchema),
  Progress: mongoose.model("Progress", ProgressSchema),
  Bookmark: mongoose.model("Bookmark", BookmarkSchema),
  Homework: mongoose.model("Homework", HomeworkSchema),
  Submission: mongoose.model("Submission", SubmissionSchema),
};
