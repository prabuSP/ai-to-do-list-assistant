import { useState, useEffect } from "react";
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import {
  Clock,
  Sparkles,
  Calendar,
  CheckCircle,
  AlertTriangle,
  Settings,
  Flame,
  Search,
  Filter,
  Sliders,
  Trash2,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { db } from "./firebase";
import { Task, ScheduleBlock, UserSettings, FocusPlan } from "./types";
import { TaskForm } from "./components/TaskForm";
import { CalendarView } from "./components/CalendarView";
import { CompanionHub } from "./components/CompanionHub";

const DEFAULT_SETTINGS: UserSettings = {
  userId: "default_user",
  workStartHour: 9,
  workEndHour: 17,
  productivityMethod: "time-blocking",
};

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [scheduleBlocks, setScheduleBlocks] = useState<ScheduleBlock[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [focusPlan, setFocusPlan] = useState<FocusPlan | null>(null);

  // UI state
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [showSettings, setShowSettings] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);

  // Sync tasks from Firestore
  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "tasks"), (snapshot) => {
      const items: Task[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as Task);
      });
      setTasks(items);
    });
    return () => unsubscribe();
  }, []);

  // Sync schedule blocks from Firestore
  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "schedule"), (snapshot) => {
      const items: ScheduleBlock[] = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() } as ScheduleBlock);
      });
      // Sort blocks by start time
      items.sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
      setScheduleBlocks(items);
    });
    return () => unsubscribe();
  }, []);

  // Sync settings from Firestore
  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, "userSettings", "default_user"), (docSnap) => {
      if (docSnap.exists()) {
        setSettings(docSnap.data() as UserSettings);
      } else {
        // Save defaults if none exist
        setDoc(doc(db, "userSettings", "default_user"), DEFAULT_SETTINGS);
      }
    });
    return () => unsubscribe();
  }, []);

  // Proactively generate Focus Plan on mount or when tasks change
  useEffect(() => {
    if (tasks.length > 0 && !focusPlan && !isGeneratingPlan) {
      handleGenerateFocusPlan();
    }
  }, [tasks]);

  // Operations
  const handleAddTask = async (taskData: Omit<Task, "id" | "createdAt">) => {
    const id = `task_${Date.now()}`;
    const newTask: Task = {
      ...taskData,
      id,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, "tasks", id), newTask);
  };

  const handleUpdateTaskStatus = async (taskId: string, currentStatus: "todo" | "in_progress" | "done") => {
    let nextStatus: "todo" | "in_progress" | "done" = "todo";
    if (currentStatus === "todo") nextStatus = "in_progress";
    else if (currentStatus === "in_progress") nextStatus = "done";

    await updateDoc(doc(db, "tasks", taskId), { status: nextStatus });
  };

  const handleDeleteTask = async (taskId: string) => {
    await deleteDoc(doc(db, "tasks", taskId));
    // Also remove any scheduled blocks related to this task
    const relatedBlocks = scheduleBlocks.filter((b) => b.taskId === taskId);
    for (const b of relatedBlocks) {
      await deleteDoc(doc(db, "schedule", b.id));
    }
  };

  const handleRemoveBlock = async (blockId: string) => {
    await deleteDoc(doc(db, "schedule", blockId));
  };

  const handleClearAllBlocks = async () => {
    for (const block of scheduleBlocks) {
      await deleteDoc(doc(db, "schedule", block.id));
    }
  };

  const handleSaveSettings = async (updated: UserSettings) => {
    await setDoc(doc(db, "userSettings", "default_user"), updated);
    setShowSettings(false);
  };

  // AI Actions
  const handleGenerateFocusPlan = async () => {
    if (tasks.length === 0) return;
    setIsGeneratingPlan(true);

    try {
      const response = await fetch("/api/productivity-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks, settings }),
      });
      const plan = await response.json();
      setFocusPlan(plan);
    } catch (error) {
      console.error("Focus plan calculation failed:", error);
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const handleTriggerAutoSchedule = async () => {
    if (tasks.length === 0) return;
    setIsScheduling(true);

    try {
      const response = await fetch("/api/auto-schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tasks,
          settings,
          baseDate: new Date().toISOString(),
        }),
      });
      const blocks: ScheduleBlock[] = await response.json();

      // Clear existing blocks first
      await handleClearAllBlocks();

      // Write new blocks to Firestore
      for (const block of blocks) {
        await setDoc(doc(db, "schedule", block.id), block);
      }
    } catch (error) {
      console.error("Auto scheduling failed:", error);
    } finally {
      setIsScheduling(false);
    }
  };

  // Filtering
  const filteredTasks = tasks.filter((task) => {
    const matchesSearch =
      task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      task.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesPriority = priorityFilter === "all" || task.priority === priorityFilter;
    const matchesCategory = categoryFilter === "all" || task.category === categoryFilter;
    return matchesSearch && matchesPriority && matchesCategory;
  });

  // Unique categories list
  const categories = ["all", ...Array.from(new Set(tasks.map((t) => t.category)))];

  // Stats calculation
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "done").length;
  const overdueTasks = tasks.filter((t) => {
    if (t.status === "done") return false;
    return new Date(t.dueDate).getTime() < Date.now();
  }).length;
  const highPriorityTasks = tasks.filter((t) => t.status !== "done" && t.priority === "high").length;

  // Local state for active task view filter tabs
  const [activeTaskTab, setActiveTaskTab] = useState<"all" | "active" | "completed">("all");

  const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Helper to resolve category colors
  const getCategoryStyles = (category: string) => {
    const cat = category.toLowerCase();
    if (cat.includes("work") || cat.includes("job")) {
      return "bg-indigo-50 border-indigo-200 text-indigo-700";
    }
    if (cat.includes("health") || cat.includes("fit") || cat.includes("gym")) {
      return "bg-emerald-50 border-emerald-250 text-emerald-700";
    }
    if (cat.includes("person") || cat.includes("life") || cat.includes("home")) {
      return "bg-amber-50 border-amber-200 text-amber-700";
    }
    if (cat.includes("urgent") || cat.includes("alert") || cat.includes("crit")) {
      return "bg-rose-50 border-rose-200 text-rose-700";
    }
    return "bg-slate-50 border-slate-200 text-slate-700";
  };

  const getProductivityMethodDetails = (method: string) => {
    switch (method) {
      case "time-blocking":
        return { name: "Time Blocking Strategy", desc: "Divide your day into structured focus slots.", color: "border-indigo-500 text-indigo-700" };
      case "eat-the-frog":
        return { name: "Eat the Frog technique", desc: "Tackle your most difficult and vital task first.", color: "border-emerald-500 text-emerald-700" };
      case "eisenhower":
        return { name: "Eisenhower Decision Matrix", desc: "Categorize tasks by urgency and importance.", color: "border-amber-500 text-amber-700" };
      case "pomodoro":
        return { name: "Pomodoro Focus Rhythm", desc: "Sustain focus with 25-minute intervals and breaks.", color: "border-purple-500 text-purple-700" };
      default:
        return { name: "Time Management Planner", desc: "Optimize focus hours and proactively crush deadlines.", color: "border-slate-500 text-slate-700" };
    }
  };

  const activeRhythm = getProductivityMethodDetails(settings.productivityMethod);

  // Filter tasks based on search, dropdown filters, AND the active category tab
  const finalFilteredTasks = filteredTasks.filter((task) => {
    if (activeTaskTab === "active") return task.status !== "done";
    if (activeTaskTab === "completed") return task.status === "done";
    return true;
  });

  return (
    <div className="min-h-screen bg-[#fafbfc] text-slate-900 font-sans antialiased selection:bg-indigo-600/10 relative">
      {/* Dynamic top gradient background */}
      <div className="absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-indigo-50/30 via-slate-50/50 to-transparent pointer-events-none z-0" />

      {/* Main command layout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10 flex flex-col gap-6">
        
        {/* Modern App Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-200/80">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/15 shrink-0 transform hover:scale-105 transition-all duration-300">
              <Flame className="w-6 h-6 text-white animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight font-sans">
                  AI To-Do List Assistant
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                  v2.0 Pro
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 font-medium mt-0.5 leading-relaxed">
                Experience proactive focus scheduling, dynamic companion matrices, and deadline safeguards.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Real-time System Settings Toggle Button */}
            <button
              id="btn-settings-toggle"
              onClick={() => setShowSettings(!showSettings)}
              className="p-3 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-350 text-slate-600 hover:text-slate-900 rounded-2xl transition-all duration-200 cursor-pointer shadow-sm flex items-center gap-2 text-xs font-semibold"
            >
              <Settings className="w-4 h-4" />
              <span>Configure Rhythm</span>
            </button>
          </div>
        </header>

        {/* Global Statistics & Command Grid Banner (Bento Style) */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          
          {/* Active Rhythm Badge */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4.5 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Rhythm</p>
              <Sliders className="w-4 h-4 text-indigo-500" />
            </div>
            <div className="mt-3">
              <h4 className="text-xs font-bold text-slate-800 leading-tight">
                {activeRhythm.name}
              </h4>
              <p className="text-[10px] text-slate-450 leading-normal mt-1">
                {activeRhythm.desc}
              </p>
            </div>
          </div>

          {/* Progress Completion Rate */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4.5 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Focus Progress</p>
              <span className="text-xs font-bold text-indigo-600">{progressPercent}% Completed</span>
            </div>
            <div className="mt-3">
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200/50">
                <div 
                  className="bg-indigo-600 h-full rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-1.5 font-medium">
                {completedTasks} of {totalTasks} total objectives archived
              </p>
            </div>
          </div>

          {/* Overdue Saftey Warning */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4.5 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Deadline Risks</p>
              <AlertTriangle className={`w-4 h-4 ${overdueTasks > 0 ? "text-red-500 animate-pulse" : "text-slate-400"}`} />
            </div>
            <div className="mt-3">
              <h4 className={`text-sm font-black ${overdueTasks > 0 ? "text-red-600" : "text-slate-700"}`}>
                {overdueTasks} Overdue
              </h4>
              <p className="text-[10px] text-slate-450 mt-1 leading-tight">
                {overdueTasks > 0 ? "Safeguard these items in the Active Task Pool." : "All timelines running safely on schedule."}
              </p>
            </div>
          </div>

          {/* Urgent Priority Counter */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4.5 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow duration-200">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Urgent Focus Tasks</p>
              <Flame className={`w-4 h-4 ${highPriorityTasks > 0 ? "text-amber-500" : "text-slate-400"}`} />
            </div>
            <div className="mt-3">
              <h4 className="text-sm font-extrabold text-slate-800">
                {highPriorityTasks} High Priority
              </h4>
              <p className="text-[10px] text-slate-450 mt-1 leading-tight">
                Requires immediate block allocation on the timeline.
              </p>
            </div>
          </div>

        </div>

        {/* Dynamic Settings Expansion Panel */}
        <AnimatePresence>
          {showSettings && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-white border border-slate-200 rounded-2xl p-6 shadow-md overflow-hidden relative"
            >
              <div className="absolute top-0 left-0 right-0 h-1 bg-indigo-600" />
              <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2 uppercase tracking-wider">
                <Settings className="w-4 h-4 text-indigo-600 animate-spin-slow" /> Custom System Preferences
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Work Hour Start
                  </label>
                  <input
                    id="setting-start-hour"
                    type="number"
                    min="0"
                    max="23"
                    value={settings.workStartHour}
                    onChange={(e) => setSettings({ ...settings, workStartHour: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-850 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition duration-150"
                  />
                  <span className="text-[9px] text-slate-400 mt-1 block">Military format, e.g. 9 for 9 AM</span>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Work Hour End
                  </label>
                  <input
                    id="setting-end-hour"
                    type="number"
                    min="0"
                    max="23"
                    value={settings.workEndHour}
                    onChange={(e) => setSettings({ ...settings, workEndHour: Number(e.target.value) })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs text-slate-850 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition duration-150"
                  />
                  <span className="text-[9px] text-slate-400 mt-1 block">Military format, e.g. 17 for 5 PM</span>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Productivity Strategy Style
                  </label>
                  <select
                    id="setting-prod-method"
                    value={settings.productivityMethod}
                    onChange={(e) => setSettings({ ...settings, productivityMethod: e.target.value as any })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition duration-150"
                  >
                    <option value="time-blocking">Time Blocking Rhythm</option>
                    <option value="eat-the-frog">Eat the Frog (Ugliest first)</option>
                    <option value="eisenhower">Eisenhower Matrix Priority</option>
                    <option value="pomodoro">Pomodoro Focused Cycles</option>
                  </select>
                  <span className="text-[9px] text-slate-400 mt-1 block">Determines the AI's schedule formulation</span>
                </div>
              </div>
              <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-slate-100">
                <button
                  id="btn-settings-cancel"
                  onClick={() => setShowSettings(false)}
                  className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-settings-save"
                  onClick={() => handleSaveSettings(settings)}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-sm shadow-indigo-600/10"
                >
                  Apply System Settings
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Core Layout Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* LEFT SIDE: Task Command Center (5 columns) */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              
              <div className="flex items-center justify-between mb-4 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-indigo-600" /> Focus Task Pool
                  </h2>
                  <p className="text-[10px] text-slate-500 font-medium mt-0.5">Maintain, prioritize, and structure objectives</p>
                </div>
                <span className="text-[10px] font-bold bg-slate-50 px-2.5 py-1 rounded-full text-slate-500 border border-slate-200/80 font-mono">
                  {tasks.length} total
                </span>
              </div>

              {/* Add New Task Modal/Trigger */}
              <TaskForm onAddTask={handleAddTask} />

              {/* Task Section Sub-Navigation Tabs */}
              <div className="flex border-b border-slate-100 pb-2.5 mb-4 gap-1.5">
                <button
                  id="btn-tab-all"
                  onClick={() => setActiveTaskTab("all")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTaskTab === "all" 
                      ? "bg-slate-900 text-white shadow-sm" 
                      : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  All Tasks
                </button>
                <button
                  id="btn-tab-active"
                  onClick={() => setActiveTaskTab("active")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTaskTab === "active" 
                      ? "bg-slate-900 text-white shadow-sm" 
                      : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  Active ({tasks.filter(t => t.status !== "done").length})
                </button>
                <button
                  id="btn-tab-completed"
                  onClick={() => setActiveTaskTab("completed")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTaskTab === "completed" 
                      ? "bg-slate-900 text-white shadow-sm" 
                      : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                  }`}
                >
                  Archived ({tasks.filter(t => t.status === "done").length})
                </button>
              </div>

              {/* Real-time search and filter tools */}
              <div className="space-y-2.5 mb-4.5 bg-slate-50/50 p-3 rounded-xl border border-slate-200/60">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    id="input-task-search"
                    type="text"
                    placeholder="Search query..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3.5 py-1.5 text-xs focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 transition duration-150 text-slate-800 placeholder-slate-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <select
                      id="select-filter-priority"
                      value={priorityFilter}
                      onChange={(e) => setPriorityFilter(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-600 font-medium focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 transition duration-150"
                    >
                      <option value="all">All Priorities</option>
                      <option value="high">🚨 High Priority</option>
                      <option value="medium">⚡ Medium Priority</option>
                      <option value="low">🌱 Low Priority</option>
                    </select>
                  </div>

                  <div>
                    <select
                      id="select-filter-category"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs text-slate-600 font-medium focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-50 transition duration-150 capitalize"
                    >
                      <option value="all">All Categories</option>
                      {categories.filter(c => c !== "all").map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Task Cards Lists */}
              {finalFilteredTasks.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl bg-slate-50/30">
                  <p className="text-xs text-slate-400 font-medium">No tasks found in this section.</p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                  <AnimatePresence initial={false}>
                    {finalFilteredTasks.map((task) => (
                      <motion.div
                        key={task.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -10 }}
                        className={`bg-white border rounded-2xl p-4 transition-all duration-200 hover:shadow-md hover:border-slate-300 flex flex-col justify-between gap-3 relative overflow-hidden ${
                          task.status === "done"
                            ? "border-slate-200 bg-slate-50/50 opacity-60"
                            : task.priority === "high"
                            ? "border-red-200 border-l-4 border-l-red-500 bg-gradient-to-r from-red-50/10 to-transparent"
                            : "border-slate-200"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3">
                            {/* Complete State Toggle Button with Cycle indicator */}
                            <button
                              id={`btn-toggle-task-${task.id}`}
                              onClick={() => handleUpdateTaskStatus(task.id, task.status)}
                              className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 transition-all duration-200 cursor-pointer ${
                                task.status === "done"
                                  ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
                                  : task.status === "in_progress"
                                  ? "bg-indigo-600 border-indigo-600 text-white animate-pulse"
                                  : "border-slate-300 hover:border-indigo-600 bg-white"
                              }`}
                              title={
                                task.status === "todo" 
                                  ? "Mark as In Progress" 
                                  : task.status === "in_progress" 
                                  ? "Mark as Done" 
                                  : "Cycle status"
                              }
                            >
                              {task.status === "done" ? (
                                <svg className="w-3.5 h-3.5 stroke-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                              ) : task.status === "in_progress" ? (
                                <div className="w-1.5 h-1.5 bg-white rounded-full" />
                              ) : null}
                            </button>

                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className={`text-xs font-bold leading-tight ${task.status === "done" ? "line-through text-slate-400" : "text-slate-900"}`}>
                                  {task.title}
                                </h4>
                                {task.status === "in_progress" && (
                                  <span className="text-[8px] bg-indigo-50 border border-indigo-150 text-indigo-700 px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider font-mono">
                                    Running
                                  </span>
                                )}
                              </div>
                              {task.description && (
                                <p className="text-[10px] text-slate-500 mt-1 leading-relaxed">
                                  {task.description}
                                </p>
                              )}
                              <p className="text-[9px] text-slate-400 mt-1 font-medium font-sans">
                                Due: {new Date(task.dueDate).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                              </p>
                            </div>
                          </div>

                          <button
                            id={`btn-delete-task-${task.id}`}
                            onClick={() => handleDeleteTask(task.id)}
                            className="text-slate-400 hover:text-red-500 p-1.5 hover:bg-slate-50 rounded-lg transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Badges footer */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[10px] text-slate-500 font-mono">
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded text-[9px] uppercase border font-bold ${
                              task.priority === "high"
                                ? "bg-red-50 border-red-200 text-red-600"
                                : task.priority === "medium"
                                ? "bg-indigo-50 border-indigo-100 text-indigo-700"
                                : "bg-slate-100 border-slate-200 text-slate-600"
                            }`}>
                              {task.priority}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[9px] capitalize border font-bold ${getCategoryStyles(task.category)}`}>
                              {task.category}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 text-slate-450">
                            <Clock className="w-3 h-3 text-indigo-500" />
                            <span>{task.estimatedDuration} mins</span>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT SIDE: Dynamic AI Calendar Timeline & Advisory Hub (7 columns) */}
          <div className="lg:col-span-7 space-y-6">
            
            {/* Calendar focus blocks */}
            <CalendarView
              blocks={scheduleBlocks}
              settings={settings}
              onRemoveBlock={handleRemoveBlock}
              onClearAll={handleClearAllBlocks}
              onTriggerAutoSchedule={handleTriggerAutoSchedule}
              isScheduling={isScheduling}
            />

            {/* Counsel Advisor Hub */}
            <CompanionHub
              plan={focusPlan}
              onGeneratePlan={handleGenerateFocusPlan}
              isLoading={isGeneratingPlan}
            />
          </div>

        </div>

      </div>
    </div>
  );
}

