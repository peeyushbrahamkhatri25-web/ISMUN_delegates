import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  json,
  varchar,
} from "drizzle-orm/pg-core";

export interface QuestionResponse {
  question: string;
  answer: string;
  committee?: string; // which committee this question belongs to
}

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 100 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: varchar("role", { length: 20 }).notNull().default("committee"),
  committee: varchar("committee", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const committees = pgTable("committees", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  quota: integer("quota").default(50),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const delegates = pgTable("delegates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  school: text("school"),
  grade: text("grade"),
  city: text("city"),
  experience: text("experience"),
  foodPreference: text("food_preference"),
  preference1: text("preference1"),
  preference2: text("preference2"),
  preference3: text("preference3"),
  // Stores all question/answer pairs as [{question, answer, committee}]
  responses: json("responses").$type<QuestionResponse[]>().default([]),
  // Legacy fields kept for backward compat
  answer1: text("answer1"),
  answer2: text("answer2"),
  currentCommittee: text("current_committee"),
  currentPreferenceLevel: integer("current_preference_level").default(1),
  currentStatus: varchar("current_status", { length: 20 }).default("pending"),
  selectedCommittee: text("selected_committee"),
  rejectedCommittees: json("rejected_committees").$type<string[]>().default([]),
  accepted: boolean("accepted").default(false),
  locked: boolean("locked").default(false),
  rating: integer("rating"),
  notes: text("notes"),
  submissionTime: timestamp("submission_time"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const activityLog = pgTable("activity_log", {
  id: serial("id").primaryKey(),
  delegateId: integer("delegate_id").notNull(),
  delegateName: text("delegate_name"),
  action: varchar("action", { length: 30 }).notNull(),
  fromCommittee: text("from_committee"),
  toCommittee: text("to_committee"),
  performedBy: text("performed_by"),
  details: text("details"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
