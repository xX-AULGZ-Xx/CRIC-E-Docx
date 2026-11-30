"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Car,
  GraduationCap,
  HeartHandshake,
  Loader2,
  Lock,
  Plus,
  Save,
  Target,
  Trash2,
} from "lucide-react";
import { NumericInput } from "@/components/NumericInput";
import {
  api,
  DivisionCompanyItem,
  DivisionMasterData,
  DivisionProjectItem,
  DivisionVehicleItem,
} from "@/lib/api";
import { toastError, toastSuccess } from "@/lib/swal";

const DIV_TABS = [
  { code: "ฝบ.", label: "ฝ่ายบริหารทรัพยากร", icon: Building2 },
  { code: "ฝว.", label: "ฝ่ายวิชาการ", icon: GraduationCap },
  { code: "ฝก.", label: "ฝ่ายกิจการนักเรียน นักศึกษา", icon: HeartHandshake },
  { code: "ฝย.", label: "ฝ่ายยุทธศาสตร์และแผนงาน", icon: Target },
] as const;

type DivCode = (typeof DIV_TABS)[number]["code"];

export default function DivisionManagePage() {
  const [activeDiv, setActiveDiv] = useState<DivCode>("ฝบ.");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editableDivisions, setEditableDivisions] = useState<string[]>([]);

  // ฝบ.
  const [vehicles, setVehicles] = useState<DivisionVehicleItem[]>([]);
  const [repairLocations, setRepairLocations] = useState<string[]>([]);

  // ฝว.
  const [companies, setCompanies] = useState<DivisionCompanyItem[]>([]);
  const [defaultSemester, setDefaultSemester] = useState("2/2569");
  const [defaultOverloadRate, setDefaultOverloadRate] = useState(200);

  // ฝก.
  const [studentGroups, setStudentGroups] = useState<string[]>([]);
  const [supportTemplates, setSupportTemplates] = useState<string[]>([]);

  // ฝย.
  const [budgetYearBe, setBudgetYearBe] = useState(2570);
  const [projects, setProjects] = useState<DivisionProjectItem[]>([]);

  function hydrate(data: DivisionMasterData) {
    const fb = data["ฝบ."];
    setVehicles(fb?.vehicles || []);
    setRepairLocations(fb?.repair_locations || []);

    const fw = data["ฝว."];
    setCompanies(fw?.companies || []);
    setDefaultSemester(fw?.default_semester || "2/2569");
    setDefaultOverloadRate(Number(fw?.default_overload_rate ?? 200));

    const fg = data["ฝก."];
    setStudentGroups(fg?.student_groups || []);
    setSupportTemplates(fg?.support_templates || []);

    const fy = data["ฝย."];
    setBudgetYearBe(Number(fy?.budget_year_be ?? 2570));
    setProjects(fy?.projects || []);
  }

  function loadMaster() {
    setLoading(true);
    api
      .getDivisionMaster()
      .then((res) => {
        hydrate(res.data || {});
        setEditableDivisions(res.editable_divisions || []);
      })
      .catch((e) => {
        toastError("โหลดข้อมูลฝ่ายไม่สำเร็จ", e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const divParam = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("div") : null;
    if (divParam === "ฝบ." || divParam === "ฝว." || divParam === "ฝก." || divParam === "ฝย.") {
      setActiveDiv(divParam);
    }
    loadMaster();
    window.addEventListener("cric-user-changed", loadMaster);
    return () => window.removeEventListener("cric-user-changed", loadMaster);
  }, []);

  const canEditActive = editableDivisions.includes(activeDiv);

  async function handleSave() {
    if (!canEditActive) return;
    setSaving(true);
    try {
      let payload: Record<string, unknown> = {};
      if (activeDiv === "ฝบ.") {
        payload = {
          vehicles: vehicles.filter((v) => v.vehicle_type.trim() || v.license_plate.trim()),
          repair_locations: repairLocations.map((s) => s.trim()).filter(Boolean),
        };
      } else if (activeDiv === "ฝว.") {
        payload = {
          companies: companies.filter((c) => c.company_name.trim()),
          default_semester: defaultSemester.trim() || "2/2569",
          default_overload_rate: Number(defaultOverloadRate || 200),
        };
      } else if (activeDiv === "ฝก.") {
        payload = {
          student_groups: studentGroups.map((s) => s.trim()).filter(Boolean),
          support_templates: supportTemplates.map((s) => s.trim()).filter(Boolean),
        };
      } else {
        payload = {
          budget_year_be: Number(budgetYearBe || 2570),
          projects: projects.filter((p) => p.project_name.trim() || p.project_code.trim()),
        };
      }
      await api.updateDivisionMaster(activeDiv, payload);
      toastSuccess(`บันทึกข้อมูลฝ่าย ${activeDiv} เรียบร้อยแล้ว`);
      loadMaster();
    } catch (e) {
      toastError("บันทึกไม่สำเร็จ", e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="ledger-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F172A] px-5 py-4 text-white">
          <div>
            <h2 className="text-base font-bold sm:text-lg">จัดการข้อมูลพื้นฐานประจำ 4 ฝ่าย</h2>
            <p className="text-xs text-slate-300">
              รองฯ ฝ่าย และหัวหน้างานในแต่ละฝ่ายสามารถเพิ่มหรือแก้ไขข้อมูลเพื่อนำไปใช้ในแบบฟอร์มของฝ่ายตนเองได้
            </p>
          </div>
          <Link
            href="/divisions"
            className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>กลับหน้าศูนย์รวมเอกสาร 4 ฝ่าย</span>
          </Link>
        </div>
      </div>

      {/* Division Tabs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {DIV_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeDiv === t.code;
          const editable = editableDivisions.includes(t.code);
          return (
            <button
              key={t.code}
              type="button"
              onClick={() => setActiveDiv(t.code)}
              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition ${
                active
                  ? "border-[#1D4ED8] bg-[#EFF6FF] font-bold text-[#1E3A8A] shadow-sm"
                  : "border-[#E2E8F0] bg-white font-semibold text-[#334155] hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{t.label}</span>
              </span>
              {!editable && <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
            </button>
          );
        })}
      </div>

      {!loading && !canEditActive && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            คุณกำลังดูข้อมูลฝ่าย <strong>{activeDiv}</strong> แบบอ่านอย่างเดียว (เฉพาะรองฯ ฝ่าย หัวหน้างานในฝ่าย {activeDiv} หรือผู้ดูแลระบบเท่านั้นที่แก้ไขได้)
          </span>
        </div>
      )}

      {loading ? (
        <div className="ledger-panel flex items-center justify-center gap-2 p-10 text-xs text-[#64748B]">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>กำลังโหลดข้อมูลฝ่าย...</span>
        </div>
      ) : (
        <div className="space-y-4">
          {/* ฝบ. */}
          {activeDiv === "ฝบ." && (
            <>
              <section className="ledger-panel overflow-hidden text-xs">
                <div className="ledger-panel-header flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Car className="h-4 w-4 text-[#1D4ED8]" />
                    <h3 className="text-sm font-bold text-[#0F172A]">รายการรถราชการ ({vehicles.length} คัน)</h3>
                  </div>
                  {canEditActive && (
                    <button
                      type="button"
                      onClick={() =>
                        setVehicles((prev) => [
                          ...prev,
                          {
                            id: `veh-${Date.now().toString(36)}`,
                            vehicle_type: "รถยนต์ราชการ",
                            license_plate: "",
                            driver_name: "",
                            active: true,
                            note: "",
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>เพิ่มรถราชการ</span>
                    </button>
                  )}
                </div>
                <div className="space-y-2 p-4">
                  {vehicles.length === 0 ? (
                    <p className="text-center text-[#64748B]">ยังไม่มีรายการรถราชการ</p>
                  ) : (
                    vehicles.map((v, idx) => (
                      <div key={v.id || idx} className="grid grid-cols-12 items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                        <div className="col-span-12 sm:col-span-3">
                          <label className="mb-0.5 block text-[10px] font-semibold text-[#64748B]">ประเภทรถยนต์</label>
                          <input
                            type="text"
                            disabled={!canEditActive}
                            value={v.vehicle_type}
                            placeholder="เช่น รถยนต์ราชการ (รถตู้)"
                            onChange={(e) =>
                              setVehicles((prev) => prev.map((x, i) => (i === idx ? { ...x, vehicle_type: e.target.value } : x)))
                            }
                            className="ledger-input bg-white py-1 text-xs disabled:bg-slate-100"
                          />
                        </div>
                        <div className="col-span-6 sm:col-span-2">
                          <label className="mb-0.5 block text-[10px] font-semibold text-[#64748B]">ทะเบียนรถ</label>
                          <input
                            type="text"
                            disabled={!canEditActive}
                            value={v.license_plate}
                            placeholder="นข 1234 เชียงราย"
                            onChange={(e) =>
                              setVehicles((prev) => prev.map((x, i) => (i === idx ? { ...x, license_plate: e.target.value } : x)))
                            }
                            className="ledger-input bg-white py-1 text-xs disabled:bg-slate-100"
                          />
                        </div>
                        <div className="col-span-6 sm:col-span-3">
                          <label className="mb-0.5 block text-[10px] font-semibold text-[#64748B]">พนักงานขับรถประจำ</label>
                          <input
                            type="text"
                            disabled={!canEditActive}
                            value={v.driver_name}
                            placeholder="ระบุชื่อพนักงานขับรถ"
                            onChange={(e) =>
                              setVehicles((prev) => prev.map((x, i) => (i === idx ? { ...x, driver_name: e.target.value } : x)))
                            }
                            className="ledger-input bg-white py-1 text-xs disabled:bg-slate-100"
                          />
                        </div>
                        <div className="col-span-8 sm:col-span-2">
                          <label className="mb-0.5 block text-[10px] font-semibold text-[#64748B]">หมายเหตุ</label>
                          <input
                            type="text"
                            disabled={!canEditActive}
                            value={v.note || ""}
                            placeholder="หมายเหตุ"
                            onChange={(e) =>
                              setVehicles((prev) => prev.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x)))
                            }
                            className="ledger-input bg-white py-1 text-xs disabled:bg-slate-100"
                          />
                        </div>
                        <div className="col-span-4 flex items-center justify-end gap-2 pt-3 sm:col-span-2">
                          <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#334155]">
                            <input
                              type="checkbox"
                              disabled={!canEditActive}
                              checked={v.active !== false}
                              onChange={(e) =>
                                setVehicles((prev) => prev.map((x, i) => (i === idx ? { ...x, active: e.target.checked } : x)))
                              }
                            />
                            <span>ใช้งาน</span>
                          </label>
                          {canEditActive && (
                            <button
                              type="button"
                              onClick={() => setVehicles((prev) => prev.filter((_, i) => i !== idx))}
                              className="rounded border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                              title="ลบรถราชการ"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="ledger-panel overflow-hidden text-xs">
                <div className="ledger-panel-header flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">สถานที่แจ้งซ่อมบำรุงที่ใช้บ่อย ({repairLocations.length})</h3>
                  {canEditActive && (
                    <button
                      type="button"
                      onClick={() => setRepairLocations((prev) => [...prev, ""])}
                      className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> เพิ่มสถานที่
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
                  {repairLocations.map((loc, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        disabled={!canEditActive}
                        value={loc}
                        onChange={(e) => setRepairLocations((prev) => prev.map((x, i) => (i === idx ? e.target.value : x)))}
                        className="ledger-input py-1 text-xs disabled:bg-slate-100"
                      />
                      {canEditActive && (
                        <button
                          type="button"
                          onClick={() => setRepairLocations((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* ฝว. */}
          {activeDiv === "ฝว." && (
            <>
              <section className="ledger-panel overflow-hidden text-xs">
                <div className="ledger-panel-header">
                  <h3 className="text-sm font-bold text-[#0F172A]">ค่าเริ่มต้นงานวิชาการ / ค่าสอนพิเศษ</h3>
                </div>
                <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">ภาคเรียน / ปีการศึกษาเริ่มต้น</label>
                    <input
                      type="text"
                      disabled={!canEditActive}
                      value={defaultSemester}
                      onChange={(e) => setDefaultSemester(e.target.value)}
                      className="ledger-input py-1.5 text-xs disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">อัตราค่าสอนพิเศษเริ่มต้น (บาท/ชั่วโมง)</label>
                    <NumericInput
                      min={0}
                      disabled={!canEditActive}
                      value={defaultOverloadRate}
                      onChangeValue={setDefaultOverloadRate}
                      className="ledger-input py-1.5 text-xs disabled:bg-slate-100"
                    />
                  </div>
                </div>
              </section>

              <section className="ledger-panel overflow-hidden text-xs">
                <div className="ledger-panel-header flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">ฐานข้อมูลสถานประกอบการฝึกงาน ({companies.length})</h3>
                  {canEditActive && (
                    <button
                      type="button"
                      onClick={() =>
                        setCompanies((prev) => [
                          ...prev,
                          { id: `comp-${Date.now().toString(36)}`, company_name: "", company_address: "", mentor_name: "" },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> เพิ่มสถานประกอบการ
                    </button>
                  )}
                </div>
                <div className="space-y-2 p-4">
                  {companies.length === 0 ? (
                    <p className="text-center text-[#64748B]">ยังไม่มีสถานประกอบการในฐานข้อมูล</p>
                  ) : (
                    companies.map((c, idx) => (
                      <div key={c.id || idx} className="grid grid-cols-12 items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2">
                        <input
                          type="text"
                          disabled={!canEditActive}
                          placeholder="ชื่อสถานประกอบการ"
                          value={c.company_name}
                          onChange={(e) =>
                            setCompanies((prev) => prev.map((x, i) => (i === idx ? { ...x, company_name: e.target.value } : x)))
                          }
                          className="ledger-input col-span-12 bg-white py-1 text-xs sm:col-span-4 disabled:bg-slate-100"
                        />
                        <input
                          type="text"
                          disabled={!canEditActive}
                          placeholder="ที่ตั้ง"
                          value={c.company_address}
                          onChange={(e) =>
                            setCompanies((prev) => prev.map((x, i) => (i === idx ? { ...x, company_address: e.target.value } : x)))
                          }
                          className="ledger-input col-span-12 bg-white py-1 text-xs sm:col-span-4 disabled:bg-slate-100"
                        />
                        <input
                          type="text"
                          disabled={!canEditActive}
                          placeholder="ชื่อพี่เลี้ยง / ผู้ควบคุมฝึก"
                          value={c.mentor_name}
                          onChange={(e) =>
                            setCompanies((prev) => prev.map((x, i) => (i === idx ? { ...x, mentor_name: e.target.value } : x)))
                          }
                          className="ledger-input col-span-10 bg-white py-1 text-xs sm:col-span-3 disabled:bg-slate-100"
                        />
                        {canEditActive && (
                          <button
                            type="button"
                            onClick={() => setCompanies((prev) => prev.filter((_, i) => i !== idx))}
                            className="col-span-2 flex justify-center text-red-600 sm:col-span-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </>
          )}

          {/* ฝก. */}
          {activeDiv === "ฝก." && (
            <section className="ledger-panel space-y-4 p-4 text-xs">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">ระดับชั้น / กลุ่มเรียนมาตรฐาน</h3>
                  {canEditActive && (
                    <button
                      type="button"
                      onClick={() => setStudentGroups((prev) => [...prev, ""])}
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold"
                    >
                      <Plus className="h-3 w-3" /> เพิ่มกลุ่มเรียน
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {studentGroups.map((g, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        disabled={!canEditActive}
                        value={g}
                        onChange={(e) => setStudentGroups((prev) => prev.map((x, i) => (i === idx ? e.target.value : x)))}
                        className="ledger-input py-1 text-xs disabled:bg-slate-100"
                      />
                      {canEditActive && (
                        <button type="button" onClick={() => setStudentGroups((prev) => prev.filter((_, i) => i !== idx))} className="text-red-600">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-[#E2E8F0] pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">แนวทางช่วยเหลือ / เยี่ยมบ้านมาตรฐาน</h3>
                  {canEditActive && (
                    <button
                      type="button"
                      onClick={() => setSupportTemplates((prev) => [...prev, ""])}
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold"
                    >
                      <Plus className="h-3 w-3" /> เพิ่มแนวทาง
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {supportTemplates.map((t, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        disabled={!canEditActive}
                        value={t}
                        onChange={(e) => setSupportTemplates((prev) => prev.map((x, i) => (i === idx ? e.target.value : x)))}
                        className="ledger-input py-1 text-xs disabled:bg-slate-100"
                      />
                      {canEditActive && (
                        <button type="button" onClick={() => setSupportTemplates((prev) => prev.filter((_, i) => i !== idx))} className="text-red-600">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ฝย. */}
          {activeDiv === "ฝย." && (
            <section className="ledger-panel space-y-4 p-4 text-xs">
              <div className="max-w-xs">
                <label className="mb-1 block font-semibold text-[#475569]">ปีงบประมาณปัจจุบัน (พ.ศ.)</label>
                <NumericInput
                  min={2560}
                  disabled={!canEditActive}
                  value={budgetYearBe}
                  onChangeValue={setBudgetYearBe}
                  className="ledger-input py-1.5 text-xs disabled:bg-slate-100"
                />
              </div>

              <div className="border-t border-[#E2E8F0] pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0F172A]">รายชื่อโครงการมาตรฐานของวิทยาลัย ({projects.length})</h3>
                  {canEditActive && (
                    <button
                      type="button"
                      onClick={() =>
                        setProjects((prev) => [
                          ...prev,
                          { id: `proj-${Date.now().toString(36)}`, project_code: "", project_name: "", budget_allocated: 0 },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2.5 py-1 text-[11px] font-semibold"
                    >
                      <Plus className="h-3 w-3" /> เพิ่มโครงการ
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {projects.length === 0 ? (
                    <p className="text-center text-[#64748B]">ยังไม่มีโครงการมาตรฐาน</p>
                  ) : (
                    projects.map((p, idx) => (
                      <div key={p.id || idx} className="grid grid-cols-12 items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2">
                        <input
                          type="text"
                          disabled={!canEditActive}
                          placeholder="รหัสโครงการ"
                          value={p.project_code}
                          onChange={(e) =>
                            setProjects((prev) => prev.map((x, i) => (i === idx ? { ...x, project_code: e.target.value } : x)))
                          }
                          className="ledger-input col-span-4 bg-white py-1 text-xs sm:col-span-3 disabled:bg-slate-100"
                        />
                        <input
                          type="text"
                          disabled={!canEditActive}
                          placeholder="ชื่อโครงการ"
                          value={p.project_name}
                          onChange={(e) =>
                            setProjects((prev) => prev.map((x, i) => (i === idx ? { ...x, project_name: e.target.value } : x)))
                          }
                          className="ledger-input col-span-8 bg-white py-1 text-xs sm:col-span-5 disabled:bg-slate-100"
                        />
                        <div className="col-span-10 sm:col-span-3">
                          <NumericInput
                            decimal
                            min={0}
                            disabled={!canEditActive}
                            placeholder="งบประมาณ (บาท)"
                            value={p.budget_allocated}
                            onChangeValue={(val) =>
                              setProjects((prev) => prev.map((x, i) => (i === idx ? { ...x, budget_allocated: val } : x)))
                            }
                            className="ledger-input bg-white py-1 text-xs disabled:bg-slate-100"
                          />
                        </div>
                        {canEditActive && (
                          <button
                            type="button"
                            onClick={() => setProjects((prev) => prev.filter((_, i) => i !== idx))}
                            className="col-span-2 flex justify-center text-red-600 sm:col-span-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          )}

          {canEditActive && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4ED8] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1E40AF] disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>บันทึกข้อมูลฝ่าย {activeDiv}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
