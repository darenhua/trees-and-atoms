import { db } from "@product/db";
import { problems, projectIdeas } from "@product/db/schema/index";
import { and, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { publicProcedure } from "../index";

const problemSchema = z.object({
  id: z.string().uuid(),
  projectIdeaId: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  startedAt: z.date().nullable(),
  completedAt: z.date().nullable(),
  createdAt: z.date(),
});

const createProblemSchema = z.object({
  projectIdeaId: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().min(1),
});

const updateProblemSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
});

export const problemsRouter = {
  listByProject: publicProcedure
    .input(z.object({ projectIdeaId: z.string().uuid() }))
    .output(z.array(problemSchema))
    .handler(async ({ input }) => {
      return db
        .select()
        .from(problems)
        .where(eq(problems.projectIdeaId, input.projectIdeaId));
    }),

  getById: publicProcedure
    .input(z.object({ id: z.string().uuid() }))
    .output(problemSchema.nullable())
    .handler(async ({ input }) => {
      const results = await db
        .select()
        .from(problems)
        .where(eq(problems.id, input.id))
        .limit(1);
      return results[0] ?? null;
    }),

  create: publicProcedure
    .input(createProblemSchema)
    .output(problemSchema)
    .handler(async ({ input }) => {
      // Verify project exists and is started
      const project = await db
        .select()
        .from(projectIdeas)
        .where(
          and(
            eq(projectIdeas.id, input.projectIdeaId),
            isNotNull(projectIdeas.startedAt)
          )
        )
        .limit(1);

      if (project.length === 0) {
        throw new Error("Project not found or not started");
      }

      const results = await db
        .insert(problems)
        .values({
          projectIdeaId: input.projectIdeaId,
          title: input.title,
          description: input.description,
        })
        .returning();
      return results[0];
    }),

  update: publicProcedure
    .input(updateProblemSchema)
    .output(problemSchema.nullable())
    .handler(async ({ input }) => {
      const { id, ...updateData } = input;
      const results = await db
        .update(problems)
        .set(updateData)
        .where(eq(problems.id, id))
        .returning();
      return results[0] ?? null;
    }),

  delete: publicProcedure
    .input(z.object({ id: z.string().uuid() }))
    .output(z.object({ success: z.boolean() }))
    .handler(async ({ input }) => {
      await db.delete(problems).where(eq(problems.id, input.id));
      return { success: true };
    }),

  start: publicProcedure
    .input(z.object({ id: z.string().uuid() }))
    .output(problemSchema)
    .handler(async ({ input }) => {
      const results = await db
        .update(problems)
        .set({ startedAt: new Date() })
        .where(eq(problems.id, input.id))
        .returning();
      if (results.length === 0) {
        throw new Error("Problem not found");
      }
      return results[0];
    }),

  complete: publicProcedure
    .input(z.object({ id: z.string().uuid() }))
    .output(problemSchema)
    .handler(async ({ input }) => {
      // Verify problem is started before completing
      const existing = await db
        .select()
        .from(problems)
        .where(and(eq(problems.id, input.id), isNotNull(problems.startedAt)))
        .limit(1);

      if (existing.length === 0) {
        throw new Error("Problem not found or not started");
      }

      const results = await db
        .update(problems)
        .set({ completedAt: new Date() })
        .where(eq(problems.id, input.id))
        .returning();
      return results[0];
    }),

  // Get a random started project for testing
  getRandomStartedProject: publicProcedure
    .output(
      z
        .object({
          id: z.string().uuid(),
          title: z.string(),
        })
        .nullable()
    )
    .handler(async () => {
      const results = await db
        .select({ id: projectIdeas.id, title: projectIdeas.title })
        .from(projectIdeas)
        .where(isNotNull(projectIdeas.startedAt))
        .limit(1);
      return results[0] ?? null;
    }),
};
