"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, Eye, FileCheck2, FolderPlus, ImagePlus, Loader2, Plus, Send, Trash2 } from "lucide-react";
import { DocumentPreviewPanel } from "@/components/DocumentPreviewPanel";
import { NumericInput } from "@/components/NumericInput";
import { ResponsivePreviewModal } from "@/components/ResponsivePreviewModal";
import { api, API_BASE, CourseRecord, DivisionMasterData, UserProfile } from "@/lib/api";
import { DIVISION_FORM_META, DivisionFormSlug } from "@/lib/divisionDocuments";
import { toastError, toastInfo, toastSuccess } from "@/lib/swal";

const THAI_MONTHS_FULL = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];
const THAI_WEEKDAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสบดี", "ศุกร์", "เสาร์"];

function parseIsoDateLocal(iso: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDateLocal(iso);
  if (!dt) return "";
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatShortThaiDate(iso: string): string {
  const dt = parseIsoDateLocal(iso);
  if (!dt) return "";
  return `${dt.getDate()}/${THAI_MONTHS_SHORT[dt.getMonth()]}/${dt.getFullYear() + 543}`;
}

function formatSpacedShortThaiDate(iso: string): string {
  const dt = parseIsoDateLocal(iso);
  if (!dt) return "";
  return `${dt.getDate()} / ${THAI_MONTHS_SHORT[dt.getMonth()]} / ${dt.getFullYear() + 543}`;
}

function formatThaiRange(startIso: string, endIso: string): string {
  const d1 = parseIsoDateLocal(startIso);
  const d2 = parseIsoDateLocal(endIso);
  if (!d1 && !d2) return "ระหว่างวันที่ ....... เดือน ............... พ.ศ. 2569 ถึงวันที่ ....... เดือน ............... พ.ศ. 2569";
  const sPart = d1
    ? `ระหว่างวันที่ ${d1.getDate()} เดือน ${THAI_MONTHS_FULL[d1.getMonth()]} พ.ศ. ${d1.getFullYear() + 543}`
    : "ระหว่างวันที่ ....... เดือน ............... พ.ศ. 2569";
  const ePart = d2
    ? `ถึงวันที่ ${d2.getDate()} เดือน ${THAI_MONTHS_FULL[d2.getMonth()]} พ.ศ. ${d2.getFullYear() + 543}`
    : "ถึงวันที่ ....... เดือน ............... พ.ศ. 2569";
  return `${sPart} ${ePart}`;
}

function getThaiDayName(iso: string): string {
  const dt = parseIsoDateLocal(iso);
  return dt ? THAI_WEEKDAYS[dt.getDay()] : "";
}

interface OverloadEntry {
  day_name: string;
  date_iso?: string;
  date_text: string;
  class_group: string;
  course_code: string;
  course_name: string;
  time_range: string;
  level: "ปวช" | "ปวส";
  periods: number;
  is_holiday: boolean;
  note: string;
}

interface OverloadWeek {
  week_no: number;
  start_date?: string;
  end_date?: string;
  date_range_text: string;
  sign_date_iso?: string;
  sign_date_text: string;
  entries: OverloadEntry[];
  claim_hours_override: number | null;
  rate_per_hour: number;
  sub_hours: number;
  sub_rate_per_hour: number;
  sub_for: string;
}

function emptyOverloadEntry(dayName = "จันทร์", dateIso = ""): OverloadEntry {
  return {
    day_name: dayName,
    date_iso: dateIso,
    date_text: dateIso ? formatShortThaiDate(dateIso) : "",
    class_group: "ปวช.2",
    course_code: "",
    course_name: "",
    time_range: "08:10 - 12:10",
    level: "ปวช",
    periods: 4,
    is_holiday: false,
    note: "",
  };
}

function emptyOverloadWeek(weekNo = 1, rate = 200): OverloadWeek {
  return {
    week_no: weekNo,
    start_date: "",
    end_date: "",
    date_range_text: "ระหว่างวันที่ ....... เดือน ............... พ.ศ. 2569 ถึงวันที่ ....... เดือน ............... พ.ศ. 2569",
    sign_date_iso: "",
    sign_date_text: "",
    entries: [
      emptyOverloadEntry("จันทร์"),
      emptyOverloadEntry("อังคาร"),
      emptyOverloadEntry("พุธ"),
      emptyOverloadEntry("พฤหัสบดี"),
      emptyOverloadEntry("ศุกร์"),
    ],
    claim_hours_override: null,
    rate_per_hour: rate,
    sub_hours: 0,
    sub_rate_per_hour: rate,
    sub_for: "",
  };
}

function isValidSlug(s: string): s is DivisionFormSlug {
  return s in DIVISION_FORM_META;
}

export default function DivisionDynamicFormPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug || "");
  const valid = isValidSlug(slug);
  const meta = valid ? DIVISION_FORM_META[slug] : null;

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [docNumber, setDocNumber] = useState("");
  const [docDate, setDocDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [departmentName, setDepartmentName] = useState("");
  const [requesterName, setRequesterName] = useState("");
  const [requesterTitle, setRequesterTitle] = useState("");
  const [deptHeadName, setDeptHeadName] = useState("");

  // Vehicle Request
  const [purpose, setPurpose] = useState("");
  const [destination, setDestination] = useState("");
  const [travelDate, setTravelDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeStart, setTimeStart] = useState("08.30");
  const [timeEnd, setTimeEnd] = useState("16.30");
  const [vehicleType, setVehicleType] = useState("รถยนต์ราชการ (รถตู้)");
  const [licensePlate, setLicensePlate] = useState("");
  const [driverName, setDriverName] = useState("");
  const [passengers, setPassengers] = useState<Array<{ name: string; position: string }>>([{ name: "", position: "" }]);

  // Official Travel
  const [subject, setSubject] = useState("");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [vehicle, setVehicle] = useState("รถยนต์ราชการ / รถโดยสารประจำทาง");
  const [allowanceAmount, setAllowanceAmount] = useState(0);
  const [lodgingAmount, setLodgingAmount] = useState(0);
  const [transportAmount, setTransportAmount] = useState(0);
  const [otherAmount, setOtherAmount] = useState(0);
  const [travelers, setTravelers] = useState<Array<{ name: string; position: string }>>([{ name: "", position: "" }]);

  // Overload Teaching (แบบใบเบิกเงินนอกเวลา 1/2569)
  const [semester, setSemester] = useState("2/2569");
  const [monthLabel, setMonthLabel] = useState("พฤศจิกายน 2569");
  const [baseLoadHours, setBaseLoadHours] = useState(12);
  const [overloadTeacherType, setOverloadTeacherType] = useState<"permanent" | "contract">("contract");
  const [overloadSpecialDuty, setOverloadSpecialDuty] = useState("");
  const [overloadLevelLabel, setOverloadLevelLabel] = useState("ปวช.");
  const [overloadDefaultRate, setOverloadDefaultRate] = useState(200);
  const [overloadCurriculumHead, setOverloadCurriculumHead] = useState("");
  const [overloadDeputyAcademic, setOverloadDeputyAcademic] = useState("");
  const [overloadFinanceHead, setOverloadFinanceHead] = useState("");
  const [overloadDeputyResource, setOverloadDeputyResource] = useState("");
  const [overloadDirector, setOverloadDirector] = useState("");
  const [overloadWeeks, setOverloadWeeks] = useState<OverloadWeek[]>([emptyOverloadWeek(1, 200)]);
  const [myCourses, setMyCourses] = useState<CourseRecord[]>([]);
  const [divisionMaster, setDivisionMaster] = useState<DivisionMasterData | null>(null);
  const [editableDivisions, setEditableDivisions] = useState<string[]>([]);

  // Internship Supervision
  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [mentorName, setMentorName] = useState("");
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [supervisionSummary, setSupervisionSummary] = useState("นักศึกษาปฏิบัติงานด้วยความตั้งใจ มีวินัย และปฏิบัติตามกฎระเบียบของสถานประกอบการ");
  const [suggestions, setSuggestions] = useState("");
  const [internStudents, setInternStudents] = useState<Array<{ student_id: string; name: string; result: string }>>([
    { student_id: "", name: "", result: "ผ่านเกณฑ์ดี" },
  ]);

  // Home Visit
  const [studentName, setStudentName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [studentGroup, setStudentGroup] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [homeAddress, setHomeAddress] = useState("");
  const [livingCondition, setLivingCondition] = useState("");
  const [behaviorNote, setBehaviorNote] = useState("");
  const [supportPlan, setSupportPlan] = useState("");

  // Project Summary & Single Plan Summary
  const [projectName, setProjectName] = useState("");
  const [projectCode, setProjectCode] = useState("");
  const [budgetYearBe, setBudgetYearBe] = useState(2570);
  const [budgetAllocated, setBudgetAllocated] = useState(0);
  const [budgetSpent, setBudgetSpent] = useState(0);
  const [summaryNote, setSummaryNote] = useState("");
  const [problemsNote, setProblemsNote] = useState("");
  const [kpis, setKpis] = useState<Array<{ indicator: string; target: string; actual: string }>>([
    { indicator: "", target: "", actual: "" },
  ]);
  const [planName, setPlanName] = useState("");
  const [planActivities, setPlanActivities] = useState<Array<{ activity: string; target: string; result: string; percent: string }>>([
    { activity: "", target: "", result: "", percent: "100%" },
  ]);

  // Repair Request (งานอาคารสถานที่)
  const [repairCategories, setRepairCategories] = useState<string[]>(["ครุภัณฑ์"]);
  const [repairOtherCategory, setRepairOtherCategory] = useState("");
  const [repairDivisionName, setRepairDivisionName] = useState("ฝ่ายบริหารทรัพยากร");
  const [repairDeputyName, setRepairDeputyName] = useState("นางสาวอรวรรณ แสงดาว");
  const [repairItems, setRepairItems] = useState<
    Array<{ description: string; cause: string; quantity: number; unit: string; location: string }>
  >([{ description: "", cause: "", quantity: 1, unit: "เครื่อง", location: "" }]);
  const [repairPhotos, setRepairPhotos] = useState<Array<{ filename: string; caption: string }>>([]);
  const [repairIncludePhotoPage, setRepairIncludePhotoPage] = useState(true);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Preview & Workflow
  const previewKeyRef = useRef(Math.random().toString(36).slice(2, 10));
  const [busy, setBusy] = useState(false);
  const [renderResult, setRenderResult] = useState<{
    docx_filename?: string;
    docx_url: string;
    pdf_filename?: string | null;
    pdf_url: string | null;
    page_image_urls: string[];
  } | null>(null);
  const [previewVersion, setPreviewVersion] = useState(1);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [savedDocId, setSavedDocId] = useState<string | null>(null);
  const [reviewerEmail, setReviewerEmail] = useState("");
  const [approverEmail, setApproverEmail] = useState("director@cric.ac.th");

  useEffect(() => {
    Promise.all([api.me().catch(() => null), api.listUsers().catch(() => ({ users: [] }))]).then(([meRes, usersRes]) => {
      const list = usersRes?.users || [];
      setUsers(list);
      const u = meRes?.user;
      if (u) {
        setRequesterName((p) => p || u.full_name || "");
        setRequesterTitle((p) => p || u.position_title || "");
        setDepartmentName((p) => p || u.unit_name || (u.units && u.units[0]) || "");
        setTravelers((p) => (p.length === 1 && !p[0].name ? [{ name: u.full_name, position: u.position_title }] : p));
        if (u.default_reviewer_email) setReviewerEmail(u.default_reviewer_email);
      }
      const dir = list.find((x) => x.role === "director");
      if (dir?.email) setApproverEmail(dir.email);
      if (dir?.full_name) setOverloadDirector((p) => p || dir.full_name);
      const depRes = list.find(
        (x) => x.is_active && x.role === "deputy_director" && (x.division_code === "ฝบ." || x.position_title.includes("บริหารทรัพยากร"))
      );
      if (depRes?.full_name) {
        setRepairDeputyName(depRes.full_name);
        setOverloadDeputyResource((p) => p || depRes.full_name);
      }
      const depAcad = list.find(
        (x) => x.is_active && x.role === "deputy_director" && (x.division_code === "ฝว." || x.position_title.includes("วิชาการ"))
      );
      if (depAcad?.full_name) setOverloadDeputyAcademic((p) => p || depAcad.full_name);
      const currH = list.find((x) => x.is_active && (x.position_title.includes("หลักสูตร") || (x.head_units || []).some((h) => h.includes("หลักสูตร"))));
      if (currH?.full_name) setOverloadCurriculumHead((p) => p || currH.full_name);
      const finH = list.find((x) => x.is_active && (x.position_title.includes("การเงิน") || (x.head_units || []).some((h) => h.includes("การเงิน"))));
      if (finH?.full_name) setOverloadFinanceHead((p) => p || finH.full_name);
    });

    if (slug === "overload_teaching") {
      api.listCourses(true).then((res) => setMyCourses(res.courses || [])).catch(() => {});
    }

    const loadMaster = () => {
      api
        .getDivisionMaster()
        .then((res) => {
          setDivisionMaster(res.data || {});
          setEditableDivisions(res.editable_divisions || []);
          const editIdCheck = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") : null;
          if (!editIdCheck) {
            const fw = res.data?.["ฝว."];
            if (fw?.default_semester) setSemester(fw.default_semester);
            if (fw?.default_overload_rate) setOverloadDefaultRate(Number(fw.default_overload_rate));
            const fy = res.data?.["ฝย."];
            if (fy?.budget_year_be) setBudgetYearBe(Number(fy.budget_year_be));
          }
        })
        .catch(() => {});
    };
    loadMaster();
    window.addEventListener("cric-user-changed", loadMaster);

    const editId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") : null;
    if (editId) {
      api
        .getDocument(editId)
        .then(({ document: d }) => {
          const p = (typeof d.payload_json === "string" ? JSON.parse(d.payload_json) : d.payload_json || {}) as Record<string, any>;
          setSavedDocId(d.id);
          if (p.doc_number !== undefined) setDocNumber(String(p.doc_number || ""));
          if (p.doc_date) setDocDate(String(p.doc_date));
          if (p.department_name !== undefined) setDepartmentName(String(p.department_name || ""));
          if (p.requester_name !== undefined) setRequesterName(String(p.requester_name || ""));
          if (p.requester_title !== undefined) setRequesterTitle(String(p.requester_title || ""));
          if (p.dept_head_name !== undefined) setDeptHeadName(String(p.dept_head_name || ""));

          if (slug === "vehicle_request") {
            if (p.purpose !== undefined) setPurpose(String(p.purpose || ""));
            if (p.destination !== undefined) setDestination(String(p.destination || ""));
            if (p.travel_date) setTravelDate(String(p.travel_date));
            if (p.time_start !== undefined) setTimeStart(String(p.time_start || ""));
            if (p.time_end !== undefined) setTimeEnd(String(p.time_end || ""));
            if (p.vehicle_type !== undefined) setVehicleType(String(p.vehicle_type || ""));
            if (p.license_plate !== undefined) setLicensePlate(String(p.license_plate || ""));
            if (p.driver_name !== undefined) setDriverName(String(p.driver_name || ""));
            if (Array.isArray(p.passengers) && p.passengers.length > 0) setPassengers(p.passengers);
          } else if (slug === "official_travel") {
            if (p.subject !== undefined) setSubject(String(p.subject || ""));
            if (p.destination !== undefined) setDestination(String(p.destination || ""));
            if (p.start_date) setStartDate(String(p.start_date));
            if (p.end_date) setEndDate(String(p.end_date));
            if (p.vehicle !== undefined) setVehicle(String(p.vehicle || ""));
            if (p.allowance_amount !== undefined) setAllowanceAmount(Number(p.allowance_amount));
            if (p.lodging_amount !== undefined) setLodgingAmount(Number(p.lodging_amount));
            if (p.transport_amount !== undefined) setTransportAmount(Number(p.transport_amount));
            if (p.other_amount !== undefined) setOtherAmount(Number(p.other_amount));
            if (Array.isArray(p.travelers) && p.travelers.length > 0) setTravelers(p.travelers);
          } else if (slug === "repair_request") {
            if (p.division_name !== undefined) setRepairDivisionName(String(p.division_name || ""));
            if (Array.isArray(p.categories)) setRepairCategories(p.categories);
            if (p.other_category_text !== undefined) setRepairOtherCategory(String(p.other_category_text || ""));
            if (p.deputy_resource_name !== undefined) setRepairDeputyName(String(p.deputy_resource_name || ""));
            if (Array.isArray(p.items) && p.items.length > 0) setRepairItems(p.items);
            if (Array.isArray(p.photos)) setRepairPhotos(p.photos);
            if (typeof p.include_photo_page === "boolean") setRepairIncludePhotoPage(p.include_photo_page);
          } else if (slug === "overload_teaching") {
            if (p.semester !== undefined) setSemester(String(p.semester || ""));
            if (p.month_label !== undefined) setMonthLabel(String(p.month_label || ""));
            if (p.base_load_hours !== undefined) setBaseLoadHours(Number(p.base_load_hours));
            if (p.teacher_type === "permanent" || p.teacher_type === "contract") setOverloadTeacherType(p.teacher_type);
            if (p.special_duty !== undefined) setOverloadSpecialDuty(String(p.special_duty || ""));
            if (p.level_label !== undefined) setOverloadLevelLabel(String(p.level_label || ""));
            if (p.rate_per_hour !== undefined) setOverloadDefaultRate(Number(p.rate_per_hour));
            if (p.curriculum_head_name !== undefined) setOverloadCurriculumHead(String(p.curriculum_head_name || ""));
            if (p.deputy_academic_name !== undefined) setOverloadDeputyAcademic(String(p.deputy_academic_name || ""));
            if (p.finance_head_name !== undefined) setOverloadFinanceHead(String(p.finance_head_name || ""));
            if (p.deputy_resource_name !== undefined) setOverloadDeputyResource(String(p.deputy_resource_name || ""));
            if (p.director_name !== undefined) setOverloadDirector(String(p.director_name || ""));
            if (Array.isArray(p.weeks) && p.weeks.length > 0) {
              setOverloadWeeks(
                p.weeks.map((w: any) => ({
                  ...emptyOverloadWeek(Number(w.week_no || 1), Number(w.rate_per_hour || 200)),
                  ...w,
                  claim_hours_override: w.claim_hours !== undefined && w.claim_hours !== null ? Number(w.claim_hours) : null,
                }))
              );
            }
          } else if (slug === "internship_supervision") {
            if (p.semester !== undefined) setSemester(String(p.semester || ""));
            if (p.company_name !== undefined) setCompanyName(String(p.company_name || ""));
            if (p.company_address !== undefined) setCompanyAddress(String(p.company_address || ""));
            if (p.mentor_name !== undefined) setMentorName(String(p.mentor_name || ""));
            if (p.visit_date) setVisitDate(String(p.visit_date));
            if (p.supervision_summary !== undefined) setSupervisionSummary(String(p.supervision_summary || ""));
            if (p.suggestions !== undefined) setSuggestions(String(p.suggestions || ""));
            if (Array.isArray(p.students) && p.students.length > 0) setInternStudents(p.students);
          } else if (slug === "home_visit") {
            if (p.student_name !== undefined) setStudentName(String(p.student_name || ""));
            if (p.student_id !== undefined) setStudentId(String(p.student_id || ""));
            if (p.student_group !== undefined) setStudentGroup(String(p.student_group || ""));
            if (p.guardian_name !== undefined) setGuardianName(String(p.guardian_name || ""));
            if (p.guardian_phone !== undefined) setGuardianPhone(String(p.guardian_phone || ""));
            if (p.home_address !== undefined) setHomeAddress(String(p.home_address || ""));
            if (p.visit_date) setVisitDate(String(p.visit_date));
            if (p.living_condition !== undefined) setLivingCondition(String(p.living_condition || ""));
            if (p.behavior_note !== undefined) setBehaviorNote(String(p.behavior_note || ""));
            if (p.support_plan !== undefined) setSupportPlan(String(p.support_plan || ""));
          } else if (slug === "project_summary") {
            if (p.project_name !== undefined) setProjectName(String(p.project_name || ""));
            if (p.project_code !== undefined) setProjectCode(String(p.project_code || ""));
            if (p.budget_year_be !== undefined) setBudgetYearBe(Number(p.budget_year_be));
            if (p.budget_allocated !== undefined) setBudgetAllocated(Number(p.budget_allocated));
            if (p.budget_spent !== undefined) setBudgetSpent(Number(p.budget_spent));
            if (Array.isArray(p.kpis) && p.kpis.length > 0) setKpis(p.kpis);
            if (p.summary_note !== undefined) setSummaryNote(String(p.summary_note || ""));
            if (p.problems_note !== undefined) setProblemsNote(String(p.problems_note || ""));
          } else if (slug === "single_plan_summary") {
            if (p.plan_name !== undefined) setPlanName(String(p.plan_name || ""));
            if (p.budget_year_be !== undefined) setBudgetYearBe(Number(p.budget_year_be));
            if (Array.isArray(p.activities) && p.activities.length > 0) setPlanActivities(p.activities);
            if (p.summary_note !== undefined) setSummaryNote(String(p.summary_note || ""));
          }
          toastSuccess(`โหลดเอกสาร "${d.subject || meta?.title || d.id}" สำหรับแก้ไขเรียบร้อย`);
        })
        .catch(() => {});
    }
  }, [slug]);

  const overloadSummary = useMemo(() => {
    let totalPeriodsAll = 0;
    let totalOverloadPeriods = 0;
    let totalAmount = 0;
    for (const w of overloadWeeks) {
      const wSum = w.entries.reduce((acc, e) => acc + (e.is_holiday ? 0 : Number(e.periods || 0)), 0);
      const claimHrs = w.claim_hours_override !== null ? w.claim_hours_override : Math.max(0, wSum - baseLoadHours);
      const rate = Number(w.rate_per_hour || overloadDefaultRate);
      const subHrs = Number(w.sub_hours || 0);
      const subRate = Number(w.sub_rate_per_hour || rate);
      totalPeriodsAll += wSum;
      totalOverloadPeriods += claimHrs + subHrs;
      totalAmount += claimHrs * rate + subHrs * subRate;
    }
    return { totalPeriodsAll, totalOverloadPeriods, totalAmount };
  }, [overloadWeeks, baseLoadHours, overloadDefaultRate]);

  function buildPayload(): Record<string, unknown> {
    const base: Record<string, unknown> = {
      doc_number: docNumber,
      doc_date: docDate,
      division_name: meta?.divisionName || "",
      department_name: departmentName,
      requester_name: requesterName,
      requester_title: requesterTitle,
      dept_head_name: deptHeadName,
    };
    if (slug === "vehicle_request") {
      return {
        ...base,
        purpose,
        destination,
        travel_date: travelDate,
        time_start: timeStart,
        time_end: timeEnd,
        vehicle_type: vehicleType,
        license_plate: licensePlate,
        driver_name: driverName,
        passengers: passengers.filter((p) => p.name.trim()),
      };
    }
    if (slug === "official_travel") {
      return {
        ...base,
        subject: subject || "ขออนุญาตไปราชการ",
        destination,
        start_date: startDate,
        end_date: endDate,
        vehicle,
        allowance_amount: allowanceAmount,
        lodging_amount: lodgingAmount,
        transport_amount: transportAmount,
        other_amount: otherAmount,
        travelers: travelers.filter((t) => t.name.trim()),
      };
    }
    if (slug === "repair_request") {
      return {
        ...base,
        division_name: repairDivisionName || "ฝ่ายบริหารทรัพยากร",
        categories: repairCategories,
        other_category_text: repairOtherCategory,
        deputy_resource_name: repairDeputyName,
        items: repairItems.filter((it) => it.description.trim() || it.cause.trim() || it.location.trim()),
        photos: repairPhotos.slice(0, 4),
        include_photo_page: repairIncludePhotoPage,
      };
    }
    if (slug === "overload_teaching") {
      return {
        ...base,
        semester,
        month_label: monthLabel,
        teacher_type: overloadTeacherType,
        special_duty: overloadSpecialDuty,
        level_label: overloadLevelLabel,
        base_load_hours: baseLoadHours,
        rate_per_hour: overloadDefaultRate,
        curriculum_head_name: overloadCurriculumHead,
        deputy_academic_name: overloadDeputyAcademic,
        finance_head_name: overloadFinanceHead,
        deputy_resource_name: overloadDeputyResource,
        director_name: overloadDirector,
        weeks: overloadWeeks.map((w) => {
          const wSum = w.entries.reduce((acc, e) => acc + (e.is_holiday ? 0 : Number(e.periods || 0)), 0);
          const claimHrs = w.claim_hours_override !== null ? w.claim_hours_override : Math.max(0, wSum - baseLoadHours);
          return {
            week_no: w.week_no,
            start_date: w.start_date || "",
            end_date: w.end_date || "",
            date_range_text: w.date_range_text,
            sign_date_iso: w.sign_date_iso || "",
            sign_date_text: w.sign_date_text,
            entries: w.entries.filter((e) => e.day_name.trim() || e.course_code.trim() || e.course_name.trim()),
            claim_hours: claimHrs,
            rate_per_hour: w.rate_per_hour,
            sub_hours: w.sub_hours,
            sub_rate_per_hour: w.sub_rate_per_hour,
            sub_for: w.sub_for,
          };
        }),
      };
    }
    if (slug === "internship_supervision") {
      return {
        ...base,
        semester,
        company_name: companyName,
        company_address: companyAddress,
        mentor_name: mentorName,
        visit_date: visitDate,
        supervision_summary: supervisionSummary,
        suggestions,
        students: internStudents.filter((s) => s.name.trim() || s.student_id.trim()),
      };
    }
    if (slug === "home_visit") {
      return {
        ...base,
        student_name: studentName,
        student_id: studentId,
        student_group: studentGroup,
        guardian_name: guardianName,
        guardian_phone: guardianPhone,
        home_address: homeAddress,
        visit_date: visitDate,
        living_condition: livingCondition,
        behavior_note: behaviorNote,
        support_plan: supportPlan,
      };
    }
    if (slug === "project_summary") {
      return {
        ...base,
        project_name: projectName,
        project_code: projectCode,
        budget_year_be: budgetYearBe,
        budget_allocated: budgetAllocated,
        budget_spent: budgetSpent,
        kpis: kpis.filter((k) => k.indicator.trim()),
        summary_note: summaryNote,
        problems_note: problemsNote,
      };
    }
    return {
      ...base,
      plan_name: planName,
      budget_year_be: budgetYearBe,
      activities: planActivities.filter((a) => a.activity.trim()),
      summary_note: summaryNote,
    };
  }

  async function handleRender() {
    if (!valid || !meta) return;
    setBusy(true);
    try {
      const res = await api.renderDivisionForm(slug, buildPayload(), true, previewKeyRef.current);
      setRenderResult(res);
      setPreviewVersion((v) => v + 1);
      toastSuccess("สร้างเอกสารและพรีวิวเรียบร้อยแล้ว");
    } catch (e: unknown) {
      toastError("สร้างเอกสารไม่สำเร็จ", e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveDraft(asNew = false) {
    if (!valid || !meta) return;
    setBusy(true);
    try {
      const docTitle = subject || projectName || planName || purpose || meta.title;
      const res = await api.saveDivisionForm(
        slug,
        meta.divisionCode,
        docTitle,
        buildPayload(),
        true,
        asNew ? undefined : savedDocId || undefined
      );
      setSavedDocId(res.document.id);
      setRenderResult(res.render);
      setPreviewVersion((v) => v + 1);
      toastSuccess(
        asNew ? "บันทึกเป็นฉบับใหม่แล้ว" : savedDocId ? "บันทึกทับฉบับเดิมแล้ว" : "บันทึกร่างเอกสารแล้ว",
        "สามารถส่งตรวจ/ลงนาม หรือดูได้ที่ศูนย์รวมเอกสารของฉัน"
      );
    } catch (e: unknown) {
      toastError("บันทึกไม่สำเร็จ", e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveToProfileVault() {
    if (!valid || !meta) return;
    const targetFilename = renderResult?.pdf_filename || renderResult?.docx_filename;
    if (!targetFilename) {
      toastInfo("ยังไม่มีไฟล์สำหรับบันทึก", "กรุณากด 'สร้างเอกสารและพรีวิว' หรือ 'บันทึกร่าง' ก่อนบันทึกเข้าคลังโปรไฟล์");
      return;
    }
    setBusy(true);
    try {
      const docTitle = subject || projectName || planName || purpose || meta.title;
      await api.saveRenderedToProfileVault({
        filename: targetFilename,
        title: docTitle,
        category: meta.divisionName || "เอกสารราชการ",
        notes: `บันทึกจาก${meta.title}${docNumber ? ` (${docNumber})` : ""}`,
      });
      toastSuccess("บันทึกเข้าคลังโปรไฟล์เรียบร้อย", "สามารถเปิดดูหรือดาวน์โหลดได้ที่หน้าโปรไฟล์ของฉัน");
    } catch (e: unknown) {
      toastError("บันทึกเข้าคลังโปรไฟล์ไม่สำเร็จ", e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitWorkflow() {
    if (!valid || !meta) return;
    setBusy(true);
    try {
      let docId = savedDocId;
      if (!docId) {
        const res = await api.saveDivisionForm(slug, meta.divisionCode, subject || projectName || planName || meta.title, buildPayload(), true);
        docId = res.document.id;
        setSavedDocId(docId);
      }
      await api.submitBundle(docId, reviewerEmail, approverEmail);
      toastSuccess("ส่งตรวจ/ลงนามเรียบร้อยแล้ว");
    } catch (e: unknown) {
      toastError("ส่งตรวจไม่สำเร็จ", e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setBusy(false);
    }
  }

  if (!valid || !meta) {
    return (
      <div className="ledger-panel space-y-3 p-8 text-center text-sm">
        <p className="font-bold text-[#0F172A]">ไม่พบแบบฟอร์มเอกสารที่ระบุ</p>
        <Link href="/divisions" className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white">
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>กลับไปศูนย์รวมเอกสาร 4 ฝ่าย</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Banner */}
      <div className="ledger-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F172A] px-5 py-4 text-white">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-white/25 bg-white/10 px-2 py-0.5 text-[10px] font-bold">{meta.divisionName}</span>
              <h2 className="text-base font-bold">{meta.title}</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-300">{meta.description}</p>
          </div>
          <Link
            href="/divisions"
            className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>เอกสารประจำ 4 ฝ่าย</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left Form Column */}
        <div className="space-y-4 xl:col-span-7">
          <section className="ledger-panel overflow-hidden text-xs">
            <div className="ledger-panel-header">
              <h3 className="text-sm font-bold text-[#0F172A]">1. ข้อมูลหัวบันทึกและผู้รับผิดชอบ</h3>
            </div>
            <div className="grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-[#475569]">เลขที่หนังสือ (ที่)</label>
                <input type="text" value={docNumber} onChange={(e) => setDocNumber(e.target.value)} placeholder="เช่น ฝบ. .../2569" className="ledger-input py-1.5 text-xs" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#475569]">วันที่เอกสาร</label>
                <input type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} className="ledger-input py-1.5 text-xs" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#475569]">แผนกวิชา / งาน</label>
                <input type="text" value={departmentName} onChange={(e) => setDepartmentName(e.target.value)} className="ledger-input py-1.5 text-xs" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#475569]">ผู้ขออนุญาต / ผู้รายงาน</label>
                <input type="text" value={requesterName} onChange={(e) => setRequesterName(e.target.value)} className="ledger-input py-1.5 text-xs" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#475569]">ตำแหน่ง</label>
                <input type="text" value={requesterTitle} onChange={(e) => setRequesterTitle(e.target.value)} className="ledger-input py-1.5 text-xs" />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#475569]">หัวหน้าแผนก / หัวหน้างาน</label>
                <input type="text" value={deptHeadName} onChange={(e) => setDeptHeadName(e.target.value)} placeholder="ระบุชื่อหัวหน้างาน (ถ้ามี)" className="ledger-input py-1.5 text-xs" />
              </div>
            </div>
          </section>

          {/* Form-specific fields */}
          <section className="ledger-panel overflow-hidden text-xs">
            <div className="ledger-panel-header">
              <h3 className="text-sm font-bold text-[#0F172A]">2. รายละเอียด{meta.title}</h3>
            </div>
            <div className="space-y-3 p-4">
              {slug === "vehicle_request" && (
                <>
                  {(divisionMaster?.["ฝบ."]?.vehicles || []).filter((v) => v.active !== false).length > 0 && (
                    <div className="rounded-md border border-blue-200 bg-[#EFF6FF] p-2.5">
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                        <label className="font-semibold text-[#1E3A8A]">เลือกรถราชการประจำวิทยาลัย (จากข้อมูลฝ่ายบริหารทรัพยากร)</label>
                        {editableDivisions.includes("ฝบ.") && (
                          <Link href="/divisions/manage?div=%E0%B8%9D%E0%B8%9A." className="text-[11px] font-semibold text-[#1D4ED8] underline">
                            จัดการรายการรถราชการ
                          </Link>
                        )}
                      </div>
                      <select
                        value=""
                        onChange={(e) => {
                          const veh = (divisionMaster?.["ฝบ."]?.vehicles || []).find((v) => v.id === e.target.value);
                          if (!veh) return;
                          setVehicleType(veh.vehicle_type);
                          setLicensePlate(veh.license_plate);
                          if (veh.driver_name) setDriverName(veh.driver_name);
                        }}
                        className="ledger-input bg-white py-1.5 text-xs"
                      >
                        <option value="">-- เลือกรถราชการเพื่อเติมข้อมูลอัตโนมัติ (หรือกรอกเองด้านล่าง) --</option>
                        {(divisionMaster?.["ฝบ."]?.vehicles || [])
                          .filter((v) => v.active !== false)
                          .map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.vehicle_type} {v.license_plate ? `• ทะเบียน ${v.license_plate}` : ""}{" "}
                              {v.driver_name ? `(พขร. ${v.driver_name})` : ""}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-semibold text-[#475569]">วัตถุประสงค์การใช้รถ</label>
                      <input type="text" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="เช่น ไปร่วมประชุม / นำนักศึกษาแข่งขันทักษะ" className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">สถานที่ / เส้นทาง</label>
                      <input type="text" value={destination} onChange={(e) => setDestination(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">วันที่ใช้รถ</label>
                      <input type="date" value={travelDate} onChange={(e) => setTravelDate(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">เวลาไป</label>
                      <input type="text" value={timeStart} onChange={(e) => setTimeStart(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">เวลากลับ</label>
                      <input type="text" value={timeEnd} onChange={(e) => setTimeEnd(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ประเภทรถยนต์</label>
                      <input type="text" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ทะเบียนรถ</label>
                      <input type="text" value={licensePlate} onChange={(e) => setLicensePlate(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-semibold text-[#475569]">พนักงานขับรถ</label>
                      <input type="text" value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder="ระบุชื่อพนักงานขับรถ (หรือเว้นว่าง)" className="ledger-input py-1.5 text-xs" />
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <div className="flex items-center justify-between font-bold text-[#0F172A]">
                      <span>รายชื่อผู้ร่วมเดินทาง</span>
                      <button type="button" onClick={() => setPassengers((p) => [...p, { name: "", position: "" }])} className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold hover:bg-slate-50">
                        <Plus className="h-3 w-3" /> เพิ่มผู้เดินทาง
                      </button>
                    </div>
                    {passengers.map((p, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2">
                        <input type="text" placeholder="ชื่อ-สกุล" value={p.name} onChange={(e) => setPassengers((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))} className="ledger-input col-span-6 py-1 text-xs" />
                        <input type="text" placeholder="ตำแหน่ง" value={p.position} onChange={(e) => setPassengers((prev) => prev.map((x, i) => (i === idx ? { ...x, position: e.target.value } : x)))} className="ledger-input col-span-5 py-1 text-xs" />
                        <button type="button" onClick={() => setPassengers((prev) => prev.filter((_, i) => i !== idx))} className="col-span-1 flex items-center justify-center text-slate-400 hover:text-[#B91C1C]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {slug === "official_travel" && (
                <>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-semibold text-[#475569]">เรื่อง / กิจกรรมที่ไปราชการ</label>
                      <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">สถานที่ไปราชการ</label>
                      <input type="text" value={destination} onChange={(e) => setDestination(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">พาหนะเดินทาง</label>
                      <input type="text" value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ตั้งแต่วันที่</label>
                      <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ถึงวันที่</label>
                      <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ค่าเบี้ยเลี้ยง (บาท)</label>
                      <NumericInput decimal min={0} placeholder="0" value={allowanceAmount} onChangeValue={setAllowanceAmount} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ค่าที่พัก (บาท)</label>
                      <NumericInput decimal min={0} placeholder="0" value={lodgingAmount} onChangeValue={setLodgingAmount} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ค่าพาหนะ (บาท)</label>
                      <NumericInput decimal min={0} placeholder="0" value={transportAmount} onChangeValue={setTransportAmount} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ค่าใช้จ่ายอื่นๆ (บาท)</label>
                      <NumericInput decimal min={0} placeholder="0" value={otherAmount} onChangeValue={setOtherAmount} className="ledger-input py-1.5 text-xs" />
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <div className="flex items-center justify-between font-bold text-[#0F172A]">
                      <span>รายชื่อผู้เดินทางไปราชการ</span>
                      <button type="button" onClick={() => setTravelers((p) => [...p, { name: "", position: "" }])} className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold hover:bg-slate-50">
                        <Plus className="h-3 w-3" /> เพิ่มผู้เดินทาง
                      </button>
                    </div>
                    {travelers.map((t, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-2">
                        <input type="text" placeholder="ชื่อ-สกุล" value={t.name} onChange={(e) => setTravelers((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))} className="ledger-input col-span-6 py-1 text-xs" />
                        <input type="text" placeholder="ตำแหน่ง" value={t.position} onChange={(e) => setTravelers((prev) => prev.map((x, i) => (i === idx ? { ...x, position: e.target.value } : x)))} className="ledger-input col-span-5 py-1 text-xs" />
                        <button type="button" onClick={() => setTravelers((prev) => prev.filter((_, i) => i !== idx))} className="col-span-1 flex items-center justify-center text-slate-400 hover:text-[#B91C1C]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {slug === "repair_request" && (
                <>
                  <div className="space-y-2">
                    <label className="block font-semibold text-[#475569]">ประเภทการแจ้งซ่อมบำรุง (เลือกได้มากกว่า 1)</label>
                    <div className="flex flex-wrap gap-2">
                      {["ครุภัณฑ์", "ระบบไฟฟ้า-ประปา", "สาธารณูปโภค", "อาคารสิ่งก่อสร้าง", "อื่นๆ"].map((cat) => {
                        const active = repairCategories.includes(cat);
                        return (
                          <label
                            key={cat}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${
                              active ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1E3A8A]" : "border-[#CBD5E1] bg-white text-[#475569]"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={(e) => {
                                if (e.target.checked) setRepairCategories((p) => [...p, cat]);
                                else setRepairCategories((p) => p.filter((x) => x !== cat));
                              }}
                            />
                            {cat}
                          </label>
                        );
                      })}
                    </div>
                    {(repairCategories.includes("อื่นๆ") || repairOtherCategory) && (
                      <input
                        type="text"
                        placeholder="ระบุประเภทอื่นๆ..."
                        value={repairOtherCategory}
                        onChange={(e) => setRepairOtherCategory(e.target.value)}
                        className="ledger-input py-1.5 text-xs"
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">สังกัดฝ่าย</label>
                      <input
                        type="text"
                        value={repairDivisionName}
                        onChange={(e) => setRepairDivisionName(e.target.value)}
                        className="ledger-input py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">รองผู้อำนวยการฝ่ายบริหารทรัพยากร</label>
                      <input
                        type="text"
                        value={repairDeputyName}
                        onChange={(e) => setRepairDeputyName(e.target.value)}
                        className="ledger-input py-1.5 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <div className="flex items-center justify-between font-bold text-[#0F172A]">
                      <span>รายการแจ้งปรับปรุงซ่อมแซม / ซ่อมบำรุง ({repairItems.length} รายการ)</span>
                      <button
                        type="button"
                        onClick={() =>
                          setRepairItems((p) => [...p, { description: "", cause: "", quantity: 1, unit: "เครื่อง", location: "" }])
                        }
                        className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold hover:bg-slate-50"
                      >
                        <Plus className="h-3 w-3" /> เพิ่มรายการ
                      </button>
                    </div>
                    {repairItems.map((it, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2">
                        <input
                          type="text"
                          placeholder="รายละเอียด/รายการแจ้งซ่อม"
                          value={it.description}
                          onChange={(e) =>
                            setRepairItems((prev) => prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                          }
                          className="ledger-input col-span-12 py-1 text-xs sm:col-span-6"
                        />
                        <input
                          type="text"
                          placeholder="สาเหตุ/ลักษณะการชำรุด"
                          value={it.cause}
                          onChange={(e) =>
                            setRepairItems((prev) => prev.map((x, i) => (i === idx ? { ...x, cause: e.target.value } : x)))
                          }
                          className="ledger-input col-span-12 py-1 text-xs sm:col-span-6"
                        />
                        <div className="col-span-4 sm:col-span-2">
                          <NumericInput
                            min={1}
                            placeholder="จำนวน"
                            value={it.quantity}
                            onChangeValue={(v) =>
                              setRepairItems((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: v } : x)))
                            }
                            className="ledger-input w-full py-1 text-xs"
                          />
                        </div>
                        <input
                          type="text"
                          placeholder="หน่วย"
                          value={it.unit}
                          onChange={(e) =>
                            setRepairItems((prev) => prev.map((x, i) => (i === idx ? { ...x, unit: e.target.value } : x)))
                          }
                          className="ledger-input col-span-4 py-1 text-xs sm:col-span-3"
                        />
                        <input
                          type="text"
                          placeholder="สถานที่ (เช่น ห้อง 2205)"
                          value={it.location}
                          onChange={(e) =>
                            setRepairItems((prev) => prev.map((x, i) => (i === idx ? { ...x, location: e.target.value } : x)))
                          }
                          className="ledger-input col-span-3 py-1 text-xs sm:col-span-6"
                        />
                        <button
                          type="button"
                          onClick={() => setRepairItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="col-span-1 flex items-center justify-center text-slate-400 hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0F172A]">แนบรายละเอียดรูปภาพประกอบ (สูงสุด 4 รูป — หน้าที่ 2)</span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#475569]">
                        <input
                          type="checkbox"
                          checked={repairIncludePhotoPage}
                          onChange={(e) => setRepairIncludePhotoPage(e.target.checked)}
                        />
                        แสดงหน้า 2 ในเอกสาร
                      </label>
                    </div>
                    {repairPhotos.length < 4 && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:border-[#1D4ED8]">
                        <ImagePlus className="h-4 w-4" />
                        {uploadingPhoto ? "กำลังอัปโหลด..." : `เพิ่มรูปภาพ (${repairPhotos.length}/4)`}
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          disabled={uploadingPhoto}
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingPhoto(true);
                            try {
                              const up = await api.uploadTeachingPhoto(file);
                              setRepairPhotos((p) => [...p, { filename: up.filename, caption: file.name.replace(/\.[^.]+$/, "") }]);
                              setRepairIncludePhotoPage(true);
                            } catch (err) {
                              toastError(err instanceof Error ? err.message : "อัปโหลดรูปภาพไม่สำเร็จ");
                            } finally {
                              setUploadingPhoto(false);
                              e.target.value = "";
                            }
                          }}
                        />
                      </label>
                    )}
                    {repairPhotos.length > 0 && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {repairPhotos.map((ph, idx) => (
                          <div key={ph.filename} className="flex items-center gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2">
                            <input
                              type="text"
                              value={ph.caption}
                              placeholder={`คำบรรยายรูปที่ ${idx + 1}`}
                              onChange={(e) =>
                                setRepairPhotos((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, caption: e.target.value } : x))
                                )
                              }
                              className="ledger-input flex-1 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => setRepairPhotos((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-slate-400 hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {slug === "overload_teaching" && (
                <>
                  {/* 1. ข้อมูลผู้เบิก & เกณฑ์ภาระงาน */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ประเภทบุคลากร</label>
                      <select
                        value={overloadTeacherType}
                        onChange={(e) => {
                          const t = e.target.value as "permanent" | "contract";
                          setOverloadTeacherType(t);
                          setBaseLoadHours(t === "permanent" ? 18 : 12);
                        }}
                        className="ledger-input py-1.5 text-xs"
                      >
                        <option value="contract">ครูอัตราจ้าง (เกณฑ์ 12 คาบ/สัปดาห์)</option>
                        <option value="permanent">ครูประจำ (เกณฑ์ 18 คาบ/สัปดาห์)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ระดับชั้นที่ขอเบิก</label>
                      <select value={overloadLevelLabel} onChange={(e) => setOverloadLevelLabel(e.target.value)} className="ledger-input py-1.5 text-xs">
                        <option value="ปวช.">ปวช.</option>
                        <option value="ปวส.">ปวส.</option>
                        <option value="ปวช./ปวส.">ปวช./ปวส.</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ต้องสอนในเวลาราชการไม่น้อยกว่า (คาบ/สัปดาห์)</label>
                      <NumericInput min={0} placeholder="12" value={baseLoadHours} onChangeValue={setBaseLoadHours} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-semibold text-[#475569]">หน้าที่พิเศษ (ถ้ามี)</label>
                      <input type="text" value={overloadSpecialDuty} onChange={(e) => setOverloadSpecialDuty(e.target.value)} placeholder="เช่น เจ้าหน้าที่งานศูนย์ดิจิทัลและสื่อสารองค์กร" className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">อัตราค่าสอนเริ่มต้น (บาท/ชม.)</label>
                      <NumericInput min={0} placeholder="200" value={overloadDefaultRate} onChangeValue={setOverloadDefaultRate} className="ledger-input py-1.5 text-xs" />
                    </div>
                  </div>

                  {/* 2. สรุปยอดรวมงบหน้า ปวช./ปวส. */}
                  <div className="grid grid-cols-3 gap-2 rounded-md border border-blue-200 bg-[#EFF6FF] p-3 text-center">
                    <div>
                      <div className="text-[11px] text-[#475569]">คาบสอนรวมทั้งหมด</div>
                      <div className="text-base font-bold text-[#0F172A]">{overloadSummary.totalPeriodsAll} คาบ</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#475569]">คาบสอนพิเศษรวม</div>
                      <div className="text-base font-bold text-[#1D4ED8]">{overloadSummary.totalOverloadPeriods} คาบ</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#475569]">รวมเป็นเงินทั้งสิ้น</div>
                      <div className="text-base font-bold text-emerald-700">{overloadSummary.totalAmount.toLocaleString("th-TH")} บาท</div>
                    </div>
                  </div>

                  {/* 3. รายละเอียดรายสัปดาห์ */}
                  <div className="space-y-3 border-t border-[#E2E8F0] pt-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0F172A]">ตารางสอนรายสัปดาห์ ({overloadWeeks.length} สัปดาห์)</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const last = overloadWeeks[overloadWeeks.length - 1];
                            if (!last) {
                              setOverloadWeeks([emptyOverloadWeek(1, overloadDefaultRate)]);
                              return;
                            }
                            setOverloadWeeks((prev) => {
                              const nextStart = last.start_date ? addDaysIso(last.start_date, 7) : "";
                              const nextEnd = last.end_date ? addDaysIso(last.end_date, 7) : "";
                              const nextSignIso = last.sign_date_iso ? addDaysIso(last.sign_date_iso, 7) : nextEnd;
                              return [
                                ...prev,
                                {
                                  ...last,
                                  week_no: Number(last.week_no || prev.length) + 1,
                                  start_date: nextStart,
                                  end_date: nextEnd,
                                  date_range_text: nextStart || nextEnd ? formatThaiRange(nextStart, nextEnd) : last.date_range_text,
                                  sign_date_iso: nextSignIso,
                                  sign_date_text: nextSignIso ? formatSpacedShortThaiDate(nextSignIso) : last.sign_date_text,
                                  entries: last.entries.map((e) => {
                                    const shiftedIso = e.date_iso ? addDaysIso(e.date_iso, 7) : "";
                                    return {
                                      ...e,
                                      date_iso: shiftedIso,
                                      date_text: shiftedIso ? formatShortThaiDate(shiftedIso) : e.date_text,
                                    };
                                  }),
                                },
                              ];
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1D4ED8] hover:bg-blue-100"
                        >
                          <Plus className="h-3 w-3" /> คัดลอกสัปดาห์ก่อนหน้า
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setOverloadWeeks((prev) => [...prev, emptyOverloadWeek(prev.length + 1, overloadDefaultRate)])
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50"
                        >
                          <Plus className="h-3 w-3" /> เพิ่มสัปดาห์ใหม่
                        </button>
                      </div>
                    </div>

                    {overloadWeeks.map((w, wIdx) => {
                      const wSumPeriods = w.entries.reduce((acc, e) => acc + (e.is_holiday ? 0 : Number(e.periods || 0)), 0);
                      const autoClaim = Math.max(0, wSumPeriods - baseLoadHours);
                      const effectiveClaim = w.claim_hours_override !== null ? w.claim_hours_override : autoClaim;
                      const wAmount = effectiveClaim * Number(w.rate_per_hour || overloadDefaultRate) + Number(w.sub_hours || 0) * Number(w.sub_rate_per_hour || w.rate_per_hour || overloadDefaultRate);

                      return (
                        <div key={wIdx} className="space-y-2.5 rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[#1E3A8A]">สัปดาห์ที่</span>
                              <NumericInput
                                min={1}
                                value={w.week_no}
                                onChangeValue={(val) =>
                                  setOverloadWeeks((prev) => prev.map((x, i) => (i === wIdx ? { ...x, week_no: val } : x)))
                                }
                                className="ledger-input w-16 bg-white py-1 text-center text-xs"
                              />
                              <span className="text-[11px] text-[#475569]">
                                สอนรวม {wSumPeriods} คาบ • ขอเบิก {effectiveClaim + Number(w.sub_hours || 0)} ชม. •{" "}
                                <strong className="text-emerald-700">{wAmount.toLocaleString("th-TH")} บาท</strong>
                              </span>
                            </div>
                            {overloadWeeks.length > 1 && (
                              <button
                                type="button"
                                onClick={() => setOverloadWeeks((prev) => prev.filter((_, i) => i !== wIdx))}
                                className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-0.5 text-[11px] text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3" /> ลบสัปดาห์
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <div>
                              <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">ตั้งแต่วันที่</label>
                              <input
                                type="date"
                                value={w.start_date || ""}
                                onChange={(e) => {
                                  const sIso = e.target.value;
                                  setOverloadWeeks((prev) =>
                                    prev.map((x, i) => {
                                      if (i !== wIdx) return x;
                                      const eIso = !x.end_date || x.end_date < sIso ? (sIso ? addDaysIso(sIso, 4) : "") : x.end_date;
                                      const signIso = x.sign_date_iso || eIso;
                                      const dayOffsetMap: Record<string, number> = { จันทร์: 0, อังคาร: 1, พุธ: 2, พฤหัสบดี: 3, ศุกร์: 4 };
                                      return {
                                        ...x,
                                        start_date: sIso,
                                        end_date: eIso,
                                        date_range_text: formatThaiRange(sIso, eIso),
                                        sign_date_iso: signIso,
                                        sign_date_text: signIso ? formatSpacedShortThaiDate(signIso) : x.sign_date_text,
                                        entries: x.entries.map((en) => {
                                          if (!sIso || !(en.day_name in dayOffsetMap)) return en;
                                          const dIso = addDaysIso(sIso, dayOffsetMap[en.day_name]);
                                          return { ...en, date_iso: dIso, date_text: formatShortThaiDate(dIso) };
                                        }),
                                      };
                                    })
                                  );
                                }}
                                className="ledger-input bg-white py-1 text-xs"
                              />
                            </div>
                            <div>
                              <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">ถึงวันที่</label>
                              <input
                                type="date"
                                value={w.end_date || ""}
                                onChange={(e) => {
                                  const eIso = e.target.value;
                                  setOverloadWeeks((prev) =>
                                    prev.map((x, i) => {
                                      if (i !== wIdx) return x;
                                      const signIso = x.sign_date_iso || eIso;
                                      return {
                                        ...x,
                                        end_date: eIso,
                                        date_range_text: formatThaiRange(x.start_date || "", eIso),
                                        sign_date_iso: signIso,
                                        sign_date_text: signIso ? formatSpacedShortThaiDate(signIso) : x.sign_date_text,
                                      };
                                    })
                                  );
                                }}
                                className="ledger-input bg-white py-1 text-xs"
                              />
                            </div>
                            <div>
                              <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">วันที่ลงชื่อท้ายสัปดาห์</label>
                              <input
                                type="date"
                                value={w.sign_date_iso || ""}
                                onChange={(e) => {
                                  const sIso = e.target.value;
                                  setOverloadWeeks((prev) =>
                                    prev.map((x, i) =>
                                      i === wIdx
                                        ? { ...x, sign_date_iso: sIso, sign_date_text: sIso ? formatSpacedShortThaiDate(sIso) : "" }
                                        : x
                                    )
                                  );
                                }}
                                className="ledger-input bg-white py-1 text-xs"
                              />
                            </div>
                          </div>
                          {(w.start_date || w.end_date) && (
                            <div className="rounded bg-white px-2.5 py-1 text-[11px] text-[#475569] border border-[#E2E8F0]">
                              ข้อความในเอกสาร: <span className="font-medium text-[#0F172A]">{w.date_range_text}</span>
                            </div>
                          )}

                          {/* Schedule rows */}
                          <div className="space-y-1.5">
                            {w.entries.map((ent, eIdx) => (
                              <div key={eIdx} className="grid grid-cols-12 gap-1.5 rounded border border-[#E2E8F0] bg-white p-1.5">
                                <input
                                  type="text"
                                  placeholder="วัน"
                                  value={ent.day_name}
                                  onChange={(e) =>
                                    setOverloadWeeks((prev) =>
                                      prev.map((wk, wi) =>
                                        wi === wIdx
                                          ? { ...wk, entries: wk.entries.map((en, ei) => (ei === eIdx ? { ...en, day_name: e.target.value } : en)) }
                                          : wk
                                      )
                                    )
                                  }
                                  className="ledger-input col-span-3 py-1 text-[11px] sm:col-span-2"
                                />
                                <input
                                  type="date"
                                  title="เลือก ว/ด/ป"
                                  value={ent.date_iso || ""}
                                  onChange={(e) => {
                                    const dIso = e.target.value;
                                    const autoDay = getThaiDayName(dIso);
                                    const autoShort = formatShortThaiDate(dIso);
                                    setOverloadWeeks((prev) =>
                                      prev.map((wk, wi) =>
                                        wi === wIdx
                                          ? {
                                              ...wk,
                                              entries: wk.entries.map((en, ei) =>
                                                ei === eIdx
                                                  ? {
                                                      ...en,
                                                      date_iso: dIso,
                                                      date_text: autoShort || en.date_text,
                                                      day_name: autoDay || en.day_name,
                                                    }
                                                  : en
                                              ),
                                            }
                                          : wk
                                      )
                                    );
                                  }}
                                  className="ledger-input col-span-5 py-1 text-[11px] sm:col-span-3"
                                />
                                <input
                                  type="text"
                                  placeholder="แผนก/ชั้น"
                                  value={ent.class_group}
                                  onChange={(e) =>
                                    setOverloadWeeks((prev) =>
                                      prev.map((wk, wi) =>
                                        wi === wIdx
                                          ? { ...wk, entries: wk.entries.map((en, ei) => (ei === eIdx ? { ...en, class_group: e.target.value } : en)) }
                                          : wk
                                      )
                                    )
                                  }
                                  className="ledger-input col-span-5 py-1 text-[11px] sm:col-span-2"
                                />
                                {myCourses.length > 0 && (
                                  <select
                                    value=""
                                    onChange={(e) => {
                                      const c = myCourses.find((x) => x.id === e.target.value);
                                      if (!c) return;
                                      setOverloadWeeks((prev) =>
                                        prev.map((wk, wi) =>
                                          wi === wIdx
                                            ? {
                                                ...wk,
                                                entries: wk.entries.map((en, ei) =>
                                                  ei === eIdx
                                                    ? {
                                                        ...en,
                                                        course_code: c.course_code,
                                                        course_name: c.course_name,
                                                        level: (c.curriculum_level || "").includes("ปวส") ? "ปวส" : "ปวช",
                                                      }
                                                    : en
                                                ),
                                              }
                                            : wk
                                        )
                                      );
                                    }}
                                    className="ledger-input col-span-12 py-1 text-[11px] sm:col-span-6"
                                  >
                                    <option value="">-- ดึงรหัส/ชื่อวิชาจากคลังรายวิชาของฉัน --</option>
                                    {myCourses.map((c) => (
                                      <option key={c.id || c.course_code} value={c.id || ""}>
                                        {c.course_code} {c.course_name}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                <input
                                  type="text"
                                  placeholder="รหัสวิชา"
                                  value={ent.course_code}
                                  onChange={(e) =>
                                    setOverloadWeeks((prev) =>
                                      prev.map((wk, wi) =>
                                        wi === wIdx
                                          ? { ...wk, entries: wk.entries.map((en, ei) => (ei === eIdx ? { ...en, course_code: e.target.value } : en)) }
                                          : wk
                                      )
                                    )
                                  }
                                  className="ledger-input col-span-4 py-1 text-[11px] sm:col-span-2"
                                />
                                <input
                                  type="text"
                                  placeholder="ชื่อวิชา"
                                  value={ent.course_name}
                                  onChange={(e) =>
                                    setOverloadWeeks((prev) =>
                                      prev.map((wk, wi) =>
                                        wi === wIdx
                                          ? { ...wk, entries: wk.entries.map((en, ei) => (ei === eIdx ? { ...en, course_name: e.target.value } : en)) }
                                          : wk
                                      )
                                    )
                                  }
                                  className="ledger-input col-span-8 py-1 text-[11px] sm:col-span-4"
                                />
                                <input
                                  type="text"
                                  placeholder="ช่วงเวลา"
                                  value={ent.time_range}
                                  onChange={(e) =>
                                    setOverloadWeeks((prev) =>
                                      prev.map((wk, wi) =>
                                        wi === wIdx
                                          ? { ...wk, entries: wk.entries.map((en, ei) => (ei === eIdx ? { ...en, time_range: e.target.value } : en)) }
                                          : wk
                                      )
                                    )
                                  }
                                  className="ledger-input col-span-4 py-1 text-[11px] sm:col-span-2"
                                />
                                <select
                                  value={ent.level}
                                  onChange={(e) =>
                                    setOverloadWeeks((prev) =>
                                      prev.map((wk, wi) =>
                                        wi === wIdx
                                          ? {
                                              ...wk,
                                              entries: wk.entries.map((en, ei) =>
                                                ei === eIdx ? { ...en, level: e.target.value as "ปวช" | "ปวส" } : en
                                              ),
                                            }
                                          : wk
                                      )
                                    )
                                  }
                                  className="ledger-input col-span-3 py-1 text-[11px] sm:col-span-1"
                                >
                                  <option value="ปวช">ปวช</option>
                                  <option value="ปวส">ปวส</option>
                                </select>
                                <div className="col-span-2 sm:col-span-1">
                                  <NumericInput
                                    decimal
                                    min={0}
                                    placeholder="คาบ"
                                    value={ent.periods}
                                    onChangeValue={(val) =>
                                      setOverloadWeeks((prev) =>
                                        prev.map((wk, wi) =>
                                          wi === wIdx
                                            ? { ...wk, entries: wk.entries.map((en, ei) => (ei === eIdx ? { ...en, periods: val } : en)) }
                                            : wk
                                        )
                                      )
                                    }
                                    className="ledger-input py-1 text-center text-[11px]"
                                  />
                                </div>
                                <input
                                  type="text"
                                  placeholder="หมายเหตุ"
                                  value={ent.note}
                                  onChange={(e) =>
                                    setOverloadWeeks((prev) =>
                                      prev.map((wk, wi) =>
                                        wi === wIdx
                                          ? {
                                              ...wk,
                                              entries: wk.entries.map((en, ei) =>
                                                ei === eIdx
                                                  ? { ...en, note: e.target.value, is_holiday: e.target.value.includes("วันหยุด") }
                                                  : en
                                              ),
                                            }
                                          : wk
                                      )
                                    )
                                  }
                                  className="ledger-input col-span-6 py-1 text-[11px] sm:col-span-1"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOverloadWeeks((prev) =>
                                      prev.map((wk, wi) =>
                                        wi === wIdx ? { ...wk, entries: wk.entries.filter((_, ei) => ei !== eIdx) } : wk
                                      )
                                    )
                                  }
                                  className="col-span-2 flex items-center justify-center text-slate-400 hover:text-[#B91C1C] sm:col-span-1"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                setOverloadWeeks((prev) =>
                                  prev.map((wk, wi) =>
                                    wi === wIdx ? { ...wk, entries: [...wk.entries, emptyOverloadEntry("")] } : wk
                                  )
                                )
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold hover:bg-slate-50"
                            >
                              <Plus className="h-3 w-3" /> เพิ่มคาบสอน
                            </button>

                            <div className="flex flex-wrap items-center gap-2 text-[11px]">
                              <span>ขอเบิก (ชม.):</span>
                              <NumericInput
                                decimal
                                min={0}
                                value={effectiveClaim}
                                onChangeValue={(val) =>
                                  setOverloadWeeks((prev) =>
                                    prev.map((wk, wi) => (wi === wIdx ? { ...wk, claim_hours_override: val } : wk))
                                  )
                                }
                                className="ledger-input w-16 bg-white py-0.5 text-center text-xs"
                              />
                              <span>สอนแทน (ชม.):</span>
                              <NumericInput
                                decimal
                                min={0}
                                value={w.sub_hours}
                                onChangeValue={(val) =>
                                  setOverloadWeeks((prev) => prev.map((wk, wi) => (wi === wIdx ? { ...wk, sub_hours: val } : wk)))
                                }
                                className="ledger-input w-14 bg-white py-0.5 text-center text-xs"
                              />
                              {w.sub_hours > 0 && (
                                <input
                                  type="text"
                                  placeholder="สอนแทนใคร"
                                  value={w.sub_for}
                                  onChange={(e) =>
                                    setOverloadWeeks((prev) => prev.map((wk, wi) => (wi === wIdx ? { ...wk, sub_for: e.target.value } : wk)))
                                  }
                                  className="ledger-input w-32 bg-white py-0.5 text-xs"
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* 4. ผู้ตรวจสอบและลงนามในแบบใบเบิก */}
                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <div className="font-bold text-[#0F172A]">รายชื่อผู้ตรวจสอบและลงนาม (ดึงอัตโนมัติจากระบบ แก้ไขได้)</div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">หัวหน้างานพัฒนาหลักสูตรฯ</label>
                        <input type="text" value={overloadCurriculumHead} onChange={(e) => setOverloadCurriculumHead(e.target.value)} className="ledger-input py-1 text-xs" />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">รองฯ ฝ่ายวิชาการ</label>
                        <input type="text" value={overloadDeputyAcademic} onChange={(e) => setOverloadDeputyAcademic(e.target.value)} className="ledger-input py-1 text-xs" />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">หัวหน้างานการเงิน</label>
                        <input type="text" value={overloadFinanceHead} onChange={(e) => setOverloadFinanceHead(e.target.value)} className="ledger-input py-1 text-xs" />
                      </div>
                      <div>
                        <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">รองฯ ฝ่ายบริหารทรัพยากร</label>
                        <input type="text" value={overloadDeputyResource} onChange={(e) => setOverloadDeputyResource(e.target.value)} className="ledger-input py-1 text-xs" />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {slug === "internship_supervision" && (
                <>
                  {(divisionMaster?.["ฝว."]?.companies || []).length > 0 && (
                    <div className="rounded-md border border-indigo-200 bg-indigo-50/70 p-2.5">
                      <label className="mb-1 block font-semibold text-indigo-900">เลือกสถานประกอบการจากฐานข้อมูลฝ่ายวิชาการ</label>
                      <select
                        value=""
                        onChange={(e) => {
                          const comp = (divisionMaster?.["ฝว."]?.companies || []).find((c) => c.id === e.target.value);
                          if (!comp) return;
                          setCompanyName(comp.company_name);
                          setCompanyAddress(comp.company_address);
                          setMentorName(comp.mentor_name);
                        }}
                        className="ledger-input bg-white py-1.5 text-xs"
                      >
                        <option value="">-- เลือกสถานประกอบการเพื่อเติมข้อมูลอัตโนมัติ --</option>
                        {(divisionMaster?.["ฝว."]?.companies || []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.company_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ภาคเรียน / ปีการศึกษา</label>
                      <input type="text" value={semester} onChange={(e) => setSemester(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">วันที่นิเทศ</label>
                      <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ชื่อสถานประกอบการ</label>
                      <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ผู้ควบคุมฝึก / พี่เลี้ยง</label>
                      <input type="text" value={mentorName} onChange={(e) => setMentorName(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-semibold text-[#475569]">ที่ตั้งสถานประกอบการ</label>
                      <input type="text" value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <div className="flex items-center justify-between font-bold text-[#0F172A]">
                      <span>รายชื่อนักศึกษาฝึกงาน</span>
                      <button type="button" onClick={() => setInternStudents((p) => [...p, { student_id: "", name: "", result: "ผ่านเกณฑ์ดี" }])} className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold hover:bg-slate-50">
                        <Plus className="h-3 w-3" /> เพิ่มนักศึกษา
                      </button>
                    </div>
                    {internStudents.map((s, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5">
                        <input type="text" placeholder="รหัสนักศึกษา" value={s.student_id} onChange={(e) => setInternStudents((p) => p.map((x, i) => (i === idx ? { ...x, student_id: e.target.value } : x)))} className="ledger-input col-span-3 py-1 text-xs" />
                        <input type="text" placeholder="ชื่อ-สกุล" value={s.name} onChange={(e) => setInternStudents((p) => p.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))} className="ledger-input col-span-5 py-1 text-xs" />
                        <input type="text" placeholder="ผลการนิเทศ" value={s.result} onChange={(e) => setInternStudents((p) => p.map((x, i) => (i === idx ? { ...x, result: e.target.value } : x)))} className="ledger-input col-span-3 py-1 text-xs" />
                        <button type="button" onClick={() => setInternStudents((p) => p.filter((_, i) => i !== idx))} className="col-span-1 flex items-center justify-center text-slate-400 hover:text-[#B91C1C]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">สรุปผลการนิเทศ</label>
                    <textarea rows={2} value={supervisionSummary} onChange={(e) => setSupervisionSummary(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">ปัญหาและข้อเสนอแนะ</label>
                    <textarea rows={2} value={suggestions} onChange={(e) => setSuggestions(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                </>
              )}

              {slug === "home_visit" && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">วันที่เยี่ยมบ้าน</label>
                    <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">รหัสประจำตัวนักเรียน</label>
                    <input type="text" value={studentId} onChange={(e) => setStudentId(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">ชื่อ - สกุลนักเรียน</label>
                    <input type="text" value={studentName} onChange={(e) => setStudentName(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">ระดับชั้น / กลุ่มเรียน</label>
                    <input type="text" value={studentGroup} onChange={(e) => setStudentGroup(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">ชื่อผู้ปกครอง</label>
                    <input type="text" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">เบอร์โทรผู้ปกครอง</label>
                    <input type="text" value={guardianPhone} onChange={(e) => setGuardianPhone(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-semibold text-[#475569]">ที่อยู่ปัจจุบัน</label>
                    <input type="text" value={homeAddress} onChange={(e) => setHomeAddress(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-semibold text-[#475569]">๑. สภาพความเป็นอยู่และเศรษฐกิจครอบครัว</label>
                    <textarea rows={2} value={livingCondition} onChange={(e) => setLivingCondition(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-semibold text-[#475569]">๒. พฤติกรรม ความประพฤติ และปัญหาที่พบ</label>
                    <textarea rows={2} value={behaviorNote} onChange={(e) => setBehaviorNote(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block font-semibold text-[#475569]">๓. แนวทางการดูแลช่วยเหลือ / ส่งต่อ</label>
                    <textarea rows={2} value={supportPlan} onChange={(e) => setSupportPlan(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                </div>
              )}

              {slug === "project_summary" && (
                <>
                  {(divisionMaster?.["ฝย."]?.projects || []).length > 0 && (
                    <div className="rounded-md border border-amber-200 bg-amber-50/70 p-2.5">
                      <label className="mb-1 block font-semibold text-amber-900">เลือกโครงการจากฐานข้อมูลฝ่ายยุทธศาสตร์และแผนงาน</label>
                      <select
                        value=""
                        onChange={(e) => {
                          const proj = (divisionMaster?.["ฝย."]?.projects || []).find((p) => p.id === e.target.value);
                          if (!proj) return;
                          setProjectName(proj.project_name);
                          setProjectCode(proj.project_code);
                          setBudgetAllocated(Number(proj.budget_allocated || 0));
                        }}
                        className="ledger-input bg-white py-1.5 text-xs"
                      >
                        <option value="">-- เลือกโครงการเพื่อเติมข้อมูลอัตโนมัติ --</option>
                        {(divisionMaster?.["ฝย."]?.projects || []).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.project_code ? `[${p.project_code}] ` : ""}{p.project_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-semibold text-[#475569]">ชื่อโครงการ</label>
                      <input type="text" value={projectName} onChange={(e) => setProjectName(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">รหัสโครงการ</label>
                      <input type="text" value={projectCode} onChange={(e) => setProjectCode(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ปีงบประมาณ พ.ศ.</label>
                      <NumericInput placeholder="2570" value={budgetYearBe} onChangeValue={setBudgetYearBe} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">งบประมาณที่ได้รับอนุมัติ (บาท)</label>
                      <NumericInput decimal min={0} placeholder="0" value={budgetAllocated} onChangeValue={setBudgetAllocated} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">งบประมาณที่ใช้จ่ายจริง (บาท)</label>
                      <NumericInput decimal min={0} placeholder="0" value={budgetSpent} onChangeValue={setBudgetSpent} className="ledger-input py-1.5 text-xs" />
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <div className="flex items-center justify-between font-bold text-[#0F172A]">
                      <span>ตัวชี้วัดความสำเร็จ (KPI)</span>
                      <button type="button" onClick={() => setKpis((p) => [...p, { indicator: "", target: "", actual: "" }])} className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold hover:bg-slate-50">
                        <Plus className="h-3 w-3" /> เพิ่มตัวชี้วัด
                      </button>
                    </div>
                    {kpis.map((k, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5">
                        <input type="text" placeholder="ตัวชี้วัด" value={k.indicator} onChange={(e) => setKpis((p) => p.map((x, i) => (i === idx ? { ...x, indicator: e.target.value } : x)))} className="ledger-input col-span-6 py-1 text-xs" />
                        <input type="text" placeholder="เป้าหมาย" value={k.target} onChange={(e) => setKpis((p) => p.map((x, i) => (i === idx ? { ...x, target: e.target.value } : x)))} className="ledger-input col-span-2 py-1 text-xs" />
                        <input type="text" placeholder="ผลที่ได้" value={k.actual} onChange={(e) => setKpis((p) => p.map((x, i) => (i === idx ? { ...x, actual: e.target.value } : x)))} className="ledger-input col-span-3 py-1 text-xs" />
                        <button type="button" onClick={() => setKpis((p) => p.filter((_, i) => i !== idx))} className="col-span-1 flex items-center justify-center text-slate-400 hover:text-[#B91C1C]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">สรุปผลการดำเนินงาน</label>
                    <textarea rows={2} value={summaryNote} onChange={(e) => setSummaryNote(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">ปัญหา อุปสรรค และข้อเสนอแนะ</label>
                    <textarea rows={2} value={problemsNote} onChange={(e) => setProblemsNote(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                </>
              )}

              {slug === "single_plan_summary" && (
                <>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block font-semibold text-[#475569]">ชื่อแผนปฏิบัติการ / แผนเดี่ยว</label>
                      <input type="text" value={planName} onChange={(e) => setPlanName(e.target.value)} className="ledger-input py-1.5 text-xs" />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-[#475569]">ปีงบประมาณ พ.ศ.</label>
                      <NumericInput placeholder="2570" value={budgetYearBe} onChangeValue={setBudgetYearBe} className="ledger-input py-1.5 text-xs" />
                    </div>
                  </div>
                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <div className="flex items-center justify-between font-bold text-[#0F172A]">
                      <span>รายการกิจกรรมตามแผน</span>
                      <button type="button" onClick={() => setPlanActivities((p) => [...p, { activity: "", target: "", result: "", percent: "100%" }])} className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold hover:bg-slate-50">
                        <Plus className="h-3 w-3" /> เพิ่มกิจกรรม
                      </button>
                    </div>
                    {planActivities.map((a, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5">
                        <input type="text" placeholder="กิจกรรม" value={a.activity} onChange={(e) => setPlanActivities((p) => p.map((x, i) => (i === idx ? { ...x, activity: e.target.value } : x)))} className="ledger-input col-span-5 py-1 text-xs" />
                        <input type="text" placeholder="เป้าหมาย" value={a.target} onChange={(e) => setPlanActivities((p) => p.map((x, i) => (i === idx ? { ...x, target: e.target.value } : x)))} className="ledger-input col-span-2 py-1 text-xs" />
                        <input type="text" placeholder="ผลดำเนินงาน" value={a.result} onChange={(e) => setPlanActivities((p) => p.map((x, i) => (i === idx ? { ...x, result: e.target.value } : x)))} className="ledger-input col-span-2 py-1 text-xs" />
                        <input type="text" placeholder="ร้อยละ" value={a.percent} onChange={(e) => setPlanActivities((p) => p.map((x, i) => (i === idx ? { ...x, percent: e.target.value } : x)))} className="ledger-input col-span-2 py-1 text-xs" />
                        <button type="button" onClick={() => setPlanActivities((p) => p.filter((_, i) => i !== idx))} className="col-span-1 flex items-center justify-center text-slate-400 hover:text-[#B91C1C]">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-[#475569]">สรุปผลภาพรวมและข้อเสนอแนะ</label>
                    <textarea rows={2} value={summaryNote} onChange={(e) => setSummaryNote(e.target.value)} className="ledger-input py-1.5 text-xs" />
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Workflow & Action Buttons */}
          <section className="ledger-panel space-y-3 p-4 text-xs">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-[#475569]">ผู้ตรวจทาน</label>
                <select value={reviewerEmail} onChange={(e) => setReviewerEmail(e.target.value)} className="ledger-input py-1.5 text-xs">
                  <option value="">-- ส่งตรงผู้อนุมัติ --</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.email || ""}>
                      {u.full_name} ({u.position_title})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-[#475569]">ผู้อนุมัติ</label>
                <select value={approverEmail} onChange={(e) => setApproverEmail(e.target.value)} className="ledger-input py-1.5 text-xs">
                  {users.map((u) => (
                    <option key={u.id} value={u.email || ""}>
                      {u.full_name} ({u.position_title})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleRender}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1D4ED8] px-4 py-2 font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                <span>สร้างเอกสารและพรีวิว</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSaveDraft(false)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 font-semibold text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
              >
                <FileCheck2 className="h-4 w-4" />
                <span>{savedDocId ? "บันทึกทับฉบับเดิม" : "บันทึกร่าง"}</span>
              </button>
              {savedDocId && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleSaveDraft(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3.5 py-2 font-semibold text-[#1E3A8A] hover:bg-blue-100 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  <span>บันทึกเป็นฉบับใหม่</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveToProfileVault}
                className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-3.5 py-2 font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
              >
                <FolderPlus className="h-4 w-4" />
                <span>บันทึกเข้าคลังโปรไฟล์</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSubmitWorkflow}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-3.5 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>ส่งตรวจ / ลงนาม</span>
              </button>
              {renderResult?.docx_url && (
                <a
                  href={`${API_BASE}${renderResult.docx_url}?download=1`}
                  className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 font-semibold text-[#0F172A] hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> .DOCX
                </a>
              )}
              {renderResult?.pdf_url && (
                <a
                  href={`${API_BASE}${renderResult.pdf_url}?download=1`}
                  className="inline-flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-3 py-2 font-semibold text-[#0F172A] hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> .PDF
                </a>
              )}
            </div>
          </section>
        </div>

        {/* Right Live A4 Preview (Desktop sticky + Mobile/Tablet Modal) */}
        <ResponsivePreviewModal
          open={mobilePreviewOpen}
          onOpenChange={setMobilePreviewOpen}
          title={meta.title}
          pageCount={renderResult?.page_image_urls?.length || 0}
          loading={busy}
          hasPreview={(renderResult?.page_image_urls?.length || 0) > 0}
          desktopColClass="xl:col-span-5"
        >
          <DocumentPreviewPanel
            fontFamily="TH Sarabun New"
            pageImageUrls={renderResult?.page_image_urls || []}
            pdfUrl={renderResult?.pdf_url || undefined}
            docxUrl={renderResult?.docx_url || undefined}
            versionKey={previewVersion}
            loading={busy}
            emptyMessage="กรอกรายละเอียดแบบฟอร์มด้านซ้าย แล้วกด 'สร้างเอกสารและพรีวิว'"
          />
        </ResponsivePreviewModal>
      </div>
    </div>
  );
}
