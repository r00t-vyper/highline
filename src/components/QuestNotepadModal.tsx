import React, { useState } from 'react';
import { BookOpen, Sprout, CheckCircle2, CircleDot, X } from 'lucide-react';
import { FRONTIER_PLANT_GUIDE, FrontierQuest } from '../sim/npcs';

interface QuestNotepadModalProps {
  quests: FrontierQuest[];
  onClose: () => void;
}

/**
 * Weathered Pixel-Paper Frontier Notepad [J]
 * Tab 1: Active & Completed Town Quests (Randy, Carol, Dale)
 * Tab 2: Native Frontier Plants & Fungi Field Guide
 */
export const QuestNotepadModal: React.FC<QuestNotepadModalProps> = ({ quests, onClose }) => {
  const [tab, setTab] = useState<'quests' | 'plants'>('quests');

  const activeQuests = quests.filter((q) => q.status === 'active');
  const completedQuests = quests.filter((q) => q.status === 'completed');
  const availableQuests = quests.filter((q) => q.status === 'available');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080b]/78 p-4">
      <div
        className="flex max-h-[84vh] w-full max-w-3xl flex-col border-2 border-[#6e5c44] bg-[#e6dcc6] text-[#272018] shadow-2xl"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to bottom, rgba(120,96,68,0.11) 0px, rgba(120,96,68,0.11) 1px, transparent 1px, transparent 26px)',
        }}
      >
        {/* Top Spiral Binding Bar */}
        <div className="flex items-center justify-between border-b-2 border-[#7b674c] bg-[#362c22] px-5 py-3 text-[#f2e8d4]">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[#d8a95f]" />
            <div>
              <h2 className="font-mono text-sm font-bold uppercase tracking-[0.18em]">
                Highline Field Notepad
              </h2>
              <p className="font-mono text-[10px] text-[#bfae92]">
                Townsfolk Requests & Native Frontier Flora Notes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 border border-[#7c694f] bg-[#4a3c2e] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[#f2e8d4] hover:bg-[#5c4b39]"
          >
            <X className="h-3.5 w-3.5" />
            Close [J]
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-[#9e8969] bg-[#d9ccb2]">
          <button
            type="button"
            onClick={() => setTab('quests')}
            className={`flex items-center gap-2 border-r border-[#9e8969] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider ${
              tab === 'quests'
                ? 'bg-[#e6dcc6] text-[#261d14]'
                : 'bg-[#cfc0a2] text-[#5e4f3c] hover:bg-[#d8cbb0]'
            }`}
          >
            <CircleDot className="h-3.5 w-3.5" />
            Frontier Quests ({activeQuests.length} Active)
          </button>
          <button
            type="button"
            onClick={() => setTab('plants')}
            className={`flex items-center gap-2 border-r border-[#9e8969] px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider ${
              tab === 'plants'
                ? 'bg-[#e6dcc6] text-[#261d14]'
                : 'bg-[#cfc0a2] text-[#5e4f3c] hover:bg-[#d8cbb0]'
            }`}
          >
            <Sprout className="h-3.5 w-3.5" />
            Native Plants & Fungi ({FRONTIER_PLANT_GUIDE.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {tab === 'quests' ? (
            <>
              <div>
                <h3 className="mb-2 border-b border-[#8e7a5c] pb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#5b4730]">
                  Active Assignments
                </h3>
                {activeQuests.length === 0 ? (
                  <p className="font-mono text-xs italic text-[#5e5140]">
                    No active assignments yet. Visit Randy, Carol, or Dale in Highline Frontier Town and press [F] to talk.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {activeQuests.map((q) => {
                      const pct = Math.min(100, Math.round((q.currentCount / Math.max(1, q.targetCount)) * 100));
                      return (
                        <div key={q.id} className="border border-[#8c785a] bg-[#efe7d6]/90 p-3">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-xs font-bold text-[#251d14]">
                              {q.title}
                            </span>
                            <span className="border border-[#7b674c] bg-[#dfd3ba] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#4a3a26]">
                              {q.giverName}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-[#45392a]">{q.objectiveText}</p>
                          <div className="mt-2 h-2 w-full border border-[#7c6a4f] bg-[#d2c4a8]">
                            <div
                              className="h-full bg-[#4e7a48]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="mt-1.5 flex items-center justify-between font-mono text-[10px]">
                            <span className="font-bold text-[#3f5e39]">
                              Progress: {q.currentCount} / {q.targetCount}
                            </span>
                            <span className="text-[#66533a]">Reward: {q.rewardText}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {availableQuests.length > 0 && (
                <div>
                  <h3 className="mb-2 border-b border-[#8e7a5c] pb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#5b4730]">
                    Town Leads (Speak to NPCs)
                  </h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {availableQuests.map((q) => (
                      <div key={q.id} className="border border-[#a18d6e] bg-[#e2d7c0]/80 p-2.5">
                        <div className="font-mono text-[11px] font-bold text-[#30261b]">
                          {q.title} — <span className="text-[#6b5336]">{q.giverName}</span>
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-[#534636]">{q.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {completedQuests.length > 0 && (
                <div>
                  <h3 className="mb-2 border-b border-[#8e7a5c] pb-1 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-[#3a5c35]">
                    Completed
                  </h3>
                  <div className="space-y-1.5">
                    {completedQuests.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between border border-[#798c6f] bg-[#dce3d3] px-3 py-2 font-mono text-xs text-[#2b4227]"
                      >
                        <span className="flex items-center gap-2 font-bold">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {q.title}
                        </span>
                        <span className="text-[10px]">{q.giverName}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              {FRONTIER_PLANT_GUIDE.map((plant) => (
                <div
                  key={plant.id}
                  className="border border-[#8e7a5b] bg-[#efe7d5]/95 p-3.5"
                  style={{ borderLeftWidth: 5, borderLeftColor: plant.accentHex }}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-[#241c13]">
                      {plant.name}
                    </span>
                    <span className="font-mono text-[10px] italic text-[#5f503c]">
                      {plant.latinName}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-[#3a2f22]">
                    <strong className="text-[#5a452d]">Habitat:</strong> {plant.habitat}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#323d2a]">
                    <strong className="text-[#3b5732]">Field Uses:</strong> {plant.uses}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-[#6d382c]">
                    <strong>Caution:</strong> {plant.caution}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
