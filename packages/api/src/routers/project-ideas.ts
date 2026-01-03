import { db } from "@product/db";
import { projectIdeas } from "@product/db/schema/index";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod";
import { publicProcedure } from "../index";

const projectIdeaSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  exactDescription: z.string(),
  tags: z.array(z.string()),
  obsidianFilepath: z.string().nullable(),
  obsidianTitle: z.string().nullable(),
  completedAt: z.date().nullable(),
  startedAt: z.date().nullable(),
  createdAt: z.date(),
});

const createProjectIdeaSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  exactDescription: z.string().min(1),
  tags: z.array(z.string()).default([]),
  obsidianFilepath: z.string().nullable().optional(),
  obsidianTitle: z.string().nullable().optional(),
  startedAt: z.date().nullable().optional(),
});

const updateProjectIdeaSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  exactDescription: z.string().min(1).optional(),
  tags: z.array(z.string()).optional(),
  completedAt: z.date().nullable().optional(),
  startedAt: z.date().nullable().optional(),
});

export const projectIdeasRouter = {
  list: publicProcedure.output(z.array(projectIdeaSchema)).handler(() => {
    return db.select().from(projectIdeas);
  }),

  listInProgress: publicProcedure
    .output(z.array(projectIdeaSchema))
    .handler(() => {
      return db
        .select()
        .from(projectIdeas)
        .where(
          and(
            isNotNull(projectIdeas.startedAt),
            isNull(projectIdeas.completedAt)
          )
        );
    }),

  getById: publicProcedure
    .input(z.object({ id: z.string().uuid() }))
    .output(projectIdeaSchema.nullable())
    .handler(async ({ input }) => {
      const results = await db
        .select()
        .from(projectIdeas)
        .where(eq(projectIdeas.id, input.id))
        .limit(1);
      return results[0] ?? null;
    }),

  create: publicProcedure
    .input(createProjectIdeaSchema)
    .output(projectIdeaSchema)
    .handler(async ({ input }) => {
      const results = await db
        .insert(projectIdeas)
        .values({
          title: input.title,
          description: input.description,
          exactDescription: input.exactDescription,
          tags: input.tags,
          obsidianFilepath: input.obsidianFilepath ?? null,
          obsidianTitle: input.obsidianTitle ?? null,
          startedAt: input.startedAt ?? null,
        })
        .returning();
      return results[0];
    }),

  update: publicProcedure
    .input(updateProjectIdeaSchema)
    .output(projectIdeaSchema.nullable())
    .handler(async ({ input }) => {
      const { id, ...updateData } = input;
      const results = await db
        .update(projectIdeas)
        .set(updateData)
        .where(eq(projectIdeas.id, id))
        .returning();
      return results[0] ?? null;
    }),

  delete: publicProcedure
    .input(z.object({ id: z.string().uuid() }))
    .output(z.object({ success: z.boolean() }))
    .handler(async ({ input }) => {
      await db.delete(projectIdeas).where(eq(projectIdeas.id, input.id));
      return { success: true };
    }),

  startProject: publicProcedure
    .input(z.object({ id: z.string().uuid() }))
    .output(projectIdeaSchema)
    .handler(async ({ input }) => {
      const results = await db
        .update(projectIdeas)
        .set({ startedAt: new Date() })
        .where(eq(projectIdeas.id, input.id))
        .returning();
      return results[0];
    }),

  bulkCreate: publicProcedure
    .input(
      z.object({
        ideas: z.array(
          z.object({
            title: z.string().min(1),
            description: z.string().min(1),
            exactDescription: z.string().min(1),
            tags: z.array(z.string()).default([]),
            obsidianFilepath: z.string().nullable().optional(),
            obsidianTitle: z.string().nullable().optional(),
            startedAt: z.coerce.date().nullable().optional(),
            completedAt: z.coerce.date().nullable().optional(),
            createdAt: z.coerce.date().optional(),
          })
        ),
      })
    )
    .output(z.object({ inserted: z.number() }))
    .handler(async ({ input }) => {
      if (input.ideas.length === 0) {
        return { inserted: 0 };
      }

      const results = await db
        .insert(projectIdeas)
        .values(
          input.ideas.map((idea) => ({
            title: idea.title,
            description: idea.description,
            exactDescription: idea.exactDescription,
            tags: idea.tags,
            obsidianFilepath: idea.obsidianFilepath ?? null,
            obsidianTitle: idea.obsidianTitle ?? null,
            startedAt: idea.startedAt ?? null,
            completedAt: idea.completedAt ?? null,
            createdAt: idea.createdAt ?? new Date(),
          }))
        )
        .returning();

      return { inserted: results.length };
    }),
};
