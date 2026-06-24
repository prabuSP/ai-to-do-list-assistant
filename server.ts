import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type, Schema } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK lazily, guard with check
let aiClient: GoogleGenAI | null = null;
const API_KEY = process.env.GEMINI_API_KEY;

function getAiClient(): GoogleGenAI | null {
  if (!API_KEY || API_KEY === "MY_GEMINI_API_KEY" || API_KEY.trim() === "") {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: API_KEY });
  }
  return aiClient;
}

// Helper to generate a rule-based fallback Focus Plan
function generateFallbackFocusPlan(tasks: any[], settings: any): any {
  const activeTasks = tasks.filter(t => t.status !== "done");
  const sortedByDeadline = [...activeTasks].sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  
  const highPriority = activeTasks.filter(t => t.priority === "high");
  
  const prioritizedSequence = sortedByDeadline.map(t => ({
    taskId: t.id,
    taskTitle: t.title,
    reason: t.priority === "high" 
      ? "High priority task with upcoming deadline." 
      : "Upcoming deadline sequence optimization."
  }));

  const now = new Date();
  const atRiskTasks = sortedByDeadline.filter(t => {
    const due = new Date(t.dueDate);
    const msLeft = due.getTime() - now.getTime();
    const minsLeft = msLeft / (1000 * 60);
    // If due in less than 24 hours and not done, it is at risk
    return minsLeft > 0 && minsLeft < 1440;
  }).map(t => ({
    taskId: t.id,
    taskTitle: t.title,
    reason: "Due within 24 hours. Urgent completion required."
  }));

  const smartRecommendations = sortedByDeadline.map(t => ({
    taskId: t.id,
    taskTitle: t.title,
    recommendation: `Focus deeply on '${t.title}' for ${t.estimatedDuration} minutes. Minimize distractions.`,
    actionableStep: `Block out ${Math.ceil(t.estimatedDuration / 30) * 30} minutes in your calendar to complete this task.`
  }));

  const quotes = [
    "Your focus determines your reality. — Qui-Gon Jinn",
    "Action is the foundational key to all success. — Pablo Picasso",
    "The way to get started is to quit talking and begin doing. — Walt Disney",
    "Concentrate all your thoughts upon the work at hand. — Alexander Graham Bell"
  ];

  const methodExplanation = {
    "time-blocking": "Time blocking helps divide your day into dedicated time slots, each dedicated to completing a specific task or group of tasks.",
    "eat-the-frog": "Eat the Frog technique states that you should tackle your most challenging (and often most important) task first thing in the morning.",
    "eisenhower": "The Eisenhower Matrix helps you categorize tasks by urgency and importance, focusing heavily on what is both urgent and important.",
    "pomodoro": "The Pomodoro Technique breaks work into focused 25-minute intervals separated by short breaks, sustaining peak focus."
  };

  const selectedMethod = settings?.productivityMethod || "time-blocking";

  return {
    focusStrategy: selectedMethod.toUpperCase().replace("-", " "),
    explanation: methodExplanation[selectedMethod as keyof typeof methodExplanation] || "Maximize deep focus blocks for upcoming deadlines.",
    prioritizedSequence: prioritizedSequence.slice(0, 5),
    atRiskTasks: atRiskTasks,
    smartRecommendations: smartRecommendations.slice(0, 4),
    dailyInspirationalQuote: quotes[Math.floor(Math.random() * quotes.length)],
    isDemoFallback: true
  };
}

// Fallback auto-schedule algorithm (Heuristic-based)
function generateFallbackSchedule(tasks: any[], settings: any, baseDateStr: string): any[] {
  const activeTasks = tasks.filter(t => t.status !== "done");
  // Sort high priority first, then closer deadlines
  const sortedTasks = [...activeTasks].sort((a, b) => {
    if (a.priority === "high" && b.priority !== "high") return -1;
    if (a.priority !== "high" && b.priority === "high") return 1;
    return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
  });

  const blocks: any[] = [];
  const baseDate = new Date(baseDateStr);
  
  const startHour = settings?.workStartHour ?? 9;
  const endHour = settings?.workEndHour ?? 17;
  
  let currentDay = new Date(baseDate);
  let currentHour = startHour;
  let currentMinute = 0;

  for (const task of sortedTasks) {
    let duration = task.estimatedDuration || 60; // default 1hr
    // Round to 30 mins
    duration = Math.ceil(duration / 30) * 30;

    // Check if we exceed work hours, move to next day
    if (currentHour + (currentMinute + duration) / 60 > endHour) {
      currentDay.setDate(currentDay.getDate() + 1);
      // Skip weekends
      if (currentDay.getDay() === 0) currentDay.setDate(currentDay.getDate() + 1); // Sunday -> Monday
      if (currentDay.getDay() === 6) currentDay.setDate(currentDay.getDate() + 2); // Saturday -> Monday
      
      currentHour = startHour;
      currentMinute = 0;
    }

    const startTime = new Date(currentDay);
    startTime.setHours(currentHour, currentMinute, 0, 0);

    const endTime = new Date(startTime);
    endTime.setMinutes(endTime.getMinutes() + duration);

    blocks.push({
      id: `block_${task.id}_${startTime.getTime()}`,
      taskId: task.id,
      taskTitle: task.title,
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      isFixed: false
    });

    // Advance time pointer
    currentMinute += duration;
    currentHour += Math.floor(currentMinute / 60);
    currentMinute = currentMinute % 60;
  }

  return blocks;
}

