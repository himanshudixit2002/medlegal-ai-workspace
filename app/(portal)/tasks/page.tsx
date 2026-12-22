import type { Metadata } from "next";
import { TasksView } from "@/components/tasks-view";
import { getAgenda, getTasks } from "@/lib/agenda";
import { requireProfile } from "@/lib/auth";
import { getPersonNames } from "@/lib/cases";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage() {
  const profile = await requireProfile();
  const tasks = await getTasks();
  const [agenda, names] = await Promise.all([getAgenda(tasks), getPersonNames()]);
  return <TasksView tasks={tasks} agenda={agenda} names={names} profileId={profile.id} today={new Date().toISOString().slice(0, 10)} />;
}
