import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const projectIdeas = pgTable("project_ideas", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  exactDescription: text("exact_description").notNull(),
  tags: text("tags").array().notNull().default([]),
  obsidianFilepath: text("obsidian_filepath"),
  obsidianTitle: text("obsidian_title"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