// 1. Productivity Plan Endpoint
app.post("/api/productivity-plan", async (req, res) => {
  try {
    const { tasks, settings } = req.body;
    if (!tasks || !Array.isArray(tasks)) {
      return res.status(400).json({ error: "Missing or invalid tasks list." });
    }

    const ai = getAiClient();
    if (!ai) {
      // Return beautiful fallback if Gemini API is not configured
      const fallback = generateFallbackFocusPlan(tasks, settings);
      return res.json(fallback);
    }

    const prompt = `
      You are a world-class smart productivity companion.
      Analyze the user's tasks and settings, and recommend a personalized Focus Plan to beat upcoming deadlines.
      
      User Settings:
      - Preferred Method: ${settings?.productivityMethod || "time-blocking"}
      - Focus/Work Hours: ${settings?.workStartHour || 9}:00 to ${settings?.workEndHour || 17}:00
      
      Tasks:
      ${JSON.stringify(tasks, null, 2)}
      
      Current Date/Time: ${new Date().toISOString()}

      Generate a comprehensive Focus Plan containing:
      1. focusStrategy: A brief name of the focus strategy (e.g., Eat the Frog, Eisenhower Matrix).
      2. explanation: A paragraph explaining why this strategy fits their current task pool and how to apply it.
      3. prioritizedSequence: An array of objects each having 'taskId', 'taskTitle', and 'reason' why this task is scheduled at this step.
      4. atRiskTasks: An array of tasks that are at risk of missing their deadlines, explaining why.
      5. smartRecommendations: Up to 4 actionable task recommendations containing 'taskId', 'taskTitle', 'recommendation' (proactive advice), and 'actionableStep'.
      6. dailyInspirationalQuote: A punchy motivational quote to help them focus.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            focusStrategy: { type: Type.STRING },
            explanation: { type: Type.STRING },
            prioritizedSequence: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  taskId: { type: Type.STRING },
                  taskTitle: { type: Type.STRING },
                  reason: { type: Type.STRING }
                },
                required: ["taskId", "taskTitle", "reason"]
              }
            },
            atRiskTasks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  taskId: { type: Type.STRING },
                  taskTitle: { type: Type.STRING },
                  reason: { type: Type.STRING }
                },
                required: ["taskId", "taskTitle", "reason"]
              }
            },
            smartRecommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  taskId: { type: Type.STRING },
                  taskTitle: { type: Type.STRING },
                  recommendation: { type: Type.STRING },
                  actionableStep: { type: Type.STRING }
                },
                required: ["taskId", "taskTitle", "recommendation", "actionableStep"]
              }
            },
            dailyInspirationalQuote: { type: Type.STRING }
          },
          required: [
            "focusStrategy",
            "explanation",
            "prioritizedSequence",
            "atRiskTasks",
            "smartRecommendations",
            "dailyInspirationalQuote"
          ]
        }
      }
    });

    const planText = response.text;
    if (!planText) {
      throw new Error("No response content from Gemini.");
    }
    const focusPlan = JSON.parse(planText);
    res.json(focusPlan);
  } catch (error: any) {
    console.error("Error generating productivity plan:", error);
    // Elegant graceful degradation
    const fallback = generateFallbackFocusPlan(req.body.tasks || [], req.body.settings);
    res.json({ ...fallback, error: error.message });
  }
});

// 2. AI Auto-Scheduler Endpoint
app.post("/api/auto-schedule", async (req, res) => {
  try {
    const { tasks, settings, baseDate } = req.body;
    if (!tasks || !Array.isArray(tasks)) {
      return res.status(400).json({ error: "Missing tasks." });
    }

    const ai = getAiClient();
    if (!ai) {
      const fallback = generateFallbackSchedule(tasks, settings, baseDate || new Date().toISOString());
      return res.json(fallback);
    }

    const prompt = `
      You are an AI calendar scheduling engine. 
      Plan a detailed daily/weekly schedule by auto-allocating time blocks for the user's tasks inside their available Focus Hours.
      
      User Settings:
      - Work hours: ${settings?.workStartHour || 9} to ${settings?.workEndHour || 17}
      - Preferred style: ${settings?.productivityMethod || "time-blocking"}
      
      Tasks to Schedule:
      ${JSON.stringify(tasks.filter(t => t.status !== 'done'), null, 2)}
      
      Base date for scheduling (start scheduling from here): ${baseDate || new Date().toISOString()}

      Generate an array of ScheduleBlock objects that fit within the work hours (${settings?.workStartHour || 9}:00 to ${settings?.workEndHour || 17}:00) starting from the base date.
      Ensure blocks do not overlap. Each block must have:
      - id: unique string
      - taskId: matching task ID
      - taskTitle: matching task title
      - startTime: ISO-8601 string representing block start
      - endTime: ISO-8601 string representing block end
      - isFixed: false
    `;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              taskId: { type: Type.STRING },
              taskTitle: { type: Type.STRING },
              startTime: { type: Type.STRING },
              endTime: { type: Type.STRING },
              isFixed: { type: Type.BOOLEAN }
            },
            required: ["id", "taskId", "taskTitle", "startTime", "endTime"]
          }
        }
      }
    });

    const scheduleText = response.text;
    if (!scheduleText) {
      throw new Error("No response from Gemini.");
    }
    const blocks = JSON.parse(scheduleText);
    res.json(blocks);
  } catch (error: any) {
    console.error("Error auto-scheduling tasks:", error);
    const fallback = generateFallbackSchedule(req.body.tasks || [], req.body.settings, req.body.baseDate || new Date().toISOString());
    res.json(fallback);
  }
});

// Vite & Static file serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
