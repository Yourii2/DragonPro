import React, { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  Printer,
  RefreshCw,
  CheckCircle,
  Coins,
  Package,
  Clock,
  FileSpreadsheet,
  Table,
  ChevronRight,
  ChevronLeft
} from 'lucide-react';
import * as ExcelJS from 'exceljs';
import Swal from 'sweetalert2';
import { API_BASE_PATH } from '../services/apiConfig';
import { formatLocalDate, getDaysAgo } from '../services/dateUtils';

interface StartSummaryRow {
  seq: number;
  rep_id: number;
  rep_name: string;
  journal_id?: number;
  daily_code?: string;
  journal_date?: string;
  closed_at?: string | null;
  is_closed?: number;
  date_display?: string;
  session_count?: number;

  old_orders_count: number;
  old_pieces_count: number;
  old_orders_value: number;
  prev_balance: number;
  new_orders_count: number;
  new_pieces_count: number;
  new_orders_value: number;
  total_orders_count: number;
  total_pieces_count: number;
  total_orders_value: number;
  paid_collected: number;
  paid_to_rep: number;
  start_net_balance: number;
}

interface CloseSummaryRow {
  seq: number;
  rep_id: number;
  rep_name: string;
  journal_id?: number;
  daily_code?: string;
  journal_date?: string;
  closed_at?: string | null;
  is_closed?: number;
  date_display?: string;
  session_count?: number;

  delivered_orders_count: number;
  delivered_pieces: number;
  delivered_value: number;
  postponed_orders_count: number;
  postponed_pieces: number;
  postponed_value: number;
  returned_orders_count: number;
  returned_pieces: number;
  returned_value: number;
  balance_before_returns: number;
  interim_payments: number;
  fines: number;
  incentives: number;
  close_collected: number;
  close_paid: number;
  final_closing_balance: number;
}

