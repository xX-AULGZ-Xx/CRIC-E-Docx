"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import { NumericInput } from "@/components/NumericInput";
import { CourseWeeklyItem } from "@/lib/api";

interface WeeklyPlanTableProps {
  weeklyPlan: CourseWeeklyItem[];
  onChange: React.Dispatch<React.SetStateAction<CourseWeeklyItem[]>>;
}

export const WeeklyPlanTable = React.memo(function WeeklyPlanTable({
  weeklyPlan,
  onChange,
}: WeeklyPlanTableProps) {
  return (
    <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
      <div className="flex items-center justify-between">
        <span className="font-bold text-[#0F172A]">ตารางแผนการสอนรายสัปดาห์ ({weeklyPlan.length} สัปดาห์)</span>
        <button
          type="button"
          onClick={() =>
            onChange((p) => [
              ...p,
              {
                week: p.length + 1,
                topic: "",
                subtopics: "",
                behavioral_objectives: "",
                activities: "บรรยายและฝึกปฏิบัติ",
                media: "สไลด์ประกอบการสอน / ใบงาน",
                evaluation: "สังเกตพฤติกรรมและตรวจใบงาน",
                competency: "",
                theory_hours: 1,
                practice_hours: 3,
              },
            ])
          }
          className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold text-[#0F172A] hover:bg-slate-50"
        >
          <Plus className="h-3 w-3" />
          เพิ่มสัปดาห์
        </button>
      </div>
      <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
        {weeklyPlan.map((wk, idx) => (
          <div key={idx} className="space-y-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="tabular-nums-th rounded bg-[#0F172A] px-2 py-0.5 text-[11px] font-bold text-white">
                สัปดาห์ {wk.week}
              </span>
              <input
                type="text"
                placeholder="หัวข้อ / หน่วยการเรียนรู้"
                value={wk.topic}
                onChange={(e) => onChange((p) => p.map((x, i) => (i === idx ? { ...x, topic: e.target.value } : x)))}
                className="ledger-input min-w-[160px] flex-1 py-1 text-xs"
              />
              <div className="flex items-center gap-1 text-[11px] text-[#475569]">
                <span>ท</span>
                <NumericInput
                  min={0}
                  emptyOnZero={false}
                  value={wk.theory_hours ?? 1}
                  onChangeValue={(val) =>
                    onChange((p) => p.map((x, i) => (i === idx ? { ...x, theory_hours: val } : x)))
                  }
                  className="ledger-input tabular-nums-th w-11 py-0.5 text-center text-xs"
                />
                <span>ป</span>
                <NumericInput
                  min={0}
                  emptyOnZero={false}
                  value={wk.practice_hours ?? 3}
                  onChangeValue={(val) =>
                    onChange((p) => p.map((x, i) => (i === idx ? { ...x, practice_hours: val } : x)))
                  }
                  className="ledger-input tabular-nums-th w-11 py-0.5 text-center text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => onChange((p) => p.filter((_, i) => i !== idx))}
                className="text-slate-400 hover:text-[#B91C1C]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <input
                type="text"
                placeholder="สาระการเรียนรู้ / หัวข้อย่อย"
                value={wk.subtopics || ""}
                onChange={(e) =>
                  onChange((p) => p.map((x, i) => (i === idx ? { ...x, subtopics: e.target.value } : x)))
                }
                className="ledger-input py-1 text-xs"
              />
              <input
                type="text"
                placeholder="จุดประสงค์เชิงพฤติกรรม"
                value={wk.behavioral_objectives || ""}
                onChange={(e) =>
                  onChange((p) => p.map((x, i) => (i === idx ? { ...x, behavioral_objectives: e.target.value } : x)))
                }
                className="ledger-input py-1 text-xs"
              />
              <input
                type="text"
                placeholder="กิจกรรมการสอน"
                value={wk.activities}
                onChange={(e) =>
                  onChange((p) => p.map((x, i) => (i === idx ? { ...x, activities: e.target.value } : x)))
                }
                className="ledger-input py-1 text-xs"
              />
              <input
                type="text"
                placeholder="สื่อ / อุปกรณ์การสอน"
                value={wk.media}
                onChange={(e) => onChange((p) => p.map((x, i) => (i === idx ? { ...x, media: e.target.value } : x)))}
                className="ledger-input py-1 text-xs"
              />
              <input
                type="text"
                placeholder="ภาระงาน / การประเมินผล"
                value={wk.evaluation}
                onChange={(e) =>
                  onChange((p) => p.map((x, i) => (i === idx ? { ...x, evaluation: e.target.value } : x)))
                }
                className="ledger-input py-1 text-xs"
              />
              <input
                type="text"
                placeholder="สมรรถนะ / ผลลัพธ์การเรียนรู้"
                value={wk.competency}
                onChange={(e) =>
                  onChange((p) => p.map((x, i) => (i === idx ? { ...x, competency: e.target.value } : x)))
                }
                className="ledger-input py-1 text-xs"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
});
