import React, { useState } from "react";
import { Sparkles, MessageSquare, Quote, Play, AlertOctagon, HelpCircle } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { FocusPlan } from "../types";

interface CompanionHubProps {
  plan: FocusPlan | null;
  onGeneratePlan: () => void;
  isLoading: boolean;
}

export function CompanionHub({ plan, onGeneratePlan, isLoading }: CompanionHubProps) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [isAsking, setIsAsking] = useState(false);

  const handleAskAI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;

    setIsAsking(true);
    setAnswer(null);

    try {
      // Direct call to Gemini or structured guidance helper
      const res = await fetch("/api/productivity-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tasks: [
            { id: "1", title: question, status: "todo", priority: "high", dueDate: new Date().toISOString(), estimatedDuration: 30 }
          ],
          settings: { productivityMethod: "time-blocking" }
        })
      });
      const data = await res.json();
      if (data && data.explanation) {
        setAnswer(data.explanation);
      } else {
        setAnswer("I'm analyzing your request. Try keeping tasks simple or set your priorities to help me assist you!");
      }
    } catch (e) {
      setAnswer("I couldn't reach the focus matrix server right now. Try again shortly!");
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col gap-5">
      {/* Header section */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <Sparkles className="w-4.5 h-4.5 animate-pulse" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1 uppercase tracking-wider">
              AI Guardian Hub
            </h2>
            <p className="text-[10px] text-slate-500 font-medium">Proactive companion & counselor</p>
          </div>
        </div>

        <button
          id="btn-generate-ai-plan"
          onClick={onGeneratePlan}
          disabled={isLoading}
          className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-100 disabled:text-slate-400 text-white text-xs font-semibold px-3.5 py-1.5 rounded-xl transition shadow-sm cursor-pointer"
        >
          {isLoading ? "Generating..." : "Optimize Focus Plan"}
        </button>
      </div>

      {/* Inspirational Quote Card */}
      {plan?.dailyInspirationalQuote && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 relative overflow-hidden">
          <Quote className="w-16 h-16 text-indigo-600/5 absolute -right-2 -bottom-2 transform rotate-12" />
          <p className="text-xs italic text-slate-700 relative z-10 font-medium">
            "{plan.dailyInspirationalQuote.split("—")[0].trim()}"
          </p>
          <p className="text-[10px] text-slate-500 font-mono text-right mt-1 relative z-10 font-bold">
            — {plan.dailyInspirationalQuote.split("—")[1] || "Advisor"}
          </p>
        </div>
      )}

      {/* Main Focus Matrix Display */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="relative w-12 h-12 mb-3">
            <div className="absolute inset-0 rounded-full border-4 border-indigo-600/20 border-t-indigo-600 animate-spin"></div>
            <Sparkles className="w-5 h-5 text-indigo-600 absolute inset-0 m-auto animate-pulse" />
          </div>
          <h3 className="text-xs font-bold text-slate-700">Formulating Focus Plan</h3>
          <p className="text-[10px] text-slate-450 max-w-xs mt-1 leading-normal">
            Analyzing priority matrix and upcoming deadlines...
          </p>
        </div>
      ) : plan ? (
        <div className="space-y-5">
          {/* Focus strategy details */}
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[9px] font-bold bg-indigo-50 border border-indigo-200 text-indigo-700 px-2.5 py-0.5 rounded-full uppercase font-mono">
                Strategy: {plan.focusStrategy}
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 border border-slate-200 rounded-xl">
              {plan.explanation}
            </p>
          </div>

          {/* At risk list */}
          {plan.atRiskTasks && plan.atRiskTasks.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[10px] font-bold text-red-600 flex items-center gap-1.5 uppercase tracking-wider">
                <AlertOctagon className="w-4 h-4 text-red-500" /> At-Risk Deadlines
              </h3>
              <div className="space-y-2">
                {plan.atRiskTasks.map((t, idx) => (
                  <div
                    key={idx}
                    className="bg-red-50/50 border border-red-150 rounded-xl p-3 flex items-start gap-2.5"
                  >
                    <div className="w-2 h-2 rounded-full bg-red-500 mt-1.5 shrink-0" />
                    <div>
                      <h4 className="text-xs font-bold text-red-900">{t.taskTitle}</h4>
                      <p className="text-[10px] text-red-600/80 mt-0.5">{t.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Prioritized timeline order */}
          {plan.prioritizedSequence && plan.prioritizedSequence.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Prioritized Action Order
              </h3>
              <div className="relative border-l border-slate-200 pl-4 space-y-3.5 ml-2">
                {plan.prioritizedSequence.map((t, idx) => (
                  <div key={idx} className="relative">
                    <div className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-indigo-600 border-2 border-white" />
                    <span className="text-[9px] font-mono text-indigo-600 font-bold block mb-0.5">
                      STEP {idx + 1}
                    </span>
                    <h4 className="text-xs font-bold text-slate-900">{t.taskTitle}</h4>
                    <p className="text-[10px] text-slate-500 mt-0.5">{t.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AI recommendations */}
          {plan.smartRecommendations && plan.smartRecommendations.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Proactive Smart Recommendations
              </h3>
              <div className="grid grid-cols-1 gap-2.5">
                {plan.smartRecommendations.map((r, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-3 hover:border-slate-300 transition"
                  >
                    <span className="text-[9px] font-bold text-emerald-700 block mb-1">
                      💡 Tip for {r.taskTitle}
                    </span>
                    <p className="text-xs text-slate-700 leading-normal">{r.recommendation}</p>
                    <p className="text-[10px] text-slate-455 mt-1.5 italic font-medium">
                      Action: {r.actionableStep}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="text-center py-6 border border-dashed border-slate-250 rounded-xl bg-slate-50/50">
          <Sparkles className="w-6 h-6 text-slate-300 mx-auto mb-2" />
          <h3 className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">Strategy Engine Ready</h3>
          <p className="text-[10px] text-slate-450 mt-1">
            Tap 'Optimize Focus Plan' to load AI priority recommendations.
          </p>
        </div>
      )}

      {/* Ask the Companion interactive prompt */}
      <div className="border-t border-slate-100 pt-4 mt-1">
        <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
          <HelpCircle className="w-3.5 h-3.5 text-indigo-500" /> Ask your Guardian
        </h3>
        <form onSubmit={handleAskAI} className="space-y-2">
          <input
            id="input-ai-companion-query"
            type="text"
            placeholder="e.g. Help me structure my project presentation..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none transition focus:ring-1 focus:ring-indigo-500/20"
          />
          <button
            id="btn-submit-ai-query"
            type="submit"
            disabled={isAsking}
            className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:bg-slate-50 disabled:text-slate-400 text-xs font-semibold py-1.5 rounded-lg transition cursor-pointer"
          >
            {isAsking ? "Refining plan..." : "Ask Companion"}
          </button>
        </form>

        <AnimatePresence>
          {answer && (
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 5 }}
              className="mt-3 p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-xs text-indigo-950"
            >
              <h4 className="font-bold text-[9px] uppercase text-indigo-700 mb-1 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" /> AI Companion Advice
              </h4>
              <p className="leading-relaxed text-slate-800">{answer}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
