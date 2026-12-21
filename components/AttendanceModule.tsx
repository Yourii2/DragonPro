import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Fingerprint, Plus, RefreshCw, Save, Upload, Wifi, WifiOff, Users, UserPlus, Trash2, Send, ChevronDown, ChevronUp, AlertCircle, CheckCircle, Edit, ShieldCheck, X, Coins, Printer, FileSpreadsheet } from 'lucide-react';
import * as ExcelJS from 'exceljs';
import Swal from 'sweetalert2';
import { API_BASE_PATH } from '../services/apiConfig';
import CustomSelect from './CustomSelect';
import { formatLocalDate, getFirstDayOfMonth } from '../services/dateUtils';

const dayOptions = [
  { value: 0, label: 'الأحد' },
  { value: 1, label: 'الإثنين' },
  { value: 2, label: 'الثلاثاء' },
  { value: 3, label: 'الأربعاء' },
  { value: 4, label: 'الخميس' },
  { value: 5, label: 'الجمعة' },
  { value: 6, label: 'السبت' }
];

type AttendanceTab = 'devices' | 'hikvision' | 'shifts' | 'schedules' | 'holidays' | 'logs' | 'summary' | 'salaries';

interface AttendanceModuleProps {
  initialTab?: AttendanceTab | string;
}

