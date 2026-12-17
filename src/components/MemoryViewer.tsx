/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Brain, Trash2, Pin, Plus, Search } from 'lucide-react';
import { MemoryItem } from '../../shared/types/memory';

interface MemoryViewerProps {
  memories: MemoryItem[];
  onDeleteMemory: (key: string) => void;
  onAddMemory: (memory: { key: string; category: any; content: string; importance: number }) => void;
  onClose: () => void;
}

export const MemoryViewer: React.FC<MemoryViewerProps> = ({
  memories,
  onDeleteMemory,
  onAddMemory,
  onClose,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // Form states
  const [newKey, setNewKey] = useState('');
  const [newCategory, setNewCategory] = useState('preference');
  const [newContent, setNewContent] = useState('');
  const [newImportance, setNewImportance] = useState(3);

  const filtered = memories.filter((m) => {
    const matchesCategory = selectedCategory === 'all' || m.category === selectedCategory;
    const matchesSearch =
      m.key.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.content.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newContent.trim()) return;

    onAddMemory({
      key: newKey.trim(),
      category: newCategory as any,
      content: newContent.trim(),
      importance: Number(newImportance),
    });

    setNewKey('');
    setNewContent('');
    setShowAddForm(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md select-none">
      <div
        id="rupak-memory-viewer"
        className="w-full max-w-2xl bg-[#0a0e14]/98 border border-[#00d4ff]/30 rounded-2xl shadow-[inset_0_1px_1px_rgba(0,240,255,0.2),0_24px_64px_rgba(0,0,0,0.95)] overflow-hidden font-sans text-slate-100 flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#00d4ff]/20 flex items-center justify-between bg-gradient-to-r from-[#1a2230] via-[#111620] to-[#0a0e14]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#00d4ff]/15 text-[#00f0ff] flex items-center justify-center border border-[#00d4ff]/30">
              <Brain className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-mono font-semibold uppercase tracking-wider text-[#00f0ff]">
                MEMORY_VAULT // রূপকের স্মৃতিভাণ্ডার
              </h3>
              <p className="text-xs text-slate-400">
                রূপক যে তথ্যগুলো মনে রেখেছে — আপনি যেকোনো সময় এগুলো নিয়ন্ত্রণ করতে পারেন
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[44px] min-w-[44px] text-slate-400 hover:text-[#00f0ff] text-xs font-mono px-3 py-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer flex items-center justify-center"
          >
            ✕ বন্ধ করুন
          </button>
        </div>

        {/* Toolbar & Filters */}
        <div className="p-4 border-b border-[#00d4ff]/15 bg-[#05070b]/60 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="স্মৃতি খুঁজুন..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-[#05070b] border border-[#00d4ff]/25 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#00f0ff]"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-[#05070b] border border-[#00d4ff]/25 rounded-xl text-xs px-3 py-1.5 text-slate-300 focus:outline-none"
            >
              <option value="all">সকল বিভাগ (All)</option>
              <option value="preference">পছন্দ (Preference)</option>
              <option value="project">প্রজেক্ট (Project)</option>
              <option value="personal_fact">ব্যক্তিগত তথ্য (Fact)</option>
              <option value="rule">নিয়ম (Rule)</option>
            </select>

            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="px-3 py-1.5 bg-[#0099cc] hover:bg-[#00d4ff] text-white rounded-xl text-xs font-medium flex items-center gap-1 transition-colors shadow-[0_0_12px_rgba(0,212,255,0.25)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>নতুন মেমোরি</span>
            </button>
          </div>
        </div>

        {/* Add Memory Drawer */}
        {showAddForm && (
          <form onSubmit={handleSave} className="p-4 bg-[#05070b]/90 border-b border-[#00d4ff]/20 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">কী (Key Identifier)</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. coffee_preference"
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  className="w-full px-3 py-1.5 bg-[#0a0e14] border border-[#00d4ff]/30 rounded-lg text-xs text-slate-200 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">বিভাগ (Category)</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full px-3 py-1.5 bg-[#0a0e14] border border-[#00d4ff]/30 rounded-lg text-xs text-slate-200 focus:outline-none"
                >
                  <option value="preference">পছন্দ (Preference)</option>
                  <option value="project">প্রজেক্ট (Project)</option>
                  <option value="personal_fact">ব্যক্তিগত তথ্য (Fact)</option>
                  <option value="rule">নিয়ম (Rule)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">স্মৃতির বিবরণ (Content)</label>
              <textarea
                required
                rows={2}
                placeholder="রূপক কী মনে রাখবে..."
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                className="w-full px-3 py-1.5 bg-[#0a0e14] border border-[#00d4ff]/30 rounded-lg text-xs text-slate-200 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1 rounded-lg text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                className="px-4 py-1 bg-[#0099cc] hover:bg-[#00d4ff] text-white rounded-lg text-xs font-semibold cursor-pointer shadow-[0_0_10px_rgba(0,212,255,0.3)]"
              >
                সংরক্ষণ করুন
              </button>
            </div>
          </form>
        )}

        {/* List of memories */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-slate-500 text-xs">
              কোনো মেমোরি রেকর্ড পাওয়া যায়নি।
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="p-3.5 bg-[#05070b]/80 rounded-xl border border-[#00d4ff]/15 hover:border-[#00d4ff]/40 transition-colors flex items-start justify-between gap-3"
              >
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#00f0ff]">
                      {item.key}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#111620] text-slate-300 uppercase tracking-wider border border-[#00d4ff]/20">
                      {item.category}
                    </span>
                    {item.pinned && (
                      <span className="flex items-center text-[10px] text-[#f5a623] gap-0.5">
                        <Pin className="w-3 h-3" /> পিন করা
                      </span>
                    )}
                    <span className="text-[10px] text-slate-500">
                      গুরুত্ব: {item.importance}/5
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.content}</p>
                  <div className="text-[10px] text-slate-500 flex items-center gap-2 pt-0.5">
                    <span>উৎস: {item.source}</span>
                    <span>•</span>
                    <span>
                      সংরক্ষিত:{' '}
                      {new Date(item.createdAt).toLocaleDateString('bn-BD', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                <button
                  id={`btn-delete-memory-${item.key}`}
                  onClick={() => onDeleteMemory(item.key)}
                  aria-label="মেমোরি মুছে ফেলুন"
                  title="মেমোরি মুছে ফেলুন"
                  className="text-slate-500 hover:text-[#ff4d6d] min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