const NewPeriodSummaryReport: React.FC = () => {
  const [selectedDate, setSelectedDate] = useState(formatLocalDate());
  const [viewMode, setViewMode] = useState<'rep_summary' | 'daily_sessions'>('rep_summary');
  const [loading, setLoading] = useState(false);
  const [startRows, setStartRows] = useState<StartSummaryRow[]>([]);
  const [startTotals, setStartTotals] = useState<any>({});
  const [closeRows, setCloseRows] = useState<CloseSummaryRow[]>([]);
  const [closeTotals, setCloseTotals] = useState<any>({});
  const printRef = useRef<HTMLDivElement>(null);

  const currencySymbol = 'ج.م';

  // Format numbers cleanly
  const fmtNum = (val: any) => {
    const num = Number(val || 0);
    return num.toLocaleString('en-US');
  };

  const fmtCurrency = (val: any) => {
    const num = Number(val || 0);
    return num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  const fmtSignedCurrency = (val: any) => {
    const num = Number(val || 0);
    if (Math.abs(num) < 0.005) return '0';
    const absText = Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return `${absText} ${num > 0 ? 'له' : 'عليه'}`;
  };

  // Helper to change date by offset (+1 or -1 days) in local calendar without UTC shift
  const shiftDay = (days: number) => {
    const [sy, sm, sd] = selectedDate.split('-').map(Number);
    const d = new Date(sy, (sm || 1) - 1, (sd || 1) + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setSelectedDate(`${y}-${m}-${day}`);
  };

  // Fetch report data for the selected single day (start & close separated)
  const loadReport = async () => {
    setLoading(true);
    try {
      const url = `${API_BASE_PATH}/api.php?module=reports&action=new_period_summary&start_date=${selectedDate}&end_date=${selectedDate}&view_mode=${viewMode}`;
      const res = await fetch(url);
      const json = await res.json();

      if (json && json.success) {
        const d = json.data || {};
        setStartRows(d.start_rows || []);
        setStartTotals(d.start_totals || {});
        setCloseRows(d.close_rows || []);
        setCloseTotals(d.close_totals || {});
      } else {
        setStartRows([]);
        setStartTotals({});
        setCloseRows([]);
        setCloseTotals({});
        Swal.fire('تنبيه', json.message || 'لا توجد بيانات ليومية هذا التاريخ.', 'info');
      }
    } catch (e: any) {
      console.error('Failed to load daily summary report', e);
      Swal.fire('خطأ', 'فشل تحميل بيانات التقرير. يرجى التحقق من الاتصال.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [selectedDate, viewMode]);

  // Direct High-fidelity Excel Export with separate Start & Close worksheets
  const exportToExcel = async () => {
    if (!startRows.length && !closeRows.length) {
      Swal.fire('تنبيه', 'لا توجد بيانات لتصديرها.', 'info');
      return;
    }

    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'DragonPro ERP';
      workbook.created = new Date();

      // Palette Colors
      const C_MAIN_TITLE = 'FFA6A6A6';
      const C_CORAL_RED  = 'FFC0504D';
      const C_LIGHT_BLUE = 'FFB8CCE4';
      const C_GREEN      = 'FF00B050';
      const C_LIME_PALE  = 'FFEBF1DE';
      const C_TOTALS_BLU = 'FF95B3D7';
      const C_GOLD_PALE  = 'FFFFF2CC';
      const C_DELIV_GRN  = 'FFD8E4BC';
      const C_RETURN_RED = 'FFE6B8B7';
      const C_PINK_PALE  = 'FFF2DCDB';

      const thinBorder: any = {
        top: { style: 'thin', color: { argb: 'FF000000' } },
        left: { style: 'thin', color: { argb: 'FF000000' } },
        bottom: { style: 'thin', color: { argb: 'FF000000' } },
        right: { style: 'thin', color: { argb: 'FF000000' } },
      };

      const setCellStyle = (cell: any, fillHex: string | null, fontHex = 'FF000000', bold = false, size = 9) => {
        if (fillHex) {
          cell.fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: fillHex }
          };
        }
        cell.font = {
          name: 'Calibri',
          size: size,
          bold: bold,
          color: { argb: fontHex }
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: 'center',
          wrapText: true
        };
        cell.border = thinBorder;
      };

      // ═══════════════════════════════════════════════════
      // Sheet 1: بدء اليوميات
      // ═══════════════════════════════════════════════════
      const wsStart = workbook.addWorksheet('بدء اليوميات', {
        views: [{ rightToLeft: true }]
      });

      wsStart.columns = [
        { width: 5 },   // A: Seq
        { width: 20 },  // B: Rep / Session
        { width: 8 },   // C: Old Orders Count
        { width: 8 },   // D: Old Pieces
        { width: 12 },  // E: Old Orders Value
        { width: 13 },  // F: Prev Bal
        { width: 9 },   // G: New Orders Count
        { width: 9 },   // H: New Pieces
        { width: 13 },  // I: New Orders Value
        { width: 9 },   // J: Total Orders
        { width: 9 },   // K: Total Pieces
        { width: 13 },  // L: Total Value
        { width: 11 },  // M: Paid Collected
        { width: 11 },  // N: Paid to Rep
        { width: 14 },  // O: Start Net Balance
      ];

      wsStart.mergeCells('A1:O1');
      const sr1 = wsStart.getRow(1);
      sr1.height = 30;
      sr1.getCell(1).value = `تقرير بدء اليوميات (${selectedDate})`;
      setCellStyle(sr1.getCell(1), C_MAIN_TITLE, 'FF000000', true, 12);

      wsStart.mergeCells('A2:B2');
      wsStart.getCell('A2').value = 'بيانات المندوب';
      setCellStyle(wsStart.getCell('A2'), C_CORAL_RED, 'FFFFFFFF', true, 10);
      setCellStyle(wsStart.getCell('B2'), C_CORAL_RED, 'FFFFFFFF', true, 10);

      wsStart.mergeCells('C2:O2');
      wsStart.getCell('C2').value = 'بدء اليوميات';
      for (let c = 3; c <= 15; c++) setCellStyle(wsStart.getRow(2).getCell(c), C_CORAL_RED, 'FFFFFFFF', true, 11);
      wsStart.getRow(2).height = 24;

      const sr3 = wsStart.getRow(3);
      sr3.height = 22;
      wsStart.mergeCells('A3:B3');
      setCellStyle(wsStart.getCell('A3'), C_LIGHT_BLUE);
      setCellStyle(wsStart.getCell('B3'), C_LIGHT_BLUE);

      wsStart.mergeCells('C3:E3');
      wsStart.getCell('C3').value = 'أوردرات بايتة';
      for (let c = 3; c <= 5; c++) setCellStyle(sr3.getCell(c), C_LIGHT_BLUE, 'FF000000', true);

      wsStart.getCell('F3').value = 'رصيد سابق';
      setCellStyle(wsStart.getCell('F3'), C_GREEN, 'FFFFFFFF', true);

      wsStart.mergeCells('G3:I3');
      wsStart.getCell('G3').value = 'أوردرات اليوم';
      for (let c = 7; c <= 9; c++) setCellStyle(sr3.getCell(c), C_LIME_PALE, 'FF000000', true);

      wsStart.mergeCells('J3:L3');
      wsStart.getCell('J3').value = 'إجمالي الأوردرات المستلمة';
      for (let c = 10; c <= 12; c++) setCellStyle(sr3.getCell(c), C_TOTALS_BLU, 'FF000000', true);

      wsStart.mergeCells('M3:N3');
      wsStart.getCell('M3').value = 'تسديدات اليوم';
      for (let c = 13; c <= 14; c++) setCellStyle(sr3.getCell(c), C_GOLD_PALE, 'FF000000', true);

      wsStart.getCell('O3').value = 'صافي رصيد البدء';
      setCellStyle(wsStart.getCell('O3'), C_GREEN, 'FFFFFFFF', true);

      const startLeafHeaders = [
        { title: 'م', fill: C_LIGHT_BLUE },
        { title: viewMode === 'rep_summary' ? 'اسم المندوب' : 'المندوب / الجلسة', fill: C_LIGHT_BLUE },
        { title: 'عدد', fill: C_LIGHT_BLUE },
        { title: 'قطع', fill: C_LIGHT_BLUE },
        { title: 'مبلغ', fill: C_LIGHT_BLUE },
        { title: 'رصيد سابق', fill: C_GREEN, font: 'FFFFFFFF' },
        { title: 'عدد', fill: C_LIME_PALE },
        { title: 'قطع', fill: C_LIME_PALE },
        { title: 'مبلغ', fill: C_LIME_PALE },
        { title: 'عدد', fill: C_TOTALS_BLU },
        { title: 'قطع', fill: C_TOTALS_BLU },
        { title: 'مبلغ', fill: C_TOTALS_BLU },
        { title: 'توريد', fill: C_GOLD_PALE },
        { title: 'صرف', fill: C_GOLD_PALE },
        { title: 'صافي البدء', fill: C_GREEN, font: 'FFFFFFFF' },
      ];

      const sr4 = wsStart.getRow(4);
      sr4.height = 24;
      startLeafHeaders.forEach((h, idx) => {
        const cell = sr4.getCell(idx + 1);
        cell.value = h.title;
        setCellStyle(cell, h.fill, h.font || 'FF000000', true, 9);
      });

      let sRowIdx = 5;
      startRows.forEach(row => {
        const r = wsStart.getRow(sRowIdx);
        r.height = 20;
        const displayName = viewMode === 'rep_summary'
          ? row.rep_name
          : `${row.rep_name} (${row.daily_code || 'جلسة'})`;

        const vals = [
          row.seq,
          displayName,
          row.old_orders_count || '',
          row.old_pieces_count || '',
          row.old_orders_value || '',
          row.prev_balance,
          row.new_orders_count || '',
          row.new_pieces_count || '',
          row.new_orders_value || '',
          row.total_orders_count || '',
          row.total_pieces_count || '',
          row.total_orders_value || '',
          row.paid_collected || '',
          row.paid_to_rep || '',
          row.start_net_balance,
        ];

        vals.forEach((val, idx) => {
          const cell = r.getCell(idx + 1);
          cell.value = val;
          let fill: string | null = null;
          let fontColor = 'FF000000';
          let bold = false;
          if (idx === 5 || idx === 14) {
            fill = 'FFEBF1DE';
            fontColor = 'FF006100';
            bold = true;
          } else if (idx === 9 || idx === 10 || idx === 11) {
            fill = 'FFEDF2F8';
            bold = true;
          }
          setCellStyle(cell, fill, fontColor, bold, 9);
          if (typeof val === 'number') {
            cell.numFmt = [4, 5, 8, 11, 12, 13, 14].includes(idx) ? '#,##0.00' : '#,##0';
          }
        });
        sRowIdx++;
      });

      if (startRows.length > 0) {
        const totRow = wsStart.getRow(sRowIdx);
        totRow.height = 26;
        wsStart.mergeCells(`A${sRowIdx}:B${sRowIdx}`);
        totRow.getCell(1).value = 'الإجمالي العام';
        setCellStyle(totRow.getCell(1), C_TOTALS_BLU, 'FF000000', true, 10);
        setCellStyle(totRow.getCell(2), C_TOTALS_BLU, 'FF000000', true, 10);

        const sTotalVals = [
          startTotals.old_orders_count,
          startTotals.old_pieces_count,
          startTotals.old_orders_value,
          startTotals.prev_balance,
          startTotals.new_orders_count,
          startTotals.new_pieces_count,
          startTotals.new_orders_value,
          startTotals.total_orders_count,
          startTotals.total_pieces_count,
          startTotals.total_orders_value,
          startTotals.paid_collected,
          startTotals.paid_to_rep,
          startTotals.start_net_balance,
        ];
        sTotalVals.forEach((val, idx) => {
          const cell = totRow.getCell(idx + 3);
          cell.value = val || 0;
          const fill = [3, 12].includes(idx) ? C_GREEN : C_TOTALS_BLU;
          setCellStyle(cell, fill, fill === C_GREEN ? 'FFFFFFFF' : 'FF000000', true, 9);
          cell.numFmt = [2, 3, 6, 9, 10, 11, 12].includes(idx) ? '#,##0.00' : '#,##0';
        });
      }

      // ═══════════════════════════════════════════════════
      // Sheet 2: إغلاق اليوميات
      // ═══════════════════════════════════════════════════
      const wsClose = workbook.addWorksheet('إغلاق اليوميات', {
        views: [{ rightToLeft: true }]
      });

      wsClose.columns = [
        { width: 5 },   // A: Seq
        { width: 20 },  // B: Rep / Session
        { width: 9 },   // C: Delivered Orders
        { width: 9 },   // D: Delivered Pieces
        { width: 13 },  // E: Delivered Value
        { width: 9 },   // F: Postponed Orders
        { width: 9 },   // G: Postponed Pieces
        { width: 13 },  // H: Postponed Value
        { width: 9 },   // I: Returned Orders
        { width: 9 },   // J: Returned Pieces
        { width: 13 },  // K: Returned Value
        { width: 14 },  // L: Bal Before Returns
        { width: 12 },  // M: Interim Payments
        { width: 10 },  // N: Fines
        { width: 10 },  // O: Incentives
        { width: 11 },  // P: Close Collected
        { width: 11 },  // Q: Close Paid
        { width: 14 },  // R: Final Closing Bal
      ];

      wsClose.mergeCells('A1:R1');
      const cr1 = wsClose.getRow(1);
      cr1.height = 30;
      cr1.getCell(1).value = `تقرير إغلاق اليوميات المغلقة بتاريخ (${selectedDate})`;
      setCellStyle(cr1.getCell(1), C_MAIN_TITLE, 'FF000000', true, 12);

      wsClose.mergeCells('A2:B2');
      wsClose.getCell('A2').value = 'بيانات المندوب';
      setCellStyle(wsClose.getCell('A2'), C_CORAL_RED, 'FFFFFFFF', true, 10);
      setCellStyle(wsClose.getCell('B2'), C_CORAL_RED, 'FFFFFFFF', true, 10);

      wsClose.mergeCells('C2:R2');
      wsClose.getCell('C2').value = 'إغلاق اليوميات';
      for (let c = 3; c <= 18; c++) setCellStyle(wsClose.getRow(2).getCell(c), C_CORAL_RED, 'FFFFFFFF', true, 11);
      wsClose.getRow(2).height = 24;

      const cr3 = wsClose.getRow(3);
      cr3.height = 22;
      wsClose.mergeCells('A3:B3');
      setCellStyle(wsClose.getCell('A3'), C_LIGHT_BLUE);
      setCellStyle(wsClose.getCell('B3'), C_LIGHT_BLUE);

      wsClose.mergeCells('C3:E3');
      wsClose.getCell('C3').value = 'تسليمات';
      for (let c = 3; c <= 5; c++) setCellStyle(cr3.getCell(c), C_DELIV_GRN, 'FF000000', true);

      wsClose.mergeCells('F3:H3');
      wsClose.getCell('F3').value = 'نزول / مؤجل';
      for (let c = 6; c <= 8; c++) setCellStyle(cr3.getCell(c), C_LIGHT_BLUE, 'FF000000', true);

      wsClose.mergeCells('I3:K3');
      wsClose.getCell('I3').value = 'مرتجع';
      for (let c = 9; c <= 11; c++) setCellStyle(cr3.getCell(c), C_RETURN_RED, 'FF000000', true);

      wsClose.getCell('L3').value = 'رصيد قبل المرتجع';
      setCellStyle(wsClose.getCell('L3'), C_GREEN, 'FFFFFFFF', true);

      wsClose.getCell('M3').value = 'تسديد بالطريق';
      setCellStyle(wsClose.getCell('M3'), C_PINK_PALE, 'FF000000', true);

      wsClose.getCell('N3').value = 'غرامات';
      setCellStyle(wsClose.getCell('N3'), C_LIGHT_BLUE, 'FF000000', true);

      wsClose.getCell('O3').value = 'حافز';
      setCellStyle(wsClose.getCell('O3'), C_LIME_PALE, 'FF000000', true);

      wsClose.mergeCells('P3:Q3');
      wsClose.getCell('P3').value = 'تسديدات عند الإغلاق';
      for (let c = 16; c <= 17; c++) setCellStyle(cr3.getCell(c), C_LIME_PALE, 'FF000000', true);

      wsClose.getCell('R3').value = 'الرصيد الختامي';
      setCellStyle(wsClose.getCell('R3'), C_GREEN, 'FFFFFFFF', true);

      const closeLeafHeaders = [
        { title: 'م', fill: C_LIGHT_BLUE },
        { title: viewMode === 'rep_summary' ? 'اسم المندوب' : 'المندوب / الجلسة', fill: C_LIGHT_BLUE },
        { title: 'عدد', fill: C_DELIV_GRN },
        { title: 'قطع', fill: C_DELIV_GRN },
        { title: 'مبلغ', fill: C_DELIV_GRN },
        { title: 'عدد', fill: C_LIGHT_BLUE },
        { title: 'قطع', fill: C_LIGHT_BLUE },
        { title: 'مبلغ', fill: C_LIGHT_BLUE },
        { title: 'عدد', fill: C_RETURN_RED },
        { title: 'قطع', fill: C_RETURN_RED },
        { title: 'مبلغ', fill: C_RETURN_RED },
        { title: 'قبل المرتجع', fill: C_GREEN, font: 'FFFFFFFF' },
        { title: 'تسديد بالطريق', fill: C_PINK_PALE },
        { title: 'غرامات', fill: C_LIGHT_BLUE },
        { title: 'حافز', fill: C_LIME_PALE },
        { title: 'توريد', fill: C_LIME_PALE },
        { title: 'صرف', fill: C_LIME_PALE },
        { title: 'صافي الختام', fill: C_GREEN, font: 'FFFFFFFF' },
      ];

      const cr4 = wsClose.getRow(4);
      cr4.height = 24;
      closeLeafHeaders.forEach((h, idx) => {
        const cell = cr4.getCell(idx + 1);
        cell.value = h.title;
        setCellStyle(cell, h.fill, h.font || 'FF000000', true, 9);
      });

      let cRowIdx = 5;
      closeRows.forEach(row => {
        const r = wsClose.getRow(cRowIdx);
        r.height = 20;
        const displayName = viewMode === 'rep_summary'
          ? row.rep_name
          : `${row.rep_name} (${row.daily_code || 'جلسة'})`;

        const vals = [
          row.seq,
          displayName,
          row.delivered_orders_count || '',
          row.delivered_pieces || '',
          row.delivered_value || '',
          row.postponed_orders_count || '',
          row.postponed_pieces || '',
          row.postponed_value || '',
          row.returned_orders_count || '',
          row.returned_pieces || '',
          row.returned_value || '',
          row.balance_before_returns,
          row.interim_payments || '',
          row.fines || '',
          row.incentives || '',
          row.close_collected || '',
          row.close_paid || '',
          row.final_closing_balance,
        ];

        vals.forEach((val, idx) => {
          const cell = r.getCell(idx + 1);
          cell.value = val;
          let fill: string | null = null;
          let fontColor = 'FF000000';
          let bold = false;
          if (idx === 11 || idx === 17) {
            fill = 'FFEBF1DE';
            fontColor = 'FF006100';
            bold = true;
          }
          setCellStyle(cell, fill, fontColor, bold, 9);
          if (typeof val === 'number') {
            cell.numFmt = [4, 7, 10, 11, 12, 13, 14, 15, 16, 17].includes(idx) ? '#,##0.00' : '#,##0';
          }
        });
        cRowIdx++;
      });

      if (closeRows.length > 0) {
        const totRow = wsClose.getRow(cRowIdx);
        totRow.height = 26;
        wsClose.mergeCells(`A${cRowIdx}:B${cRowIdx}`);
        totRow.getCell(1).value = 'الإجمالي العام';
        setCellStyle(totRow.getCell(1), C_TOTALS_BLU, 'FF000000', true, 10);
        setCellStyle(totRow.getCell(2), C_TOTALS_BLU, 'FF000000', true, 10);

        const cTotalVals = [
          closeTotals.delivered_orders_count,
          closeTotals.delivered_pieces,
          closeTotals.delivered_value,
          closeTotals.postponed_orders_count,
          closeTotals.postponed_pieces,
          closeTotals.postponed_value,
          closeTotals.returned_orders_count,
          closeTotals.returned_pieces,
          closeTotals.returned_value,
          closeTotals.balance_before_returns,
          closeTotals.interim_payments,
          closeTotals.fines,
          closeTotals.incentives,
          closeTotals.close_collected,
          closeTotals.close_paid,
          closeTotals.final_closing_balance,
        ];
        cTotalVals.forEach((val, idx) => {
          const cell = totRow.getCell(idx + 3);
          cell.value = val || 0;
          const fill = [9, 15].includes(idx) ? C_GREEN : C_TOTALS_BLU;
          setCellStyle(cell, fill, fill === C_GREEN ? 'FFFFFFFF' : 'FF000000', true, 9);
          cell.numFmt = [2, 5, 8, 9, 10, 11, 12, 13, 14, 15].includes(idx) ? '#,##0.00' : '#,##0';
        });
      }

      // Write and download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `تقرير_اليوميات_${selectedDate}.xlsx`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      Swal.fire({
        icon: 'success',
        title: 'تم التصدير بنجاح! 📊',
        text: 'تم إنشاء ملف الإكسيل بشيت منفصل لبدء اليوميات وشيت لإغلاق اليوميات.',
        timer: 2000,
        showConfirmButton: false
      });
    } catch (e: any) {
      console.error('Excel Export Error:', e);
      Swal.fire('خطأ', 'حدث خطأ أثناء تصدير ملف الإكسيل.', 'error');
    }
  };

  // Direct Browser Print
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300" dir="rtl">
      {/* ── Top Header and Filter Card ── */}
      <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-200 dark:border-slate-700 shadow-sm print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-700/60">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-600 text-white flex items-center justify-center font-black shadow-md shadow-rose-500/20">
                <Table size={18} />
              </span>
              <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                تقرير اليوميات
              </h2>
              <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                بدء وإغلاق منفصل
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              عرض منفصل ودقيق لقسم بدء اليوميات (حسب تاريخ بدء اليومية) وقسم إغلاق اليوميات (حسب اليوميات المغلقة في التاريخ المحدد)
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={loadReport}
              disabled={loading}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all flex items-center gap-2 active:scale-95"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin text-blue-500' : ''} />
              <span>تحديث</span>
            </button>

            <button
              onClick={exportToExcel}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-600/20 flex items-center gap-2 active:scale-95"
            >
              <FileSpreadsheet size={15} />
              <span>تصدير Excel</span>
            </button>

            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2 active:scale-95"
            >
              <Printer size={15} />
              <span>طباعة</span>
            </button>
          </div>
        </div>

        {/* ── Single Date Selection & Mode Bar ── */}
        <div className="pt-4 flex flex-wrap items-center justify-between gap-4">
          {/* Single Day Picker with Step Controls */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3.5 py-2 rounded-2xl shadow-sm">
              <Calendar size={16} className="text-rose-500" />
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">تاريخ اليومية:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-black text-slate-800 dark:text-slate-100 focus:outline-none"
              />
            </div>

            {/* Stepper buttons (< and >) */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftDay(-1)}
                className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition-all"
                title="اليوم السابق"
              >
                <ChevronRight size={15} />
              </button>
              <button
                type="button"
                onClick={() => shiftDay(1)}
                className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl transition-all"
                title="اليوم التالي"
              >
                <ChevronLeft size={15} />
              </button>
            </div>

            {/* Quick buttons: Today & Yesterday */}
            <div className="flex items-center gap-1.5 mr-2">
              <button
                type="button"
                onClick={() => setSelectedDate(formatLocalDate())}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  selectedDate === formatLocalDate()
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                اليوم
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(getDaysAgo(1))}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  selectedDate === getDaysAgo(1)
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                أمس
              </button>
            </div>
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900/60 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
            <button
              type="button"
              onClick={() => setViewMode('rep_summary')}
              className={`px-3.5 py-1.5 rounded-lg transition-all ${
                viewMode === 'rep_summary'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              ملخص مجمع لكل مندوب
            </button>
            <button
              type="button"
              onClick={() => setViewMode('daily_sessions')}
              className={`px-3.5 py-1.5 rounded-lg transition-all ${
                viewMode === 'daily_sessions'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              تفصيلي بكل جلسة يومية
            </button>
          </div>
        </div>
      </div>

      {/* ── Summary KPI Cards ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 print:hidden">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
            <Coins size={20} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400">إجمالي الأوردرات الصادرة (بدء)</p>
            <p className="text-base font-black text-slate-900 dark:text-white">
              {fmtCurrency(startTotals.total_orders_value)} {currencySymbol}
            </p>
            <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
              {fmtNum(startTotals.total_orders_count)} طلب ({fmtNum(startTotals.total_pieces_count)} قطعة)
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
            <CheckCircle size={20} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400">إجمالي التسليمات (إغلاق)</p>
            <p className="text-base font-black text-slate-900 dark:text-white">
              {fmtCurrency(closeTotals.delivered_value)} {currencySymbol}
            </p>
            <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
              {fmtNum(closeTotals.delivered_orders_count)} طلب ({fmtNum(closeTotals.delivered_pieces)} قطعة)
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold">
            <Package size={20} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400">إجمالي المرتجعات (إغلاق)</p>
            <p className="text-base font-black text-slate-900 dark:text-white">
              {fmtCurrency(closeTotals.returned_value)} {currencySymbol}
            </p>
            <p className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">
              {fmtNum(closeTotals.returned_orders_count)} طلب ({fmtNum(closeTotals.returned_pieces)} قطعة)
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
            <Clock size={20} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400">المؤجلات / النزول (إغلاق)</p>
            <p className="text-base font-black text-slate-900 dark:text-white">
              {fmtCurrency(closeTotals.postponed_value)} {currencySymbol}
            </p>
            <p className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">
              {fmtNum(closeTotals.postponed_orders_count)} طلب مؤجل
            </p>
          </div>
        </div>
      </div>

      {/* ── Printable Report Sections ── */}
      <div className="space-y-6" ref={printRef}>
        {/* ═══════════════════════════════════════════════════
            SECTION 1: بدء اليوميات (حسب تاريخ بدء اليومية)
            ═══════════════════════════════════════════════════ */}
        <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="overflow-x-auto max-w-full">
            <table className="w-full border-collapse text-center text-xs whitespace-nowrap min-w-[1150px]">
              <thead>
                {/* Row 1: Section Title */}
                <tr className="bg-[#A6A6A6] text-black font-black border border-black">
                  <th colSpan={15} className="py-2.5 px-4 text-sm tracking-wide">
                    بدء اليوميات {viewMode === 'rep_summary' ? '(ملخص مجمع للمناديب)' : '(تفصيلي بجلسات اليوميات)'} — بتاريخ بدء {selectedDate}
                  </th>
                </tr>

                {/* Row 2: Level 1 Classification Groups */}
                <tr className="bg-[#C0504D] text-white font-black text-xs border border-black divide-x divide-black">
                  <th colSpan={2} className="py-2 px-3 border border-black">بيانات المندوب</th>
                  <th colSpan={13} className="py-2 px-3 border border-black">بدء اليوميات</th>
                </tr>

                {/* Row 3: Level 2 Sub-groups */}
                <tr className="font-bold text-black border border-black divide-x divide-black">
                  <th colSpan={2} className="bg-[#B8CCE4] border border-black py-1.5"></th>
                  <th colSpan={3} className="bg-[#B8CCE4] border border-black py-1.5">أوردرات بايتة</th>
                  <th colSpan={1} className="bg-[#00B050] text-white border border-black py-1.5">رصيد سابق</th>
                  <th colSpan={3} className="bg-[#EBF1DE] border border-black py-1.5">أوردرات اليوم</th>
                  <th colSpan={3} className="bg-[#95B3D7] border border-black py-1.5">إجمالي الأوردرات المستلمة</th>
                  <th colSpan={2} className="bg-[#FFFFCC] border border-black py-1.5">تسديدات اليوم</th>
                  <th colSpan={1} className="bg-[#00B050] text-white border border-black py-1.5">صافي رصيد البدء</th>
                </tr>

                {/* Row 4: Level 3 Leaf Columns */}
                <tr className="font-bold text-black border border-black divide-x divide-black text-[11px]">
                  <th className="bg-[#B8CCE4] border border-black py-2 px-1 w-8">م</th>
                  <th className="bg-[#B8CCE4] border border-black py-2 px-3 text-right">
                    {viewMode === 'rep_summary' ? 'اسم المندوب' : 'المندوب / الجلسة'}
                  </th>

                  {/* أوردرات بايتة */}
                  <th className="bg-[#B8CCE4] border border-black py-2 px-2">عدد</th>
                  <th className="bg-[#B8CCE4] border border-black py-2 px-2">قطع</th>
                  <th className="bg-[#B8CCE4] border border-black py-2 px-2">مبلغ</th>

                  {/* رصيد سابق */}
                  <th className="bg-[#00B050] text-white border border-black py-2 px-2 font-black">رصيد سابق</th>

                  {/* أوردرات اليوم */}
                  <th className="bg-[#EBF1DE] border border-black py-2 px-2">عدد</th>
                  <th className="bg-[#EBF1DE] border border-black py-2 px-2">قطع</th>
                  <th className="bg-[#EBF1DE] border border-black py-2 px-2">مبلغ</th>

                  {/* إجمالي الأوردرات */}
                  <th className="bg-[#95B3D7] border border-black py-2 px-2 font-black">عدد</th>
                  <th className="bg-[#95B3D7] border border-black py-2 px-2 font-black">قطع</th>
                  <th className="bg-[#95B3D7] border border-black py-2 px-2 font-black">مبلغ</th>

                  {/* تسديدات اليوم */}
                  <th className="bg-[#FFFFCC] border border-black py-2 px-2">توريد</th>
                  <th className="bg-[#FFFFCC] border border-black py-2 px-2">صرف</th>

                  {/* صافي رصيد البدء */}
                  <th className="bg-[#00B050] text-white border border-black py-2 px-2 font-black">صافي البدء</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-black font-semibold text-slate-800 dark:text-slate-100">
                {startRows.length === 0 ? (
                  <tr>
                    <td colSpan={15} className="py-10 text-center text-slate-400 font-bold bg-white dark:bg-slate-800">
                      {loading ? (
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw className="animate-spin text-blue-500" size={18} />
                          <span>جاري تحميل بيانات بدء اليوميات...</span>
                        </div>
                      ) : (
                        'لا توجد يوميات بدأت في هذا التاريخ المحدد'
                      )}
                    </td>
                  </tr>
                ) : (
                  startRows.map((r, i) => (
                    <tr
                      key={`start-${r.rep_id}-${r.journal_id || i}`}
                      className="hover:bg-slate-100/70 dark:hover:bg-slate-700/50 transition-colors border-b border-black text-center"
                    >
                      <td className="border border-black py-1.5 px-1 bg-slate-50 dark:bg-slate-800/80 font-bold">{r.seq}</td>
                      <td className="border border-black py-1.5 px-3 text-right font-black bg-slate-50 dark:bg-slate-800/80">
                        <div>{r.rep_name}</div>
                        {viewMode === 'daily_sessions' && (
                          <div className="text-[10px] text-slate-500 font-normal">
                            كود: {r.daily_code || '—'} {r.is_closed ? '• مغلقة' : '• مفتوحة'}
                          </div>
                        )}
                      </td>

                      {/* أوردرات بايتة */}
                      <td className="border border-black py-1.5 px-1">{r.old_orders_count || '—'}</td>
                      <td className="border border-black py-1.5 px-1">{r.old_pieces_count || '—'}</td>
                      <td className="border border-black py-1.5 px-1">{r.old_orders_value ? fmtCurrency(r.old_orders_value) : '—'}</td>

                      {/* رصيد سابق */}
                      <td className="border border-black py-1.5 px-2 bg-emerald-50 dark:bg-emerald-950/20 font-black text-emerald-800 dark:text-emerald-300">
                        {fmtSignedCurrency(r.prev_balance)}
                      </td>

                      {/* أوردرات اليوم */}
                      <td className="border border-black py-1.5 px-1">{r.new_orders_count || '—'}</td>
                      <td className="border border-black py-1.5 px-1">{r.new_pieces_count || '—'}</td>
                      <td className="border border-black py-1.5 px-1">{r.new_orders_value ? fmtCurrency(r.new_orders_value) : '—'}</td>

                      {/* إجمالي الأوردرات */}
                      <td className="border border-black py-1.5 px-1 bg-blue-50 dark:bg-blue-950/20 font-bold">{r.total_orders_count || '—'}</td>
                      <td className="border border-black py-1.5 px-1 bg-blue-50 dark:bg-blue-950/20 font-bold">{r.total_pieces_count || '—'}</td>
                      <td className="border border-black py-1.5 px-1 bg-blue-50 dark:bg-blue-950/20 font-black text-blue-900 dark:text-blue-300">
                        {r.total_orders_value ? fmtCurrency(r.total_orders_value) : '—'}
                      </td>

                      {/* تسديدات اليوم */}
                      <td className="border border-black py-1.5 px-1 text-emerald-700 dark:text-emerald-400 font-bold">{r.paid_collected ? fmtCurrency(r.paid_collected) : '—'}</td>
                      <td className="border border-black py-1.5 px-1 text-rose-700 dark:text-rose-400 font-bold">{r.paid_to_rep ? fmtCurrency(r.paid_to_rep) : '—'}</td>

                      {/* صافي رصيد البدء */}
                      <td className="border border-black py-1.5 px-2 bg-emerald-50 dark:bg-emerald-950/30 font-black text-emerald-900 dark:text-emerald-200">
                        {fmtSignedCurrency(r.start_net_balance)}
                      </td>
                    </tr>
                  ))
                )}

                {startRows.length > 0 && (
                  <tr className="bg-[#95B3D7] text-black font-black text-xs border-t-2 border-black divide-x divide-black text-center">
                    <td colSpan={2} className="border border-black py-2.5 px-3 text-sm">الإجمالي العام</td>
                    <td className="border border-black py-2 px-1">{startTotals.old_orders_count || '0'}</td>
                    <td className="border border-black py-2 px-1">{startTotals.old_pieces_count || '0'}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(startTotals.old_orders_value)}</td>
                    <td className="border border-black py-2 px-2 bg-[#00B050] text-white font-black">{fmtSignedCurrency(startTotals.prev_balance)}</td>
                    <td className="border border-black py-2 px-1">{startTotals.new_orders_count || '0'}</td>
                    <td className="border border-black py-2 px-1">{startTotals.new_pieces_count || '0'}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(startTotals.new_orders_value)}</td>
                    <td className="border border-black py-2 px-1">{startTotals.total_orders_count || '0'}</td>
                    <td className="border border-black py-2 px-1">{startTotals.total_pieces_count || '0'}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(startTotals.total_orders_value)}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(startTotals.paid_collected)}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(startTotals.paid_to_rep)}</td>
                    <td className="border border-black py-2 px-2 bg-[#00B050] text-white font-black">{fmtSignedCurrency(startTotals.start_net_balance)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════
            SECTION 2: إغلاق اليوميات (اليوميات المغلقة في التاريخ المحدد)
            ═══════════════════════════════════════════════════ */}
        <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="overflow-x-auto max-w-full">
            <table className="w-full border-collapse text-center text-xs whitespace-nowrap min-w-[1350px]">
              <thead>
                {/* Row 1: Section Title */}
                <tr className="bg-[#A6A6A6] text-black font-black border border-black">
                  <th colSpan={18} className="py-2.5 px-4 text-sm tracking-wide">
                    إغلاق اليوميات {viewMode === 'rep_summary' ? '(ملخص مجمع للمناديب)' : '(تفصيلي بجلسات اليوميات)'} — اليوميات المغلقة بتاريخ {selectedDate}
                  </th>
                </tr>

                {/* Row 2: Level 1 Classification Groups */}
                <tr className="bg-[#C0504D] text-white font-black text-xs border border-black divide-x divide-black">
                  <th colSpan={2} className="py-2 px-3 border border-black">بيانات المندوب</th>
                  <th colSpan={16} className="py-2 px-3 border border-black">إغلاق اليوميات</th>
                </tr>

                {/* Row 3: Level 2 Sub-groups */}
                <tr className="font-bold text-black border border-black divide-x divide-black">
                  <th colSpan={2} className="bg-[#B8CCE4] border border-black py-1.5"></th>
                  <th colSpan={3} className="bg-[#D8E4BC] border border-black py-1.5">تسليمات</th>
                  <th colSpan={3} className="bg-[#B8CCE4] border border-black py-1.5">نزول / مؤجل</th>
                  <th colSpan={3} className="bg-[#E6B8B7] border border-black py-1.5">مرتجع</th>
                  <th colSpan={1} className="bg-[#00B050] text-white border border-black py-1.5">رصيد قبل المرتجع</th>
                  <th colSpan={1} className="bg-[#F2DCDB] border border-black py-1.5">تسديد بالطريق</th>
                  <th colSpan={1} className="bg-[#B8CCE4] border border-black py-1.5">غرامات</th>
                  <th colSpan={1} className="bg-[#EBF1DE] border border-black py-1.5">حافز</th>
                  <th colSpan={2} className="bg-[#EBF1DE] border border-black py-1.5">تسديدات عند الإغلاق</th>
                  <th colSpan={1} className="bg-[#00B050] text-white border border-black py-1.5">الرصيد الختامي</th>
                </tr>

                {/* Row 4: Level 3 Leaf Columns */}
                <tr className="font-bold text-black border border-black divide-x divide-black text-[11px]">
                  <th className="bg-[#B8CCE4] border border-black py-2 px-1 w-8">م</th>
                  <th className="bg-[#B8CCE4] border border-black py-2 px-3 text-right">
                    {viewMode === 'rep_summary' ? 'اسم المندوب' : 'المندوب / الجلسة'}
                  </th>

                  {/* تسليمات */}
                  <th className="bg-[#D8E4BC] border border-black py-2 px-2">عدد</th>
                  <th className="bg-[#D8E4BC] border border-black py-2 px-2">قطع</th>
                  <th className="bg-[#D8E4BC] border border-black py-2 px-2">مبلغ</th>

                  {/* نزول / مؤجل */}
                  <th className="bg-[#B8CCE4] border border-black py-2 px-2">عدد</th>
                  <th className="bg-[#B8CCE4] border border-black py-2 px-2">قطع</th>
                  <th className="bg-[#B8CCE4] border border-black py-2 px-2">مبلغ</th>

                  {/* مرتجع */}
                  <th className="bg-[#E6B8B7] border border-black py-2 px-2">عدد</th>
                  <th className="bg-[#E6B8B7] border border-black py-2 px-2">قطع</th>
                  <th className="bg-[#E6B8B7] border border-black py-2 px-2">مبلغ</th>

                  {/* رصيد قبل المرتجع */}
                  <th className="bg-[#00B050] text-white border border-black py-2 px-2 font-black">قبل المرتجع</th>

                  {/* تسديد بالطريق */}
                  <th className="bg-[#F2DCDB] border border-black py-2 px-2">تسديد بالطريق</th>

                  {/* غرامات وحوافز */}
                  <th className="bg-[#B8CCE4] border border-black py-2 px-2">غرامات</th>
                  <th className="bg-[#EBF1DE] border border-black py-2 px-2">حافز</th>

                  {/* تسديدات عند الإغلاق */}
                  <th className="bg-[#EBF1DE] border border-black py-2 px-2">توريد</th>
                  <th className="bg-[#EBF1DE] border border-black py-2 px-2">صرف</th>

                  {/* الرصيد الختامي */}
                  <th className="bg-[#00B050] text-white border border-black py-2 px-3 font-black">صافي الختام</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-black font-semibold text-slate-800 dark:text-slate-100">
                {closeRows.length === 0 ? (
                  <tr>
                    <td colSpan={18} className="py-10 text-center text-slate-400 font-bold bg-white dark:bg-slate-800">
                      {loading ? (
                        <div className="flex items-center justify-center gap-2">
                          <RefreshCw className="animate-spin text-blue-500" size={18} />
                          <span>جاري تحميل بيانات إغلاق اليوميات...</span>
                        </div>
                      ) : (
                        'لا توجد يوميات مغلقة في هذا التاريخ المحدد'
                      )}
                    </td>
                  </tr>
                ) : (
                  closeRows.map((r, i) => (
                    <tr
                      key={`close-${r.rep_id}-${r.journal_id || i}`}
                      className="hover:bg-slate-100/70 dark:hover:bg-slate-700/50 transition-colors border-b border-black text-center"
                    >
                      <td className="border border-black py-1.5 px-1 bg-slate-50 dark:bg-slate-800/80 font-bold">{r.seq}</td>
                      <td className="border border-black py-1.5 px-3 text-right font-black bg-slate-50 dark:bg-slate-800/80">
                        <div>{r.rep_name}</div>
                        {viewMode === 'daily_sessions' && (
                          <div className="text-[10px] text-slate-500 font-normal">
                            كود: {r.daily_code || '—'}{r.journal_date ? ` • بدء: ${r.journal_date}` : ''}
                          </div>
                        )}
                      </td>

                      {/* تسليمات */}
                      <td className="border border-black py-1.5 px-1 text-emerald-700 dark:text-emerald-400 font-bold">{r.delivered_orders_count || '—'}</td>
                      <td className="border border-black py-1.5 px-1 text-emerald-700 dark:text-emerald-400 font-bold">{r.delivered_pieces || '—'}</td>
                      <td className="border border-black py-1.5 px-1 bg-emerald-50/50 dark:bg-emerald-950/20 font-black text-emerald-800 dark:text-emerald-300">
                        {r.delivered_value ? fmtCurrency(r.delivered_value) : '—'}
                      </td>

                      {/* نزول / مؤجل */}
                      <td className="border border-black py-1.5 px-1">{r.postponed_orders_count || '—'}</td>
                      <td className="border border-black py-1.5 px-1">{r.postponed_pieces || '—'}</td>
                      <td className="border border-black py-1.5 px-1">{r.postponed_value ? fmtCurrency(r.postponed_value) : '—'}</td>

                      {/* مرتجع */}
                      <td className="border border-black py-1.5 px-1 text-rose-600 dark:text-rose-400 font-bold">{r.returned_orders_count || '—'}</td>
                      <td className="border border-black py-1.5 px-1 text-rose-600 dark:text-rose-400 font-bold">{r.returned_pieces || '—'}</td>
                      <td className="border border-black py-1.5 px-1 bg-rose-50/50 dark:bg-rose-950/20 font-black text-rose-800 dark:text-rose-300">
                        {r.returned_value ? fmtCurrency(r.returned_value) : '—'}
                      </td>

                      {/* رصيد قبل المرتجع */}
                      <td className="border border-black py-1.5 px-2 bg-emerald-50 dark:bg-emerald-950/20 font-black text-slate-800 dark:text-slate-100">
                        {fmtCurrency(r.balance_before_returns)}
                      </td>

                      {/* تسديد بالطريق */}
                      <td className="border border-black py-1.5 px-1 text-purple-700 dark:text-purple-400 font-bold">{r.interim_payments ? fmtCurrency(r.interim_payments) : '—'}</td>

                      {/* غرامات وحافز */}
                      <td className="border border-black py-1.5 px-1 text-rose-600 dark:text-rose-400 font-bold">{r.fines ? fmtCurrency(r.fines) : '—'}</td>
                      <td className="border border-black py-1.5 px-1 text-emerald-600 dark:text-emerald-400 font-bold">{r.incentives ? fmtCurrency(r.incentives) : '—'}</td>

                      {/* تسديدات الإغلاق */}
                      <td className="border border-black py-1.5 px-1 text-emerald-700 dark:text-emerald-400 font-bold">{r.close_collected ? fmtCurrency(r.close_collected) : '—'}</td>
                      <td className="border border-black py-1.5 px-1 text-rose-700 dark:text-rose-400 font-bold">{r.close_paid ? fmtCurrency(r.close_paid) : '—'}</td>

                      {/* الرصيد الختامي */}
                      <td className="border border-black py-1.5 px-3 bg-emerald-100 dark:bg-emerald-900/50 font-black text-sm text-emerald-950 dark:text-white">
                        {fmtSignedCurrency(r.final_closing_balance)}
                      </td>
                    </tr>
                  ))
                )}

                {closeRows.length > 0 && (
                  <tr className="bg-[#95B3D7] text-black font-black text-xs border-t-2 border-black divide-x divide-black text-center">
                    <td colSpan={2} className="border border-black py-2.5 px-3 text-sm">الإجمالي العام</td>
                    <td className="border border-black py-2 px-1">{closeTotals.delivered_orders_count || '0'}</td>
                    <td className="border border-black py-2 px-1">{closeTotals.delivered_pieces || '0'}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(closeTotals.delivered_value)}</td>
                    <td className="border border-black py-2 px-1">{closeTotals.postponed_orders_count || '0'}</td>
                    <td className="border border-black py-2 px-1">{closeTotals.postponed_pieces || '0'}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(closeTotals.postponed_value)}</td>
                    <td className="border border-black py-2 px-1">{closeTotals.returned_orders_count || '0'}</td>
                    <td className="border border-black py-2 px-1">{closeTotals.returned_pieces || '0'}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(closeTotals.returned_value)}</td>
                    <td className="border border-black py-2 px-2 bg-[#00B050] text-white font-black">{fmtCurrency(closeTotals.balance_before_returns)}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(closeTotals.interim_payments)}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(closeTotals.fines)}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(closeTotals.incentives)}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(closeTotals.close_collected)}</td>
                    <td className="border border-black py-2 px-1">{fmtCurrency(closeTotals.close_paid)}</td>
                    <td className="border border-black py-2.5 px-3 bg-[#00B050] text-white font-black text-sm">
                      {fmtSignedCurrency(closeTotals.final_closing_balance)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NewPeriodSummaryReport;
