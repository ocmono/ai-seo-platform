import type { Task } from "@contracts/workspace";

export function isOpenTask(task: Pick<Task, "status">) {
  return task.status !== "Done";
}

export function isOverdueTask(task: Task, today: string) {
  return Boolean(today && task.due && task.due < today && isOpenTask(task));
}
