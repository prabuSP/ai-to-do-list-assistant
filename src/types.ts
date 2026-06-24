export interface Task {
  id: string;
  title: string;
  description: string;
  status: "todo" | "in_progress" | "done";
  priority: "high" | "medium" | "low";
  dueDate: string; // ISO String
  estimatedDuration: number; // in minutes
  category: string;
  createdAt: string; // ISO String
}

export interface ScheduleBlock {
  id: string;
  taskId: string;
  taskTitle: string;
  startTime: string; // ISO String
  endTime: string; // ISO String
  isFixed?: boolean;
}

export interface UserSettings {
  userId: string;
  workStartHour: number; // e.g. 9
  workEndHour: number; // e.g. 17
  productivityMethod: "time-blocking" | "eat-the-frog" | "eisenhower" | "pomodoro";
}

export interface AIRecommendation {
  taskId: string;
  taskTitle: string;
  recommendation: string;
  actionableStep: string;
}

export interface FocusPlan {
  focusStrategy: string;
  explanation: string;
  prioritizedSequence: { taskId: string; taskTitle: string; reason: string }[];
  atRiskTasks: { taskId: string; taskTitle: string; reason: string }[];
  smartRecommendations: AIRecommendation[];
  dailyInspirationalQuote: string;
}
