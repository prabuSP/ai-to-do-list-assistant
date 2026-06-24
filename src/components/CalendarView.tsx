import React from "react";
import { Clock, Calendar, Trash2, ShieldAlert, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import { ScheduleBlock, UserSettings } from "../types";

interface CalendarViewProps {
  blocks: ScheduleBlock[];
  settings: UserSettings;
  onRemoveBlock: (blockId: string) => void;
  onClearAll: () => void;
  onTriggerAutoSchedule: () => void;
  isScheduling: boolean;
}

export function CalendarView({
  blocks,
  settings,
  onRemoveBlock,
  onClearAll,
  onTriggerAutoSchedule,
  isScheduling,
}: CalendarViewProps) {
  const startHour = settings.workStartHour || 9;
  const endHour = settings.workEndHour || 17;
  const hoursRange = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);

  // Helper to convert time to pixels or % from top
  const getTimePosition = (timeStr: string) => {
    const date = new Date(timeStr);
    const hours = date.getHours() + date.getMinutes() / 60;
    const minutesFromStart = (hours - startHour) * 60;
    const totalMinutes = (endHour - startHour) * 60;
    
    // Clamp between 0% and 100%
    const percentage = Math.max(0, Math.min(100, (minutesFromStart / totalMinutes) * 100));
    return percentage;
  };

  // Helper to convert duration to height percentage
  const getBlockHeight = (startTimeStr: string, endTimeStr: string) => {
    const start = new Date(startTimeStr);
    const end = new Date(endTimeStr);
    const durationMins = (end.getTime() - start.getTime()) / (1000 * 60);
    const totalMins = (endHour - startHour) * 60;
    
    const percentage = Math.max(5, Math.min(100, (durationMins / totalMins) * 100));
    return percentage;
  };

  const formatHourLabel = (hour: number) => {
    const period = hour >= 12 ? "PM" : "AM";
    const h = hour % 12 || 12;
    return `${h}:00 ${period}`;
  };

  const formatTimeRange = (startStr: string, endStr: string) => {
    const start = new Date(startStr);
    const end = new Date(endStr);
    const format = (d: Date) => {
      const h = d.getHours() % 12 || 12;
      const m = d.getMinutes().toString().padStart(2, "0");
      const p = d.getHours() >= 12 ? "PM" : "AM";
      return `${h}:${m} ${p}`;
    };
    return `${format(start)} - ${format(end)}`;
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col h-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-3.5 mb-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Calendar className="w-4 h-4 text-indigo-600" /> Interactive AI Planner
          </h2>
          <p className="text-[10px] text-slate-500 font-medium mt-1">
            Focus Hours: {formatHourLabel(startHour)} to {formatHourLabel(endHour)}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {blocks.length > 0 && (
            <button
              id="btn-clear-schedule"
              onClick={onClearAll}
              className="text-[10px] font-semibold border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-slate-800 px-2.5 py-1.5 rounded-lg transition cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            id="btn-ai-auto-schedule"
            onClick={onTriggerAutoSchedule}
            disabled={isScheduling}
            className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-100 disabled:text-slate-400 text-white text-xs font-semibold px-3.5 py-2 rounded-xl transition shadow-sm cursor-pointer"
          >
            {isScheduling ? (
              <>
                <svg className="animate-spin h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Scheduling...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                AI Auto-Schedule
              </>
            )}
          </button>
        </div>
      </div>

      {blocks.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
          <Clock className="w-10 h-10 text-slate-300 mb-2.5" />
          <h3 className="text-xs font-bold text-slate-700">No focus slots allocated yet</h3>
          <p className="text-[10px] text-slate-450 max-w-sm mt-1 leading-normal">
            Let the AI Assistant build a customized daily strategy by clicking the <span className="text-indigo-600 font-semibold">AI Auto-Schedule</span> button above.
          </p>
        </div>
      ) : (
        <div className="flex-1 relative flex bg-slate-50/50 rounded-xl overflow-hidden border border-slate-200 min-h-[500px]">
          {/* Time Labels Side */}
          <div className="w-16 flex flex-col justify-between py-4 pr-2 border-r border-slate-100 text-[10px] font-mono text-slate-400 text-right select-none bg-white">
            {hoursRange.map((hour) => (
              <div key={hour} className="h-6">
                {formatHourLabel(hour)}
              </div>
            ))}
          </div>

          {/* Grid Canvas */}
          <div className="flex-1 relative py-4">
            {/* Horizontal Hour Lines */}
            <div className="absolute inset-0 flex flex-col justify-between py-4 select-none pointer-events-none">
              {hoursRange.map((hour) => (
                <div key={hour} className="border-b border-slate-100/85 w-full h-0"></div>
              ))}
            </div>

            {/* Scheduled Blocks */}
            {blocks.map((block) => {
              const top = getTimePosition(block.startTime);
              const height = getBlockHeight(block.startTime, block.endTime);
              return (
                <motion.div
                  key={block.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  style={{
                    top: `${top}%`,
                    height: `${height}%`,
                  }}
                  className="absolute left-3 right-3 bg-indigo-50 border border-indigo-200/80 rounded-xl p-2.5 flex flex-col justify-between group shadow-sm hover:border-indigo-400 hover:bg-indigo-100/40 transition cursor-pointer"
                >
                  <div className="overflow-hidden">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-indigo-950 truncate pr-2">
                        {block.taskTitle}
                      </span>
                      <button
                        id={`btn-remove-block-${block.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveBlock(block.id);
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-600 hover:bg-indigo-100/60 rounded transition"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <p className="text-[10px] text-indigo-700/80 mt-0.5 flex items-center gap-1 font-mono font-medium">
                      <Clock className="w-3 h-3 text-indigo-500" />
                      {formatTimeRange(block.startTime, block.endTime)}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
