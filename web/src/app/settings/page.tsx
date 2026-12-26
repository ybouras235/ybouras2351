"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Button, Card, CardTitle, Modal } from "@/components/ui";

export default function SettingsPage() {
  const { gamificationEnabled, setGamification, resetDemo } = useStore();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-slate-900">Organization settings</h1>
      <Card>
        <CardTitle>Gamification</CardTitle>
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <span>
            <span className="block text-sm font-medium">Enable XP, badges and team goals</span>
            <span className="block text-xs text-slate-500">When off, no XP is awarded and the Achievements area is hidden for everyone.</span>
          </span>
          <button
            role="switch"
            aria-checked={gamificationEnabled}
            onClick={() => setGamification(!gamificationEnabled)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${gamificationEnabled ? "jelly" : "well"}`}
          >
            <span className={`pill-on absolute top-1 z-[1] h-5 w-5 rounded-full transition-all ${gamificationEnabled ? "left-6" : "left-1"}`} />
          </button>
        </label>
      </Card>
      <Card>
        <CardTitle>Demo workspace</CardTitle>
        <p className="text-sm text-slate-500">All data in this preview is stored in your browser. Reset it to restore the sample projects.</p>
        <Button variant="outline" className="mt-4" onClick={() => setConfirm(true)}>Reset demo data</Button>
      </Card>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Reset demo data?">
        <p className="text-sm text-slate-600">Your changes in this browser will be replaced by the sample workspace.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
          <Button onClick={() => { resetDemo(); setConfirm(false); }}>Reset</Button>
        </div>
      </Modal>
    </div>
  );
}
