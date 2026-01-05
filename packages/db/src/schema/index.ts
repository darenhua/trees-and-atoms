import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const projectIdeas = pgTable("project_ideas", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  exactDescription: text("exact_description").notNull(),
  codebaseName: text("codebase_name").unique().notNull(),
  tags: text("tags").array().notNull().default([]),
  obsidianFilepath: text("obsidian_filepath"),
  obsidianTitle: text("obsidian_title"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  startedAt: timestamp("started_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Problems belong to started projects only (foreign key enforces relationship)
// A problem has its own lifecycle: created -> started -> completed
// Problems can have subproblems forming a recursive hierarchy (adjacency list pattern)
export const problems = pgTable("problems", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectIdeaId: uuid("project_idea_id")
    .notNull()
    .references(() => projectIdeas.id, { onDelete: "cascade" }),
  // Self-referential foreign key for hierarchical subproblems
  // null = root problem, non-null = subproblem of parent
  parentProblemId: uuid("parent_problem_id"),
  title: text("title").notNull(),
  description: text("description").notNull(),
  // startedAt being non-null means work has begun
  startedAt: timestamp("started_at", { withTimezone: true }),
  // completedAt being non-null means problem is resolved (can only be set if startedAt is set)
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
