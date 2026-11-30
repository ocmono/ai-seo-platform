import type { Task } from "@contracts/workspace";

export function isOpenTask(task: Task) {
  return task.status !== "Done";
}

export function isOverdueTask(task: Task, today: string) {
  return Boolean(today && task.due && task.due < today && isOpenTask(task));
}
