import { z } from "zod";

export const TaskSchema = z.object({
  kind: z.enum(["task", "deadline"]),
  title: z.string().trim().min(1, "Describe the task").max(300),
  due_date: z.iso.date().nullable(),
  assignee_id: z.uuid().nullable(),
});
