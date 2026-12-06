import React, { useState } from 'react';
import {
  GraduationCap,
  Building2,
  Stethoscope,
  ShieldAlert,
  Download,
  CheckCircle2,
  UserCheck,
  Search,
  Edit3,
} from 'lucide-react';
import {
  ActivityEvent,
  AttendanceRecord,
  EnrolledUser,
  NavModule,
  SecurityAlert,
} from '../types/identra';

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/* ============================
   A. COLLEGE MANAGEMENT
   ============================ */
export const CollegeManagementView: React.FC<{
  users: EnrolledUser[];
  attendance: AttendanceRecord[];
  onLogAttendance: (record: AttendanceRecord) => void;
  onCorrectAttendance: (id: string, nextDecision: AttendanceRecord['decision']) => void;
  onNavigate: (module: NavModule) => void;
}> = ({ users, attendance, onLogAttendance, onCorrectAttendance, onNavigate }) => {
  const [reportTab, setReportTab] = useState<'daily' | 'monthly'>('daily');
  const [search, setSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [sessionName, setSessionName] = useState('CS-402 Vision Lab');

  const students = users.filter((u) => u.environment === 'college');
  const collegeAttendance = attendance.filter((a) => a.environment === 'college');

  const filtered = collegeAttendance.filter((r) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      r.name.toLowerCase().includes(q) ||
      r.userId.toLowerCase().includes(q) ||
      r.departmentOrCourse.toLowerCase().includes(q)
    );
  });

  const deptCounts = students.reduce<Record<string, { enrolled: number; present: number }>>(
    (acc, s) => {
      if (!acc[s.department]) acc[s.department] = { enrolled: 0, present: 0 };
      acc[s.department].enrolled += 1;
      if (collegeAttendance.some((a) => a.userId === s.userId)) acc[s.department].present += 1;
      return acc;
    },
    {}
  );

  const handleManualCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.userId === selectedStudentId);
    if (!stu) return;
    const now = new Date();
    onLogAttendance({
      id: `att-${Date.now()}`,
      userId: stu.userId,
      name: stu.name,
      departmentOrCourse: stu.department,
      shiftOrSession: sessionName.trim() || 'Lecture Session',
      environment: 'college',
      date: now.toISOString().slice(0, 10),
      checkInTime: now.toTimeString().slice(0, 5),
      maskStatus: 'MASK PROPERLY WORN',
      decision: 'MANUAL APPROVED',
      confidence: 0,
      correctedBy: 'Campus Coordinator',
      source: 'MANUAL_REVIEW',
    });
    setSelectedStudentId('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Enrolled Students</div>
          <div className="text-2xl font-bold text-[#142B49] font-display tabular-nums mt-1">
            {students.length}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">
            {students.filter((s) => s.consentStatus === 'CONSENTED').length} consented
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Daily Check-Ins</div>
          <div className="text-2xl font-bold text-[#0F766E] font-display tabular-nums mt-1">
            {collegeAttendance.length}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">Today attendance log</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Monthly Attendance Rate</div>
          <div className="text-2xl font-bold text-emerald-700 font-display tabular-nums mt-1">
            91.8%
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">Demo monthly baseline</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Departments Active</div>
          <div className="text-2xl font-bold text-[#142B49] font-display tabular-nums mt-1">
            {Object.keys(deptCounts).length}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">Cross-campus labs</div>
        </div>
      </div>

      {/* Controls & Manual Correction */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 flex flex-wrap items-end justify-between gap-4">
        <form onSubmit={handleManualCheckIn} className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-[#4A5B6E] mb-1">
              Student Attendance Fallback
            </label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
            >
              <option value="">Select student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.userId}>
                  {s.name} ({s.userId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4A5B6E] mb-1">
              Course / Lab
            </label>
            <input
              type="text"
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
            />
          </div>
          <button
            type="submit"
            disabled={!selectedStudentId}
            className="px-4 py-2 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Log Attendance
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('user-enrollment')}
            className="px-3 py-2 text-xs font-medium text-[#263445] bg-[#F8FAFC] hover:bg-[#EAF4FF] hover:text-[#142B49] border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Enroll Student
          </button>
          <button
            type="button"
            onClick={() => onNavigate('face-verification')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            Verify Student
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `identra-college-${reportTab}.csv`,
                ['User ID', 'Name', 'Department', 'Session', 'Date', 'Time', 'Mask', 'Decision'],
                collegeAttendance.map((r) => [
                  r.userId,
                  r.name,
                  r.departmentOrCourse,
                  r.shiftOrSession,
                  r.date,
                  r.checkInTime,
                  r.maskStatus,
                  r.decision,
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#263445] bg-[#F8FAFC] hover:bg-[#EAF4FF] border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-3">
              <div className="inline-flex p-0.5 bg-[#F1F5F9] border border-[#E2E8F0] rounded-lg">
                {(['daily', 'monthly'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setReportTab(t)}
                    className={`px-3 py-1 text-xs font-semibold rounded-md capitalize cursor-pointer transition-colors ${
                      reportTab === t
                        ? 'bg-[#16A6A1] text-white'
                        : 'text-[#4A5B6E] hover:text-[#142B49]'
                    }`}
                  >
                    {t} Attendance
                  </button>
                ))}
              </div>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search students..."
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#16A6A1]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#4A5B6E] bg-[#F8FAFC]">
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Course / Dept</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Manual Correction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#142B49]">{rec.name}</div>
                      <div className="text-[11px] font-mono text-[#64748B]">{rec.userId}</div>
                    </td>
                    <td className="py-3 px-4 text-[#263445]">
                      <div className="font-medium">{rec.shiftOrSession}</div>
                      <div className="text-[11px] text-[#64748B]">{rec.departmentOrCourse}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-[#4A5B6E]">
                      {rec.date} · {rec.checkInTime}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[#0F766E] font-semibold">{rec.decision}</div>
                      <div className="text-[11px] text-[#64748B]">{rec.maskStatus}</div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {rec.decision !== 'MANUAL APPROVED' && rec.decision !== 'VERIFIED' ? (
                        <button
                          type="button"
                          onClick={() => onCorrectAttendance(rec.id, 'MANUAL APPROVED')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          Mark Present
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#64748B]">
                          {rec.correctedBy ? `Corrected: ${rec.correctedBy}` : 'Confirmed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Department-Wise Analytics */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 space-y-3 h-fit">
          <h3 className="text-sm font-semibold text-[#142B49] font-display">
            Department-Wise Analytics
          </h3>
          <div className="space-y-3">
            {Object.entries(deptCounts).map(([dept, stats]) => (
              <div
                key={dept}
                className="p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-xs"
              >
                <div className="flex justify-between font-medium text-[#142B49]">
                  <span>{dept}</span>
                  <span className="font-mono tabular-nums text-[#0F766E] font-semibold">
                    {stats.present}/{stats.enrolled} present
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#E2E8F0] rounded-full mt-2 overflow-hidden">
                  <div
                    style={{
                      width: `${Math.round((stats.present / Math.max(stats.enrolled, 1)) * 100)}%`,
                    }}
                    className="h-full bg-[#16A6A1] rounded-full"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================
   B. OFFICE MANAGEMENT
   ============================ */
export const OfficeManagementView: React.FC<{
  users: EnrolledUser[];
  attendance: AttendanceRecord[];
  events: ActivityEvent[];
  onLogAttendance: (record: AttendanceRecord) => void;
  onNavigate: (module: NavModule) => void;
}> = ({ users, attendance, events, onLogAttendance, onNavigate }) => {
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');

  const employees = users.filter((u) => u.environment === 'office');
  const departments = Array.from(new Set(employees.map((e) => e.department)));
  const officeAttendance = attendance.filter((a) => a.environment === 'office');
  const officeEvents = events.filter((e) => e.environment === 'office');

  const visibleEmployees = employees.filter((e) =>
    deptFilter === 'all' ? true : e.department === deptFilter
  );

  const handleCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((u) => u.userId === selectedEmpId);
    if (!emp) return;
    const now = new Date();
    onLogAttendance({
      id: `att-${Date.now()}`,
      userId: emp.userId,
      name: emp.name,
      departmentOrCourse: emp.department,
      shiftOrSession: 'Standard Office Shift',
      environment: 'office',
      date: now.toISOString().slice(0, 10),
      checkInTime: now.toTimeString().slice(0, 5),
      maskStatus: 'NO MASK',
      decision: 'MANUAL APPROVED',
      confidence: 0,
      correctedBy: 'Office Desk',
      source: 'MANUAL_REVIEW',
    });
    setSelectedEmpId('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Enrolled Employees</div>
          <div className="text-2xl font-bold text-[#142B49] font-display tabular-nums mt-1">
            {employees.length}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Checked In Today</div>
          <div className="text-2xl font-bold text-emerald-700 font-display tabular-nums mt-1">
            {officeAttendance.length}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Departments</div>
          <div className="text-2xl font-bold text-[#0F766E] font-display tabular-nums mt-1">
            {departments.length}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Verification History</div>
          <div className="text-2xl font-bold text-[#142B49] font-display tabular-nums mt-1">
            {officeEvents.length}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 flex flex-wrap items-end justify-between gap-4">
        <form onSubmit={handleCheckIn} className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-[#4A5B6E] mb-1">
              Employee Attendance Log
            </label>
            <select
              value={selectedEmpId}
              onChange={(e) => setSelectedEmpId(e.target.value)}
              className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
            >
              <option value="">Select employee...</option>
              {employees.map((e) => (
                <option key={e.id} value={e.userId}>
                  {e.name} ({e.userId}) — {e.department}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={!selectedEmpId}
            className="px-4 py-2 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Record Check-In
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onNavigate('face-verification')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Building2 className="w-3.5 h-3.5" />
            Verify Employee
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'identra-office-report.csv',
                ['Employee ID', 'Name', 'Department', 'Date', 'Check-In', 'Decision'],
                officeAttendance.map((r) => [
                  r.userId,
                  r.name,
                  r.departmentOrCourse,
                  r.date,
                  r.checkInTime,
                  r.decision,
                ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#263445] bg-[#F8FAFC] hover:bg-[#EAF4FF] border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Employee Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-semibold text-[#142B49] font-display">Employee Directory</h3>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {visibleEmployees.map((emp) => (
              <div
                key={emp.id}
                className="px-5 py-3.5 flex items-center justify-between text-xs hover:bg-[#F8FAFC] transition-colors"
              >
                <div>
                  <div className="font-semibold text-[#142B49]">{emp.name}</div>
                  <div className="text-[11px] font-mono text-[#64748B]">
                    {emp.userId} · {emp.department}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-emerald-700 font-semibold">{emp.consentStatus}</div>
                  <div className="text-[11px] font-mono text-[#64748B]">
                    {emp.lastVerifiedAt || 'Pending check'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-semibold text-[#142B49] font-display">
              Attendance & Verification History
            </h3>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {officeAttendance.map((rec) => (
              <div
                key={rec.id}
                className="px-5 py-3.5 flex items-center justify-between text-xs hover:bg-[#F8FAFC] transition-colors"
              >
                <div>
                  <div className="font-semibold text-[#142B49]">{rec.name}</div>
                  <div className="text-[11px] text-[#64748B]">
                    {rec.departmentOrCourse} · {rec.maskStatus}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[#0F766E] font-semibold">{rec.decision}</div>
                  <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                    {rec.date} {rec.checkInTime}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================
   C. HOSPITAL MANAGEMENT
   ============================ */
export const HospitalManagementView: React.FC<{
  users: EnrolledUser[];
  attendance: AttendanceRecord[];
  onLogAttendance: (record: AttendanceRecord) => void;
  onNavigate: (module: NavModule) => void;
}> = ({ users, attendance, onLogAttendance, onNavigate }) => {
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [shiftLabel, setShiftLabel] = useState('Day Clinical Shift (07:00-19:00)');

  const clinicalStaff = users.filter((u) => u.environment === 'hospital');
  const hospitalAttendance = attendance.filter((a) => a.environment === 'hospital');

  const handleShiftVerify = (e: React.FormEvent) => {
    e.preventDefault();
    const staff = clinicalStaff.find((u) => u.userId === selectedStaffId);
    if (!staff) return;
    const now = new Date();
    onLogAttendance({
      id: `att-${Date.now()}`,
      userId: staff.userId,
      name: staff.name,
      departmentOrCourse: staff.department,
      shiftOrSession: shiftLabel,
      environment: 'hospital',
      date: now.toISOString().slice(0, 10),
      checkInTime: now.toTimeString().slice(0, 5),
      maskStatus: 'MASK PROPERLY WORN',
      decision: 'MANUAL APPROVED',
      confidence: 0,
      correctedBy: 'Clinical Shift Lead',
      source: 'MANUAL_REVIEW',
    });
    setSelectedStaffId('');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Authorized Clinical Staff</div>
          <div className="text-2xl font-bold text-[#142B49] font-display tabular-nums mt-1">
            {clinicalStaff.length}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">
            N95 / surgical mask periocular ready
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Verified Shift Entries</div>
          <div className="text-2xl font-bold text-emerald-700 font-display tabular-nums mt-1">
            {hospitalAttendance.length}
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">Sterile zone & ICU corridors</div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Mask Compliance Baseline</div>
          <div className="text-2xl font-bold text-[#0F766E] font-display tabular-nums mt-1">
            96.4%
          </div>
          <div className="text-[11px] text-[#64748B] mt-1">Clinical vestibule screening</div>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 flex flex-wrap items-end justify-between gap-4">
        <form onSubmit={handleShiftVerify} className="flex flex-wrap items-end gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-[#4A5B6E] mb-1">
              Staff Shift Verification Fallback
            </label>
            <select
              value={selectedStaffId}
              onChange={(e) => setSelectedStaffId(e.target.value)}
              className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
            >
              <option value="">Select authorized clinician...</option>
              {clinicalStaff.map((s) => (
                <option key={s.id} value={s.userId}>
                  {s.name} ({s.userId}) — {s.department}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#4A5B6E] mb-1">
              Clinical Shift
            </label>
            <select
              value={shiftLabel}
              onChange={(e) => setShiftLabel(e.target.value)}
              className="px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
            >
              <option>Day Clinical Shift (07:00-19:00)</option>
              <option>Night Trauma Shift (19:00-07:00)</option>
              <option>Surgical Rotation</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={!selectedStaffId}
            className="px-4 py-2 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Confirm Shift Check-In
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('user-enrollment')}
            className="px-3 py-2 text-xs font-medium text-[#263445] bg-[#F8FAFC] hover:bg-[#EAF4FF] border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Enroll Clinical Staff
          </button>
          <button
            type="button"
            onClick={() => onNavigate('face-verification')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Stethoscope className="w-3.5 h-3.5" />
            Verify Clinician (Masked)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-semibold text-[#142B49] font-display">
              Authorized Staff & Role-Based Zone Permissions
            </h3>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {clinicalStaff.map((staff) => (
              <div
                key={staff.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[#F8FAFC] transition-colors"
              >
                <div>
                  <div className="font-semibold text-[#142B49]">{staff.name}</div>
                  <div className="text-[11px] font-mono text-[#64748B]">
                    {staff.userId} · {staff.department}
                  </div>
                  <div className="text-[10px] font-mono text-[#0F766E] mt-1">
                    Zones: {staff.accessPermissions.join(' · ') || 'General wing'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-emerald-700 font-semibold">{staff.consentStatus}</div>
                  <div className="text-[11px] font-mono text-[#64748B]">
                    {staff.hasTemplate ? 'AES Vault Active' : 'Badge Fallback'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E8F0]">
            <h3 className="text-sm font-semibold text-[#142B49] font-display">
              Clinical Shift Verification History
            </h3>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {hospitalAttendance.map((rec) => (
              <div
                key={rec.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs hover:bg-[#F8FAFC] transition-colors"
              >
                <div>
                  <div className="font-semibold text-[#142B49]">{rec.name}</div>
                  <div className="text-[11px] text-[#64748B]">
                    {rec.shiftOrSession} · {rec.maskStatus}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-emerald-700 font-semibold">{rec.decision}</div>
                  <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                    {rec.date} {rec.checkInTime}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================
   D. SECURITY CENTER
   ============================ */
export const SecurityCenterView: React.FC<{
  users: EnrolledUser[];
  alerts: SecurityAlert[];
  onResolveAlert: (
    alertId: string,
    decision: 'MANUALLY_APPROVED' | 'ALTERNATIVE_ID_VERIFIED' | 'ACCESS_HELD_BY_OFFICER'
  ) => void;
  onNavigate: (module: NavModule) => void;
}> = ({ users, alerts, onResolveAlert, onNavigate }) => {
  const visitors = users.filter(
    (u) => u.environment === 'security' || u.category === 'Authorized Visitor'
  );
  const pendingCount = alerts.filter((a) => a.decision === 'PENDING_REVIEW').length;

  return (
    <div className="space-y-6">
      <div className="bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs text-[#263445] max-w-3xl">
          <strong className="text-[#142B49]">Security Governance:</strong> Unverified attempts and presentation-attack warnings require human operator resolution. Entry is never denied solely by automated inference without an alternative verification path.
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('liveness-detection')}
            className="px-3 py-1.5 text-xs font-medium text-[#263445] bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Liveness Check
          </button>
          <button
            type="button"
            onClick={() => onNavigate('face-verification')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserCheck className="w-3.5 h-3.5" />
            Verify Visitor
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Pending Officer Review</div>
          <div className="text-2xl font-bold text-amber-700 font-display tabular-nums mt-1">
            {pendingCount}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Authorized Visitors</div>
          <div className="text-2xl font-bold text-[#142B49] font-display tabular-nums mt-1">
            {visitors.length}
          </div>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-4">
          <div className="text-xs font-medium text-[#64748B]">Security Audit Decisions</div>
          <div className="text-2xl font-bold text-[#0F766E] font-display tabular-nums mt-1">
            {alerts.length}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-600" />
          <h3 className="text-sm font-semibold text-[#142B49] font-display">
            Unverified Attempt Alerts & Manual Security Approvals
          </h3>
        </div>
        <div className="divide-y divide-[#F1F5F9]">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
            >
              <div className="space-y-1 max-w-2xl text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#142B49]">{alert.gateLocation}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="font-mono text-[#64748B] tabular-nums">{alert.timestamp}</span>
                  <span className="text-[#94A3B8]">·</span>
                  <span className="font-mono text-[11px] font-semibold text-rose-700">
                    {alert.alertType.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-[#263445]">{alert.subjectNote}</p>
                <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                  AI Confidence {alert.aiConfidence.toFixed(1)}% · Liveness: {alert.livenessStatus}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {alert.decision === 'PENDING_REVIEW' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onResolveAlert(alert.id, 'ALTERNATIVE_ID_VERIFIED')}
                      className="px-3 py-1.5 text-xs font-semibold text-[#142B49] bg-[#EAF4FF] hover:bg-[#DCEDFE] border border-[#C7E0FA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Alternative ID Verified
                    </button>
                    <button
                      type="button"
                      onClick={() => onResolveAlert(alert.id, 'MANUALLY_APPROVED')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Manual Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => onResolveAlert(alert.id, 'ACCESS_HELD_BY_OFFICER')}
                      className="px-3 py-1.5 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Hold Entry
                    </button>
                  </>
                ) : (
                  <div className="text-right text-xs">
                    <div className="font-semibold text-emerald-700">
                      {alert.decision.replace(/_/g, ' ')}
                    </div>
                    {alert.reviewedBy && (
                      <div className="text-[11px] text-[#64748B]">
                        {alert.reviewedBy} · {alert.reviewedAt}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
