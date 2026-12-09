import React, { useState } from 'react';
import { CheckCircle2, Cpu, Palette, Sliders, Trash2, XCircle } from 'lucide-react';
import type { DeveloperSettings, Language } from '../types/opstwin';

interface SettingsViewProps {
  settings: DeveloperSettings;
  onUpdateSettings: (patch: Partial<DeveloperSettings>) => Promise<void>;
  onClearHistory: () => Promise<void>;
  health: {
    status: string;
    geminiConfigured: boolean;
    model: string;
    persistence: string;
  } | null;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onClearHistory,
  health,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="pb-5 border-b border-[var(--border-subtle)]">
        <h1 className="text-xl md:text-2xl font-bold text-[var(--text-primary)]">
          Platform Settings
        </h1>
        <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
          Configure AI runtime status, workspace appearance, and autonomous debugging preferences
        </p>
      </div>

      {/* API Configuration Status */}
      <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Cpu className="w-4 h-4 text-blue-400" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            AI Runtime Configuration
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)]">
            <div className="text-[var(--text-muted)]">Backend AI Service</div>
            <div className="mt-1.5 flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              {health?.geminiConfigured ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Connected via Server Env</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-amber-400" />
                  <span>Awaiting Server Key</span>
                </>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)]">
            <div className="text-[var(--text-muted)]">Reasoning Model</div>
            <div className="mt-1.5 font-mono font-medium text-[var(--text-primary)]">
              {health?.model ?? 'gemini-4-hydrogen'}
            </div>
          </div>

          <div className="p-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)]">
            <div className="text-[var(--text-muted)]">Execution Isolation</div>
            <div className="mt-1.5 font-medium text-[var(--text-primary)]">
              Browser Sandbox (Zero Server Exec)
            </div>
          </div>
        </div>

        <p className="text-xs text-[var(--text-secondary)]">
          All Gemini API credentials are managed securely on the server environment via{' '}
          <span className="font-medium text-[var(--text-primary)]">Settings &gt; Secrets</span> and never exposed to client bundles.
        </p>
      </div>

      {/* Theme Settings */}
      <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Palette className="w-4 h-4 text-violet-400" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Theme Appearance
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              { id: 'dark', name: 'Obsidian Dark', desc: 'Deep charcoal & electric blue' },
              { id: 'midnight', name: 'Midnight Slate', desc: 'Cool slate-navy contrast' },
              { id: 'light', name: 'Clean Light', desc: 'High-contrast daylight mode' },
            ] as const
          ).map((themeOpt) => {
            const active = settings.theme === themeOpt.id;
            return (
              <button
                key={themeOpt.id}
                type="button"
                onClick={() => onUpdateSettings({ theme: themeOpt.id })}
                className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-500 bg-blue-500/10'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-code)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  {themeOpt.name}
                </div>
                <div className="text-xs text-[var(--text-secondary)] mt-1">{themeOpt.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Developer Preferences */}
      <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 space-y-5">
        <div className="flex items-center gap-2.5">
          <Sliders className="w-4 h-4 text-blue-400" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Developer Preferences
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="pref-lang"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Default Programming Language
            </label>
            <select
              id="pref-lang"
              value={settings.defaultLanguage}
              onChange={(e) => onUpdateSettings({ defaultLanguage: e.target.value as Language })}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)] text-[var(--text-primary)]"
            >
              <option value="python">Python</option>
              <option value="javascript">JavaScript</option>
              <option value="java">Java</option>
              <option value="cpp">C++</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="pref-tab"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Editor Tab Width
            </label>
            <select
              id="pref-tab"
              value={settings.tabSize}
              onChange={(e) =>
                onUpdateSettings({ tabSize: Number(e.target.value) as 2 | 4 })
              }
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-code)] text-[var(--text-primary)]"
            >
              <option value={2}>2 Spaces</option>
              <option value={4}>4 Spaces</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Autonomous Self-Correction Loop (up to 3 attempts)
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Automatically re-prompt Gemini with execution errors if tests fail
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoSelfCorrect}
              onChange={(e) => onUpdateSettings({ autoSelfCorrect: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-[var(--text-primary)]">
                Display Line Numbers in Code Editors
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Show synchronized line gutter and highlight bug locations
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showLineNumbers}
              onChange={(e) => onUpdateSettings({ showLineNumbers: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
          </label>
        </div>
      </div>

      {/* Data Management */}
      <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Clear Persisted Session History
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Remove all saved debugging sessions from the server database
          </p>
        </div>

        {!confirmClear ? (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-rose-500/40 text-rose-400 hover:bg-rose-500/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear History
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await onClearHistory();
                setConfirmClear(false);
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-rose-600 text-white hover:bg-rose-500 cursor-pointer"
            >
              Confirm Delete All
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