const AttendanceModule: React.FC<AttendanceModuleProps> = ({ initialTab }) => {
  const [activeTab, setActiveTab] = useState<AttendanceTab>('devices');

  const [employees, setEmployees] = useState<any[]>([]);
  const [workers, setWorkers] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [deviceUsers, setDeviceUsers] = useState<any[]>([]);
  const [deviceWorkers, setDeviceWorkers] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [treasuries, setTreasuries] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [summaries, setSummaries] = useState<any[]>([]);

  const [deviceForm, setDeviceForm] = useState({
    name: '',
    vendor: 'hikvision',
    protocol: 'http',
    driver: 'hikvision_isapi',
    driver_config: '',
    ip: '',
    port: '80',
    serial_number: '',
    username: 'admin',
    password: '',
    location: '',
    enabled: true
  });
  const [editingDeviceId, setEditingDeviceId] = useState<number | null>(null);

  // ── Device Edit Modal & Connection Test States ──
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editModalDevice, setEditModalDevice] = useState<any>({
    id: null,
    name: '',
    vendor: 'hikvision',
    protocol: 'http',
    driver: 'hikvision_isapi',
    driver_config: '',
    ip: '',
    port: '80',
    serial_number: '',
    username: 'admin',
    password: '',
    location: '',
    enabled: true
  });
  const [testConnLoading, setTestConnLoading] = useState(false);

  const [deviceUserForm, setDeviceUserForm] = useState({ device_id: '', employee_id: '', device_user_id: '' });
  const [deviceWorkerForm, setDeviceWorkerForm] = useState({ device_id: '', worker_id: '', device_user_id: '' });

  const [pullForm, setPullForm] = useState({ device_id: '', start_date: '', end_date: '' });
  const [pullLoading, setPullLoading] = useState(false);

  const [editingShiftId, setEditingShiftId] = useState<number | null>(null);
  const [shiftForm, setShiftForm] = useState({
    name: '',
    start_time: '09:00',
    end_time: '17:00',
    break_minutes: '0',
    grace_in_minutes: '0',
    grace_out_minutes: '0',
    late_penalty_type: 'day',
    late_penalty_per_minute: '0.5',
    early_leave_penalty_per_minute: '1',
    absence_penalty_per_day: '1',
    overtime_rate_per_hour: '1.5',
    is_night_shift: false,
    weekly_off_days: [] as number[]
  });

  const [scheduleForm, setScheduleForm] = useState({
    employee_id: '',
    shift_id: '',
    day_of_week: '0',
    valid_from: '',
    valid_to: ''
  });

  const [holidayForm, setHolidayForm] = useState({ name: '', holiday_date: '', is_paid: true });
  const [leaveForm, setLeaveForm] = useState({
    employee_id: '',
    leave_type: 'annual',
    leave_date: formatLocalDate(),
    permission_minutes: '0',
    is_paid: true,
    notes: ''
  });

  const [logRange, setLogRange] = useState({ start_date: getFirstDayOfMonth(), end_date: formatLocalDate() });
  const [logEmpFilter, setLogEmpFilter] = useState('');
  const [manualLogForm, setManualLogForm] = useState({
    employee_id: '',
    check_date: formatLocalDate(),
    check_time: '10:00',
    direction: 'in'
  });
  const [summaryRange, setSummaryRange] = useState({ start_date: getFirstDayOfMonth(), end_date: formatLocalDate() });
  const [summaryEmpFilter, setSummaryEmpFilter] = useState('');
  const [salaryMonth, setSalaryMonth] = useState(formatLocalDate().slice(0, 7));
  const [salaryRange, setSalaryRange] = useState({ start_date: getFirstDayOfMonth(), end_date: formatLocalDate() });
  const [salaryRows, setSalaryRows] = useState<any[]>([]);
  const [salaryTotals, setSalaryTotals] = useState<any>({});
  const [unmappedDeviceUsers, setUnmappedDeviceUsers] = useState<any[]>([]);
  const [salaryLoading, setSalaryLoading] = useState(false);
  const [hikSyncTimeLoading, setHikSyncTimeLoading] = useState(false);
  const [importDeviceId, setImportDeviceId] = useState('');
  const [scanConfig, setScanConfig] = useState({
    network: '192.168.1',
    start: '1',
    end: '254',
    ports: '80,8000,4370'
  });
  const [scanResults, setScanResults] = useState<any[]>([]);
  const [scanLoading, setScanLoading] = useState(false);

  // ── HikVision Control States ──
  const [hikDeviceId, setHikDeviceId] = useState<string>('');
  const [hikPingLoading, setHikPingLoading] = useState(false);
  const [hikDeviceInfo, setHikDeviceInfo] = useState<any>(null);
  const [hikDeviceOnline, setHikDeviceOnline] = useState<boolean | null>(null);
  const [hikDeviceUsers, setHikDeviceUsers] = useState<any[]>([]);
  const [hikUsersLoading, setHikUsersLoading] = useState(false);
  const [hikAutoMatchLoading, setHikAutoMatchLoading] = useState(false);
  const [hikPushLoading, setHikPushLoading] = useState(false);
  const [hikPushAllLoading, setHikPushAllLoading] = useState(false);
  const [hikExpandedUser, setHikExpandedUser] = useState<string | null>(null);
  const [hikShiftDeviceId, setHikShiftDeviceId] = useState<string>('');
  const [hikShiftId, setHikShiftId] = useState<string>('');
  const [hikShiftLoading, setHikShiftLoading] = useState(false);
  const [hikAssignUserId, setHikAssignUserId] = useState<string>('');
  const [hikAssignPlanNo, setHikAssignPlanNo] = useState<string>('');
  const [hikAssignLoading, setHikAssignLoading] = useState(false);
  const [hikPullLogsLoading, setHikPullLogsLoading] = useState(false);

  const vendorLabels: Record<string, string> = useMemo(() => ({
    hikvision: 'Hikvision',
    zkteco: 'ZKTeco',
    adms: 'ADMS',
    other: 'أخرى'
  }), []);

  const driverLabels: Record<string, string> = useMemo(() => ({
    adms_push: 'Push (ADMS/ZKTeco)',
    hikvision_isapi: 'Hikvision ISAPI (Pull)',
    http_json_pull: 'HTTP JSON (Pull)',
    manual: 'Manual/CSV'
  }), []);

  const inferDefaultDriver = (vendor: string) => {
    if (vendor === 'hikvision') return 'hikvision_isapi';
    if (vendor === 'adms' || vendor === 'zkteco') return 'adms_push';
    return 'manual';
  };

  const fetchAll = async () => {
    try {
      const [empRes, workerRes, devRes, devUserRes, devWorkerRes, shiftRes, schedRes, holidayRes, leaveRes, treasRes] = await Promise.all([
        fetch(`${API_BASE_PATH}/api.php?module=employees&action=getAll`).then(r => r.json()),
        fetch(`${API_BASE_PATH}/api.php?module=workers&action=getAll`).then(r => r.json()),
        fetch(`${API_BASE_PATH}/api.php?module=attendance_devices&action=getAll`).then(r => r.json()),
        fetch(`${API_BASE_PATH}/api.php?module=attendance_device_users&action=getAll`).then(r => r.json()),
        fetch(`${API_BASE_PATH}/api.php?module=attendance_device_workers&action=getAll`).then(r => r.json()),
        fetch(`${API_BASE_PATH}/api.php?module=attendance_shifts&action=getAll`).then(r => r.json()),
        fetch(`${API_BASE_PATH}/api.php?module=attendance_schedules&action=getAll`).then(r => r.json()),
        fetch(`${API_BASE_PATH}/api.php?module=attendance_holidays&action=getAll`).then(r => r.json()),
        fetch(`${API_BASE_PATH}/api.php?module=attendance_leaves&action=getAll`).then(r => r.json()).catch(() => ({ success: false, data: [] })),
        fetch(`${API_BASE_PATH}/api.php?module=treasuries&action=getAll`).then(r => r.json()).catch(() => ({ success: false, data: [] }))
      ]);

      setEmployees(empRes.success ? empRes.data : []);
      setWorkers(workerRes.success ? workerRes.data : []);
      setDevices(devRes.success ? devRes.data : []);
      setDeviceUsers(devUserRes.success ? devUserRes.data : []);
      setDeviceWorkers(devWorkerRes.success ? devWorkerRes.data : []);
      setShifts(shiftRes.success ? shiftRes.data : []);
      setSchedules(schedRes.success ? schedRes.data : []);
      setHolidays(holidayRes.success ? holidayRes.data : []);
      setLeaves(leaveRes.success ? leaveRes.data : []);
      setTreasuries(treasRes.success ? treasRes.data : []);
    } catch (error) {
      Swal.fire('خطأ', 'تعذر تحميل بيانات البصمة.', 'error');
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  // -- Auto Sync Logic (on mount + every 15 min) --
  const didInitialAutoPullRef = useRef(false);
  useEffect(() => {
    const pullAllDevices = async () => {
      // Get all enabled devices that support pulling
      const enabledDevices = devices.filter(d => d.enabled && (d.driver === 'hikvision_isapi' || d.driver === 'http_json_pull'));
      if (enabledDevices.length === 0) return;

      const today = formatLocalDate();
      
      for (const dev of enabledDevices) {
        try {
          await fetch(`${API_BASE_PATH}/api.php?module=attendance_devices&action=pullLogs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              device_id: Number(dev.id),
              start_date: today,
              end_date: today
            })
          });
        } catch (e) {
          console.error(`Failed to auto-pull logs for device ${dev.id}`, e);
        }
      }
      // Refresh summary after pulls
      try {
        await fetch(`${API_BASE_PATH}/api.php?module=attendance_summary&action=generateForRange`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ start_date: today, end_date: today })
        });
      } catch (e) {}
    };

    if (!didInitialAutoPullRef.current && devices.some(d => d.enabled && (d.driver === 'hikvision_isapi' || d.driver === 'http_json_pull'))) {
      didInitialAutoPullRef.current = true;
      pullAllDevices();
    }

    const interval = setInterval(pullAllDevices, 15 * 60 * 1000); // 15 minutes
    return () => clearInterval(interval);
  }, [devices]);

  useEffect(() => {
    const allowed: AttendanceTab[] = ['devices', 'hikvision', 'shifts', 'schedules', 'holidays', 'logs', 'summary', 'salaries'];
    if (initialTab && allowed.includes(initialTab as AttendanceTab)) {
      setActiveTab(initialTab as AttendanceTab);
    }
  }, [initialTab]);

  const handleCreate = async (endpoint: string, payload: any, onSuccess: () => void) => {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        onSuccess();
      } else {
        Swal.fire('خطأ', data.message || 'فشل الحفظ.', 'error');
      }
    } catch (error) {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم.', 'error');
    }
  };

  const handleImportCsv = async (file: File) => {
    if (!importDeviceId) {
      Swal.fire('تنبيه', 'يرجى اختيار جهاز للاستيراد.', 'warning');
      return;
    }

    const text = await file.text();
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    const items = lines.map(line => {
      const cols = line.split(',');
      return {
        device_id: Number(importDeviceId),
        device_user_id: cols[0]?.trim(),
        check_time: cols[1]?.trim(),
        direction: cols[2]?.trim() || 'unknown',
        source: 'csv'
      };
    }).filter(it => it.device_user_id && it.check_time);

    if (items.length === 0) {
      Swal.fire('تنبيه', 'لم يتم العثور على سجلات صالحة.', 'warning');
      return;
    }

    await handleCreate(
      `${API_BASE_PATH}/api.php?module=attendance_logs&action=bulkInsert`,
      { items },
      () => Swal.fire('تم', 'تم استيراد السجلات بنجاح.', 'success')
    );
  };

  const fetchLogs = async () => {
    if (!logRange.start_date || !logRange.end_date) {
      Swal.fire('تنبيه', 'حدد فترة البحث أولاً.', 'warning');
      return;
    }
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_logs&action=getByRange&start_date=${logRange.start_date}&end_date=${logRange.end_date}`);
      const data = await res.json();
      setLogs(data.success ? data.data : []);
    } catch (error) {
      Swal.fire('خطأ', 'تعذر تحميل السجلات.', 'error');
    }
  };

  const generateSummary = async () => {
    if (!summaryRange.start_date || !summaryRange.end_date) {
      Swal.fire('تنبيه', 'حدد فترة الملخص أولاً.', 'warning');
      return;
    }
    await handleCreate(
      `${API_BASE_PATH}/api.php?module=attendance_summary&action=generateForRange`,
      summaryRange,
      () => Swal.fire('تم', 'تم إنشاء الملخص بنجاح.', 'success')
    );
    fetchSummary();
  };

  const fetchSummary = async () => {
    if (!summaryRange.start_date || !summaryRange.end_date) {
      return;
    }
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_summary&action=getForRange&start_date=${summaryRange.start_date}&end_date=${summaryRange.end_date}`);
      const data = await res.json();
      setSummaries(data.success ? data.data : []);
    } catch (error) {
      Swal.fire('خطأ', 'تعذر تحميل الملخص.', 'error');
    }
  };

  const handleSalaryMonthChange = (ym: string) => {
    setSalaryMonth(ym);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      const [y, m] = ym.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      setSalaryRange({
        start_date: `${ym}-01`,
        end_date: `${ym}-${String(lastDay).padStart(2, '0')}`
      });
    }
  };

  const fetchEmployeeSalaries = async (autoGenerate = true) => {
    if (!salaryRange.start_date || !salaryRange.end_date) {
      Swal.fire('تنبيه', 'يرجى تحديد الفترة أولاً.', 'warning');
      return;
    }
    setSalaryLoading(true);
    try {
      const url = `${API_BASE_PATH}/api.php?module=attendance_summary&action=getEmployeeSalaries&start_date=${salaryRange.start_date}&end_date=${salaryRange.end_date}&auto_generate=${autoGenerate ? '1' : '0'}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data && data.success && data.data) {
        setSalaryRows(data.data.rows || []);
        setSalaryTotals(data.data.totals || {});
        setUnmappedDeviceUsers(data.data.unmapped_device_users || []);
      } else {
        setSalaryRows([]);
        setSalaryTotals({});
        setUnmappedDeviceUsers([]);
        Swal.fire('تنبيه', data?.message || 'تعذر تحميل رواتب الموظفين.', 'info');
      }
    } catch (e) {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم أثناء حساب الرواتب.', 'error');
    } finally {
      setSalaryLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'salaries') {
      fetchEmployeeSalaries(true);
    }
  }, [activeTab]);

  const exportSalariesExcel = async () => {
    if (!salaryRows.length) {
      Swal.fire('تنبيه', 'لا توجد بيانات رواتب لتصديرها.', 'info');
      return;
    }
    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('رواتب الموظفين', { views: [{ rightToLeft: true }] });
      ws.columns = [
        { header: 'م', key: 'seq', width: 6 },
        { header: 'اسم الموظف', key: 'employee_name', width: 24 },
        { header: 'الوظيفة', key: 'job_title', width: 16 },
        { header: 'كود البصمة', key: 'device_codes', width: 20 },
        { header: 'الوردية', key: 'shift_name', width: 16 },
        { header: 'الراتب الأساسي', key: 'base_salary', width: 15 },
        { header: 'أيام الحضور', key: 'present_days', width: 12 },
        { header: 'أيام الغياب', key: 'absent_days', width: 12 },
        { header: 'دقائق التأخير', key: 'late_minutes', width: 13 },
        { header: 'ساعات الإضافي', key: 'overtime_hours', width: 13 },
        { header: 'إجمالي الخصم', key: 'total_deductions', width: 15 },
        { header: 'أسباب الخصم', key: 'deduction_reasons', width: 35 },
        { header: 'إجمالي الزيادة', key: 'total_additions', width: 15 },
        { header: 'أسباب الزيادة', key: 'addition_reasons', width: 35 },
        { header: 'صافي الراتب المستحق', key: 'net_salary', width: 18 },
      ];
      ws.getRow(1).font = { bold: true };
      salaryRows.forEach((r: any) => {
        ws.addRow({
          seq: r.seq,
          employee_name: r.employee_name,
          job_title: r.job_title,
          device_codes: r.device_codes,
          shift_name: r.shift_name,
          base_salary: r.base_salary,
          present_days: r.present_days,
          absent_days: r.absent_days,
          late_minutes: r.late_minutes,
          overtime_hours: r.overtime_hours,
          total_deductions: r.total_deductions,
          deduction_reasons: (r.deduction_items || []).map((d: any) => `${d.reason}: ${d.amount} ج.م`).join(' | ') || '—',
          total_additions: r.total_additions,
          addition_reasons: (r.addition_items || []).map((a: any) => `${a.reason}: ${a.amount} ج.م`).join(' | ') || '—',
          net_salary: r.net_salary,
        });
      });
      const totRow = ws.addRow({
        seq: '',
        employee_name: 'الإجمالي العام',
        base_salary: salaryTotals.base_salary || 0,
        present_days: salaryTotals.present_days || 0,
        absent_days: salaryTotals.absent_days || 0,
        late_minutes: salaryTotals.late_minutes || 0,
        overtime_hours: Number(((salaryTotals.overtime_minutes || 0) / 60).toFixed(2)),
        total_deductions: salaryTotals.total_deductions || 0,
        total_additions: salaryTotals.total_additions || 0,
        net_salary: salaryTotals.net_salary || 0,
      });
      totRow.font = { bold: true };
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `رواتب_الموظفين_${salaryRange.start_date}_إلى_${salaryRange.end_date}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      Swal.fire('خطأ', 'تعذر تصدير ملف الإكسيل.', 'error');
    }
  };

  const resetShiftForm = () => {
    setEditingShiftId(null);
    setShiftForm({
      name: '',
      start_time: '09:00',
      end_time: '17:00',
      break_minutes: '0',
      grace_in_minutes: '0',
      grace_out_minutes: '0',
      late_penalty_type: 'day',
      late_penalty_per_minute: '0.5',
      early_leave_penalty_per_minute: '1',
      absence_penalty_per_day: '1',
      overtime_rate_per_hour: '1.5',
      is_night_shift: false,
      weekly_off_days: []
    });
  };

  const startEditShift = (s: any) => {
    setEditingShiftId(Number(s.id));
    const offArr = String(s.weekly_off_days || '')
      .split(',')
      .filter(v => v.trim() !== '')
      .map(v => Number(v))
      .filter(n => !isNaN(n));
    setShiftForm({
      name: s.name || '',
      start_time: String(s.start_time || '09:00').slice(0, 5),
      end_time: String(s.end_time || '17:00').slice(0, 5),
      break_minutes: String(s.break_minutes ?? 0),
      grace_in_minutes: String(s.grace_in_minutes ?? 0),
      grace_out_minutes: String(s.grace_out_minutes ?? 0),
      late_penalty_type: s.late_penalty_type === 'hour' ? 'hour' : 'day',
      late_penalty_per_minute: String(s.late_penalty_per_minute ?? 0),
      early_leave_penalty_per_minute: String(s.early_leave_penalty_per_minute ?? 0),
      absence_penalty_per_day: String(s.absence_penalty_per_day ?? 0),
      overtime_rate_per_hour: String(s.overtime_rate_per_hour ?? 0),
      is_night_shift: Number(s.is_night_shift) === 1,
      weekly_off_days: offArr
    });
  };

  const deleteShift = async (id: number) => {
    const c = await Swal.fire({ title: 'حذف الوردية', text: 'هل أنت متأكد من حذف هذه الوردية؟', icon: 'warning', showCancelButton: true, confirmButtonText: 'نعم، احذف', cancelButtonText: 'إلغاء' });
    if (!c.isConfirmed) return;
    await handleCreate(`${API_BASE_PATH}/api.php?module=attendance_shifts&action=delete`, { id }, () => {
      Swal.fire('تم', 'تم حذف الوردية.', 'success');
      if (editingShiftId === id) resetShiftForm();
      fetchAll();
    });
  };

  const deleteSchedule = async (id: number) => {
    await handleCreate(`${API_BASE_PATH}/api.php?module=attendance_schedules&action=delete`, { id }, () => {
      fetchAll();
    });
  };

  const assignScheduleAllWorkDays = async () => {
    if (!scheduleForm.employee_id || !scheduleForm.shift_id) {
      Swal.fire('تنبيه', 'يرجى اختيار الموظف والوردية أولاً.', 'warning');
      return;
    }
    const sh = shifts.find((s: any) => Number(s.id) === Number(scheduleForm.shift_id));
    const offDays = String(sh?.weekly_off_days || '').split(',').filter(v => v.trim() !== '').map(Number);
    const workDays = [0, 1, 2, 3, 4, 5, 6].filter(d => !offDays.includes(d));
    for (const d of workDays) {
      await fetch(`${API_BASE_PATH}/api.php?module=attendance_schedules&action=create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employee_id: Number(scheduleForm.employee_id),
          shift_id: Number(scheduleForm.shift_id),
          day_of_week: d,
          valid_from: scheduleForm.valid_from || null,
          valid_to: scheduleForm.valid_to || null
        })
      });
    }
    Swal.fire('تم', `تم ربط الموظف بالوردية على جميع أيام العمل (${workDays.length} أيام).`, 'success');
    fetchAll();
  };

  const deleteHoliday = async (id: number) => {
    const c = await Swal.fire({ title: 'حذف العطلة', text: 'هل تريد حذف هذه العطلة؟', icon: 'warning', showCancelButton: true, confirmButtonText: 'نعم، احذف', cancelButtonText: 'إلغاء' });
    if (!c.isConfirmed) return;
    await handleCreate(`${API_BASE_PATH}/api.php?module=attendance_holidays&action=delete`, { id }, () => {
      fetchAll();
    });
  };

  const deleteLeave = async (id: number) => {
    const c = await Swal.fire({ title: 'حذف الإجازة / الإذن', text: 'هل تريد حذف هذا السجل؟', icon: 'warning', showCancelButton: true, confirmButtonText: 'نعم، احذف', cancelButtonText: 'إلغاء' });
    if (!c.isConfirmed) return;
    await handleCreate(`${API_BASE_PATH}/api.php?module=attendance_leaves&action=delete`, { id }, () => {
      fetchAll();
    });
  };

  const handleAddManualLog = async () => {
    if (!manualLogForm.employee_id || !manualLogForm.check_date || !manualLogForm.check_time) {
      Swal.fire('تنبيه', 'يرجى اختيار الموظف والتاريخ والوقت.', 'warning');
      return;
    }
    const mapping = deviceUsers.find((du: any) => Number(du.employee_id) === Number(manualLogForm.employee_id));
    await handleCreate(
      `${API_BASE_PATH}/api.php?module=attendance_logs&action=create`,
      {
        employee_id: Number(manualLogForm.employee_id),
        device_id: mapping ? Number(mapping.device_id) : null,
        device_user_id: mapping ? String(mapping.device_user_id) : null,
        check_time: `${manualLogForm.check_date} ${manualLogForm.check_time}:00`,
        direction: manualLogForm.direction,
        source: 'manual',
        raw_payload: null
      },
      () => {
        Swal.fire('تم', 'تمت إضافة البصمة اليدوية بنجاح.', 'success');
        fetchLogs();
      }
    );
  };

  const handleDeleteLog = async (id: number) => {
    const c = await Swal.fire({ title: 'حذف الحركة', text: 'هل تريد حذف حركة البصمة هذه؟', icon: 'warning', showCancelButton: true, confirmButtonText: 'نعم، احذف', cancelButtonText: 'إلغاء' });
    if (!c.isConfirmed) return;
    await handleCreate(`${API_BASE_PATH}/api.php?module=attendance_logs&action=delete`, { id }, () => {
      fetchLogs();
    });
  };

  const exportLogsExcel = async () => {
    const rowsToExport = logEmpFilter
      ? logs.filter((l: any) => Number(l.employee_id) === Number(logEmpFilter))
      : logs;
    if (!rowsToExport.length) {
      Swal.fire('تنبيه', 'لا توجد سجلات حضور وانصراف لتصديرها. اضغط "عرض" أولاً.', 'info');
      return;
    }
    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('سجلات الحضور والانصراف', { views: [{ rightToLeft: true }] });
      ws.columns = [
        { header: 'م', key: 'seq', width: 6 },
        { header: 'الموظف / الكود', key: 'employee', width: 24 },
        { header: 'كود البصمة', key: 'device_user_id', width: 14 },
        { header: 'التاريخ', key: 'date', width: 14 },
        { header: 'الوقت', key: 'time', width: 14 },
        { header: 'الاتجاه', key: 'direction', width: 14 },
        { header: 'المصدر', key: 'source', width: 14 },
      ];
      ws.getRow(1).font = { bold: true };
      rowsToExport.forEach((l: any, idx: number) => {
        const empName = employees.find(e => Number(e.id) === Number(l.employee_id))?.name || `كود #${l.device_user_id || '-'}`;
        const ct = String(l.check_time || '');
        ws.addRow({
          seq: idx + 1,
          employee: empName,
          device_user_id: l.device_user_id || '-',
          date: ct.slice(0, 10) || '-',
          time: ct.slice(11, 19) || '-',
          direction: l.direction === 'in' ? 'دخول' : l.direction === 'out' ? 'خروج' : 'غير محدد',
          source: l.source || '-',
        });
      });
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `سجلات_الحضور_والانصراف_${logRange.start_date}_إلى_${logRange.end_date}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      Swal.fire('خطأ', 'تعذر تصدير ملف الإكسيل.', 'error');
    }
  };

  const exportSummaryExcel = async () => {
    const rowsToExport = summaryEmpFilter
      ? summaries.filter((s: any) => Number(s.employee_id) === Number(summaryEmpFilter))
      : summaries;
    if (!rowsToExport.length) {
      Swal.fire('تنبيه', 'لا توجد بيانات ملخص لتصديرها.', 'info');
      return;
    }
    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('ملخص الحضور', { views: [{ rightToLeft: true }] });
      ws.columns = [
        { header: 'الموظف', key: 'employee_name', width: 22 },
        { header: 'التاريخ', key: 'work_date', width: 14 },
        { header: 'الدخول', key: 'first_in', width: 20 },
        { header: 'الخروج', key: 'last_out', width: 20 },
        { header: 'تأخير (د)', key: 'late_minutes', width: 12 },
        { header: 'خروج مبكر (د)', key: 'early_leave_minutes', width: 14 },
        { header: 'إضافي (د)', key: 'overtime_minutes', width: 12 },
        { header: 'الحالة', key: 'status', width: 14 },
      ];
      ws.getRow(1).font = { bold: true };
      rowsToExport.forEach((s: any) => {
        ws.addRow({
          employee_name: s.employee_name,
          work_date: s.work_date,
          first_in: s.first_in || '-',
          last_out: s.last_out || '-',
          late_minutes: s.late_minutes || 0,
          early_leave_minutes: s.early_leave_minutes || 0,
          overtime_minutes: s.overtime_minutes || 0,
          status: s.status === 'present' ? 'حاضر' : s.status === 'late' ? 'متأخر' : s.status === 'absent' ? 'غائب' : s.status === 'leave' ? 'إجازة معتمدة' : s.status === 'holiday' ? 'إجازة' : s.status,
        });
      });
      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ملخص_الحضور_${summaryRange.start_date}_إلى_${summaryRange.end_date}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      Swal.fire('خطأ', 'تعذر تصدير ملف الإكسيل.', 'error');
    }
  };

  const handleHikSyncTime = async () => {
    if (!hikDeviceId) return;
    setHikSyncTimeLoading(true);
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_devices&action=syncTime`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: Number(hikDeviceId) })
      });
      const data = await res.json();
      Swal.fire(data.success ? 'تمت المزامنة' : 'خطأ', data.message || '', data.success ? 'success' : 'error');
    } catch {
      Swal.fire('خطأ', 'تعذر مزامنة وقت الجهاز.', 'error');
    } finally {
      setHikSyncTimeLoading(false);
    }
  };

  const handleQuickEmpTransaction = async (empRow: any) => {
    const treasuryOpts = treasuries.map((t: any) => `<option value="${t.id}">${t.name}</option>`).join('');
    const { value: formVals } = await Swal.fire({
      title: `إضافة حركة مالية — ${empRow.employee_name}`,
      html: `
        <div style="text-align:right;font-size:12px;" dir="rtl">
          <div style="margin-bottom:8px;">
            <label style="display:block;font-weight:bold;margin-bottom:4px;">نوع الحركة</label>
            <select id="swal-tx-type" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">
              <option value="advance">سلفة (خصم)</option>
              <option value="penalty">خصم / جزاء إداري</option>
              <option value="bonus">مكافأة / حافز (زيادة)</option>
            </select>
          </div>
          <div style="margin-bottom:8px;">
            <label style="display:block;font-weight:bold;margin-bottom:4px;">المبلغ (ج.م)</label>
            <input id="swal-tx-amt" type="number" step="0.01" min="0" placeholder="0" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;" />
          </div>
          <div style="margin-bottom:8px;">
            <label style="display:block;font-weight:bold;margin-bottom:4px;">التاريخ</label>
            <input id="swal-tx-date" type="date" value="${salaryRange.end_date || formatLocalDate()}" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;" />
          </div>
          <div style="margin-bottom:8px;">
            <label style="display:block;font-weight:bold;margin-bottom:4px;">الخزينة (للسُلف / المكافآت الفورية)</label>
            <select id="swal-tx-tr" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">
              <option value="">بدون حركة خزينة فورية</option>
              ${treasuryOpts}
            </select>
          </div>
          <div>
            <label style="display:block;font-weight:bold;margin-bottom:4px;">السبب / ملاحظات</label>
            <input id="swal-tx-notes" type="text" placeholder="اكتب السبب..." style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;" />
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'حفظ الحركة',
      cancelButtonText: 'إلغاء',
      preConfirm: () => {
        const type = (document.getElementById('swal-tx-type') as HTMLSelectElement)?.value;
        const amount = Number((document.getElementById('swal-tx-amt') as HTMLInputElement)?.value || 0);
        const date = (document.getElementById('swal-tx-date') as HTMLInputElement)?.value;
        const treasury_id = (document.getElementById('swal-tx-tr') as HTMLSelectElement)?.value;
        const notes = (document.getElementById('swal-tx-notes') as HTMLInputElement)?.value || '';
        if (!amount || amount <= 0) {
          Swal.showValidationMessage('يرجى إدخال مبلغ أكبر من صفر');
          return false;
        }
        return { type, amount, date, treasury_id: treasury_id ? Number(treasury_id) : null, notes };
      }
    });

    if (!formVals) return;
    await handleCreate(
      `${API_BASE_PATH}/api.php?module=employee_transactions&action=create`,
      {
        employee_id: Number(empRow.employee_id),
        type: formVals.type,
        amount: formVals.amount,
        date: formVals.date,
        treasury_id: formVals.treasury_id,
        notes: formVals.notes,
        status: 'pending'
      },
      () => {
        Swal.fire('تم', 'تم تسجيل الحركة وتحديث جدول الرواتب.', 'success');
        fetchEmployeeSalaries(false);
      }
    );
  };

  const handlePayEmployeeSalary = async (empRow: any) => {
    if (!treasuries.length) {
      Swal.fire('تنبيه', 'لا توجد خزائن متاحة لصرف الراتب.', 'warning');
      return;
    }
    const treasuryOpts = treasuries.map((t: any) => `<option value="${t.id}">${t.name} (الرصيد: ${Number(t.current_balance || 0).toLocaleString()} ج.م)</option>`).join('');
    const { value: payVals } = await Swal.fire({
      title: `اعتماد وصرف راتب — ${empRow.employee_name}`,
      html: `
        <div style="text-align:right;font-size:12px;" dir="rtl">
          <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:10px;margin-bottom:10px;">
            <div>الراتب الأساسي: <b>${Number(empRow.base_salary || 0).toLocaleString()} ج.م</b></div>
            <div style="color:#059669;">إجمالي الزيادات: <b>+${Number(empRow.total_additions || 0).toLocaleString()} ج.م</b></div>
            <div style="color:#dc2626;">إجمالي الخصومات: <b>-${Number(empRow.total_deductions || 0).toLocaleString()} ج.م</b></div>
            <div style="font-size:15px;margin-top:6px;border-top:1px solid #bbf7d0;padding-top:6px;">
              صافي الراتب المستحق: <b style="color:#065f46;">${Number(empRow.net_salary || 0).toLocaleString()} ج.م</b>
            </div>
          </div>
          <div style="margin-bottom:8px;">
            <label style="display:block;font-weight:bold;margin-bottom:4px;">اختر الخزينة للصرف</label>
            <select id="swal-pay-tr" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;">
              ${treasuryOpts}
            </select>
          </div>
          <div>
            <label style="display:block;font-weight:bold;margin-bottom:4px;">ملاحظات (اختياري)</label>
            <input id="swal-pay-notes" type="text" placeholder="صرف راتب شهر ${salaryMonth}" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;" />
          </div>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'تأكيد وصرف الراتب',
      confirmButtonColor: '#059669',
      cancelButtonText: 'إلغاء',
      preConfirm: () => {
        const treasury_id = Number((document.getElementById('swal-pay-tr') as HTMLSelectElement)?.value || 0);
        const notes = (document.getElementById('swal-pay-notes') as HTMLInputElement)?.value || '';
        if (!treasury_id) {
          Swal.showValidationMessage('يرجى اختيار الخزينة');
          return false;
        }
        return { treasury_id, notes };
      }
    });

    if (!payVals) return;
    await handleCreate(
      `${API_BASE_PATH}/api.php?module=attendance_summary&action=payEmployeeSalary`,
      {
        employee_id: Number(empRow.employee_id),
        treasury_id: payVals.treasury_id,
        month: salaryRange.start_date.slice(0, 7),
        base_salary: empRow.base_salary,
        total_deductions: empRow.total_deductions,
        total_additions: empRow.total_additions,
        net_salary: empRow.net_salary,
        notes: payVals.notes
      },
      () => {
        Swal.fire('تم الصرف', `تم اعتماد وصرف راتب ${empRow.employee_name} بنجاح.`, 'success');
        fetchAll();
        fetchEmployeeSalaries(false);
      }
    );
  };

  const handleScanNetwork = async () => {
    setScanLoading(true);
    try {
      const res = await fetch(`${API_BASE_PATH}/attendance_scan.php`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          network: scanConfig.network,
          start: Number(scanConfig.start || 1),
          end: Number(scanConfig.end || 254),
          ports: scanConfig.ports
        })
      });
      const data = await res.json();
      if (data.success) {
        setScanResults(data.data || []);
        if (data.network && data.network !== scanConfig.network) {
          setScanConfig(prev => ({ ...prev, network: data.network }));
        }
        if ((data.data || []).length === 0) {
          Swal.fire('تم الفحص', 'لم يتم العثور على أجهزة جديدة على نطاق الشبكة المحدد.', 'info');
        } else {
          Swal.fire('نجاح', `تم اكتشاف ${data.data.length} جهاز على الشبكة بنجاح!`, 'success');
        }
      } else {
        Swal.fire('خطأ', data.message || 'فشل البحث عن الأجهزة.', 'error');
      }
    } catch (error) {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم.', 'error');
    } finally {
      setScanLoading(false);
    }
  };

  const handleConnectDevice = (device: any) => {
    const isHik = device.vendor === 'hikvision';
    setDeviceForm(prev => ({
      ...prev,
      name: device.model || prev.name || (isHik ? 'Hikvision Terminal' : 'جهاز بصمة'),
      ip: device.ip || prev.ip,
      port: device.port ? String(device.port) : (isHik ? '80' : prev.port),
      vendor: device.vendor || prev.vendor,
      protocol: 'http',
      driver: isHik ? 'hikvision_isapi' : inferDefaultDriver(device.vendor || prev.vendor),
      serial_number: device.serial_number || prev.serial_number,
      username: prev.username || 'admin',
      password: ''
    }));
    setEditingDeviceId(null);
    Swal.fire({
      icon: 'info',
      title: 'تم نقل بيانات الجهاز إلى النموذج',
      html: `
        <div class="text-right text-xs space-y-2">
          <p>تم تحديد الجهاز <b>${device.model || device.ip}</b> بنجاح.</p>
          <div class="p-2.5 bg-blue-50 text-blue-800 rounded-xl">
            <b>الخطوة التالية:</b> اكتب كلمة مرور الجهاز واضغط <b>"اختبار الاتصال وبيانات الدخول"</b> للتأكد منها قبل الحفظ.
          </div>
        </div>
      `,
      confirmButtonText: 'الانتقال إلى النموذج'
    }).then(() => {
      const el = document.getElementById('device-form-section');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    });
  };

  const handleTestConnection = async (targetData?: any) => {
    const dev = targetData || deviceForm;
    if (!dev.ip) {
      Swal.fire('تنبيه', 'يرجى إدخال عنوان IP الخاص بالجهاز أولاً.', 'warning');
      return;
    }
    setTestConnLoading(true);
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_devices&action=testConnection`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: dev.id ? Number(dev.id) : undefined,
          ip: dev.ip,
          port: Number(dev.port || 80),
          protocol: dev.protocol || 'http',
          username: dev.username || 'admin',
          password: dev.password || '',
          vendor: dev.vendor || 'hikvision',
          driver: dev.driver || 'hikvision_isapi'
        })
      });
      const data = await res.json();
      if (data.success) {
        Swal.fire({
          icon: 'success',
          title: '✅ تم الاتصال بنجاح!',
          html: `
            <div class="text-right text-xs space-y-2 mt-2">
              <div class="p-3 bg-emerald-50 text-emerald-800 rounded-xl font-bold">
                ✓ تم التحقق بنجاح: اسم المستخدم وكلمة المرور صحيحة تماماً!
              </div>
              ${data.info ? `
              <div class="grid grid-cols-2 gap-2 text-gray-700 bg-gray-50 p-3 rounded-xl font-mono text-[11px]">
                <div><b>الموديل:</b> ${data.info.model || '-'}</div>
                <div><b>السيريال:</b> ${data.info.serialNumber || '-'}</div>
                <div><b>الإصدار:</b> ${data.info.firmwareVersion || '-'}</div>
                <div><b>MAC:</b> ${data.info.macAddress || '-'}</div>
              </div>` : ''}
            </div>
          `
        });
      } else {
        const isAuth = data.code === 401 || data.message?.includes('401') || data.message?.includes('Unauthorized');
        Swal.fire({
          icon: 'error',
          title: isAuth ? '❌ خطأ في بيانات الدخول (HTTP 401)' : '❌ فشل الاتصال بالجهاز',
          html: `
            <div class="text-right text-xs mt-2 space-y-2">
              <div class="p-3 ${isAuth ? 'bg-red-50 text-red-800' : 'bg-orange-50 text-orange-800'} rounded-xl">
                ${data.message || 'تعذر الاتصال بالجهاز.'}
              </div>
              ${isAuth ? '<p class="text-gray-500">يرجى التأكد من اسم المستخدم (الافتراضي admin) وكلمة المرور المعينة في الجهاز أو عبر تطبيق SADP.</p>' : ''}
            </div>
          `
        });
      }
    } catch (e) {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم لاختبار الجهاز.', 'error');
    } finally {
      setTestConnLoading(false);
    }
  };

  const handleOpenEditModal = (dev: any) => {
    setEditModalDevice({
      id: dev.id,
      name: dev.name || '',
      vendor: dev.vendor || 'hikvision',
      protocol: dev.protocol || 'http',
      driver: dev.driver || 'hikvision_isapi',
      driver_config: dev.driver_config || '',
      ip: dev.ip || '',
      port: String(dev.port || 80),
      serial_number: dev.serial_number || '',
      username: dev.username || 'admin',
      password: '',
      location: dev.location || '',
      enabled: Boolean(dev.enabled)
    });
    setIsEditModalOpen(true);
  };

  const handleSaveDeviceModal = async () => {
    if (!editModalDevice.name || !editModalDevice.ip) {
      Swal.fire('تنبيه', 'يرجى إدخال اسم الجهاز وعنوان IP.', 'warning');
      return;
    }
    const isEdit = Boolean(editModalDevice.id);
    const endpoint = isEdit
      ? `${API_BASE_PATH}/api.php?module=attendance_devices&action=update`
      : `${API_BASE_PATH}/api.php?module=attendance_devices&action=create`;

    const payload: any = {
      ...editModalDevice,
      port: Number(editModalDevice.port || 80),
      enabled: editModalDevice.enabled ? 1 : 0
    };
    if (isEdit && (!payload.password || payload.password.trim() === '')) {
      delete payload.password;
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        Swal.fire('تم', isEdit ? 'تم تحديث بيانات الجهاز بنجاح.' : 'تمت إضافة الجهاز بنجاح.', 'success');
        setIsEditModalOpen(false);
        fetchAll();
      } else {
        Swal.fire('خطأ', data.message || 'فشل حفظ الجهاز.', 'error');
      }
    } catch {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم.', 'error');
    }
  };

  const handleSaveDeviceForm = async () => {
    if (!deviceForm.name || !deviceForm.ip) {
      Swal.fire('تنبيه', 'يرجى إدخال اسم الجهاز وعنوان IP.', 'warning');
      return;
    }
    const isEdit = Boolean(editingDeviceId);
    const endpoint = isEdit
      ? `${API_BASE_PATH}/api.php?module=attendance_devices&action=update`
      : `${API_BASE_PATH}/api.php?module=attendance_devices&action=create`;

    const payload: any = {
      ...deviceForm,
      port: Number(deviceForm.port || 80),
      enabled: deviceForm.enabled ? 1 : 0
    };
    if (isEdit) {
      payload.id = editingDeviceId;
      if (!payload.password || payload.password.trim() === '') {
        delete payload.password;
      }
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        Swal.fire('تم', isEdit ? 'تم تحديث بيانات الجهاز بنجاح.' : 'تم حفظ الجهاز بنجاح.', 'success');
        setEditingDeviceId(null);
        setDeviceForm({
          name: '',
          vendor: 'hikvision',
          protocol: 'http',
          driver: 'hikvision_isapi',
          driver_config: '',
          ip: '',
          port: '80',
          serial_number: '',
          username: 'admin',
          password: '',
          location: '',
          enabled: true
        });
        fetchAll();
      } else {
        Swal.fire('خطأ', data.message || 'فشل الحفظ.', 'error');
      }
    } catch {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم.', 'error');
    }
  };

  const handleDeleteDevice = async (device: any) => {
    const confirm = await Swal.fire({
      title: 'حذف جهاز البصمة؟',
      html: `<div class="text-right text-xs">هل أنت متأكد من حذف الجهاز <b>"${device.name || device.ip}"</b>؟<br/><span class="text-red-500">سيتم إلغاء ربط الموظفين والعمال المسجلين على هذا الجهاز.</span></div>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'نعم، حذف الجهاز',
      cancelButtonText: 'إلغاء',
      confirmButtonColor: '#ef4444'
    });
    if (!confirm.isConfirmed) return;

    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_devices&action=delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: Number(device.id) })
      });
      const data = await res.json();
      if (data.success) {
        Swal.fire('تم الحذف', 'تم حذف الجهاز بنجاح.', 'success');
        if (String(hikDeviceId) === String(device.id)) {
          setHikDeviceId('');
          setHikDeviceInfo(null);
          setHikDeviceOnline(null);
          setHikDeviceUsers([]);
        }
        fetchAll();
      } else {
        Swal.fire('خطأ', data.message || 'فشل حذف الجهاز.', 'error');
      }
    } catch {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم لحذف الجهاز.', 'error');
    }
  };

  const handleHikPullLogsQuick = async () => {
    if (!hikDeviceId) {
      Swal.fire('تنبيه', 'اختر جهاز HikVision أولاً.', 'warning');
      return;
    }
    const today = formatLocalDate();
    setHikPullLogsLoading(true);
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_devices&action=pullLogs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: Number(hikDeviceId),
          start_date: today,
          end_date: today
        })
      });
      const data = await res.json();
      if (data.success) {
        Swal.fire('تم سحب البصمات', data.message || 'تم سحب الحركات بنجاح.', 'success');
        fetchAll();
      } else {
        Swal.fire('تنبيه', data.message || 'تعذر سحب السجلات.', 'warning');
      }
    } catch (e) {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم لسحب السجلات.', 'error');
    } finally {
      setHikPullLogsLoading(false);
    }
  };

  const handlePullLogs = async () => {
    if (!pullForm.device_id || !pullForm.start_date || !pullForm.end_date) {
      Swal.fire('تنبيه', 'اختر الجهاز وحدد الفترة أولاً.', 'warning');
      return;
    }
    setPullLoading(true);
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_devices&action=pullLogs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: Number(pullForm.device_id),
          start_date: pullForm.start_date,
          end_date: pullForm.end_date
        })
      });
      const data = await res.json();
      if (data.success) {
        const msg = data.message || 'تم السحب.';
        const inserted = typeof data.inserted === 'number' ? data.inserted : null;
        Swal.fire('تم', inserted !== null ? `${msg} (تم إدخال: ${inserted})` : msg, 'success');
        fetchAll();
      } else {
        Swal.fire('خطأ', data.message || 'فشل السحب.', 'error');
      }
    } catch (error) {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم.', 'error');
    } finally {
      setPullLoading(false);
    }
  };

  // ══════════ HikVision ISAPI Actions ══════════
  const hikPost = async (action: string, body: object) => {
    const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_devices&action=${action}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    return res.json();
  };

  const handleHikPing = async (targetDeviceId?: string | any) => {
    const devId = (typeof targetDeviceId === 'string' && targetDeviceId) ? targetDeviceId : hikDeviceId;
    if (!devId) { Swal.fire('تنبيه', 'اختر الجهاز أولاً.', 'warning'); return; }
    setHikPingLoading(true); setHikDeviceInfo(null); setHikDeviceOnline(null);
    try {
      const data = await hikPost('pingDevice', { device_id: Number(devId) });
      setHikDeviceOnline(data.success);
      setHikDeviceInfo(data.success ? data.info : null);
      if (data.success) {
        Swal.fire({
          icon: 'success',
          title: '✅ الجهاز متصل ويعمل بشكل طبيعي',
          html: `<div class="text-right text-xs space-y-1 mt-2"><b>تم الاتصال بنجاح واسم المستخدم وكلمة المرور صحيحة!</b><br/>الموديل: ${data.info?.model || '-'}<br/>السيريال: ${data.info?.serialNumber || '-'}<br/>الإصدار: ${data.info?.firmwareVersion || '-'}</div>`
        });
      } else {
        const isAuth = data.message?.includes('401') || data.message?.includes('Unauthorized') || data.message?.includes('كلمة المرور');
        if (isAuth) {
          Swal.fire({
            title: 'خطأ في بيانات الدخول (HTTP 401)',
            text: 'اسم المستخدم أو كلمة المرور غير صحيحة لجهاز البصمة. يرجى مراجعة وتعديل بيانات الجهاز.',
            icon: 'error',
            confirmButtonText: 'تعديل بيانات الجهاز',
            showCancelButton: true,
            cancelButtonText: 'إلغاء'
          }).then(res => {
            if (res.isConfirmed) {
              const dev = devices.find((d: any) => String(d.id) === String(devId));
              if (dev) handleOpenEditModal(dev);
            }
          });
        } else {
          Swal.fire('فشل الاتصال', data.message || 'تعذر الاتصال بالجهاز.', 'error');
        }
      }
    } catch {
      setHikDeviceOnline(false);
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم.', 'error');
    }
    finally { setHikPingLoading(false); }
  };

  const handleHikPullUsers = async () => {
    if (!hikDeviceId) { Swal.fire('تنبيه', 'اختر الجهاز أولاً.', 'warning'); return; }
    setHikUsersLoading(true);
    try {
      const data = await hikPost('pullDeviceUsers', { device_id: Number(hikDeviceId) });
      if (data.success) {
        setHikDeviceUsers(data.users || []);
        Swal.fire('تم', data.message || `تم سحب ${data.users?.length || 0} مستخدم من الجهاز بنجاح.`, 'success');
      } else {
        const isAuth = data.message?.includes('401') || data.message?.includes('Unauthorized') || data.message?.includes('كلمة المرور');
        if (isAuth) {
          Swal.fire({
            title: 'خطأ في بيانات الدخول (HTTP 401)',
            html: '<div class="text-right text-xs"><b>اسم المستخدم أو كلمة المرور المسجلة لجهاز البصمة غير صحيحة.</b><br/><br/>يرجى تعديل بيانات الجهاز وإدخال كلمة المرور الصحيحة ثم إعادة المحاولة.</div>',
            icon: 'error',
            confirmButtonText: 'تعديل بيانات الجهاز الآن',
            showCancelButton: true,
            cancelButtonText: 'إلغاء'
          }).then(res => {
            if (res.isConfirmed) {
              const dev = devices.find((d: any) => String(d.id) === String(hikDeviceId));
              if (dev) handleOpenEditModal(dev);
            }
          });
        } else {
          Swal.fire('خطأ', data.message || 'تعذر سحب مستخدمي الجهاز.', 'error');
        }
      }
    } catch {
      Swal.fire('خطأ', 'تعذر سحب المستخدمين.', 'error');
    }
    finally { setHikUsersLoading(false); }
  };

  const normalizeArabicName = (val: string) => {
    return String(val || '')
      .trim()
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[\u064B-\u065F]/g, '')
      .replace(/\s+/g, ' ');
  };

  const handleHikMapUser = async (deviceUserId: string, employeeIdStr: string) => {
    if (!hikDeviceId || !deviceUserId || !employeeIdStr) return;
    const empId = Number(employeeIdStr);
    const empObj = employees.find(e => Number(e.id) === empId);
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_device_users&action=setForEmployee`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: Number(hikDeviceId),
          employee_id: empId,
          device_user_id: String(deviceUserId)
        })
      });
      const data = await res.json();
      if (data.success) {
        setHikDeviceUsers(prev => prev.map(u => {
          if (String(u.employeeNo) === String(deviceUserId)) {
            return { ...u, is_mapped: true, db_employee: { employee_id: empId, employee_name: empObj?.name || `#${empId}` } };
          }
          if (Number(u.db_employee?.employee_id) === empId) {
            return { ...u, is_mapped: false, db_employee: null };
          }
          return u;
        }));
        fetchAll();
      } else {
        Swal.fire('خطأ', data.message || 'تعذر ربط الموظف.', 'error');
      }
    } catch {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم.', 'error');
    }
  };

  const handleHikUnmapUser = async (deviceUserId: string) => {
    if (!hikDeviceId || !deviceUserId) return;
    const confirm = await Swal.fire({
      title: 'إلغاء تعيين الموظف',
      text: `هل تريد إلغاء ربط كود البصمة #${deviceUserId} من الموظف الحالي؟`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'نعم، إلغاء التعيين',
      cancelButtonText: 'تراجع'
    });
    if (!confirm.isConfirmed) return;
    try {
      const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_device_users&action=unsetForDeviceUser`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          device_id: Number(hikDeviceId),
          device_user_id: String(deviceUserId)
        })
      });
      const data = await res.json();
      if (data.success) {
        setHikDeviceUsers(prev => prev.map(u =>
          String(u.employeeNo) === String(deviceUserId)
            ? { ...u, is_mapped: false, db_employee: null }
            : u
        ));
        fetchAll();
      } else {
        Swal.fire('خطأ', data.message || 'تعذر إلغاء التعيين.', 'error');
      }
    } catch {
      Swal.fire('خطأ', 'تعذر الاتصال بالخادم.', 'error');
    }
  };

  const handleHikAutoMatchByName = async () => {
    if (!hikDeviceId || hikDeviceUsers.length === 0) return;
    const unmapped = hikDeviceUsers.filter((u: any) => !u.is_mapped && String(u.name || '').trim() !== '');
    if (unmapped.length === 0) {
      Swal.fire('تنبيه', 'جميع المستخدمين ذوي الأسماء مربوطون بالفعل.', 'info');
      return;
    }

    const empByNormName = new Map<string, any>();
    for (const emp of employees) {
      const norm = normalizeArabicName(emp.name || '');
      if (norm && !empByNormName.has(norm)) {
        empByNormName.set(norm, emp);
      }
    }

    setHikAutoMatchLoading(true);
    let matchedCount = 0;
    const matchedPairs: { employeeNo: string; employee_id: number; employee_name: string }[] = [];

    try {
      for (const u of unmapped) {
        const normU = normalizeArabicName(u.name || '');
        const emp = empByNormName.get(normU);
        if (!emp) continue;
        const res = await fetch(`${API_BASE_PATH}/api.php?module=attendance_device_users&action=setForEmployee`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            device_id: Number(hikDeviceId),
            employee_id: Number(emp.id),
            device_user_id: String(u.employeeNo)
          })
        });
        const data = await res.json();
        if (data?.success) {
          matchedCount++;
          matchedPairs.push({
            employeeNo: String(u.employeeNo),
            employee_id: Number(emp.id),
            employee_name: emp.name
          });
        }
      }

      if (matchedCount > 0) {
        const matchMap = new Map(matchedPairs.map(m => [m.employeeNo, m]));
        setHikDeviceUsers(prev => prev.map(u => {
          const m = matchMap.get(String(u.employeeNo));
          return m ? { ...u, is_mapped: true, db_employee: { employee_id: m.employee_id, employee_name: m.employee_name } } : u;
        }));
        fetchAll();
        Swal.fire('تم الربط التلقائي', `تم ربط ${matchedCount} موظف تلقائياً بتطابق الاسم (وربط بصماتهم المسحوبة).`, 'success');
      } else {
        Swal.fire('تنبيه', 'لم يتم العثور على أسماء متطابقة بين الجهاز والموظفين غير المربوطين. يمكنك الربط يدوياً من القائمة في الجدول.', 'info');
      }
    } catch {
      Swal.fire('خطأ', 'حدث خطأ أثناء الربط التلقائي.', 'error');
    } finally {
      setHikAutoMatchLoading(false);
    }
  };

  const handleHikPushAll = async () => {
    if (!hikDeviceId) { Swal.fire('تنبيه', 'اختر الجهاز أولاً.', 'warning'); return; }
    const confirm = await Swal.fire({ title: 'رفع جميع الموظفين المربوطين?', icon: 'question', showCancelButton: true, confirmButtonText: 'نعم', cancelButtonText: 'إلغاء' });
    if (!confirm.isConfirmed) return;
    setHikPushAllLoading(true);
    try {
      const data = await hikPost('pushAllUsers', { device_id: Number(hikDeviceId) });
      Swal.fire(data.success ? 'تم' : 'تحذير', data.message || '', data.success ? 'success' : 'warning');
    } catch { Swal.fire('خطأ', 'تعذر رفع المستخدمين.', 'error'); }
    finally { setHikPushAllLoading(false); }
  };

  const handleHikDeleteUser = async (deviceUserId: string) => {
    if (!hikDeviceId) return;
    const confirm = await Swal.fire({ title: `حذف #${deviceUserId} من الجهاز?`, icon: 'warning', showCancelButton: true, confirmButtonText: 'حذف', cancelButtonText: 'إلغاء' });
    if (!confirm.isConfirmed) return;
    try {
      const data = await hikPost('deleteDeviceUser', { device_id: Number(hikDeviceId), device_user_id: deviceUserId });
      Swal.fire(data.success ? 'تم' : 'خطأ', data.message || '', data.success ? 'success' : 'error');
      if (data.success) handleHikPullUsers();
    } catch { Swal.fire('خطأ', 'تعذر حذف المستخدم.', 'error'); }
  };

  const handleHikPushShift = async () => {
    if (!hikShiftDeviceId || !hikShiftId) { Swal.fire('تنبيه', 'اختر الجهاز والوردية.', 'warning'); return; }
    setHikShiftLoading(true);
    try {
      const data = await hikPost('pushShift', { device_id: Number(hikShiftDeviceId), shift_id: Number(hikShiftId) });
      Swal.fire(data.success ? 'تم' : 'خطأ', data.message || '', data.success ? 'success' : 'error');
    } catch { Swal.fire('خطأ', 'تعذر رفع الوردية.', 'error'); }
    finally { setHikShiftLoading(false); }
  };

  const handleHikAssignShift = async () => {
    if (!hikShiftDeviceId || !hikAssignUserId || !hikAssignPlanNo) { Swal.fire('تنبيه', 'اكمل جميع الحقول.', 'warning'); return; }
    setHikAssignLoading(true);
    try {
      const data = await hikPost('assignShiftOnDevice', { device_id: Number(hikShiftDeviceId), device_user_id: hikAssignUserId, plan_no: Number(hikAssignPlanNo) });
      Swal.fire(data.success ? 'تم' : 'خطأ', data.message || '', data.success ? 'success' : 'error');
    } catch { Swal.fire('خطأ', 'تعذر تعيين الوردية.', 'error'); }
    finally { setHikAssignLoading(false); }
  };


  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'devices',    label: 'الأجهزة' },
          { key: 'hikvision', label: '🔵 HikVision' },
          { key: 'shifts',     label: 'الورديات' },
          { key: 'schedules',  label: 'الجداول' },
          { key: 'holidays',   label: 'العطلات والإجازات' },
          { key: 'logs',       label: 'السجلات' },
          { key: 'summary',    label: 'الملخص' },
          { key: 'salaries',   label: '💰 رواتب الموظفين' }
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as any)}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
              activeTab === tab.key
                ? tab.key === 'hikvision'
                  ? 'bg-blue-600 text-white'
                  : tab.key === 'salaries'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'bg-accent text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'devices' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-3xl border border-card shadow-sm card lg:col-span-2" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="font-black mb-4 flex items-center gap-2"><Fingerprint size={18}/> البحث عن أجهزة على الشبكة</h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] text-muted">نطاق الشبكة</label>
                <input
                  className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2"
                  placeholder="مثال 192.168.1"
                  value={scanConfig.network}
                  onChange={e => setScanConfig({ ...scanConfig, network: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">بداية</label>
                <input
                  className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2"
                  placeholder="1"
                  value={scanConfig.start}
                  onChange={e => setScanConfig({ ...scanConfig, start: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">نهاية</label>
                <input
                  className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2"
                  placeholder="254"
                  value={scanConfig.end}
                  onChange={e => setScanConfig({ ...scanConfig, end: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">المنافذ</label>
                <input
                  className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2"
                  placeholder="80,8000,4370"
                  value={scanConfig.ports}
                  onChange={e => setScanConfig({ ...scanConfig, ports: e.target.value })}
                />
              </div>
            </div>
            <button
              className="mt-4 bg-emerald-600 text-white px-6 py-2 rounded-xl text-xs font-black flex items-center gap-2"
              onClick={handleScanNetwork}
              disabled={scanLoading}
            >
              <RefreshCw size={14}/> {scanLoading ? 'جارٍ البحث...' : 'بحث عن الأجهزة'}
            </button>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="text-muted">
                  <tr>
                    <th className="px-3 py-2">IP</th>
                    <th className="px-3 py-2">المنفذ</th>
                    <th className="px-3 py-2">النوع</th>
                    <th className="px-3 py-2">الموديل / التفاصيل</th>
                    <th className="px-3 py-2">طريقة الاكتشاف</th>
                    <th className="px-3 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {scanResults.length === 0 && (
                    <tr>
                      <td className="px-3 py-3 text-muted" colSpan={6}>لا توجد أجهزة مكتشفة حالياً. اضغط "بحث عن الأجهزة".</td>
                    </tr>
                  )}
                  {scanResults.map((d: any) => (
                    <tr key={`${d.ip}-${d.port}`} className="border-t border-slate-200/50 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-bold font-mono text-blue-600">{d.ip}</td>
                      <td className="px-3 py-2 font-mono">{d.port}</td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${d.vendor === 'hikvision' ? 'bg-red-100 text-red-700' : (d.vendor === 'zkteco' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-700')}`}>
                          {vendorLabels[d.vendor] || d.vendor}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-bold">{d.model || d.serial_number || '-'}</td>
                      <td className="px-3 py-2 text-muted text-[11px]">{d.discovered_by || '-'}</td>
                      <td className="px-3 py-2">
                        <button className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition-colors" onClick={() => handleConnectDevice(d)}>ربط الجهاز</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div id="device-form-section" className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black flex items-center gap-2">
                <Fingerprint size={18}/> {editingDeviceId ? 'تعديل جهاز بصمة' : 'إضافة جهاز بصمة'}
              </h3>
              {editingDeviceId && (
                <span className="text-[11px] bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full font-bold">
                  وضع التعديل
                </span>
              )}
            </div>

            {editingDeviceId && (
              <div className="mb-4 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-2xl text-xs flex items-center justify-between">
                <span className="text-amber-800 dark:text-amber-300 font-bold">
                  أنت تقوم الآن بتعديل الجهاز: {deviceForm.name || deviceForm.ip}
                </span>
                <button
                  type="button"
                  className="px-2.5 py-1 bg-amber-200 hover:bg-amber-300 text-amber-900 rounded-xl text-[11px] font-black transition-colors"
                  onClick={() => {
                    setEditingDeviceId(null);
                    setDeviceForm({
                      name: '',
                      vendor: 'hikvision',
                      protocol: 'http',
                      driver: 'hikvision_isapi',
                      driver_config: '',
                      ip: '',
                      port: '80',
                      serial_number: '',
                      username: 'admin',
                      password: '',
                      location: '',
                      enabled: true
                    });
                  }}
                >
                  إلغاء التعديل
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] text-muted">اسم الجهاز</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" placeholder="اسم الجهاز" value={deviceForm.name} onChange={e => setDeviceForm({ ...deviceForm, name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">النوع</label>
                <CustomSelect
                  value={deviceForm.vendor}
                  onChange={v => {
                    const nextVendor = v;
                    setDeviceForm(prev => ({
                      ...prev,
                      vendor: nextVendor,
                      driver: prev.driver ? prev.driver : inferDefaultDriver(nextVendor)
                    }));
                  }}
                  options={[
                    { value: 'hikvision', label: 'Hikvision' },
                    { value: 'zkteco', label: 'ZKTeco' },
                    { value: 'adms', label: 'ADMS' },
                    { value: 'other', label: 'أخرى' }
                  ]}
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted">Driver</label>
                <CustomSelect
                  value={deviceForm.driver}
                  onChange={v => setDeviceForm({ ...deviceForm, driver: v })}
                  options={[
                    { value: 'adms_push', label: driverLabels.adms_push },
                    { value: 'hikvision_isapi', label: driverLabels.hikvision_isapi },
                    { value: 'http_json_pull', label: driverLabels.http_json_pull },
                    { value: 'manual', label: driverLabels.manual }
                  ]}
                  className="w-full"
                />
              </div>

              <div className="space-y-1 col-span-2">
                <label className="text-[11px] text-muted">Driver Config (JSON)</label>
                <textarea
                  className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 min-h-[90px]"
                  placeholder='مثال: {"path":"/ISAPI/AccessControl/AcsEvent?format=json","max_results":24} أو اتركه فارغاً'
                  value={deviceForm.driver_config}
                  onChange={e => setDeviceForm({ ...deviceForm, driver_config: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">عنوان IP</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 font-mono font-bold text-blue-600" placeholder="IP" value={deviceForm.ip} onChange={e => setDeviceForm({ ...deviceForm, ip: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">المنفذ</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 font-mono" placeholder="Port" value={deviceForm.port} onChange={e => setDeviceForm({ ...deviceForm, port: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">السيريال</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 font-mono text-[11px]" placeholder="Serial" value={deviceForm.serial_number} onChange={e => setDeviceForm({ ...deviceForm, serial_number: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">الموقع</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" placeholder="Location" value={deviceForm.location} onChange={e => setDeviceForm({ ...deviceForm, location: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">اسم المستخدم (Username)</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 font-mono" placeholder="admin" value={deviceForm.username} onChange={e => setDeviceForm({ ...deviceForm, username: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">كلمة المرور (Password)</label>
                <input
                  type="password"
                  className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2"
                  placeholder={editingDeviceId ? 'اتركه فارغاً للاحتفاظ بالحالية' : 'كلمة المرور'}
                  value={deviceForm.password}
                  onChange={e => setDeviceForm({ ...deviceForm, password: e.target.value })}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="flex-1 min-w-[150px] bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-2xl text-xs font-black flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                onClick={() => handleTestConnection(deviceForm)}
                disabled={testConnLoading || !deviceForm.ip}
                title="اختبار اسم المستخدم وكلمة المرور والاتصال بالجهاز"
              >
                <ShieldCheck size={16} className={testConnLoading ? 'animate-spin' : ''} />
                {testConnLoading ? 'جارٍ الفحص...' : 'اختبار الاتصال وبيانات الدخول'}
              </button>

              <button
                type="button"
                className="flex-1 min-w-[140px] bg-accent hover:opacity-90 text-white py-3 rounded-2xl text-xs font-black flex items-center justify-center gap-2 transition-colors"
                onClick={handleSaveDeviceForm}
              >
                <Save size={16}/> {editingDeviceId ? 'تحديث بيانات الجهاز' : 'حفظ الجهاز'}
              </button>
            </div>
          </div>

          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="font-black mb-4">سحب السجلات (Pull Sync)</h3>
            <div className="grid grid-cols-1 gap-3 text-xs">
              <CustomSelect
                value={String(pullForm.device_id || '')}
                onChange={v => setPullForm({ ...pullForm, device_id: v })}
                options={[{ value: '', label: 'اختر الجهاز' }, ...devices.map((d:any)=>({ value: String(d.id), label: d.name }))]}
                className="w-full"
              />
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">من</label>
                  <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={pullForm.start_date} onChange={e => setPullForm({ ...pullForm, start_date: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">إلى</label>
                  <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={pullForm.end_date} onChange={e => setPullForm({ ...pullForm, end_date: e.target.value })} />
                </div>
              </div>
            </div>
            <button
              className="mt-4 w-full bg-slate-700 text-white py-3 rounded-2xl text-xs font-black flex items-center justify-center gap-2"
              onClick={handlePullLogs}
              disabled={pullLoading}
            >
              <RefreshCw size={16}/> {pullLoading ? 'جارٍ السحب...' : 'سحب السجلات'}
            </button>
            <div className="mt-3 text-xs text-muted">
              ملاحظة: بعض الأجهزة تعمل Push فقط (ADMS/ZKTeco) ولا تدعم Pull.
            </div>
          </div>

          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="font-black mb-4">ربط الموظفين بالأجهزة</h3>
            <div className="grid grid-cols-1 gap-3 text-xs">
              <CustomSelect
                value={String(deviceUserForm.device_id || '')}
                onChange={v => setDeviceUserForm({ ...deviceUserForm, device_id: v })}
                options={[{ value: '', label: 'اختر الجهاز' }, ...devices.map((d:any)=>({ value: String(d.id), label: d.name }))]}
                className="w-full"
              />
              <CustomSelect
                value={String(deviceUserForm.employee_id || '')}
                onChange={v => setDeviceUserForm({ ...deviceUserForm, employee_id: v })}
                options={[{ value: '', label: 'اختر الموظف' }, ...employees.map((emp:any)=>({ value: String(emp.id), label: emp.name }))]}
                className="w-full"
              />
              <div className="space-y-1">
                <label className="text-[11px] text-muted">رقم المستخدم على الجهاز</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" placeholder="رقم المستخدم على الجهاز" value={deviceUserForm.device_user_id} onChange={e => setDeviceUserForm({ ...deviceUserForm, device_user_id: e.target.value })} />
              </div>
            </div>
            <button
              className="mt-4 w-full bg-emerald-600 text-white py-3 rounded-2xl text-xs font-black"
              onClick={() => handleCreate(
                `${API_BASE_PATH}/api.php?module=attendance_device_users&action=create`,
                { ...deviceUserForm },
                () => {
                  Swal.fire('تم', 'تم حفظ الربط.', 'success');
                  setDeviceUserForm({ device_id: '', employee_id: '', device_user_id: '' });
                  fetchAll();
                }
              )}
            >
              حفظ الربط
            </button>

            <div className="mt-4 text-xs text-muted">رابط الدفع للأجهزة (ZKTeco/ADMS):<br/>
              <span className="font-mono">{window.location.origin}/components/attendance_push.php</span>
            </div>
          </div>

          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="font-black mb-4">ربط العمال بالأجهزة</h3>
            <div className="grid grid-cols-1 gap-3 text-xs">
              <CustomSelect
                value={String(deviceWorkerForm.device_id || '')}
                onChange={v => setDeviceWorkerForm({ ...deviceWorkerForm, device_id: v })}
                options={[{ value: '', label: 'اختر الجهاز' }, ...devices.map((d:any)=>({ value: String(d.id), label: d.name }))]}
                className="w-full"
              />
              <CustomSelect
                value={String(deviceWorkerForm.worker_id || '')}
                onChange={v => setDeviceWorkerForm({ ...deviceWorkerForm, worker_id: v })}
                options={[{ value: '', label: 'اختر العامل' }, ...workers.map((w:any)=>({ value: String(w.id), label: w.name }))]}
                className="w-full"
              />
              <div className="space-y-1">
                <label className="text-[11px] text-muted">رقم المستخدم على الجهاز</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" placeholder="رقم المستخدم على الجهاز" value={deviceWorkerForm.device_user_id} onChange={e => setDeviceWorkerForm({ ...deviceWorkerForm, device_user_id: e.target.value })} />
              </div>
            </div>
            <button
              className="mt-4 w-full bg-emerald-600 text-white py-3 rounded-2xl text-xs font-black"
              onClick={() => handleCreate(
                `${API_BASE_PATH}/api.php?module=attendance_device_workers&action=setForWorker`,
                { ...deviceWorkerForm },
                () => {
                  Swal.fire('تم', 'تم حفظ ربط العامل.', 'success');
                  setDeviceWorkerForm({ device_id: '', worker_id: '', device_user_id: '' });
                  fetchAll();
                }
              )}
            >
              حفظ الربط
            </button>
            {deviceWorkers.length > 0 && (
              <div className="mt-4 text-xs text-muted">
                تم ربط {deviceWorkers.length} عامل/جهاز.
              </div>
            )}
          </div>

          <div className="p-6 rounded-3xl border border-card shadow-sm card lg:col-span-2" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black">قائمة الأجهزة ({devices.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="text-muted">
                  <tr>
                    <th className="px-3 py-2">الاسم</th>
                    <th className="px-3 py-2">النوع</th>
                    <th className="px-3 py-2">Driver</th>
                    <th className="px-3 py-2">IP : المنفذ</th>
                    <th className="px-3 py-2">Serial</th>
                    <th className="px-3 py-2">آخر مزامنة</th>
                    <th className="px-3 py-2 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-muted">
                        لا توجد أجهزة مضافة حالياً.
                      </td>
                    </tr>
                  ) : (
                    devices.map(d => (
                      <tr key={d.id} className="border-t border-slate-200/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-bold">{d.name}</td>
                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${d.vendor === 'hikvision' ? 'bg-red-100 text-red-700' : (d.vendor === 'zkteco' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-700')}`}>
                            {vendorLabels[d.vendor] || d.vendor}
                          </span>
                        </td>
                        <td className="px-3 py-2">{driverLabels[d.driver] || d.driver || '-'}</td>
                        <td className="px-3 py-2 font-mono text-blue-600 font-bold">{d.ip ? `${d.ip}:${d.port || 80}` : '-'}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{d.serial_number || '-'}</td>
                        <td className="px-3 py-2">{d.last_sync_at || '-'}</td>
                        <td className="px-3 py-2 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              className="p-1.5 rounded-lg bg-blue-100 hover:bg-blue-200 text-blue-700 transition-colors"
                              onClick={() => handleOpenEditModal(d)}
                              title="تعديل الجهاز"
                            >
                              <Edit size={13} />
                            </button>
                            <button
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                              onClick={() => handleTestConnection(d)}
                              title="اختبار الاتصال"
                            >
                              <Wifi size={13} />
                            </button>
                            <button
                              className="p-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-700 transition-colors"
                              onClick={() => handleDeleteDevice(d)}
                              title="حذف الجهاز"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'hikvision' && (
        <div className="space-y-6">
          {/* ── Section 0: HikVision Devices List & Management ── */}
          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-black text-sm flex items-center gap-2 text-blue-600">
                  <Fingerprint size={18}/> قائمة أجهزة هيك فيجن المضافة ({devices.filter((d:any) => d.vendor === 'hikvision' || d.driver === 'hikvision_isapi').length})
                </h3>
                <p className="text-[11px] text-muted mt-0.5">إدارة أجهزة هيك فيجن: تعديل بيانات الدخول (اسم المستخدم وكلمة المرور)، اختبار الاتصال، أو حذف جهاز</p>
              </div>
              <button
                type="button"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 transition-colors shadow-sm"
                onClick={() => {
                  setEditModalDevice({
                    id: null,
                    name: 'Hikvision Terminal',
                    vendor: 'hikvision',
                    protocol: 'http',
                    driver: 'hikvision_isapi',
                    driver_config: '',
                    ip: '',
                    port: '80',
                    serial_number: '',
                    username: 'admin',
                    password: '',
                    location: '',
                    enabled: true
                  });
                  setIsEditModalOpen(true);
                }}
              >
                <Plus size={14}/> إضافة جهاز هيك فيجن جديد
              </button>
            </div>

            {devices.filter((d:any) => d.vendor === 'hikvision' || d.driver === 'hikvision_isapi').length === 0 ? (
              <div className="p-8 text-center bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800">
                <Fingerprint size={36} className="mx-auto text-slate-400 mb-2" />
                <p className="font-bold text-xs text-slate-700 dark:text-slate-300">لا توجد أجهزة هيك فيجن مسجلة حالياً</p>
                <p className="text-[11px] text-muted mt-1">يمكنك البحث التلقائي عن الأجهزة عبر تبويب "إدارة الأجهزة" أو الضغط على "إضافة جهاز هيك فيجن جديد" أعلاه.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="text-muted border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="px-3 py-2.5">اسم الجهاز</th>
                      <th className="px-3 py-2.5">IP : المنفذ</th>
                      <th className="px-3 py-2.5">اسم المستخدم</th>
                      <th className="px-3 py-2.5">السيريال</th>
                      <th className="px-3 py-2.5">الموقع</th>
                      <th className="px-3 py-2.5 text-center">إجراءات الجهاز</th>
                    </tr>
                  </thead>
                  <tbody>
                    {devices.filter((d:any) => d.vendor === 'hikvision' || d.driver === 'hikvision_isapi').map((d: any) => {
                      const isSelected = String(hikDeviceId) === String(d.id);
                      return (
                        <tr key={d.id} className={`border-t border-slate-100 dark:border-slate-800/60 hover:bg-slate-50/70 transition-colors ${isSelected ? 'bg-blue-50/60 dark:bg-blue-900/20' : ''}`}>
                          <td className="px-3 py-3 font-bold flex items-center gap-2">
                            <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${isSelected ? 'bg-blue-600 animate-pulse' : 'bg-slate-300 dark:bg-slate-700'}`} />
                            <span>{d.name}</span>
                            {isSelected && <span className="text-[10px] bg-blue-100 text-blue-700 dark:bg-blue-800 dark:text-blue-200 px-2 py-0.5 rounded-full font-black">الجهاز المحدد</span>}
                          </td>
                          <td className="px-3 py-3 font-mono text-blue-600 font-bold">{d.ip}:{d.port || 80}</td>
                          <td className="px-3 py-3 font-mono font-bold text-slate-700 dark:text-slate-300">{d.username || 'admin'}</td>
                          <td className="px-3 py-3 font-mono text-slate-500 text-[11px]">{d.serial_number || '—'}</td>
                          <td className="px-3 py-3 text-slate-500">{d.location || '—'}</td>
                          <td className="px-3 py-3 text-center">
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                className="px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-black text-[11px] flex items-center gap-1 transition-colors"
                                onClick={() => handleOpenEditModal(d)}
                                title="تعديل الجهاز وكلمة المرور"
                              >
                                <Edit size={12}/> تعديل
                              </button>
                              <button
                                type="button"
                                className="px-2.5 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 font-black text-[11px] flex items-center gap-1 transition-colors"
                                onClick={() => {
                                  setHikDeviceId(String(d.id));
                                  handleHikPing(String(d.id));
                                }}
                                title="اختبار الاتصال وبيانات الدخول"
                              >
                                <Wifi size={12}/> فحص الاتصال
                              </button>
                              <button
                                type="button"
                                className={`px-2.5 py-1.5 rounded-xl font-black text-[11px] flex items-center gap-1 transition-colors ${isSelected ? 'bg-emerald-600 text-white' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700'}`}
                                onClick={() => {
                                  setHikDeviceId(String(d.id));
                                  setHikDeviceInfo(null);
                                  setHikDeviceOnline(null);
                                  Swal.fire({
                                    icon: 'success',
                                    title: 'تم اختيار الجهاز',
                                    text: `تم تحديد (${d.name}) للعمليات المتقدمة وسحب البصمات والمستخدمين.`,
                                    timer: 1400,
                                    showConfirmButton: false
                                  });
                                }}
                                title="تحديد هذا الجهاز للعمليات أدناه"
                              >
                                <CheckCircle size={12}/> {isSelected ? 'محدد حالياً' : 'تحديد'}
                              </button>
                              <button
                                type="button"
                                className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 transition-colors"
                                onClick={() => handleDeleteDevice(d)}
                                title="حذف الجهاز"
                              >
                                <Trash2 size={13}/>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* ── Section 1: Device Status ── */}
          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="font-black mb-4 flex items-center gap-2 text-blue-600">
              <Wifi size={18}/> اختبار الاتصال بالجهاز (Ping)
            </h3>
            <div className="flex flex-wrap gap-3 items-end text-xs">
              <div className="flex-1 min-w-[200px]">
                <label className="text-[11px] text-muted mb-1 block">اختر جهاز HikVision</label>
                <CustomSelect
                  value={hikDeviceId}
                  onChange={v => { setHikDeviceId(v); setHikDeviceInfo(null); setHikDeviceOnline(null); setHikDeviceUsers([]); }}
                  options={[{ value: '', label: 'اختر الجهاز' }, ...devices.filter((d:any) => d.vendor === 'hikvision' || d.driver === 'hikvision_isapi').map((d:any) => ({ value: String(d.id), label: `${d.name} (${d.ip})` }))]}
                  className="w-full"
                />
              </div>
              <button
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black flex items-center gap-2 transition-colors"
                onClick={() => handleHikPing()}
                disabled={hikPingLoading || !hikDeviceId}
              >
                <RefreshCw size={14} className={hikPingLoading ? 'animate-spin' : ''} />
                {hikPingLoading ? 'جارٍ الاتصال...' : 'اختبار الاتصال'}
              </button>
              <button
                className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black flex items-center gap-2 transition-colors"
                onClick={handleHikPullLogsQuick}
                disabled={hikPullLogsLoading || !hikDeviceId}
                title="سحب حركات الموظفين من الجهاز لليوم الحالي"
              >
                <Fingerprint size={15} className={hikPullLogsLoading ? 'animate-pulse' : ''} />
                {hikPullLogsLoading ? 'جارٍ سحب البصمات...' : 'سحب بصمات اليوم'}
              </button>
              <button
                type="button"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black flex items-center gap-2 transition-colors"
                onClick={handleHikSyncTime}
                disabled={hikSyncTimeLoading || !hikDeviceId}
                title="ضبط ساعة وتوقيت جهاز البصمة تلقائياً على التوقيت المحلي (مصر +02:00)"
              >
                <RefreshCw size={14} className={hikSyncTimeLoading ? 'animate-spin' : ''} />
                {hikSyncTimeLoading ? 'جارٍ ضبط التوقيت...' : 'مزامنة توقيت الجهاز (+02:00)'}
              </button>
            </div>

            {/* Status indicator */}
            {hikDeviceOnline !== null && (
              <div className={`mt-4 p-4 rounded-2xl flex items-start gap-3 ${hikDeviceOnline ? 'bg-emerald-50 border border-emerald-200' : 'bg-red-50 border border-red-200'}`}>
                {hikDeviceOnline
                  ? <CheckCircle size={20} className="text-emerald-600 flex-shrink-0 mt-0.5" />
                  : <WifiOff size={20} className="text-red-500 flex-shrink-0 mt-0.5" />
                }
                <div className="flex-1 text-xs">
                  <div className={`font-black text-sm mb-2 ${hikDeviceOnline ? 'text-emerald-700' : 'text-red-600'}`}>
                    {hikDeviceOnline ? '✅ الجهاز متصل ويعمل بشكل طبيعي' : '❌ تعذر الاتصال بالجهاز'}
                  </div>
                  {hikDeviceOnline && hikDeviceInfo && (
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                      {[
                        { label: 'الموديل', value: hikDeviceInfo.model },
                        { label: 'السيريال', value: hikDeviceInfo.serialNumber },
                        { label: 'الإصدار', value: hikDeviceInfo.firmwareVersion },
                        { label: 'MAC', value: hikDeviceInfo.macAddress },
                        { label: 'اسم الجهاز', value: hikDeviceInfo.deviceName },
                      ].map(item => (
                        <div key={item.label} className="bg-white rounded-xl p-2">
                          <div className="text-[10px] text-gray-400">{item.label}</div>
                          <div className="font-bold text-gray-700 font-mono text-[11px]">{item.value || '-'}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ── Section 2: Device Users ── */}
          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="font-black mb-4 flex items-center gap-2">
              <Users size={18}/> مستخدمو الجهاز
            </h3>
            <div className="flex flex-wrap gap-3 mb-4">
              <button
                className="px-4 py-2 rounded-xl bg-slate-700 text-white text-xs font-black flex items-center gap-2"
                onClick={handleHikPullUsers}
                disabled={hikUsersLoading || !hikDeviceId}
              >
                <RefreshCw size={13} className={hikUsersLoading ? 'animate-spin' : ''} />
                {hikUsersLoading ? 'جارٍ السحب...' : 'سحب مستخدمي الجهاز'}
              </button>
              <button
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black flex items-center gap-2"
                onClick={handleHikPushAll}
                disabled={hikPushAllLoading || !hikDeviceId}
              >
                <Send size={13} className={hikPushAllLoading ? 'animate-spin' : ''} />
                {hikPushAllLoading ? 'جارٍ الرفع...' : 'رفع كل الموظفين للجهاز'}
              </button>
              {hikDeviceUsers.some((u: any) => !u.is_mapped) && (
                <button
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-black flex items-center gap-2"
                  onClick={handleHikAutoMatchByName}
                  disabled={hikAutoMatchLoading || !hikDeviceId}
                >
                  <CheckCircle size={13} className={hikAutoMatchLoading ? 'animate-spin' : ''} />
                  {hikAutoMatchLoading ? 'جارٍ المطابقة...' : 'ربط تلقائي بالاسم'}
                </button>
              )}
            </div>

            {hikDeviceUsers.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="text-muted border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">الاسم على الجهاز</th>
                      <th className="px-3 py-2">النوع</th>
                      <th className="px-3 py-2">مربوط بموظف؟</th>
                      <th className="px-3 py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {hikDeviceUsers.map((u: any) => (
                      <tr key={u.employeeNo} className="border-t border-slate-100 hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-bold">{u.employeeNo}</td>
                        <td className="px-3 py-2">{u.name || '—'}</td>
                        <td className="px-3 py-2">{u.userType}</td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {u.is_mapped ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 font-bold"><CheckCircle size={12}/> {u.db_employee?.employee_name}</span>
                            ) : (
                              <span className="text-orange-500 flex items-center gap-1"><AlertCircle size={12}/> غير مربوط</span>
                            )}
                            <select
                              className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs"
                              value={u.db_employee?.employee_id ? String(u.db_employee.employee_id) : ''}
                              onChange={e => {
                                if (e.target.value) {
                                  handleHikMapUser(String(u.employeeNo), e.target.value);
                                } else if (u.is_mapped) {
                                  handleHikUnmapUser(String(u.employeeNo));
                                }
                              }}
                            >
                              <option value="">{u.is_mapped ? '— إلغاء التعيين —' : 'اختر الموظف للربط...'}</option>
                              {employees.map(emp => (
                                <option key={emp.id} value={String(emp.id)}>{emp.name}</option>
                              ))}
                            </select>
                            {u.is_mapped && (
                              <button
                                type="button"
                                onClick={() => handleHikUnmapUser(String(u.employeeNo))}
                                className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 font-bold text-[11px] flex items-center gap-1 transition-colors"
                                title="إلغاء ربط الموظف بهذا الكود"
                              >
                                <X size={11} /> إلغاء التعيين
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <button
                            className="p-1.5 rounded-lg bg-red-100 text-red-600 hover:bg-red-200"
                            onClick={() => handleHikDeleteUser(u.employeeNo)}
                            title="حذف من الجهاز"
                          >
                            <Trash2 size={12}/>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-2 text-[11px] text-muted">{hikDeviceUsers.length} مستخدم على الجهاز</div>
              </div>
            )}
            {hikDeviceUsers.length === 0 && !hikUsersLoading && (
              <p className="text-xs text-muted">اضغط "سحب مستخدمي الجهاز" لعرض القائمة.</p>
            )}
          </div>

          {/* ── Section 3: Push Shift ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <h3 className="font-black mb-4 flex items-center gap-2">
                <Send size={16}/> رفع وردية إلى الجهاز
              </h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-[11px] text-muted mb-1 block">الجهاز</label>
                  <CustomSelect
                    value={hikShiftDeviceId}
                    onChange={setHikShiftDeviceId}
                    options={[{ value: '', label: 'اختر الجهاز' }, ...devices.filter((d:any) => d.vendor === 'hikvision' || d.driver === 'hikvision_isapi').map((d:any) => ({ value: String(d.id), label: `${d.name} (${d.ip})` }))]}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted mb-1 block">الوردية</label>
                  <CustomSelect
                    value={hikShiftId}
                    onChange={setHikShiftId}
                    options={[{ value: '', label: 'اختر الوردية' }, ...shifts.map((s:any) => ({ value: String(s.id), label: `${s.name} (${s.start_time} - ${s.end_time})` }))]}
                    className="w-full"
                  />
                </div>
                <div className="text-[11px] text-muted p-3 bg-blue-50 rounded-xl">
                  <b>ملاحظة:</b> رقم الخطة (Plan No) سيكون نفس ID الوردية في النظام. احفظ هذا الرقم لاستخدامه في تعيين الوردية للموظف.
                </div>
                <button
                  className="w-full py-3 rounded-2xl bg-blue-600 text-white font-black flex items-center justify-center gap-2"
                  onClick={handleHikPushShift}
                  disabled={hikShiftLoading}
                >
                  <Send size={14}/> {hikShiftLoading ? 'جارٍ الرفع...' : 'رفع الوردية للجهاز'}
                </button>
              </div>
            </div>

            <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <h3 className="font-black mb-4 flex items-center gap-2">
                <UserPlus size={16}/> تعيين وردية لموظف على الجهاز
              </h3>
              <div className="space-y-3 text-xs">
                <div>
                  <label className="text-[11px] text-muted mb-1 block">الجهاز</label>
                  <CustomSelect
                    value={hikShiftDeviceId}
                    onChange={setHikShiftDeviceId}
                    options={[{ value: '', label: 'اختر الجهاز' }, ...devices.filter((d:any) => d.vendor === 'hikvision' || d.driver === 'hikvision_isapi').map((d:any) => ({ value: String(d.id), label: `${d.name} (${d.ip})` }))]}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted mb-1 block">رقم المستخدم على الجهاز (Employee No)</label>
                  <input
                    className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full"
                    placeholder="مثال: 1"
                    value={hikAssignUserId}
                    onChange={e => setHikAssignUserId(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-muted mb-1 block">رقم خطة الوردية (Plan No = ID الوردية)</label>
                  <input
                    className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full"
                    placeholder="مثال: 3"
                    value={hikAssignPlanNo}
                    onChange={e => setHikAssignPlanNo(e.target.value)}
                  />
                </div>
                <button
                  className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-black flex items-center justify-center gap-2"
                  onClick={handleHikAssignShift}
                  disabled={hikAssignLoading}
                >
                  <UserPlus size={14}/> {hikAssignLoading ? 'جارٍ التعيين...' : 'تعيين الوردية للموظف'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'shifts' && (

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black">{editingShiftId ? 'تعديل وردية' : 'إضافة وردية'}</h3>
              {editingShiftId && (
                <button type="button" onClick={resetShiftForm} className="text-xs px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold">إلغاء التعديل</button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] text-muted">اسم الوردية</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="اسم الوردية" value={shiftForm.name} onChange={e => setShiftForm({ ...shiftForm, name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">وقت البداية</label>
                <input type="time" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={shiftForm.start_time} onChange={e => setShiftForm({ ...shiftForm, start_time: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">وقت النهاية</label>
                <input type="time" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={shiftForm.end_time} onChange={e => setShiftForm({ ...shiftForm, end_time: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">فترة الراحة (دقائق)</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="0" value={shiftForm.break_minutes} onChange={e => setShiftForm({ ...shiftForm, break_minutes: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">سماح الدخول (دقائق)</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="0" value={shiftForm.grace_in_minutes} onChange={e => setShiftForm({ ...shiftForm, grace_in_minutes: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">سماح الخروج (دقائق)</label>
                <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="0" value={shiftForm.grace_out_minutes} onChange={e => setShiftForm({ ...shiftForm, grace_out_minutes: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">طريقة خصم التأخير</label>
                <select
                  className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full"
                  value={shiftForm.late_penalty_type}
                  onChange={e => setShiftForm({ ...shiftForm, late_penalty_type: e.target.value })}
                >
                  <option value="day">باليوم (مثلاً 0.5 = نص يوم)</option>
                  <option value="hour">بالساعة (الساعة بكام ساعة)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">
                  {shiftForm.late_penalty_type === 'day' ? 'خصم التأخير (باليوم — مثلاً 0.5)' : 'خصم التأخير (الساعة بكام ساعة)'}
                </label>
                <input type="number" step="0.25" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder={shiftForm.late_penalty_type === 'day' ? '0.5' : '1.5'} value={shiftForm.late_penalty_per_minute} onChange={e => setShiftForm({ ...shiftForm, late_penalty_per_minute: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">خصم خروج مبكر (الساعة بكام ساعة)</label>
                <input type="number" step="0.25" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="1.5" value={shiftForm.early_leave_penalty_per_minute} onChange={e => setShiftForm({ ...shiftForm, early_leave_penalty_per_minute: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">خصم الغياب (اليوم بكام يوم)</label>
                <input type="number" step="0.25" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="1" value={shiftForm.absence_penalty_per_day} onChange={e => setShiftForm({ ...shiftForm, absence_penalty_per_day: e.target.value })} />
              </div>
              <div className="space-y-1 col-span-2">
                <label className="text-[11px] text-muted">سعر الإضافي (الساعة بكام ساعة)</label>
                <input type="number" step="0.25" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="1.5" value={shiftForm.overtime_rate_per_hour} onChange={e => setShiftForm({ ...shiftForm, overtime_rate_per_hour: e.target.value })} />
              </div>
              <div className="space-y-1 col-span-2">
                <label className="text-[11px] text-muted">أيام العطلة الأسبوعية</label>
                <div className="flex flex-wrap gap-2">
                  {dayOptions.map(opt => (
                    <label key={opt.value} className="flex items-center gap-2 text-xs bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 border border-card">
                      <input
                        type="checkbox"
                        checked={shiftForm.weekly_off_days.includes(opt.value)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...shiftForm.weekly_off_days, opt.value]
                            : shiftForm.weekly_off_days.filter(v => v !== opt.value);
                          setShiftForm({ ...shiftForm, weekly_off_days: next });
                        }}
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={shiftForm.is_night_shift} onChange={e => setShiftForm({ ...shiftForm, is_night_shift: e.target.checked })} />
                وردية ليلية
              </label>
            </div>
            <button
              className="mt-4 w-full bg-accent text-white py-3 rounded-2xl text-xs font-black flex items-center justify-center gap-2"
              onClick={() => handleCreate(
                `${API_BASE_PATH}/api.php?module=attendance_shifts&action=${editingShiftId ? 'update' : 'create'}`,
                {
                  ...(editingShiftId ? { id: editingShiftId } : {}),
                  ...shiftForm,
                  break_minutes: Number(shiftForm.break_minutes),
                  grace_in_minutes: Number(shiftForm.grace_in_minutes),
                  grace_out_minutes: Number(shiftForm.grace_out_minutes),
                  late_penalty_per_minute: Number(shiftForm.late_penalty_per_minute),
                  early_leave_penalty_per_minute: Number(shiftForm.early_leave_penalty_per_minute),
                  absence_penalty_per_day: Number(shiftForm.absence_penalty_per_day),
                  overtime_rate_per_hour: Number(shiftForm.overtime_rate_per_hour),
                  is_night_shift: shiftForm.is_night_shift ? 1 : 0,
                  weekly_off_days: shiftForm.weekly_off_days.join(',')
                },
                () => {
                  Swal.fire('تم', editingShiftId ? 'تم تحديث الوردية بنجاح.' : 'تم حفظ الوردية.', 'success');
                  resetShiftForm();
                  fetchAll();
                }
              )}
            >
              <Save size={16}/> {editingShiftId ? 'حفظ التعديلات' : 'حفظ الوردية'}
            </button>
          </div>
          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="font-black mb-4">قائمة الورديات</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="text-muted">
                  <tr>
                    <th className="px-3 py-2">الاسم</th>
                    <th className="px-3 py-2">الوقت</th>
                    <th className="px-3 py-2">سماح</th>
                    <th className="px-3 py-2">خصم (تأخير/غياب)</th>
                    <th className="px-3 py-2">العطلة</th>
                    <th className="px-3 py-2">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {shifts.map((s: any) => (
                    <tr key={s.id} className="border-t border-slate-200/50">
                      <td className="px-3 py-2 font-bold">{s.name}</td>
                      <td className="px-3 py-2">{String(s.start_time || '').slice(0, 5)} - {String(s.end_time || '').slice(0, 5)}</td>
                      <td className="px-3 py-2">{s.grace_in_minutes}/{s.grace_out_minutes} د</td>
                      <td className="px-3 py-2 text-[11px]">
                        <div>تأخير: {s.late_penalty_per_minute} {s.late_penalty_type === 'hour' ? 'ساعة/ساعة' : 'يوم'} • خروج مبكر: {s.early_leave_penalty_per_minute} س/س</div>
                        <div>غياب: {s.absence_penalty_per_day} يوم • إضافي: {s.overtime_rate_per_hour} س/س</div>
                      </td>
                      <td className="px-3 py-2">
                        {(s.weekly_off_days || '')
                          .toString()
                          .split(',')
                          .filter((v: string) => v !== '')
                          .map((v: string) => dayOptions.find(d => d.value === Number(v))?.label || v)
                          .join('، ') || '-'}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => startEditShift(s)} className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100" title="تعديل"><Edit size={13} /></button>
                          <button type="button" onClick={() => deleteShift(Number(s.id))} className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100" title="حذف"><Trash2 size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'schedules' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="font-black mb-4">إضافة جدول دوام</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] text-muted">الموظف</label>
                <CustomSelect
                  value={scheduleForm.employee_id ? String(scheduleForm.employee_id) : ''}
                  onChange={v => setScheduleForm({ ...scheduleForm, employee_id: v })}
                  options={[{ value: '', label: 'اختر الموظف' }, ...employees.map(emp => ({ value: String(emp.id), label: emp.name }))]}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">الوردية</label>
                <CustomSelect
                  value={scheduleForm.shift_id ? String(scheduleForm.shift_id) : ''}
                  onChange={v => setScheduleForm({ ...scheduleForm, shift_id: v })}
                  options={[{ value: '', label: 'اختر الوردية' }, ...shifts.map((s:any) => ({ value: String(s.id), label: s.name }))]}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">اليوم</label>
                <CustomSelect
                  value={scheduleForm.day_of_week ? String(scheduleForm.day_of_week) : ''}
                  onChange={v => setScheduleForm({ ...scheduleForm, day_of_week: v })}
                  options={dayOptions.map(opt => ({ value: String(opt.value), label: opt.label }))}
                  className="w-full"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">تاريخ البداية</label>
                <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" value={scheduleForm.valid_from} onChange={e => setScheduleForm({ ...scheduleForm, valid_from: e.target.value })} />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted">تاريخ النهاية</label>
                <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" value={scheduleForm.valid_to} onChange={e => setScheduleForm({ ...scheduleForm, valid_to: e.target.value })} />
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <button
                className="flex-1 bg-accent text-white py-3 rounded-2xl text-xs font-black"
                onClick={() => handleCreate(
                  `${API_BASE_PATH}/api.php?module=attendance_schedules&action=create`,
                  {
                    ...scheduleForm,
                    employee_id: Number(scheduleForm.employee_id),
                    shift_id: Number(scheduleForm.shift_id),
                    day_of_week: Number(scheduleForm.day_of_week)
                  },
                  () => {
                    Swal.fire('تم', 'تم حفظ الجدول.', 'success');
                    fetchAll();
                  }
                )}
              >
                حفظ اليوم المحدد
              </button>
              <button
                type="button"
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-2xl text-xs font-black"
                onClick={assignScheduleAllWorkDays}
              >
                تعيين لكل أيام العمل
              </button>
            </div>
          </div>

          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <h3 className="font-black mb-4">قائمة الجداول</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="text-muted">
                  <tr>
                    <th className="px-3 py-2">الموظف</th>
                    <th className="px-3 py-2">اليوم</th>
                    <th className="px-3 py-2">الوردية</th>
                    <th className="px-3 py-2">حذف</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.map((s: any) => (
                    <tr key={s.id} className="border-t border-slate-200/50">
                      <td className="px-3 py-2 font-bold">{employees.find(e => Number(e.id) === Number(s.employee_id))?.name || s.employee_id}</td>
                      <td className="px-3 py-2">{dayOptions.find(d => d.value === Number(s.day_of_week))?.label || s.day_of_week}</td>
                      <td className="px-3 py-2">{shifts.find((sh: any) => Number(sh.id) === Number(s.shift_id))?.name || s.shift_id}</td>
                      <td className="px-3 py-2">
                        <button type="button" onClick={() => deleteSchedule(Number(s.id))} className="p-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"><Trash2 size={13} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'holidays' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <h3 className="font-black mb-4">إضافة عطلة رسمية (للجميع)</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">اسم العطلة</label>
                  <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="اسم العطلة" value={holidayForm.name} onChange={e => setHolidayForm({ ...holidayForm, name: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">تاريخ العطلة</label>
                  <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={holidayForm.holiday_date} onChange={e => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })} />
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={holidayForm.is_paid} onChange={e => setHolidayForm({ ...holidayForm, is_paid: e.target.checked })} />
                  عطلة مدفوعة
                </label>
              </div>
              <button
                className="mt-4 w-full bg-accent text-white py-3 rounded-2xl text-xs font-black"
                onClick={() => handleCreate(
                  `${API_BASE_PATH}/api.php?module=attendance_holidays&action=create`,
                  { ...holidayForm, is_paid: holidayForm.is_paid ? 1 : 0 },
                  () => {
                    Swal.fire('تم', 'تم حفظ العطلة.', 'success');
                    setHolidayForm({ name: '', holiday_date: '', is_paid: true });
                    fetchAll();
                  }
                )}
              >
                حفظ العطلة
              </button>
            </div>

            <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <h3 className="font-black mb-4">قائمة العطلات الرسمية</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="text-muted">
                    <tr>
                      <th className="px-3 py-2">العطلة</th>
                      <th className="px-3 py-2">التاريخ</th>
                      <th className="px-3 py-2">مدفوعة</th>
                      <th className="px-3 py-2">حذف</th>
                    </tr>
                  </thead>
                  <tbody>
                    {holidays.map((h: any) => (
                      <tr key={h.id} className="border-t border-slate-200/50">
                        <td className="px-3 py-2 font-bold">{h.name}</td>
                        <td className="px-3 py-2">{h.holiday_date}</td>
                        <td className="px-3 py-2">{Number(h.is_paid) === 1 ? 'نعم' : 'لا'}</td>
                        <td className="px-3 py-2">
                          <button type="button" onClick={() => deleteHoliday(Number(h.id))} className="p-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100" title="حذف"><Trash2 size={13} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* ── إجازات وأذونات الموظفين ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <h3 className="font-black mb-4">إضافة إجازة أو إذن لموظف</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">الموظف</label>
                  <CustomSelect
                    value={leaveForm.employee_id ? String(leaveForm.employee_id) : ''}
                    onChange={v => setLeaveForm({ ...leaveForm, employee_id: v })}
                    options={[{ value: '', label: 'اختر الموظف' }, ...employees.map(emp => ({ value: String(emp.id), label: emp.name }))]}
                    className="w-full"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">النوع</label>
                  <select className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={leaveForm.leave_type} onChange={e => setLeaveForm({ ...leaveForm, leave_type: e.target.value })}>
                    <option value="annual">إجازة سنوية</option>
                    <option value="sick">إجازة مرضية</option>
                    <option value="casual">إجازة عارضة</option>
                    <option value="permission">إذن تأخير / خروج مبكر</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">التاريخ</label>
                  <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={leaveForm.leave_date} onChange={e => setLeaveForm({ ...leaveForm, leave_date: e.target.value })} />
                </div>
                {leaveForm.leave_type === 'permission' ? (
                  <div className="space-y-1">
                    <label className="text-[11px] text-muted">مدة الإذن (بالدقائق)</label>
                    <input type="number" min="0" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="120" value={leaveForm.permission_minutes} onChange={e => setLeaveForm({ ...leaveForm, permission_minutes: e.target.value })} />
                  </div>
                ) : (
                  <label className="flex items-center gap-2 text-xs pt-5">
                    <input type="checkbox" checked={leaveForm.is_paid} onChange={e => setLeaveForm({ ...leaveForm, is_paid: e.target.checked })} />
                    إجازة مدفوعة (لا تُخصم)
                  </label>
                )}
                <div className="space-y-1 col-span-2">
                  <label className="text-[11px] text-muted">ملاحظات / السبب</label>
                  <input className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" placeholder="مثال: إذن ساعتين بموافقة المدير" value={leaveForm.notes} onChange={e => setLeaveForm({ ...leaveForm, notes: e.target.value })} />
                </div>
              </div>
              <button
                type="button"
                className="mt-4 w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-2xl text-xs font-black"
                onClick={() => {
                  if (!leaveForm.employee_id || !leaveForm.leave_date) {
                    Swal.fire('تنبيه', 'يرجى اختيار الموظف والتاريخ.', 'warning');
                    return;
                  }
                  handleCreate(
                    `${API_BASE_PATH}/api.php?module=attendance_leaves&action=create`,
                    {
                      employee_id: Number(leaveForm.employee_id),
                      leave_type: leaveForm.leave_type,
                      leave_date: leaveForm.leave_date,
                      permission_minutes: leaveForm.leave_type === 'permission' ? Number(leaveForm.permission_minutes || 0) : 0,
                      is_paid: leaveForm.is_paid ? 1 : 0,
                      notes: leaveForm.notes
                    },
                    () => {
                      Swal.fire('تم', 'تم حفظ الإجازة / الإذن بنجاح.', 'success');
                      setLeaveForm({ ...leaveForm, notes: '', permission_minutes: '0' });
                      fetchAll();
                    }
                  );
                }}
              >
                حفظ الإجازة / الإذن
              </button>
            </div>

            <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <h3 className="font-black mb-4">سجل الإجازات والأذونات ({leaves.length})</h3>
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-xs text-right">
                  <thead className="text-muted">
                    <tr>
                      <th className="px-2 py-2">الموظف</th>
                      <th className="px-2 py-2">النوع</th>
                      <th className="px-2 py-2">التاريخ</th>
                      <th className="px-2 py-2">التفاصيل</th>
                      <th className="px-2 py-2">حذف</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaves.map((lv: any) => (
                      <tr key={lv.id} className="border-t border-slate-200/50">
                        <td className="px-2 py-2 font-bold">{lv.employee_name || employees.find(e => Number(e.id) === Number(lv.employee_id))?.name || lv.employee_id}</td>
                        <td className="px-2 py-2">
                          {lv.leave_type === 'annual' ? 'سنوية' : lv.leave_type === 'sick' ? 'مرضية' : lv.leave_type === 'casual' ? 'عارضة' : `إذن (${lv.permission_minutes} د)`}
                        </td>
                        <td className="px-2 py-2">{lv.leave_date}</td>
                        <td className="px-2 py-2 text-muted">{lv.notes || (Number(lv.is_paid) === 1 ? 'مدفوعة' : 'بدون أجر')}</td>
                        <td className="px-2 py-2">
                          <button type="button" onClick={() => deleteLeave(Number(lv.id))} className="p-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"><Trash2 size={13} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <h3 className="font-black mb-4">إضافة بصمة يدوية (دخول / خروج)</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="space-y-1 col-span-2">
                  <label className="text-[11px] text-muted">الموظف</label>
                  <CustomSelect
                    value={manualLogForm.employee_id ? String(manualLogForm.employee_id) : ''}
                    onChange={v => setManualLogForm({ ...manualLogForm, employee_id: v })}
                    options={[{ value: '', label: 'اختر الموظف' }, ...employees.map(emp => ({ value: String(emp.id), label: emp.name }))]}
                    className="w-full"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">التاريخ</label>
                  <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={manualLogForm.check_date} onChange={e => setManualLogForm({ ...manualLogForm, check_date: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">الوقت</label>
                  <input type="time" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={manualLogForm.check_time} onChange={e => setManualLogForm({ ...manualLogForm, check_time: e.target.value })} />
                </div>
                <div className="space-y-1 col-span-2">
                  <label className="text-[11px] text-muted">الاتجاه</label>
                  <select className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2 w-full" value={manualLogForm.direction} onChange={e => setManualLogForm({ ...manualLogForm, direction: e.target.value })}>
                    <option value="in">دخول (حضور)</option>
                    <option value="out">خروج (انصراف)</option>
                  </select>
                </div>
              </div>
              <button type="button" onClick={handleAddManualLog} className="mt-4 w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-2xl text-xs font-black flex items-center justify-center gap-2">
                <Plus size={15} /> إضافة البصمة
              </button>
            </div>

            <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <h3 className="font-black mb-4">استيراد سجلات CSV</h3>
              <CustomSelect
                value={importDeviceId ? String(importDeviceId) : ''}
                onChange={v => setImportDeviceId(v)}
                options={[{ value: '', label: 'اختر الجهاز' }, ...devices.map(d => ({ value: String(d.id), label: d.name }))]}
                className="w-full"
              />
              <input
                type="file"
                accept=".csv"
                className="mt-3 text-xs"
                onChange={e => {
                  const file = e.target.files?.[0];
                  if (file) handleImportCsv(file);
                }}
              />
              <p className="text-[11px] text-muted mt-2">صيغة CSV: device_user_id,check_time,direction</p>
            </div>
          </div>

          <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
              <h3 className="font-black">عرض السجلات</h3>
              <div className="flex flex-wrap items-end gap-2 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">الموظف</label>
                  <select className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" value={logEmpFilter} onChange={e => setLogEmpFilter(e.target.value)}>
                    <option value="">كل الموظفين</option>
                    {employees.map(emp => <option key={emp.id} value={String(emp.id)}>{emp.name}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">من</label>
                  <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" value={logRange.start_date} onChange={e => setLogRange({ ...logRange, start_date: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-muted">إلى</label>
                  <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" value={logRange.end_date} onChange={e => setLogRange({ ...logRange, end_date: e.target.value })} />
                </div>
                <button className="px-4 py-2 bg-blue-600 text-white font-black rounded-xl text-xs flex items-center gap-1" onClick={fetchLogs}><RefreshCw size={14}/> عرض</button>
                <button type="button" className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs flex items-center gap-1" onClick={exportLogsExcel}><FileSpreadsheet size={14}/> تصدير Excel</button>
                <button type="button" className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white font-black rounded-xl text-xs flex items-center gap-1" onClick={() => window.print()}><Printer size={14}/> طباعة</button>
              </div>
            </div>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-xs text-right">
                <thead className="text-muted">
                  <tr>
                    <th className="px-2 py-2">الموظف / الكود</th>
                    <th className="px-2 py-2">التاريخ والوقت</th>
                    <th className="px-2 py-2">الاتجاه</th>
                    <th className="px-2 py-2">المصدر</th>
                    <th className="px-2 py-2">حذف</th>
                  </tr>
                </thead>
                <tbody>
                  {logs
                    .filter((l: any) => !logEmpFilter || Number(l.employee_id) === Number(logEmpFilter))
                    .map((l: any) => (
                      <tr key={l.id} className="border-t border-slate-200/50">
                        <td className="px-2 py-1.5 font-bold">{employees.find(e => Number(e.id) === Number(l.employee_id))?.name || `كود #${l.device_user_id || '-'}`}</td>
                        <td className="px-2 py-1.5" dir="ltr">{l.check_time}</td>
                        <td className="px-2 py-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${l.direction === 'in' ? 'bg-emerald-100 text-emerald-700' : l.direction === 'out' ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                            {l.direction === 'in' ? 'دخول' : l.direction === 'out' ? 'خروج' : 'غير محدد'}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-muted">{l.source || '-'}</td>
                        <td className="px-2 py-1.5">
                          <button type="button" onClick={() => handleDeleteLog(Number(l.id))} className="p-1 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100"><Trash2 size={12} /></button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'summary' && (
        <div className="p-6 rounded-3xl border border-card shadow-sm card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="font-black flex items-center gap-2"><CalendarDays size={18}/> ملخص الحضور</h3>
            <div className="flex flex-wrap gap-2 print:hidden">
              <button type="button" onClick={exportSummaryExcel} className="px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-black flex items-center gap-1"><FileSpreadsheet size={14} /> تصدير Excel</button>
              <button type="button" onClick={() => window.print()} className="px-3 py-1.5 bg-slate-800 text-white rounded-xl text-xs font-black flex items-center gap-1"><Printer size={14} /> طباعة</button>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2 text-xs print:hidden">
            <div className="space-y-1">
              <label className="text-[11px] text-muted">الموظف</label>
              <select className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" value={summaryEmpFilter} onChange={e => setSummaryEmpFilter(e.target.value)}>
                <option value="">كل الموظفين</option>
                {employees.map(emp => <option key={emp.id} value={String(emp.id)}>{emp.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-muted">من</label>
              <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" value={summaryRange.start_date} onChange={e => setSummaryRange({ ...summaryRange, start_date: e.target.value })} />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-muted">إلى</label>
              <input type="date" className="bg-slate-50 dark:bg-slate-900 rounded-xl px-3 py-2" value={summaryRange.end_date} onChange={e => setSummaryRange({ ...summaryRange, end_date: e.target.value })} />
            </div>
            <button className="px-3 py-2 bg-emerald-600 text-white rounded-xl text-xs font-black flex items-center gap-1" onClick={generateSummary}><Plus size={14}/> توليد الملخص</button>
            <button className="px-3 py-2 bg-slate-200 dark:bg-slate-700 rounded-xl text-xs font-bold flex items-center gap-1" onClick={fetchSummary}><Upload size={14}/> عرض</button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead className="text-muted">
                <tr>
                  <th className="px-2 py-2">الموظف</th>
                  <th className="px-2 py-2">التاريخ</th>
                  <th className="px-2 py-2">الدخول</th>
                  <th className="px-2 py-2">الخروج</th>
                  <th className="px-2 py-2">تأخير (د)</th>
                  <th className="px-2 py-2">انصراف مبكر (د)</th>
                  <th className="px-2 py-2">إضافي (د)</th>
                  <th className="px-2 py-2">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {summaries
                  .filter((s: any) => !summaryEmpFilter || Number(s.employee_id) === Number(summaryEmpFilter))
                  .map((s: any) => (
                    <tr key={s.id} className="border-t border-slate-200/50">
                      <td className="px-2 py-1.5 font-bold">{s.employee_name}</td>
                      <td className="px-2 py-1.5">{s.work_date}</td>
                      <td className="px-2 py-1.5" dir="ltr">{s.first_in || '-'}</td>
                      <td className="px-2 py-1.5" dir="ltr">{s.last_out || '-'}</td>
                      <td className="px-2 py-1.5">{s.late_minutes}</td>
                      <td className="px-2 py-1.5">{s.early_leave_minutes}</td>
                      <td className="px-2 py-1.5 text-blue-600 font-bold">{s.overtime_minutes || 0}</td>
                      <td className="px-2 py-1.5">
                        {s.status === 'present' ? 'حاضر' : s.status === 'late' ? 'متأخر' : s.status === 'absent' ? 'غائب' : s.status === 'leave' ? 'إجازة معتمدة' : s.status === 'holiday' ? 'إجازة' : s.status}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'salaries' && (
        <div className="space-y-5">
          {/* ── Filter & Action Bar ── */}
          <div className="p-6 rounded-3xl border border-card shadow-sm card print:hidden" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200/60 dark:border-slate-700/60">
              <div>
                <h3 className="font-black text-base flex items-center gap-2">
                  <Coins size={20} className="text-emerald-600" />
                  <span>رواتب الموظفين المربوطين بالبصمة</span>
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  حساب فعلي للرواتب يشمل الحضور، الغياب، التأخير، الإضافي، والسلف والمكافآت والجزاءات مع توضيح سبب كل خصم أو زيادة
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={salaryLoading}
                  onClick={() => fetchEmployeeSalaries(true)}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-2 shadow-sm disabled:opacity-50"
                >
                  <RefreshCw size={14} className={salaryLoading ? 'animate-spin' : ''} />
                  <span>حساب وتحديث الرواتب</span>
                </button>
                <button
                  type="button"
                  onClick={exportSalariesExcel}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-2 shadow-sm"
                >
                  <FileSpreadsheet size={14} />
                  <span>تصدير Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black flex items-center gap-2 shadow-sm"
                >
                  <Printer size={14} />
                  <span>طباعة</span>
                </button>
              </div>
            </div>

            <div className="pt-4 flex flex-wrap items-end gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold block">اختر الشهر</label>
                <input
                  type="month"
                  value={salaryMonth}
                  onChange={e => handleSalaryMonthChange(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold block">من تاريخ</label>
                <input
                  type="date"
                  value={salaryRange.start_date}
                  onChange={e => setSalaryRange({ ...salaryRange, start_date: e.target.value })}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold block">إلى تاريخ</label>
                <input
                  type="date"
                  value={salaryRange.end_date}
                  onChange={e => setSalaryRange({ ...salaryRange, end_date: e.target.value })}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 font-bold"
                />
              </div>
            </div>
          </div>

          {/* ── KPI Summary Cards ── */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 print:hidden">
            <div className="p-4 rounded-2xl border border-card card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <div className="text-[11px] text-muted font-bold">الموظفون المربوطون</div>
              <div className="text-xl font-black mt-1">{salaryTotals.employees_count || 0}</div>
            </div>
            <div className="p-4 rounded-2xl border border-card card" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
              <div className="text-[11px] text-muted font-bold">إجمالي الرواتب الأساسية</div>
              <div className="text-lg font-black mt-1">{Number(salaryTotals.base_salary || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م</div>
            </div>
            <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold">إجمالي الزيادات والإضافي</div>
              <div className="text-lg font-black text-emerald-700 dark:text-emerald-300 mt-1">+{Number(salaryTotals.total_additions || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م</div>
            </div>
            <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50/60 dark:bg-rose-950/20">
              <div className="text-[11px] text-rose-700 dark:text-rose-400 font-bold">إجمالي الخصومات</div>
              <div className="text-lg font-black text-rose-700 dark:text-rose-300 mt-1">-{Number(salaryTotals.total_deductions || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م</div>
            </div>
            <div className="p-4 rounded-2xl border-2 border-emerald-500 bg-emerald-600 text-white shadow-md col-span-2 lg:col-span-1">
              <div className="text-[11px] font-bold opacity-90">صافي الرواتب المستحقة</div>
              <div className="text-xl font-black mt-1">{Number(salaryTotals.net_salary || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م</div>
            </div>
          </div>

          {/* ── تنبيه الأكواد غير المربوطة بموظفين ── */}
          {unmappedDeviceUsers.length > 0 && (
            <div className="p-4 rounded-2xl border-2 border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="flex items-start gap-2.5 text-xs">
                <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-black text-amber-900 dark:text-amber-200">
                    تنبيه: توجد أكواد بصمة لها حركات في هذه الفترة لكنها غير مربوطة بموظفين!
                  </div>
                  <div className="text-amber-800 dark:text-amber-300 mt-1 flex flex-wrap gap-1.5">
                    {unmappedDeviceUsers.map((u: any, i: number) => (
                      <span key={i} className="px-2 py-0.5 rounded-lg bg-amber-200/70 dark:bg-amber-900/60 font-bold">
                        كود #{u.device_user_id} ({u.logs_count} حركة)
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('hikvision')}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black"
              >
                ربط الأكواد الآن
              </button>
            </div>
          )}

          {/* ── Detailed Salaries Table ── */}
          <div className="rounded-3xl border border-card shadow-sm card overflow-hidden" style={{ backgroundColor: 'var(--card-bg)', color: 'var(--text)' }}>
            <div className="px-6 py-4 border-b border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between">
              <h4 className="font-black text-sm">كشف رواتب الموظفين الفعلي — من {salaryRange.start_date} إلى {salaryRange.end_date}</h4>
              <span className="text-xs font-bold text-muted">{salaryRows.length} موظف</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 font-black">
                  <tr>
                    <th className="px-3 py-3 border-b border-slate-200 dark:border-slate-700 text-center w-10">م</th>
                    <th className="px-3 py-3 border-b border-slate-200 dark:border-slate-700">الموظف / البصمة</th>
                    <th className="px-3 py-3 border-b border-slate-200 dark:border-slate-700">الوردية</th>
                    <th className="px-3 py-3 border-b border-slate-200 dark:border-slate-700 text-center">الراتب الأساسي</th>
                    <th className="px-3 py-3 border-b border-slate-200 dark:border-slate-700">ملخص الحضور</th>
                    <th className="px-3 py-3 border-b border-slate-200 dark:border-slate-700">المبلغ المخصوم والسبب</th>
                    <th className="px-3 py-3 border-b border-slate-200 dark:border-slate-700">الزيادة والسبب</th>
                    <th className="px-3 py-3 border-b border-slate-200 dark:border-slate-700 text-center">إجمالي الراتب المستحق</th>
                    <th className="px-3 py-3 border-b border-slate-200 dark:border-slate-700 text-center print:hidden">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                  {salaryLoading ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-muted font-bold">
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw size={16} className="animate-spin text-emerald-600" />
                          <span>جاري حساب رواتب الموظفين...</span>
                        </div>
                      </td>
                    </tr>
                  ) : salaryRows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-muted font-bold">
                        لا يوجد موظفون مربوطون بجهاز البصمة حالياً. اربط الموظفين من تبويب "الأجهزة" أولاً.
                      </td>
                    </tr>
                  ) : (
                    salaryRows.map((r: any) => (
                      <tr key={r.employee_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top">
                        <td className="px-3 py-3 text-center font-bold">{r.seq}</td>
                        <td className="px-3 py-3">
                          <div className="font-black text-sm">{r.employee_name}</div>
                          <div className="text-[11px] text-muted">{r.job_title}</div>
                          <div className="text-[10px] text-blue-600 dark:text-blue-400 font-bold mt-0.5">بصمة: {r.device_codes}</div>
                        </td>
                        <td className="px-3 py-3 font-bold">{r.shift_name}</td>
                        <td className="px-3 py-3 text-center">
                          <div className="font-black">
                            {Number(r.base_salary || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م
                          </div>
                          <div className="text-[10px] text-muted mt-0.5">
                            اليوم: {Number(r.daily_wage || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} • الساعة: {Number(r.hourly_wage || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-[11px] space-y-0.5 whitespace-nowrap">
                          <div className="text-emerald-700 dark:text-emerald-400 font-bold">حضور: {r.present_days} يوم</div>
                          <div className={r.absent_days > 0 ? 'text-rose-600 font-bold' : 'text-muted'}>غياب: {r.absent_days} يوم</div>
                          <div className={r.late_minutes > 0 ? 'text-amber-600 font-bold' : 'text-muted'}>تأخير: {r.late_minutes} د</div>
                          {r.early_leave_minutes > 0 && <div className="text-amber-600 font-bold">خروج مبكر: {r.early_leave_minutes} د</div>}
                          {r.overtime_hours > 0 && <div className="text-blue-600 font-bold">إضافي: {r.overtime_hours} ساعة</div>}
                        </td>
                        <td className="px-3 py-3">
                          {Number(r.total_deductions || 0) > 0 ? (
                            <div className="space-y-1">
                              <div className="font-black text-rose-600 dark:text-rose-400">
                                - {Number(r.total_deductions).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م
                              </div>
                              <ul className="space-y-0.5 text-[11px] text-rose-700/90 dark:text-rose-300">
                                {(r.deduction_items || []).map((d: any, idx: number) => (
                                  <li key={idx} className="flex items-center justify-between gap-2 bg-rose-50 dark:bg-rose-950/30 px-2 py-0.5 rounded-lg">
                                    <span>• {d.reason}</span>
                                    <span className="font-bold whitespace-nowrap">{Number(d.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : (
                            <span className="text-muted">لا يوجد خصم (0)</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {Number(r.total_additions || 0) > 0 ? (
                            <div className="space-y-1">
                              <div className="font-black text-emerald-600 dark:text-emerald-400">
                                + {Number(r.total_additions).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م
                              </div>
                              <ul className="space-y-0.5 text-[11px] text-emerald-700/90 dark:text-emerald-300">
                                {(r.addition_items || []).map((a: any, idx: number) => (
                                  <li key={idx} className="flex items-center justify-between gap-2 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 rounded-lg">
                                    <span>• {a.reason}</span>
                                    <span className="font-bold whitespace-nowrap">{Number(a.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : (
                            <span className="text-muted">لا توجد زيادة (0)</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <div className="inline-block px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 font-black text-sm">
                            {Number(r.net_salary || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center print:hidden">
                          <div className="flex flex-col gap-1.5 items-center">
                            <button
                              type="button"
                              onClick={() => handleQuickEmpTransaction(r)}
                              className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] whitespace-nowrap"
                            >
                              + سلفة / مكافأة / خصم
                            </button>
                            {r.salary_status === 'paid' ? (
                              <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-black text-[11px] inline-flex items-center gap-1">
                                <CheckCircle size={12} /> تم الصرف
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handlePayEmployeeSalary(r)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] whitespace-nowrap"
                              >
                                صرف الراتب
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {salaryRows.length > 0 && (
                  <tfoot className="bg-slate-100 dark:bg-slate-800 font-black text-xs border-t-2 border-slate-300 dark:border-slate-600">
                    <tr>
                      <td colSpan={3} className="px-3 py-3 text-sm">الإجمالي العام ({salaryRows.length} موظف)</td>
                      <td className="px-3 py-3 text-center">{Number(salaryTotals.base_salary || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م</td>
                      <td className="px-3 py-3 text-[11px]">حضور: {salaryTotals.present_days || 0} • غياب: {salaryTotals.absent_days || 0}</td>
                      <td className="px-3 py-3 text-rose-600 dark:text-rose-400">- {Number(salaryTotals.total_deductions || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م</td>
                      <td className="px-3 py-3 text-emerald-600 dark:text-emerald-400">+ {Number(salaryTotals.total_additions || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م</td>
                      <td className="px-3 py-3 text-center text-sm bg-emerald-600 text-white">
                        {Number(salaryTotals.net_salary || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ج.م
                      </td>
                      <td className="px-3 py-3 print:hidden"></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── Device Edit / Creation Modal ── */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl max-w-lg w-full p-6 text-right space-y-4 my-8 animate-in fade-in zoom-in-95 duration-200" dir="rtl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-black text-sm flex items-center gap-2 text-blue-600">
                <Fingerprint size={18} />
                {editModalDevice.id ? `تعديل جهاز: ${editModalDevice.name || editModalDevice.ip}` : 'إضافة جهاز هيك فيجن جديد'}
              </h3>
              <button
                type="button"
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 transition-colors"
                onClick={() => setIsEditModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2 space-y-1">
                <label className="text-[11px] text-muted font-bold">اسم الجهاز</label>
                <input
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 w-full font-bold"
                  placeholder="مثال: جهاز بصمة الإدارة"
                  value={editModalDevice.name}
                  onChange={e => setEditModalDevice({ ...editModalDevice, name: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">النوع (Vendor)</label>
                <CustomSelect
                  value={editModalDevice.vendor}
                  onChange={v => {
                    const nextV = v;
                    setEditModalDevice({
                      ...editModalDevice,
                      vendor: nextV,
                      driver: nextV === 'hikvision' ? 'hikvision_isapi' : inferDefaultDriver(nextV)
                    });
                  }}
                  options={[
                    { value: 'hikvision', label: 'Hikvision' },
                    { value: 'zkteco', label: 'ZKTeco' },
                    { value: 'adms', label: 'ADMS' },
                    { value: 'other', label: 'أخرى' }
                  ]}
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">البروتوكول</label>
                <CustomSelect
                  value={editModalDevice.protocol || 'http'}
                  onChange={v => setEditModalDevice({ ...editModalDevice, protocol: v })}
                  options={[
                    { value: 'http', label: 'HTTP' },
                    { value: 'https', label: 'HTTPS' }
                  ]}
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">عنوان IP</label>
                <input
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 w-full font-mono font-bold text-blue-600"
                  placeholder="مثال: 192.168.1.200"
                  value={editModalDevice.ip}
                  onChange={e => setEditModalDevice({ ...editModalDevice, ip: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">المنفذ (Port)</label>
                <input
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 w-full font-mono"
                  placeholder="80"
                  value={editModalDevice.port}
                  onChange={e => setEditModalDevice({ ...editModalDevice, port: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">اسم المستخدم (Username)</label>
                <input
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 w-full font-mono font-bold"
                  placeholder="admin"
                  value={editModalDevice.username}
                  onChange={e => setEditModalDevice({ ...editModalDevice, username: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">كلمة المرور (Password)</label>
                <input
                  type="password"
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 w-full"
                  placeholder={editModalDevice.id ? 'اتركه فارغاً للاحتفاظ بالحالية' : 'كلمة المرور'}
                  value={editModalDevice.password}
                  onChange={e => setEditModalDevice({ ...editModalDevice, password: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">السيريال (Serial Number)</label>
                <input
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 w-full font-mono text-[11px]"
                  placeholder="DS-K1T..."
                  value={editModalDevice.serial_number}
                  onChange={e => setEditModalDevice({ ...editModalDevice, serial_number: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted font-bold">الموقع</label>
                <input
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 w-full"
                  placeholder="مثال: الباب الرئيسي"
                  value={editModalDevice.location}
                  onChange={e => setEditModalDevice({ ...editModalDevice, location: e.target.value })}
                />
              </div>
            </div>

            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/40 rounded-2xl text-[11px] text-blue-800 dark:text-blue-300">
              💡 <b>ملاحظة:</b> يمكنك الضغط على <b>"اختبار الاتصال وبيانات الدخول"</b> قبل الحفظ للتأكد الفوري من صحة اسم المستخدم وكلمة المرور.
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                className="flex-1 min-w-[140px] bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                onClick={() => handleTestConnection(editModalDevice)}
                disabled={testConnLoading || !editModalDevice.ip}
              >
                <ShieldCheck size={15} className={testConnLoading ? 'animate-spin' : ''} />
                {testConnLoading ? 'جارٍ الفحص...' : 'اختبار الاتصال وبيانات الدخول'}
              </button>
              <button
                type="button"
                className="flex-1 min-w-[120px] bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-colors"
                onClick={handleSaveDeviceModal}
              >
                <Save size={15} /> {editModalDevice.id ? 'حفظ التعديلات' : 'إضافة الجهاز'}
              </button>
              <button
                type="button"
                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors"
                onClick={() => setIsEditModalOpen(false)}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AttendanceModule;
